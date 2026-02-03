#include <stdint.h>

#define GPIO_BASE 0x03020000   // 假设GPIO数据寄存器的基地址
#define GPIO_DIR  0x03020004   // 假设GPIO方向寄存器的基地址

// 延时函数，简单的循环延时
void delay() {
    for (volatile int i = 0; i < 1000000; i++);
}

int main() {
    // 设置GPIO13和GPIO25为输出模式
    volatile uint32_t *gpio_dir = (volatile uint32_t *)GPIO_DIR;
    volatile uint32_t *gpio_data = (volatile uint32_t *)GPIO_BASE;
    
    *gpio_dir |= (1 << 13);  // 设置GPIO13为输出
    *gpio_dir |= (1 << 25);  // 设置GPIO25为输出

    // LED闪烁的主循环
    while (1) {
        // GPIO13亮，GPIO25灭
        *gpio_data = (1 << 13);  // 设置GPIO13为高电平
        *gpio_data &= ~(1 << 25); // 设置GPIO25为低电平
        delay();  // 延时
        
        // GPIO13灭，GPIO25亮
        *gpio_data &= ~(1 << 13); // 设置GPIO13为低电平
        *gpio_data = (1 << 25);  // 设置GPIO25为高电平
        delay();  // 延时
    }

    return 0;
}

