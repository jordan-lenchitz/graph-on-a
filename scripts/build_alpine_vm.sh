#!/usr/bin/env bash
set -euo pipefail

# Build a fast, pre-loaded 32-bit x86 (i686) Alpine Linux initramfs for v86.
# Pre-installs: musl, busybox, dynamic apk-tools, vim (+view), mandoc (+man-pages-posix
# and tool docs), bind-tools (dig/host/nslookup/delv), and CA certificates.
#
# By default, skips fetching Alpine's 8.9MB stock kernel when using the custom minimal
# v86 kernel built by scripts/build_v86_kernel.sh.
# To also fetch Alpine's stock kernel + modules, run:
#   FETCH_STOCK_KERNEL=1 ./scripts/build_alpine_vm.sh

BRANCH="${BRANCH:-edge}"
KERNEL_PKG="${KERNEL_PKG:-linux-stable}"
KERNEL_REPO="${KERNEL_REPO:-community}"
FETCH_STOCK_KERNEL="${FETCH_STOCK_KERNEL:-0}"
INITRD_COMPRESS="${INITRD_COMPRESS:-lz4}"
MIRROR="${MIRROR:-https://dl-cdn.alpinelinux.org/alpine}"
ARCH="x86"
HOST_ARCH="$(uname -m)"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
OUT_DIR="${OUT_DIR:-$REPO_ROOT/public/vm}"

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

echo "==> Building v86 Alpine VM rootfs: branch=${BRANCH}, arch=${ARCH}, compress=${INITRD_COMPRESS}"

fetch_index() {
  local repo="$1"
  local arch="$2"
  local dest="$WORK_DIR/index-${repo}-${arch}"
  mkdir -p "$dest"
  curl -fsSL "${MIRROR}/${BRANCH}/${repo}/${arch}/APKINDEX.tar.gz" -o "$dest/APKINDEX.tar.gz"
  tar -xzf "$dest/APKINDEX.tar.gz" -C "$dest" APKINDEX
}

find_pkg_version() {
  local repo="$1"
  local arch="$2"
  local pkg="$3"
  awk -v pkg="$pkg" '
    $0 == "P:" pkg { found = 1; next }
    found && /^V:/ { print substr($0, 3); exit }
    found && /^$/ { found = 0 }
  ' "$WORK_DIR/index-${repo}-${arch}/APKINDEX"
}

download_and_extract() {
  local repo="$1"
  local arch="$2"
  local pkg="$3"
  local target="$4"
  local ver
  ver="$(find_pkg_version "$repo" "$arch" "$pkg")"
  if [ -z "$ver" ]; then
    echo "ERROR: package '${pkg}' not found in ${BRANCH}/${repo}/${arch}" >&2
    exit 1
  fi
  local apk_file="${pkg}-${ver}.apk"
  echo "    fetching ${repo}/${arch}/${apk_file}"
  curl -fsSL "${MIRROR}/${BRANCH}/${repo}/${arch}/${apk_file}" -o "$WORK_DIR/${apk_file}"
  mkdir -p "$target"
  tar -xzf "$WORK_DIR/${apk_file}" -C "$target" 2>/dev/null || true
}

# 1. Fetch host-native apk.static & busybox.static (for exact build-time applet list) + target-arch keys
fetch_index main "$HOST_ARCH"
fetch_index main "$ARCH"
HOST_STAGE="$WORK_DIR/host_stage"
download_and_extract main "$HOST_ARCH" apk-tools-static "$HOST_STAGE"
download_and_extract main "$HOST_ARCH" busybox-static "$HOST_STAGE"
download_and_extract main "$ARCH" alpine-keys "$HOST_STAGE"

APK_BIN="$HOST_STAGE/sbin/apk.static"
HOST_BUSYBOX="$HOST_STAGE/bin/busybox.static"
chmod 755 "$APK_BIN" "$HOST_BUSYBOX"

ROOTFS="$WORK_DIR/rootfs"
mkdir -p "$ROOTFS"/{bin,sbin,usr/bin,usr/sbin,usr/share/udhcpc,etc/apk/keys,etc/ssl/certs,proc,sys,dev,tmp,root,run,var/cache/apk}
cp -a "$HOST_STAGE/etc/apk/keys/." "$ROOTFS/etc/apk/keys/"

cat > "$ROOTFS/etc/apk/repositories" << EOF
${MIRROR}/${BRANCH}/main
${MIRROR}/${BRANCH}/community
EOF

# 2. Install dynamic userspace packages directly into $ROOTFS via apk.static
PACKAGES=(
  alpine-baselayout-data
  alpine-keys
  musl
  busybox
  apk-tools
  ca-certificates-bundle
  vim
  vim-doc
  mandoc
  mandoc-apropos
  mandoc-doc
  bind-tools
  bind-doc
  apk-tools-doc
  man-pages-posix
)

echo "==> Installing packages into rootfs: ${PACKAGES[*]}"
"$APK_BIN" \
  --root "$ROOTFS" \
  --arch "$ARCH" \
  --keys-dir "$ROOTFS/etc/apk/keys" \
  --repositories-file "$ROOTFS/etc/apk/repositories" \
  --initdb \
  --no-cache \
  --no-scripts \
  add "${PACKAGES[@]}"

# Ensure CA symlink exists
if [ -f "$ROOTFS/etc/ssl/certs/ca-certificates.crt" ]; then
  ln -sf certs/ca-certificates.crt "$ROOTFS/etc/ssl/cert.pem"
fi

# 3. Pre-create BusyBox symlinks at build time (never shadowing real binaries like vim/view/man/dig)
ln -sf busybox "$ROOTFS/bin/sh"
if "$HOST_BUSYBOX" --list >/dev/null 2>&1; then
  echo "==> Pre-creating BusyBox symlinks at build time..."
  APPLET_COUNT=0
  while IFS= read -r applet; do
    [ -z "$applet" ] && continue
    # Never let BusyBox shadow real vim/view/man/bind-tools/apk
    case "$applet" in
      vi|view|man|dig|host|nslookup|delv|apk) continue ;;
    esac
    if [ ! -e "$ROOTFS/bin/$applet" ] && [ ! -e "$ROOTFS/sbin/$applet" ] && [ ! -e "$ROOTFS/usr/bin/$applet" ] && [ ! -e "$ROOTFS/usr/sbin/$applet" ]; then
      ln -sf busybox "$ROOTFS/bin/$applet"
      APPLET_COUNT=$((APPLET_COUNT + 1))
    fi
  done < <("$HOST_BUSYBOX" --list)
  echo "    created ${APPLET_COUNT} BusyBox symlinks at build time."
else
  echo "==> Note: host busybox unavailable; symlinks will be installed at boot."
fi

# Ensure vi and view point to real Vim
rm -f "$ROOTFS/bin/vi" "$ROOTFS/bin/view" "$ROOTFS/usr/bin/vi"
ln -sf vim "$ROOTFS/usr/bin/vi"
if [ ! -e "$ROOTFS/usr/bin/view" ]; then
  ln -sf vim "$ROOTFS/usr/bin/view"
fi

# Trim heavy optional Vim runtime extras (spell dictionaries, old version changelogs,
# translations, tutor, keymaps, print defs) while preserving :help docs & syntax
rm -rf \
  "$ROOTFS"/usr/share/vim/vim*/lang \
  "$ROOTFS"/usr/share/vim/vim*/tutor \
  "$ROOTFS"/usr/share/vim/vim*/spell \
  "$ROOTFS"/usr/share/vim/vim*/keymap \
  "$ROOTFS"/usr/share/vim/vim*/print \
  "$ROOTFS"/usr/share/vim/vim*/macros \
  "$ROOTFS"/usr/share/vim/vim*/doc/version*.txt \
  2>/dev/null || true

# 4. Optional stock Alpine kernel + modules (only when FETCH_STOCK_KERNEL=1)
if [ "$FETCH_STOCK_KERNEL" = "1" ]; then
  fetch_index main "$ARCH"
  fetch_index community "$ARCH"
  KERNEL_STAGE="$WORK_DIR/kernel_stage"
  download_and_extract "$KERNEL_REPO" "$ARCH" "$KERNEL_PKG" "$KERNEL_STAGE"
  VMLINUZ_SRC="$(find "$KERNEL_STAGE/boot" -maxdepth 1 -type f -name 'vmlinuz-*' | head -n 1)"
  KVER="$(basename "$(find "$KERNEL_STAGE/lib/modules" -mindepth 1 -maxdepth 1 -type d | head -n 1)")"
  SRC_MOD="$KERNEL_STAGE/lib/modules/$KVER"
  DST_MOD="$ROOTFS/lib/modules/$KVER"
  mkdir -p "$DST_MOD"
  for meta in modules.order modules.builtin modules.builtin.modinfo; do
    [ -f "$SRC_MOD/$meta" ] && cp -a "$SRC_MOD/$meta" "$DST_MOD/"
  done
  for pat in \
    "kernel/drivers/net/ethernet/8390" \
    "kernel/drivers/net/virtio_net.ko*" \
    "kernel/drivers/net/net_failover.ko*" \
    "kernel/net/core/failover.ko*" \
    "kernel/drivers/virtio" \
    "kernel/drivers/block/virtio_blk.ko*" \
    "kernel/drivers/char/virtio_console.ko*" \
    "kernel/fs/ext4" \
    "kernel/fs/jbd2" \
    "kernel/fs/mbcache.ko*" \
    "kernel/net/packet"; do
    for match in $SRC_MOD/$pat; do
      if [ -e "$match" ]; then
        rel="${match#$SRC_MOD/}"
        mkdir -p "$DST_MOD/$(dirname "$rel")"
        cp -a "$match" "$DST_MOD/$rel"
      fi
    done
  done
  find "$DST_MOD" -type f -name '*.ko.gz' -exec gunzip -f {} +
  depmod -b "$ROOTFS" "$KVER"
  cp -f "$VMLINUZ_SRC" "$OUT_DIR/vmlinuz-${KERNEL_PKG#linux-}"
fi

# 5. Minimal /etc & profile files
cat > "$ROOTFS/etc/passwd" << 'EOF'
root:x:0:0:root:/root:/bin/sh
EOF

cat > "$ROOTFS/etc/group" << 'EOF'
root:x:0:root
EOF

cat > "$ROOTFS/etc/hosts" << 'EOF'
127.0.0.1 localhost
EOF

cat > "$ROOTFS/etc/nsswitch.conf" << 'EOF'
hosts: files dns
EOF

cat > "$ROOTFS/etc/resolv.conf" << 'EOF'
nameserver 1.1.1.1
nameserver 8.8.8.8
EOF

cat > "$ROOTFS/root/.profile" << 'EOF'
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export HOME=/root
export TERM=xterm
export PAGER=less
export PS1='\u@\h:\w# '
EOF

mkdir -p "$ROOTFS/usr/local/bin"
cat > "$ROOTFS/usr/local/bin/uname" << 'EOF'
#!/bin/sh
# Wrapper over BusyBox uname that populates -p (from /proc/cpuinfo) and -i (i386)
needs_custom=0
for arg in "$@"; do
  case "$arg" in
    --processor|--hardware-platform) needs_custom=1 ;;
    --*) ;;
    -*p*|-*i*) needs_custom=1 ;;
  esac
done
[ "$needs_custom" -eq 0 ] && exec /bin/uname "$@"

get_proc() {
  p=$(awk -F': *' '/^model name/{print $2; exit}' /proc/cpuinfo 2>/dev/null)
  [ -n "$p" ] && printf '%s' "$p" || /bin/uname -m
}

s=0; n=0; r=0; v=0; m=0; p=0; i=0; o=0
for arg in "$@"; do
  case "$arg" in
    --all) s=1; n=1; r=1; v=1; m=1; p=1; i=1; o=1 ;;
    --kernel-name) s=1 ;;
    --nodename) n=1 ;;
    --kernel-release) r=1 ;;
    --kernel-version) v=1 ;;
    --machine) m=1 ;;
    --processor) p=1 ;;
    --hardware-platform) i=1 ;;
    --operating-system) o=1 ;;
    -*)
      rest="${arg#-}"
      while [ -n "$rest" ]; do
        ch="${rest%"${rest#?}"}"
        rest="${rest#?}"
        case "$ch" in
          a) s=1; n=1; r=1; v=1; m=1; p=1; i=1; o=1 ;;
          s) s=1 ;;
          n) n=1 ;;
          r) r=1 ;;
          v) v=1 ;;
          m) m=1 ;;
          p) p=1 ;;
          i) i=1 ;;
          o) o=1 ;;
          *) exec /bin/uname "$@" ;;
        esac
      done
      ;;
    *) exec /bin/uname "$@" ;;
  esac
done

out=""
add() { [ -n "$out" ] && out="$out $1" || out="$1"; }
[ "$s" -eq 1 ] && add "$(/bin/uname -s)"
[ "$n" -eq 1 ] && add "$(/bin/uname -n)"
[ "$r" -eq 1 ] && add "$(/bin/uname -r)"
[ "$v" -eq 1 ] && add "$(/bin/uname -v)"
[ "$m" -eq 1 ] && add "$(/bin/uname -m)"
[ "$p" -eq 1 ] && add "$(get_proc)"
[ "$i" -eq 1 ] && add "i386"
[ "$o" -eq 1 ] && add "$(/bin/uname -o)"
printf '%s\n' "$out"
EOF
chmod 755 "$ROOTFS/usr/local/bin/uname"

cat > "$ROOTFS/usr/share/udhcpc/default.script" << 'EOF'
#!/bin/sh
[ -z "$1" ] && exit 1

case "$1" in
  deconfig)
    ip addr flush dev "$interface" 2>/dev/null || true
    ip link set "$interface" up 2>/dev/null || true
    ;;
  bound|renew)
    ip addr flush dev "$interface" 2>/dev/null || true
    ip addr add "$ip/${mask:-24}" dev "$interface"
    if [ -n "$router" ]; then
      ip route del default 2>/dev/null || true
      for r in $router; do
        ip route add default via "$r" dev "$interface" 2>/dev/null && break
      done
    fi
    : > /etc/resolv.conf
    for d in $dns; do
      echo "nameserver $d" >> /etc/resolv.conf
    done
    [ -s /etc/resolv.conf ] || printf "nameserver 1.1.1.1\nnameserver 8.8.8.8\n" > /etc/resolv.conf
    ;;
esac
exit 0
EOF
chmod 755 "$ROOTFS/usr/share/udhcpc/default.script"

# 6. Fast /init script (static IP from kernel cmdline, background apk update, instant shell)
cat > "$ROOTFS/init" << 'EOF'
#!/bin/sh
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export HOME=/root
export TERM=xterm
export ENV=/root/.profile
export PAGER=less
export PS1='\u@\h:\w# '

# Fallback only if symlinks were not pre-created at build time
if [ ! -e /bin/mount ]; then
  /bin/busybox --install -s /bin
  rm -f /bin/vi /bin/view
fi

mount -t proc proc /proc 2>/dev/null || true
mount -t sysfs sysfs /sys 2>/dev/null || true
mount -t devtmpfs devtmpfs /dev 2>/dev/null || true
mkdir -p /dev/pts /dev/shm /tmp /run
mount -t devpts devpts /dev/pts 2>/dev/null || true

echo 0 > /proc/sys/kernel/printk 2>/dev/null || true

# Load modules only if running on a modular stock kernel
if [ -d /lib/modules ]; then
  for mod in virtio_pci virtio_net ne2k-pci af_packet; do
    modprobe "$mod" 2>/dev/null || true
  done
fi

exec </dev/ttyS0 >/dev/ttyS0 2>&1

# Emit telemetry (cores + RAM) immediately for parent UI
nproc
free -h

# Parse static v86 parameters from kernel cmdline
VM_IP=""
ROUTER_IP=""
VM_HOSTNAME=""
for arg in $(cat /proc/cmdline 2>/dev/null); do
  case "$arg" in
    vm_ip=*) VM_IP="${arg#vm_ip=}" ;;
    router_ip=*) ROUTER_IP="${arg#router_ip=}" ;;
    vm_hostname=*) VM_HOSTNAME="${arg#vm_hostname=}" ;;
  esac
done

# Set VM hostname from cmdline (fallback to v86-vm)
VM_HOSTNAME="${VM_HOSTNAME:-v86-vm}"
hostname "$VM_HOSTNAME" 2>/dev/null || true
printf '%s\n' "$VM_HOSTNAME" > /etc/hostname 2>/dev/null || true
printf '127.0.0.1 localhost %s\n' "$VM_HOSTNAME" > /etc/hosts 2>/dev/null || true

# Optional pre-installed disk image path (/dev/hda, /dev/sda, or /dev/vda)
DISK_DEV=""
for candidate in /dev/hda /dev/sda /dev/vda; do
  if [ -b "$candidate" ]; then
    DISK_DEV="$candidate"
    break
  fi
done
if [ -n "$DISK_DEV" ]; then
  mkdir -p /opt
  mount "$DISK_DEV" /opt 2>/dev/null || true
  if [ -d /opt/proc ] || [ -d /opt/usr/local/bin ] || [ -d /opt/usr/local/lib ]; then
    mkdir -p /opt/proc /opt/sys /opt/dev /opt/dev/pts
    mount -t proc /proc /opt/proc 2>/dev/null || true
    mount -t sysfs /sys /opt/sys 2>/dev/null || true
    mount --bind /dev /opt/dev 2>/dev/null || true
    mount --bind /dev/pts /opt/dev/pts 2>/dev/null || true
    echo "__WASM_VM_READY__"
    echo "welcome to the pre-installed vm!"
    chroot /opt /bin/bash
    printf "\r\n__WASM_VM_EXIT__\r\n"
    while :; do sleep 60; done
  fi
fi

# Bring up networking instantly (static from cmdline; udhcpc fallback if omitted)
ip link set lo up 2>/dev/null || true
ip link set eth0 up 2>/dev/null || true
if [ -n "$VM_IP" ] && [ -n "$ROUTER_IP" ]; then
  ip addr add "${VM_IP}/24" dev eth0 2>/dev/null || true
  ip route add default via "$ROUTER_IP" dev eth0 2>/dev/null || true
  printf "nameserver %s\nnameserver 1.1.1.1\n" "$ROUTER_IP" > /etc/resolv.conf
  echo "udhcpc: lease of ${VM_IP} obtained from ${ROUTER_IP}, lease time 86400"
else
  udhcpc -i eth0 -t 3 -T 2 -n 2>/dev/null || true
fi

# Refresh apk index quietly in background so prompt is instant
(apk update >/dev/null 2>&1 &)

cd /root
echo "__WASM_VM_READY__"
exec setsid sh -c 'sh -l </dev/ttyS0 >/dev/ttyS0 2>&1; printf "\r\n__WASM_VM_EXIT__\r\n"; while :; do sleep 60; done'
EOF
chmod 755 "$ROOTFS/init"

# 7. Package initramfs
OUT_INITRD_NAME="initramfs-${KERNEL_PKG#linux-}"
mkdir -p "$OUT_DIR"

echo "==> Packaging initramfs (${INITRD_COMPRESS})..."
(
  cd "$ROOTFS"
  if [ "$INITRD_COMPRESS" = "lz4" ]; then
    find . -print0 | cpio --null -o --format=newc 2>/dev/null | lz4 -l -9 > "$OUT_DIR/$OUT_INITRD_NAME"
  else
    find . -print0 | cpio --null -o --format=newc 2>/dev/null | gzip -9 > "$OUT_DIR/$OUT_INITRD_NAME"
  fi
)

echo "==> Done! Built:"
ls -lh "$OUT_DIR/$OUT_INITRD_NAME"
file "$OUT_DIR/$OUT_INITRD_NAME"
