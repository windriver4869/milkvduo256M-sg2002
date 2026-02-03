#!/bin/bash
echo "=== MilkV Duo 256M 开发板模拟器 (RISC-V) ==="
KERNEL_FILE="qemu/firmware/riscv_kernel.bin"
SOURCE_FILE="examples/led_blink.c"

# 如果源文件比内核文件新，或者内核文件不存在，则重新编译
if [ "$SOURCE_FILE" -nt "$KERNEL_FILE" ] || [ ! -f "$KERNEL_FILE" ]; then
    echo "🔨 检测到代码更新，重新编译RISC-V内核..."
    ./c.sh
    ./b.sh
    if [ $? -ne 0 ]; then
        echo "❌ 编译失败，无法启动"
        exit 1
    fi
fi

# 设置库路径
export LD_LIBRARY_PATH=/lib/x86_64-linux-gnu:/usr/lib/x86_64-linux-gnu

# 检查QEMU RISC-V支持
if ! command -v qemu-system-riscv64 &> /dev/null; then
    echo "❌ 未找到 qemu-system-riscv64，请安装RISC-V支持"
    echo "运行: sudo apt install qemu-system-riscv64"
    exit 1
fi

# 创建必要的目录和文件
mkdir -p qemu/firmware qemu/shared

# 检查RISC-V测试内核
KERNEL_FILE="qemu/firmware/riscv_kernel.bin"
if [ ! -f "$KERNEL_FILE" ]; then
    echo "❌ 未找到RISC-V测试内核，请先创建"
    echo "运行编译脚本创建测试内核"
    exit 1
fi

echo "🔧 硬件配置: RISC-V 64-bit, 256MB RAM"
echo "💾 内核文件: $KERNEL_FILE ($(stat -c%s "$KERNEL_FILE") 字节)"

# 清理旧的管道和进程
echo "清理环境..."
pkill -f "qemu-system-riscv64" 2>/dev/null || true
rm -f /tmp/qemu.in /tmp/qemu.out 2>/dev/null || true
rm -f qemu/qemu.pid 2>/dev/null || true

# 创建正确的串口管道
echo "创建串口管道..."
mkfifo /tmp/qemu.in 2>/dev/null || true  # QEMU 输入
mkfifo /tmp/qemu.out 2>/dev/null || true # QEMU 输出

echo "启动QEMU模拟器 (RISC-V)..."

# 启动QEMU RISC-V - 使用virt机器类型
qemu-system-riscv64 \
    -machine virt \
    -cpu rv64 \
    -smp 2 \
    -m 256M \
    -nographic \
    -kernel "$KERNEL_FILE" \
    -bios qemu/firmware/opensbi.bin \
    -serial pipe:/tmp/qemu \
    -monitor none \
    -net none \
    > qemu/qemu.log 2>&1 &

QEMU_PID=$!
sleep 3

if ps -p $QEMU_PID > /dev/null 2>&1; then
    echo $QEMU_PID > qemu/qemu.pid
    echo "✅ QEMU RISC-V模拟器已启动 (PID: $QEMU_PID)"
    echo "🏗️  架构: RISC-V 64-bit"
    echo "💪 核心: 双核"
    echo "🔌 串口输入: /tmp/qemu.in"
    echo "🔌 串口输出: /tmp/qemu.out"
else
    echo "❌ QEMU启动失败"
    echo "检查日志:"
    cat qemu/qemu.log
    rm -f qemu/qemu.pid
    exit 1
fi

# 启动Web服务
echo "启动Web服务器..."
cd backend
python3 app.py
