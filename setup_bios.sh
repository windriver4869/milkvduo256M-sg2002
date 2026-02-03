#!/bin/bash
# setup_bios.sh

echo "设置 OpenSBI 固件..."

# 检查是否已安装 OpenSBI
if [ -f "/usr/lib/riscv64-linux-gnu/opensbi/generic/fw_jump.elf" ]; then
    echo "✅ 使用系统安装的 OpenSBI"
    cp "/usr/lib/riscv64-linux-gnu/opensbi/generic/fw_jump.elf" "qemu/firmware/opensbi.bin"
elif [ ! -f "qemu/firmware/opensbi.bin" ]; then
    echo "📥 下载 OpenSBI 固件..."
    wget -O opensbi.tar.xz https://github.com/riscv-software-src/opensbi/releases/download/v1.3/opensbi-1.3-rv-bin.tar.xz
    tar -xf opensbi.tar.xz
    find opensbi-* -name "fw_jump.bin" -exec cp {} qemu/firmware/opensbi.bin \;
    rm -rf opensbi-* opensbi.tar.xz
fi

if [ -f "qemu/firmware/opensbi.bin" ]; then
    echo "✅ OpenSBI 固件已就绪: qemu/firmware/opensbi.bin"
else
    echo "❌ 无法获取 OpenSBI 固件"
    exit 1
fi
