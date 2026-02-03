#!/bin/bash
echo "启动QEMU模拟MilkV Duo开发板 (RISC-V架构)..."

# 检查固件
if [ ! -f "qemu/firmware/riscv_kernel.bin" ]; then
    echo "❌ 错误: 固件文件不存在: qemu/firmware/riscv_kernel.bin"
    echo "请先运行 ./build_led.sh"
    exit 1
fi

# 创建通信管道
rm -f /tmp/qemu.in /tmp/qemu.out
mkfifo /tmp/qemu.in /tmp/qemu.out

echo "✅ 固件文件存在，启动QEMU..."

# 关键修复：设置正确的库路径，排除有问题的路径
export LD_LIBRARY_PATH="/usr/lib/x86_64-linux-gnu:/lib/x86_64-linux-gnu"

# 启动QEMU RISC-V
LD_LIBRARY_PATH="/usr/lib/x86_64-linux-gnu:/lib/x86_64-linux-gnu" qemu-system-riscv64 \
    -machine virt \
    -cpu rv64 \
    -smp 2 \
    -m 256M \
    -nographic \
    -kernel qemu/firmware/riscv_kernel.bin \
    -bios qemu/firmware/opensbi.bin \
    -serial pipe:/tmp/qemu \
    -monitor none \
    -net none \
    &
    
QEMU_PID=$!
echo "QEMU RISC-V已启动，PID: $QEMU_PID"
echo "架构: RISC-V 64-bit"
echo "使用管道: /tmp/qemu.in (输入) / /tmp/qemu.out (输出)"

# 等待QEMU启动
sleep 2

# 检查QEMU是否在运行
if ps -p $QEMU_PID > /dev/null; then
    echo "✅ QEMU运行正常"
else
    echo "❌ QEMU启动失败"
    exit 1
fi
