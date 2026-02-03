#!/bin/bash
echo "编译RISC-V LED闪烁程序..."

# 检查工具链
if ! command -v riscv64-unknown-elf-gcc &> /dev/null; then
    echo "❌ 未找到RISC-V工具链，请确保已安装:"
    echo "当前已安装的RISC-V工具:"
    dpkg -l | grep -i riscv
    exit 1
fi

# 创建目录
mkdir -p build qemu/firmware

# 检查源文件
SOURCE_FILE="examples/led_blink.c"
if [ ! -f "$SOURCE_FILE" ]; then
    echo "❌ 未找到 $SOURCE_FILE"
    exit 1
fi

echo "✅ 使用源文件: $SOURCE_FILE"

# 简化编译 - 直接编译为裸机程序
echo "编译程序..."
riscv64-unknown-elf-gcc \
    -march=rv64imac \
    -mabi=lp64 \
    -nostartfiles \
    -nostdlib \
    -ffreestanding \
    -Ttext=0x80200000 \
    -o build/led_blink.elf \
    "$SOURCE_FILE"

# 检查编译是否成功
if [ $? -ne 0 ]; then
    echo "❌ 编译失败"
    echo "尝试使用更简单的指令集..."
    # 尝试使用基础指令集
    riscv64-unknown-elf-gcc \
        -march=rv64i \
        -mabi=lp64 \
        -nostartfiles \
        -nostdlib \
        -ffreestanding \
        -Ttext=0x80000000 \
        -o build/led_blink.elf \
        "$SOURCE_FILE"
    
    if [ $? -ne 0 ]; then
        echo "❌ 仍然编译失败，请检查代码"
        exit 1
    fi
fi

echo "生成二进制文件..."
riscv64-unknown-elf-objcopy -O binary build/led_blink.elf build/led_blink.bin
qemu-system-riscv64 -d cpu,mmu,exec,interrupts -machine virt -nographic -kernel build/led_blink.bin
# 复制到固件目录
cp build/led_blink.bin qemu/firmware/riscv_kernel.bin

echo "✅ RISC-V LED闪烁程序编译完成"
echo "文件: qemu/firmware/riscv_kernel.bin"
echo "大小: $(stat -c%s qemu/firmware/riscv_kernel.bin) 字节"
