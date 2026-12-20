#!/usr/bin/env bash
set -euo pipefail

# Build a custom minimal 32-bit x86 (i686) Linux 7.3.x kernel for v86.
# Outputs: public/vm/vmlinuz-stable
#
# Usage:
#   ./scripts/build_v86_kernel.sh
#   KVER=7.3.10 ./scripts/build_v86_kernel.sh

KVER="${KVER:-7.3.10}"
MAJOR="${KVER%%.*}"
TARBALL="linux-${KVER}.tar.xz"
URL="https://cdn.kernel.org/pub/linux/kernel/v${MAJOR}.x/${TARBALL}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
OUT_DIR="${OUT_DIR:-$REPO_ROOT/public/vm}"
CONFIG_FRAG="$SCRIPT_DIR/v86_kernel.config"
CACHE_DIR="${CACHE_DIR:-/tmp/v86-kernel-cache}"

mkdir -p "$CACHE_DIR" "$OUT_DIR"

if [ ! -f "$CACHE_DIR/$TARBALL" ]; then
  echo "==> Downloading Linux ${KVER} from ${URL}..."
  curl -fsSL "$URL" -o "$CACHE_DIR/$TARBALL.part"
  mv "$CACHE_DIR/$TARBALL.part" "$CACHE_DIR/$TARBALL"
else
  echo "==> Using cached $CACHE_DIR/$TARBALL"
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

echo "==> Extracting ${TARBALL}..."
tar -xJf "$CACHE_DIR/$TARBALL" -C "$WORK_DIR"
SRC_DIR="$WORK_DIR/linux-${KVER}"

echo "==> Configuring minimal i686 v86 kernel..."
make -C "$SRC_DIR" ARCH=x86 allnoconfig >/dev/null
KCONFIG_CONFIG="$SRC_DIR/.config" "$SRC_DIR/scripts/kconfig/merge_config.sh" -m "$SRC_DIR/.config" "$CONFIG_FRAG" >/dev/null
make -C "$SRC_DIR" ARCH=x86 olddefconfig >/dev/null

# Sanity-check critical symbols
for sym in \
  CONFIG_X86_32 \
  CONFIG_SERIAL_8250_CONSOLE \
  CONFIG_VIRTIO_PCI \
  CONFIG_VIRTIO_PCI_LEGACY \
  CONFIG_VIRTIO_NET \
  CONFIG_RD_LZ4 \
  CONFIG_INET \
  CONFIG_DEVTMPFS \
  CONFIG_POSIX_TIMERS \
  CONFIG_COMPAT_32BIT_TIME \
  CONFIG_HIGH_RES_TIMERS \
  CONFIG_EPOLL \
  CONFIG_TIMERFD \
  CONFIG_SIGNALFD \
  CONFIG_EVENTFD \
  CONFIG_FUTEX \
  CONFIG_INOTIFY_USER \
  CONFIG_UNIX98_PTYS \
  CONFIG_ATA_PIIX \
  CONFIG_BLK_DEV_SD \
  CONFIG_BLK_DEV_LOOP \
  CONFIG_IKCONFIG_PROC; do
  if ! grep -q "^${sym}=y$" "$SRC_DIR/.config"; then
    echo "ERROR: Expected ${sym}=y in .config!" >&2
    grep "$sym" "$SRC_DIR/.config" || true
    exit 1
  fi
done

echo "==> Compiling Linux ${KVER} bzImage with $(nproc) jobs..."
make -C "$SRC_DIR" -j"$(nproc)" ARCH=x86 bzImage

cp -f "$SRC_DIR/arch/x86/boot/bzImage" "$OUT_DIR/vmlinuz-stable"
echo "==> Done! Built minimal v86 kernel:"
ls -lh "$OUT_DIR/vmlinuz-stable"
file "$OUT_DIR/vmlinuz-stable"
