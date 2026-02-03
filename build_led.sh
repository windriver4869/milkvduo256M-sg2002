#!/bin/bash

echo "=== 构建MilkV Duo LED示例 (RISC-V) ==="

# 创建必要的目录
mkdir -p build
mkdir -p qemu/firmware

echo "编译LED闪烁程序..."
# 使用更简单的编译参数
riscv64-unknown-elf-gcc \
    -march=rv64imac \
    -mabi=lp64 \
    -nostartfiles \
    -nostdlib \
    -ffreestanding \
    -Ttext=0x80000000 \
    -Os \
    -fno-builtin \
    -o build/led_blink.elf \
    examples/led_blink.c

# 检查编译是否成功
if [ $? -ne 0 ]; then
    echo "❌ 编译失败，尝试更简单的配置..."
    
    # 尝试使用基础指令集
    riscv64-unknown-elf-gcc \
        -march=rv64i \
        -mabi=lp64 \
        -nostartfiles \
        -nostdlib \
        -ffreestanding \
        -Ttext=0x80000000 \
        -Os \
        -fno-builtin \
        -o build/led_blink.elf \
        examples/led_blink.c
fi

if [ $? -eq 0 ]; then
    echo "生成二进制文件..."
    riscv64-unknown-elf-objcopy -O binary build/led_blink.elf build/led_blink.bin

    echo "复制到QEMU固件目录..."
    cp build/led_blink.bin qemu/firmware/riscv_kernel.bin

    # 验证
    if [ -f "qemu/firmware/riscv_kernel.bin" ]; then
        echo "✅ 构建成功!"
        echo "📁 固件: qemu/firmware/riscv_kernel.bin"
        echo "📊 大小: $(stat -c%s qemu/firmware/riscv_kernel.bin) 字节"
        
        # 显示文件信息
        echo ""
        echo "文件内容预览:"
        hexdump -C qemu/firmware/riscv_kernel.bin | head -10
    else
        echo "❌ 构建失败!"
        exit 1
    fi
else
    echo "❌ 编译仍然失败"
    exit 1
fi

echo ""
echo "🎉 现在可以运行测试脚本"
