# Flipper One Debug Probe — 网表（重建用）

引脚按**名称**写，不写编号：嘉立创库里 RP2350 符号的引脚名可能与数据手册略有出入，
建板脚本按符号实际引脚名解析，避免编号错位。

## 0. 与官方板的关系

引脚定义、连接器定义、LED 挂接网络来自公开文档与固件（见 `SPEC.md`）。
MCU 外围电路（电源、片内稳压、晶振、Flash、USB 终端、BOOT 引导）按树莓派官方
《Hardware design with RP2350》的取值，这部分是被官方点名要求照做的电路。

## 1. 器件清单

| 位号 | 器件 | 关键参数 | 说明 |
| --- | --- | --- | --- |
| U1 | RP2350A | QFN-60，7×7 mm，30 GPIO，无内置 Flash | 主控 |
| U2 | LDO 3.3 V | 输入 5 V，输出 3.3 V，≥600 mA | USB VBUS 降压 |
| U3 | W25Q128JVS | 128 Mbit QSPI Flash | 固件存储，RP2350A 无内置 Flash |
| Y1 | ABM8-272-T3 | 12 MHz，±30 ppm，ESR ≤50 Ω，CL 10 pF | 官方指定型号 |
| L1 | AOTA-B201610S3R3-101-T | 3.3 µH，0806（2016 metric） | 片内开关稳压电感，**方向敏感** |
| J1 | USB-C 16P | 5 V / D+ / D- / CC1 / CC2 | 与上位机连接 |
| J2 | 2×7 1.27 mm 排母 | 14 脚，带防呆口 | debug 口，连 Flipper One |
| J3 | 5 脚连接器 | 间距待确认 | 逻辑分析仪 / 示波器引出 |
| SW1 | 轻触按键 | 单刀 | CPU RESET |
| SW2 | 轻触按键 | **双刀**（假设，见 §3） | MCU RESET & PROBE BOOT |
| D1–D10 | LED 0603 | 颜色待定 | 10 颗状态灯 |
| R13–R22 | 1 kΩ 0603 | — | LED 限流 |
| R7, R8 | 27 Ω 0603 | — | USB_DP / USB_DM 串联终端 |
| R11, R12 | 5.1 kΩ 0603 | — | CC1 / CC2 下拉 |
| R2 | 1 kΩ 0603 | — | 晶振串联阻尼 |
| R3 | 33 Ω 0402 | — | VREG_AVDD 滤波 |
| R6 | 1 kΩ 0603 | — | QSPI_SS → BOOT 按键 |
| R1 | 10 kΩ 0603 | DNF | QSPI_SS 上拉（换 Flash 时可能需要） |
| C1, C5 | 10 µF | LDO 输入 / 输出 | — |
| C3, C4 | 15 pF | 晶振负载电容 | 串联等效 7.5 pF + 走线寄生 ≈ 10 pF |
| C6, C7, C9 | 4.7 µF 0402 | 片内稳压输入 / 输出 / 反馈 | — |
| C8, C10, C11, C12 | 100 nF 0603 | RP2350 电源引脚去耦 | 官方设计里 53/54 脚共用 C12 |

合计 49 个位号。

## 2. 网络表

### 电源与地

| 网络 | 连接的引脚 |
| --- | --- |
| VBUS | J1.VBUS、U2.IN、C1.1 |
| 3V3 | U2.OUT、C5.1、U1.VDD、U1.VDDIO、U1.VREG_VIN、U3.VCC、C8/C10/C11/C12 各一端、R3.1、R1.1（若装） |
| VREG_AVDD | U1.VREG_AVDD、R3.2、C9.1 |
| VREG_LX | U1.VREG_LX、L1.1 |
| VREG_FB | U1.VREG_FB、L1.2、C7.1 |
| GND | J1.GND、U2.GND、U1.GND、U1.VREG_PGND、U3.GND、Y1 外壳地（若有）、C1/C3/C4/C5/C6/C7/C9/C8/C10/C11/C12 另一端、R11.2、R12.2、R13–R22 各一端、D1–D10 阴极、SW1.2、SW2 公共端、J2.14、J3.5 |

### USB

| 网络 | 连接的引脚 |
| --- | --- |
| USB_DP | J1.D+、R7.1 |
| USB_DP_CHIP | R7.2、U1.USB_DP |
| USB_DM | J1.D−、R8.1 |
| USB_DM_CHIP | R8.2、U1.USB_DM |
| CC1 | J1.CC1、R11.1 |
| CC2 | J1.CC2、R12.1 |

### 晶振与 Flash

| 网络 | 连接的引脚 |
| --- | --- |
| XIN | U1.XIN、R2.1、C3.1 |
| XOUT | U1.XOUT、Y1.1、C4.1 |
| XTAL | R2.2、Y1.2 |
| QSPI_SS | U1.QSPI_SS、U3.CS、R6.1、R1.2（若装） |
| QSPI_SCK | U1.QSPI_SCK、U3.SCK |
| QSPI_SD0 | U1.QSPI_SD0、U3.IO0 |
| QSPI_SD1 | U1.QSPI_SD1、U3.IO1 |
| QSPI_SD2 | U1.QSPI_SD2、U3.IO2 |
| QSPI_SD3 | U1.QSPI_SD3、U3.IO3 |

### debug 口（J2）与 5-pin（J3）

| 网络 | J2 | J3 | 探针侧 |
| --- | --- | --- | --- |
| 3V3_MCU_PWR | 1 | — | R21.1（只做指示，**不接探针 3V3**，见 §3） |
| MCU_RESET | 2 | — | U1.GPIO8（开漏）、SW2.A |
| MCU_SWD_CLK | 3 | — | U1.GPIO2 |
| MCU_SWD_IO | 4 | — | U1.GPIO3 |
| MCU_UART_TX | 5 | — | U1.GPIO1、R15.1 |
| MCU_UART_RX | 6 | — | U1.GPIO0、R16.1 |
| MCU_GPIO41 | 7 | 1 | U1.GPIO13、R13.1 |
| MCU_GPIO40 | 8 | 2 | U1.GPIO12、R14.1 |
| CPU_RESET | 9 | — | U1.GPIO7（开漏）、SW1.1 |
| CPU_UART_TX | 10 | — | U1.GPIO5、R19.1 |
| CPU_UART_RX | 11 | — | U1.GPIO4、R20.1 |
| CPU_GPIO0_D2 | 12 | 3 | U1.GPIO11、R17.1 |
| CPU_GPIO0_D3 | 13 | 4 | U1.GPIO10、R18.1 |
| GND | 14 | 5 | — |

### LED 挂接

| LED | 位号 | 阳极网络 | 限流电阻 | 阴极 |
| --- | --- | --- | --- | --- |
| MCU IO41 | D1 | MCU_GPIO41 | R13 | GND |
| MCU IO40 | D2 | MCU_GPIO40 | R14 | GND |
| MCU TX | D3 | MCU_UART_TX | R15 | GND |
| MCU RX | D4 | MCU_UART_RX | R16 | GND |
| CPU 0D2 | D5 | CPU_GPIO0_D2 | R17 | GND |
| CPU 0D3 | D6 | CPU_GPIO0_D3 | R18 | GND |
| CPU TX | D7 | CPU_UART_TX | R19 | GND |
| CPU RX | D8 | CPU_UART_RX | R20 | GND |
| MCU PWR | D9 | 3V3_MCU_PWR | R21 | GND |
| PROBE IO20 | D10 | U1.GPIO20 | R22 | GND |

限流电阻统一 1 kΩ：3.3 V 下约 1.3 mA，够当指示灯，对信号线的负载也轻。
SWD 两根线（MCU_SWD_CLK / MCU_SWD_IO）**没有挂 LED**，与文档一致。

### 按键

| 按键 | 接法 |
| --- | --- |
| SW1（CPU RESET） | SW1.1 → CPU_RESET，SW1.2 → GND |
| SW2（MCU RESET） | SW2.1 → MCU_RESET，SW2.2 → GND |
| SW3（PROBE BOOT） | SW3.1 → BOOT_BTN，SW3.2 → GND |

> 双刀按键拆成两颗侧按键（SW2 + SW3）：库里没有可用双刀轻触开关，
> 两颗并排装在后面板同一开口下，按下时同时复位 MCU 并拉低 QSPI_SS 进 BOOTSEL。

## 3. 假设与风险（必须一起评审）

1. **SW2/SW3 由一颗双刀按键拆成两颗单刀**——官方只说一个按键同时复位目标 MCU 并让探针进 BOOTSEL。
   QSPI_SS 与 MCU_RESET 是两个独立网络，单刀按键做不到同时拉低又互不短接。
   库里无可用双刀开关，落库方案是两颗并排侧按键；原板可能是一颗双刀按键或单键+三极管，**未确认**。
2. **3V3_MCU_PWR 只做指示**——按「目标板的 3.3 V」处理，只经 R21 点亮 D9，不与探针 3V3 相连。
   如果原板是探针向目标供电，这里就少了一条供电路径，**未确认**。
3. **连接器间距**——debug 口按 1.27 mm 2×7 排母、5-pin 按 1.27 mm 预留，
   实物间距需量测确认；间距错了外壳开口会偏。
4. **LED 颜色与限流电阻**——原板取值未公开，1 kΩ 是我们的取值。
5. **板框尺寸与安装孔**——原板尺寸未公开，按 52 × 34 mm、四角 M2.5 孔设计（46 × 30 时自动布线收不了尾），见 `board.json`。
6. **电感方向**——官方明确说 L1 的绕向会影响稳压输出，布局时必须照官方参考布局摆放，
   不能随意旋转。

## 4. 官方明确要求照做的几点

- 晶振用 ABM8-272-T3，负载电容 15 pF × 2，串联 1 kΩ；换晶振必须重做温度范围验证。
- L1 用 AOTA-B201610S3R3-101-T 并保持官方布局方向；C6/C7/C9 4.7 µF、R3 33 Ω。
- USB_DP / USB_DM 串 27 Ω，靠近芯片；差分线目标 90 Ω（1 mm 板厚、0.8 mm 线宽、0.15 mm 间距），
  下方必须是完整地铜。
- QSPI 走线要短且直接；QSPI_SS 到 Flash 的上拉 R1 视器件可省。
