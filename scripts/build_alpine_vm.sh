#!/usr/bin/env bash
set -euo pipefail

# Build a lean 32-bit x86 (i686) Alpine Linux kernel + initramfs for v86.
# Defaults to Alpine edge linux-stable (Linux 7.3.x).
# Fallback example:
#   BRANCH=v3.24 KERNEL_PKG=linux-lts KERNEL_REPO=main ./scripts/build_alpine_vm.sh

BRANCH="${BRANCH:-edge}"
KERNEL_PKG="${KERNEL_PKG:-linux-stable}"
KERNEL_REPO="${KERNEL_REPO:-community}"
MIRROR="${MIRROR:-https://dl-cdn.alpinelinux.org/alpine}"
ARCH="x86"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
OUT_DIR="${OUT_DIR:-$REPO_ROOT/public/vm}"

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

echo "==> Building v86 Alpine VM assets: branch=${BRANCH}, kernel=${KERNEL_PKG} (${KERNEL_REPO}/${ARCH})"

fetch_index() {
  local repo="$1"
  local dest="$WORK_DIR/index-${repo}"
  mkdir -p "$dest"
  curl -fsSL "${MIRROR}/${BRANCH}/${repo}/${ARCH}/APKINDEX.tar.gz" -o "$dest/APKINDEX.tar.gz"
  tar -xzf "$dest/APKINDEX.tar.gz" -C "$dest" APKINDEX
}

find_pkg_version() {
  local repo="$1"
  local pkg="$2"
  awk -v pkg="$pkg" '
    $0 == "P:" pkg { found = 1; next }
    found && /^V:/ { print substr($0, 3); exit }
    found && /^$/ { found = 0 }
  ' "$WORK_DIR/index-${repo}/APKINDEX"
}

download_and_extract() {
  local repo="$1"
  local pkg="$2"
  local target="$3"
  local ver
  ver="$(find_pkg_version "$repo" "$pkg")"
  if [ -z "$ver" ]; then
    echo "ERROR: package '${pkg}' not found in ${BRANCH}/${repo}/${ARCH}" >&2
    exit 1
  fi
  local apk_file="${pkg}-${ver}.apk"
  echo "    fetching ${repo}/${apk_file}"
  curl -fsSL "${MIRROR}/${BRANCH}/${repo}/${ARCH}/${apk_file}" -o "$WORK_DIR/${apk_file}"
  mkdir -p "$target"
  # Alpine .apk files are concatenated gzip streams; tar handles them with warning on trailing headers
  tar -xzf "$WORK_DIR/${apk_file}" -C "$target" 2>/dev/null || true
}

fetch_index main
fetch_index community

KERNEL_STAGE="$WORK_DIR/kernel_stage"
ROOTFS="$WORK_DIR/rootfs"
mkdir -p "$ROOTFS"/{bin,sbin,usr/bin,usr/sbin,usr/share/udhcpc,etc/apk/keys,etc/ssl/certs,lib/modules,proc,sys,dev,tmp,root,run,var/cache/apk}

# 1. Fetch kernel & modules
download_and_extract "$KERNEL_REPO" "$KERNEL_PKG" "$KERNEL_STAGE"

VMLINUZ_SRC="$(find "$KERNEL_STAGE/boot" -maxdepth 1 -type f -name 'vmlinuz-*' | head -n 1)"
if [ -z "$VMLINUZ_SRC" ]; then
  echo "ERROR: vmlinuz not found in ${KERNEL_PKG}" >&2
  exit 1
fi
KVER="$(basename "$(find "$KERNEL_STAGE/lib/modules" -mindepth 1 -maxdepth 1 -type d | head -n 1)")"
echo "==> Extracted kernel: $(basename "$VMLINUZ_SRC") (kver=${KVER})"

# 2. Fetch static userspace + apk keys + CA bundle
PKG_STAGE="$WORK_DIR/pkg_stage"
download_and_extract main busybox-static "$PKG_STAGE"
download_and_extract main apk-tools-static "$PKG_STAGE"
download_and_extract main alpine-keys "$PKG_STAGE"
download_and_extract main ca-certificates-bundle "$PKG_STAGE"

cp -a "$PKG_STAGE/bin/busybox.static" "$ROOTFS/bin/busybox"
chmod 755 "$ROOTFS/bin/busybox"
cp -a "$PKG_STAGE/sbin/apk.static" "$ROOTFS/sbin/apk"
chmod 755 "$ROOTFS/sbin/apk"
cp -a "$PKG_STAGE/etc/apk/keys/." "$ROOTFS/etc/apk/keys/"
cp -a "$PKG_STAGE/etc/ssl/certs/ca-certificates.crt" "$ROOTFS/etc/ssl/certs/ca-certificates.crt"
ln -sf certs/ca-certificates.crt "$ROOTFS/etc/ssl/cert.pem"

# Create essential busybox symlinks so /bin/sh and core utils work immediately
for cmd in sh ash ls cat echo mkdir rm cp mv ln chmod chown mount umount ip udhcpc \
           wget nslookup ping grep sed awk tr cut head tail sort uniq wc clear \
           free nproc uname dmesg ps kill setsid sleep env pwd touch vi tar gzip gunzip \
           modprobe insmod rmmod lsmod mdev switch_root chroot poweroff reboot halt; do
  ln -sf busybox "$ROOTFS/bin/$cmd"
done

# 3. Copy only v86-relevant kernel modules (network, virtio, block/fs, serial)
SRC_MOD="$KERNEL_STAGE/lib/modules/$KVER"
DST_MOD="$ROOTFS/lib/modules/$KVER"
mkdir -p "$DST_MOD"

# Copy module metadata files
for meta in modules.order modules.builtin modules.builtin.modinfo; do
  [ -f "$SRC_MOD/$meta" ] && cp -a "$SRC_MOD/$meta" "$DST_MOD/"
done

# Copy targeted module subtrees needed in v86 (no physical NIC firmware bloat)
MODULE_PATTERNS=(
  "kernel/drivers/net/ethernet/8390"
  "kernel/drivers/net/virtio_net.ko*"
  "kernel/drivers/net/net_failover.ko*"
  "kernel/net/core/failover.ko*"
  "kernel/drivers/virtio"
  "kernel/drivers/block/virtio_blk.ko*"
  "kernel/drivers/char/virtio_console.ko*"
  "kernel/drivers/ata"
  "kernel/drivers/scsi/scsi_mod.ko*"
  "kernel/drivers/scsi/scsi_common.ko*"
  "kernel/drivers/scsi/sd_mod.ko*"
  "kernel/drivers/scsi/libata*"
  "kernel/lib/crc*"
  "kernel/crypto/crc*"
  "kernel/fs/ext4"
  "kernel/fs/jbd2"
  "kernel/fs/mbcache.ko*"
  "kernel/fs/9p"
  "kernel/net/9p"
  "kernel/net/packet"
)

for pat in "${MODULE_PATTERNS[@]}"; do
  for match in $SRC_MOD/$pat; do
    if [ -e "$match" ]; then
      rel="${match#$SRC_MOD/}"
      mkdir -p "$DST_MOD/$(dirname "$rel")"
      cp -a "$match" "$DST_MOD/$rel"
    fi
  done
done

# Decompress .ko.gz / .ko.zst / .ko.xz so busybox modprobe can load them without extra libs
# and the outer gzip -9 on the cpio archive gets better overall compression.
find "$DST_MOD" -type f -name '*.ko.gz' -exec gunzip -f {} +
if find "$DST_MOD" -type f -name '*.ko.zst' | grep -q .; then
  if command -v zstd >/dev/null 2>&1; then
    find "$DST_MOD" -type f -name '*.ko.zst' -exec zstd -d --rm -q {} +
  else
    echo "WARNING: .ko.zst modules found but zstd not installed; leaving compressed" >&2
  fi
fi
if find "$DST_MOD" -type f -name '*.ko.xz' | grep -q .; then
  find "$DST_MOD" -type f -name '*.ko.xz' -exec xz -d -f {} +
fi

# Generate modules.dep / modules.alias for the trimmed module tree
depmod -b "$ROOTFS" "$KVER"

# 4. Minimal /etc files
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

# Standard busybox udhcpc script (sets IP, gateway, and /etc/resolv.conf)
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
    [ -s /etc/resolv.conf ] || echo "nameserver 1.1.1.1" > /etc/resolv.conf
    ;;
esac
exit 0
EOF
chmod 755 "$ROOTFS/usr/share/udhcpc/default.script"

# 5. Clean /init script for v86 serial console
cat > "$ROOTFS/init" << 'EOF'
#!/bin/sh
export PATH=/bin:/sbin:/usr/bin:/usr/sbin
export HOME=/root
export TERM=xterm
export PS1='~ # '

mount -t proc proc /proc 2>/dev/null || true
mount -t sysfs sysfs /sys 2>/dev/null || true
mount -t devtmpfs devtmpfs /dev 2>/dev/null || true
mkdir -p /dev/pts /dev/shm
mount -t devpts devpts /dev/pts 2>/dev/null || true

# Load v86 virtual NIC and block drivers (whichever device v86 exposes)
for mod in virtio_pci virtio_net ne2k-pci virtio_blk ata_piix ext4 af_packet; do
  modprobe "$mod" 2>/dev/null || true
done

# Populate any remaining device nodes
mdev -s 2>/dev/null || true

cd /root
exec /bin/sh </dev/ttyS0 >/dev/ttyS0 2>&1
EOF
chmod 755 "$ROOTFS/init"

# 6. Package initramfs
OUT_KERNEL_NAME="vmlinuz-${KERNEL_PKG#linux-}"
OUT_INITRD_NAME="initramfs-${KERNEL_PKG#linux-}"

mkdir -p "$OUT_DIR"
cp -f "$VMLINUZ_SRC" "$OUT_DIR/$OUT_KERNEL_NAME"

(
  cd "$ROOTFS"
  find . -print0 | cpio --null -ov --format=newc 2>/dev/null | gzip -9 > "$OUT_DIR/$OUT_INITRD_NAME"
)

echo "==> Done! Built:"
ls -lh "$OUT_DIR/$OUT_KERNEL_NAME" "$OUT_DIR/$OUT_INITRD_NAME"
file "$OUT_DIR/$OUT_KERNEL_NAME"
