# Flipper One Debug Probe — 逆向规格（仅公开资料）

来源全部是公开资料，官方文档明确写明这块板「hardware design, manufacturing files, and
firmware source code are fully open」。本文件不包含任何官方设计文件，只记录从公开文档与
固件源码里读出的事实。

## 来源

| 编号 | 来源 | 用途 |
| --- | --- | --- |
| S1 | https://docs.flipper.net/one/hardware/debug-probe | 功能、按键、LED、连接器 |
| S2 | `docs/files/pics/debug-probe-connectors.png`（flipperone-docs 仓库） | debug 口与 5-pin 排针引脚定义 |
| S3 | `docs/files/pics/debug-probe-buttons-and-leds.png`（同上） | 板面器件位置 |
| S4 | `targets/f150/furi_hal/furi_hal_resources_pins.c`（flipperone-debug-probe，GPLv3） | RP2350 引脚分配 |
| S5 | `targets/f150/furi_hal/furi_hal_resources.c`（同上） | 引脚方向与初始电平 |

## 1. RP2350 引脚分配（来自 S4 / S5）

| GPIO | 固件符号 | 方向 | 用途 |
| --- | --- | --- | --- |
| 0 | `gpio_uart0_tx` | 输出 | 接目标 MCU 的 UART RX |
| 1 | `gpio_uart0_rx` | 输入 | 接目标 MCU 的 UART TX |
| 2 | `gpio_mcu_swclk` | 输出 | SWD 时钟（PIO） |
| 3 | `gpio_mcu_swdio` | 双向 | SWD 数据（PIO） |
| 4 | `gpio_uart1_tx` | 输出 | 接目标 CPU 的 UART0 RX |
| 5 | `gpio_uart1_rx` | 输入 | 接目标 CPU 的 UART0 TX |
| 7 | `gpio_cpu_reset` | 开漏输出，上电释放为高 | 复位目标 CPU |
| 8 | `gpio_mcu_reset` | 开漏输出，上电释放为高 | 复位目标 MCU |
| 10 | `gpio_cpu_d3` | 输入 | 目标 CPU GPIO0_D3 电平 |
| 11 | `gpio_cpu_d2` | 输入 | 目标 CPU GPIO0_D2 电平 |
| 12 | `gpio_mcu_m40` | 输入 | 目标 MCU GPIO 40 电平 |
| 13 | `gpio_mcu_debug_rx` | 输入 | 目标 MCU GPIO 41 / 日志捕获（PIO） |
| 18 | `gpio_debug_tx` | 输出 | 调试发送 |
| 20 | `gpio_led` | 推挽输出 | Probe IO20 状态灯 |

`furi_hal_resources.c` 里 `gpio_mcu_m41`（原定 GPIO13）被注释掉，GPIO13 改作 `gpio_mcu_debug_rx`。

## 2. debug 口引脚定义（来自 S2，2×7 共 14 脚）

| 引脚 | 网络 | 接到探针侧 |
| --- | --- | --- |
| 1 | 3.3V MCU PWR（电源，图中标红） | 目标板 3.3V |
| 2 | MCU RESET | RP2350 GPIO8（开漏） |
| 3 | MCU SWD CLK | RP2350 GPIO2 |
| 4 | MCU SWD IO | RP2350 GPIO3 |
| 5 | MCU UART TX | RP2350 GPIO1（uart0_rx） |
| 6 | MCU UART RX | RP2350 GPIO0（uart0_tx） |
| 7 | MCU GPIO 41 | RP2350 GPIO13 |
| 8 | MCU GPIO 40 | RP2350 GPIO12 |
| 9 | CPU RESET | RP2350 GPIO7（开漏） |
| 10 | CPU UART0 TX | RP2350 GPIO5（uart1_rx） |
| 11 | CPU UART0 RX | RP2350 GPIO4（uart1_tx） |
| 12 | CPU GPIO0_D2 | RP2350 GPIO11 |
| 13 | CPU GPIO0_D3 | RP2350 GPIO10 |
| 14 | GND | GND |

## 3. 5-pin 排针（来自 S2）

| 引脚 | 网络 | 与 debug 口的关系 |
| --- | --- | --- |
| 1 | MCU GPIO 41 | 同 debug 口 7 脚 |
| 2 | MCU GPIO 40 | 同 debug 口 8 脚 |
| 3 | CPU GPIO0_D2 | 同 debug 口 12 脚 |
| 4 | CPU GPIO0_D3 | 同 debug 口 13 脚 |
| 5 | GND | 同 debug 口 14 脚 |

## 4. 板面器件（来自 S3）

板子俯视，USB-C 在右侧，debug 口与 5-pin 排针在左侧竖放，四角各一颗十字螺丝。

- 上排 LED（左→右）：MCU IO41、MCU IO40、MCU TX、MCU RX、（按键）、PROBE IO20
- 下排 LED（左→右）：CPU 0D2、CPU 0D3、CPU TX、CPU RX、（空位）、MCU PWR
- 按键 1：**MCU RESET & PROBE BOOT**——拉低 MCU RESET，同时让探针进入 RP2350 BOOTSEL
- 按键 2：**CPU RESET**——拉低 CPU RESET（板子右侧中部）
- 丝印：`Flipper One Debug Probe V1`（竖排）、Flipper 标志

LED 共 10 颗。文档正文写的是「8 个 LED」，但逐项列举出来是 10 个，以板面图为准。

## 5. LED 驱动关系（由 S2 + S4 推出）

除 PROBE IO20 由固件直接驱动（GPIO20 推挽）外，其余 LED 都没有对应的固件引脚，
说明它们是**硬件直接挂在信号线上**的指示灯：

| LED | 所在网络 |
| --- | --- |
| MCU IO41 | debug 7 脚 |
| MCU IO40 | debug 8 脚 |
| MCU TX | debug 5 脚 |
| MCU RX | debug 6 脚 |
| CPU 0D2 | debug 12 脚 |
| CPU 0D3 | debug 13 脚 |
| CPU TX | debug 10 脚 |
| CPU RX | debug 11 脚 |
| MCU PWR | debug 1 脚（3.3V） |
| PROBE IO20 | RP2350 GPIO20 |

## 6. 实物照片补充（来自固件仓库 README 的实物图）

照片里板子已经装在壳里，方向与文档图相差 90°（照片中 debug 口在上边、USB-C 在下边）。

- **有外壳**：黑色顶板 + 金色/米色边框，四角四颗金色螺丝固定。顶板上开了圆形 LED 窗，
  丝印文字直接印在顶板上（MCU IO41、CPU 0D2、Flipper One Debug Probe V1 等）。
- **debug 口**是 2×7 带防呆口的黑色排母，针脚可见 2 列 × 7 行。
- **5-pin 不是普通排针**：照片里是一条带金色触点的插槽，旁边的丝印竖排写着
  MCU IO41 / MCU IO40 / CPU 0D2 / CPU 0D3 / GND。
- **CPU RESET** 是顶面的金属穹顶按键；**MCU RESET & PROBE BOOT** 用箭头标在板边，
  判断是侧向按键（照片里顶面看不到它的按键帽）。
- LED 窗口是圆形，未点亮时呈白色/米色。

## 7. 尚未确认（不要在设计里假设）

- RP2350 的具体封装（RP2350A QFN-60 还是模块）与是否外接 12 MHz 晶振
- debug 口连接器的间距与型号（图中是 2×7 带防呆口，间距待实测照片确认）
- 5-pin 排针的间距与型号
- LED 的颜色、限流电阻取值、接法（高有效还是低有效）
- 3.3V MCU PWR 的方向：是目标板给探针供电，还是探针只做电平检测
- 按键的具体接法（是否直接对地短接）
- 板框尺寸与安装孔位置
- 探针自身的供电（USB-C 5V → 3.3V LDO？型号未知）
