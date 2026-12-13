# Flipper One 主板（14 层）— 公开资料逆向还原

> 结论先说：官方**没有公开**主板的设计文件（Altium 空间只列 SDIO-JTAG_ADAPTER 与 Debug Probe）。
> 本文件是从**公开文档、公开子电路嵌入、固件仓库、官方视频**里逆向出来的主板架构，
> 每条都标注证据来源；没有证据的地方明确写「未公开」，不编造。

## 一、证据来源

| 来源 | 内容 |
| --- | --- |
| `flipperone-docs` `docs/hardware/` 16 页 | 电源、M.2、GPIO 口、Wi-Fi/BT、eSIM、RK3576 启动与显示、功率计 |
| 文档内嵌 Altium 个人查看器（公开） | GPIO 口原理图 `source=B379A8A7-9847-4DC4-887F-D328E3CC3FC8`；M.2 口 `source=B61B98C6-CB3B-41BC-955F-FA98C558A671`；SIM/eSIM `source=27A3D823-6BD6-4B85-B602-1E9F06977056` |
| `flipperone-mcu-firmware` | 「Low power co-processor based on RP2350」 |
| `flipperone-mechanics` B.1 | 外壳实测 154.9 × 67.1 × 38 mm，M.2/backplate/天线导轨 |
| Altium 制造门户（Debug Probe 页可见） | 官方命名规范（`PCB_Name`、`Project_Title ONE`、Release_Date） |
| 官方 Facebook 视频《A closer look at Flipper One's hardware design》 | 14 层、主控带散热器、Wi-Fi 模块、USB-C、以太网口、microSD 槽 |

## 二、已知系统架构（有证据）

```
                 ┌───────────── RK3576 SoC（14 层主板）─────────────┐
 USB-C1(PD 60W)→ │ PMIC/充电 → 2-cell Li-ion → 各路 BUCK/LDO       │
 USB-C2(15W)  ←  │   ├ VCC_3V3 / 5V0 / DVDD_1V1 / GND_COVER …     │
 USB-A(15W)   ←  │                                                   │
 GPIO 38P(25W)←→ │ USB2.0 ─ SL6341 USB Hub ─┬ MT7921AUN(WiFi6E/BT5.2)
 M.2 Key B(13W)←→│  PCIe2.1×1/USB3.1/SATA3  ├ 4G/5G 模组（Key B）
 microSD       ↔ │  UART/I²C/SAI/SIM        └ RP2350 MCU（低功耗协处理）
 nanoSIM/eSIM  ↔ │ eSIM: ST4SIM（I²C 控制 + 模拟开关切 SIM/eSIM） │
 功率计屏      ←─│ 5 × INA4230（工程样机 20 通道功率监测）          │
                 └─────────────────────────────────────────────────┘
```

### 2.1 主控与存储
- **RK3576**（Rockchip）：VOP 单实例、HDMI0/eDP0/MIPI DSI0/DP0/DP1/DP2 可选；启动介质顺序由
  `SARADC_VIN0_BOOT` 分压决定（eMMC → SD → MaskROM 或 UFS 优先），MaskROM 走 USB 下载。*（证据：RK3576-Boot-ROM/Boot-flow/Video-output 三页）*
- 存储具体型号（eMMC/UFS 容量、DDR 类型）**未公开**。

### 2.2 无线
- 内置模块 **WXT2AM2101**，焊接在主板上、M.2 模块下方、铝散热片覆盖；
- Wi-Fi 6E 2×2 MIMO（2.4/5/6 GHz），BT 5.2，**USB 3.0 接口**；
- 芯片组 **MT7921AUN**；USB Hub **SL6341** 支持 USB2/USB3 独立通路 —— 官方用「USB3 只给 WiFi，
  USB2 分给 GPIO 口」的办法省出内部 USB 口；
- 天线：Wi-Fi 为 MIMO 双天线置壳体下部，BT 天线在挂绳孔与 USB-A 之间，I-PEX 同轴线。*（证据：WiFi-Bluetooth.md）*

### 2.3 扩展口
- **M.2 Key B**（75 脚）：PCIe 2.1 ×1、USB 2.0/3.1、SATA3、UART、I²C、Serial Audio、SIM+eSIM。
  官方在文档里嵌了口的原理图（公开 source GUID 见上表）。*（证据：M2-port.md）*
- **GPIO 扩展口 38 脚**（3.3V eFUSE 2A、5V、USB2.0、MCU GPIO40/41、CPU GPIO4_B/A 组共 14 根）：
  3V3、GND、MCU GPIO 40/41、CPU GPIO4_B4/B5/B2/B3/B0/B1、CPU GPIO4_A6/A7/A4/A5/A2/A3、
  5V、GND、D+、D-。*（证据：GPIO-port.md 引脚表）*
- **eSIM**：ST4SIM 系列，I²C 访问，模块化 SIM/eSIM 切换用模拟开关，SIM-DETECT 单独走线。*（证据：esim.md）*

### 2.4 电源
- 2 串锂电；USB-C1 输入 PD 60 W、输出 36 W；USB-C2 15 W；USB-A 15 W；GPIO 口 25 W；M.2 口 13 W。
- 样机功率监测：**5 颗 INA4230**，20 通道电压/电流；前右侧功率计屏实时显示输入功率与充电状态。
- 主板电源网络命名（来自 Debug Probe 制造门户可见的网表命名习惯）：`DVDD_1V1`、`GND`、
  `GND_COVER`、`VBUS_5V0`、`VCC_3V…`。*（证据：Power-subsystem.md、Power-meter.md、制造门户参数区）*
- PMIC / 充电 IC 的具体型号**未公开**。

### 2.5 MCU 侧
- 板载 **RP2350** 作为低功耗协处理器（固件仓库自述），Debug Probe 通过 14 脚排针 SWD 调试它，
  并可复位 MCU、拉 QSPI_SS 进 BOOTSEL。*（证据：flipperone-mcu-firmware、Debug-probe.md）*

## 三、未公开、无法从公开资料还原的部分

1. 14 层板的具体叠层与阻抗设计（层数来自官方视频，叠层数据未公开）。
2. RK3576 外围：PMIC、DDR、eMMC/UFS 型号与走线。
3. 全板网表与 BOM（97 器件的 Debug Probe 可下载；主板没有）。
4. 触摸板/显示模组的具体型号、接口时序。
5. 以太网 PHY/接口的存在与否（视频提到以太网口，文档没有对应页面）。

## 四、逆向复刻路线（可执行）

1. **骨架**：以 Rockchip RK3576 官方参考设计为底（PMIC + LPDDR4X + eMMC/UFS + USB-C PD），
   按上述公开接口做裁剪。
2. **电源**：按公开功率预算（60 W 入 / 36 W+15 W+15 W+25 W+13 W 出）选 PD 控制器与充电 IC，
   预留 5 颗 INA4230 的 I²C 监测位。
3. **扩展**：M.2 Key B（75P）+ 38P GPIO 口，接口定义照文档引脚表；eSIM 用 ST4SIM + 模拟开关。
4. **无线**：WXT2AM2101 模块（MT7921AUN + SL6341 方案），USB3 给 Wi-Fi、USB2 给 GPIO 口。
5. **协处理器**：RP2350 + 14 脚调试口（可直接复用官方公开的 Debug Probe 设计）。
6. **外壳**：官方 B.1 STEP 已入库（`enclosure/`），可直接做机械核对。

## 五、与「完全一致」的差距（如实声明）

- 公开资料足以还原**架构与接口**，不足以还原**逐器件、逐走线**的 14 层原板。
- 任何声称「1:1 复刻主板」的说法在公开资料下都不成立；本仓库只做**有据可查的逆向还原**，
  并与官方公开的 Debug Probe 设计形成完整的「主控 + 调试探针」示例工程。

## 六、官方公开的端口子电路（可直接作为复刻蓝本）

文档内嵌的 Altium 个人查看器（无需登录）公开了 12/32 页原理图中的 3 页，截图已入库：

| 页 | 项目 | 截图 |
| --- | --- | --- |
| Sheet 4/12（2026-05-01） | GPIO 扩展口 | `official-sch-gpio.png` |
| Sheet 18/32（2026-05-01） | M.2 Key B 口 | `official-sch-m2.png` |
| Sheet 23/32（2026-11-18） | SIM / eSIM | `official-sch-sim.png` |

### GPIO 口（Sheet 4）
- 连接器 **X10**（GPIO_13BP），14 根 GPIO（GPIO4_A1..A4、B0..B4、GPIO_13B_D3B/ADC1）+ 3V3/5V/GND/D+/D-
- 3.3 V 电源：**TPS62913DRGR**（U18，4.5–17 V 输入）→ `GPIO_3V3_FILT`，4.7 µH + 22 µF
- 3.0 V 电源：**TPS62A43DRLR**（U26）由 `VCCB4V8_SYS` 降压 → `GPIO_3V0_FILT`，1.5 µH + 22 µF×2
- ESD：4 颗 **ECLAMP2424P**（U101–U104）保护全部 GPIO 与 USB 线；USB 串 22 Ω（R1466/R1468）

### M.2 Key B（Sheet 18）
- 连接器 **X4（X4D7010B2012，Key B）**；PCIe TX/RX 用 220 nF 交流耦合（C311–C314），0 Ω DNP（R124–R127）
- 3.3 V：**TPS62A02DRLR**（U8，VFB 0.6 V）由 `VCCB4V8_SYS` 降压 → `VCC3V3_M2`，1.5 µH
- 控制信号 **74AHC1G125** 缓冲（U20）；SIM 走线 `M2_SIM_*`
- 页内附 PCIe M.2 Key B 引脚定义与国家/地区配置表

### SIM / eSIM（Sheet 23）
- SIM 切换：**FSA2567MPX**（U5）；电平转换：**NX3L4684T**（U41/U42）
- eSIM：**ST4SIM**（U166/U16A），I²C 电平 1.8 V（`VCCQ_1V8_S0`），地址由 R279/R287 0 Ω 选择
- SIM 卡座 **X5（SIM-115-AKP7）**；SIM_DETECT 经 **74LVC1G3157DCKR**（U19）
- ESD：VTVS 系列（VTVS21/22/23/24/27…）+ 10 kΩ 上拉（R141–R144）

### 工程信息
- 原理图项目：**Flipper FZCO / Dual Silicon Oasis / Dubai, Building A1**
- 图纸 A3，共 32 页；这 3 页为公开页，其余 29 页（SoC/电源/无线/显示等）未公开。

### GPIO 口页逐件抄录（截图 `official-sch-gpio.png`，放大可读）

- **X10**：38 脚 GPIO 扩展座（官方件 GPIO_13BP，14405…）。左侧信号（自上而下）：
  `GPIO_13B_D3B`×2（经 R1466/R1609 与 TVS 到 `USB2_D±`）、`GND`、`VCC4V0_GPIO`、
  `GPIO4_A1…A5`、`GPIO4_B0…B4`、`GPIO_13B_ADC1`（经 R 到 `CPU_GPIO13_ADC1`）、`GND`、`VCC13V2_GPIO`
- **GPIO 串阻**：GPIO4_A1…A5、B0…B4 各串 10 Ω（R147 等），网络在座侧与芯片侧分别命名
  （座侧 `GPIO4_Ax`，芯片侧 `GPIO4_Ax_D`）
- **U18**：TPS62913DRGR，`VCC4V8_GPIO` 输入，`GPIO_3V3_EN` 使能，输出 **GPIO_3V3_FILT**；
  FB 由 R391 1k/50k 与 R385 22k、R338 100Ω 构成；R382/R383(100k)/R384(3.0Ω) 设限流/滤波
- **U26**：TPS62A43DRLR，`VCCB4V8_SYS` 输入，`GPIO_3V0_EN` 使能，1.5 µH 输出 **GPIO_3V0_FILT**；
  输出电容 C324 1.5nF/63V + C333/C332/C334/C335 10 µF/6.3V；反馈 R412 22k / R411 10k
- **ESD**：U101–U104 四颗 ECLAMP2424P，按键式把 GPIO4 各组与 USB D± 钳位到 GND
- **USB TVS**：X10 下侧两只 6 脚阵列（VTVS），保护 `USB2_D+`/`USB2_D-`

> 落地替代（库里没有原型号时）：TPS62913DRGR→TPS62913RPUR；TPS62A43DRLR→TPS62A01DRLR 配分压；
> ECLAMP2424P→ECLAMP2410P 或 TPD4E05U06；X10→CON_2X19PIN_2D54。
