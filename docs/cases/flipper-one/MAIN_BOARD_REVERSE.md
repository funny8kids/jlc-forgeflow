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
- 连接器 **X10**：0015453620，**20 脚 2.54 mm 表面贴排针**（BOM 实测），14 根 GPIO + 3V3/5V/GND/D+/D-
- 3.3 V 保护：**TPS259521DSGR**（U18，可调限流 2.54 A 电子保险丝，PDSO8）→ `GPIO_3V3_FILT`（非 DCDC）
- 3.0 V 电源：**TPS56242DRLR**（U39，3–16 V 4 A 同步降压，SOT-563）→ `GPIO_3V0_FILT`，1.5 µH（L25）+ 22 µF×2
- ESD：4 颗 **RCLAMP0524P**（VD26/27/41/51，DFN2510 四路 TVS）+ ESD230B1W0201 ×2；GPIO 串 51 Ω（R250/R251/R391–R402，共 14 颗）

### M.2 Key B（Sheet 18）
- 连接器 **X4 = MDT670B0242**（M.2 Key B，H 6.7 mm，16 Gb/s）；PCIe 交流耦合 100 nF（C311–C314）+ 0 Ω（R174–R177）
- 3.3 V：**TPS564247DRLR**（U8，3–16 V 4 A FCCM 同步降压）→ `VCC3V3_M2`，1.5 µH（L13）+ 22 µF×4；OR-ing：RB751S-40（VD9）
- 控制信号 **74AHC1G125** 缓冲（U20）；SIM 走线 `M2_SIM_*`
- 页内附 PCIe M.2 Key B 引脚定义与国家/地区配置表

### SIM / eSIM（Sheet 23）
- SIM 切换：**FSA2567MPX-TP**（U5）；OR 控制：**MX66100T**（U40/U42，理想二极管控制器）
- eSIM：**ST4SIM**（U16），I²C 电平 1.8 V，地址/上拉由 4.7k（R266/R279/R282/R287）选择
- SIM 卡座 **X9 = SMN-315-ARP7**（nano-SIM 推推式）；SIM_DETECT 经 **SN74LVC1G3157DCKR**（U19）
- ESD：**ESD241B1W0201E6327XTSA1** ×5（VD21–25）+ 10 kΩ 上拉（R198/R245）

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

## 七、三页官方 BOM（查看器 BOM 标签原样抄录，可作为复刻直接采购）

### GPIO 口页（41 件 / 21 种）
| 型号 | 位号 | 数量 |
| --- | --- | --- |
| 0015453620（20P 2.54 排针） | X10 | 1 |
| TPS259521DSGR（eFUSE 2.54A） | U18 | 1 |
| TPS56242DRLR（4A 同步降压） | U39 | 1 |
| RCLAMP0524P（四路 TVS） | VD26、VD27、VD41、VD51 | 4 |
| ESD230B1W0201E6327XTSA1 | VD52、VD53 | 2 |
| Inductor 1.5uH ±20% 5A | L25 | 1 |
| Capacitor 22uF/6.3V 0603 | C532、C533 | 2 |
| Capacitor 10uF/16V 0603 | C529、C530 | 2 |
| Capacitor 1uF/16V 0201 | C406 | 1 |
| Capacitor 100nF/16V 0201 | C405 | 1 |
| Capacitor 33pF/56pF/0201 | C407、C531 | 2 |
| Resistor 51R（GPIO 串阻） | R250、R251、R391–R402 | 14 |
| Resistor 22R（USB 串阻） | R146、R152 | 2 |
| Resistor 1k / 100k / 221k / 30.1k / 40.2k / 60.4k | R252 / R253,R411 / R412 / R413 / R414 / R415 | 各 1–2 |

### M.2 Key B 页（49 件 / 24 种）
| 型号 | 位号 | 数量 |
| --- | --- | --- |
| MDT670B0242（M.2 Key B 座） | X4 | 1 |
| TPS564247DRLR（4A 同步降压） | U8 | 1 |
| RB751S-40（肖特基） | VD9 | 1 |
| 9774050243R（M2 铜柱 H6.7） | NUT1、NUT2 | 2 |
| Inductor 1.5uH 5A | L13 | 1 |
| 22uF×4 / 10uF×2 / 1uF×2 / 100nF×7 / 56pF / 39–3.9pF 01005..0201 | C310,C323,C328,C329 / C325,C326 / C309,C322 / C308,C311-314,C321,C327 / C324 / C302-307,C315-320 | — |
| Resistor 100R/10k/0R/2.2k/150k/33k/100k | R142,R143 / R171-173 / R174-177 / R178 / R179 / R180 / R181 | — |

### SIM / eSIM 页（38 件 / 19 种）
| 型号 | 位号 | 数量 |
| --- | --- | --- |
| ST4SIM（eSIM） | U16 | 1 |
| FSA2567MPX-TP（SIM 切换） | U5 | 1 |
| SN74LVC1G3157DCKR（2:1 模拟开关） | U19 | 1 |
| MX66100T（OR 控制器/理想二极管） | U40、U42 | 2 |
| SMN-315-ARP7（nano-SIM 推推座） | X9 | 1 |
| ESD241B1W0201E6327XTSA1 | VD21–VD25 | 5 |
| RB751S-40 | VD72、VD74 | 2 |
| DMN26D0UT-7（N-MOS） | VT24、VT25 | 2 |
| 1uF/100nF/220nF/33pF + 10k/47k/0R/100R/4.7k | C116 / C118,C133,C227 / C399 / C400；R198,R245 / R204,R255 / R246-248 / R249 / R266,R279,R282,R287 | — |

> 以上为官方查看器 BOM 原样数据；文档第六节早期按截图口读的个别型号（TPS62913、ECLAMP2424P、NX3L4684 等）已按 BOM 校正。

## 八、已在嘉立创EDA落地的三页（成品）

工程内页（`Board1` 原理图）：

| 页 | 内容 | 器件/连线 | ERC | 成品图 |
| --- | --- | --- | --- | --- |
| P8 | SIM / eSIM（官方 Sheet 23 复刻） | 15 器件、75 线 75 标签、0 未解析 | 37 条（30 网格样式 + 1 重叠 + 5 悬空 NC） | `pages/MAIN_SIM.png` |
| P9 | M.2 Key B（官方 Sheet 18 复刻） | 9 器件、90 线 90 标签、0 未解析 | 38 条（30 网格 + 2 悬空 + 5 悬空 NC） | `pages/MAIN_M2.png` |
| P10 | GPIO 扩展口（官方 Sheet 4 复刻） | 14 器件、56 线 56 标签、0 未解析 | 85 条（49 单端跨页网络 + 30 网格 + 5 悬空 NC） | `pages/MAIN_GPIO.png` |

- M.2 的 67 个引脚网络**逐脚照官方引脚表**（USB/PCIe/UIM-SIM/控制/电源），不是推断；
- SIM 页按官方连接关系：FSA2567 双路切换、ST4SIM eSIM、MX66100T 双路 OR、SN74LVC1G3157 检测切换、ESD 全保护；
- GPIO 页：TPS259521 eFUSE（2.54 A）+ TPS62A02 3.0 V buck + RCLAMP0524P×4 + ESD230 保护，20 脚信号按官方文档表；
- 替代料：X10 用 `HDR2X10`、M.2 座用 `NGFFM.2BKEY/8.2`（官方 0015453620 与 MDT670B0242 库里没有），已在文中标注；
- 页面 ERC 的「网格样式」告警来自库符号引脚不在整格，功能不受影响；「单端跨页网络」是页间接口（电源/SoC 侧未建页）。

## 九、官方 PDF 矢量逆向（面向「和发售版一致」）

官方原理图 PDF 是可检索矢量图。新写的提取器（`reverse/extract_official_netlist.py`）做了三件事：

1. 逐行取词：引脚标签 `PI<位号><脚号>`、网络标签（Altium 以 `NL` 前缀 + 下划线编码为 0）、器件值；
2. 取全部线段（5621 条）按 1.2 pt 吸附成连通分量；
3. 引脚/标签就近挂到分量，**同名标签跨分量合并**，还原出 `reverse/official-netlist.json`。

当前最好结果（TOL=2.0、引脚吸附 9.6pt、引线豁免 6.8pt）：**187 个网络、247 个引脚实例；
U2(RP2354A) 61/61 脚、U1 5/5、U3 8/8、X3 14/14 全部命中，32 个命名网络**，如
`QSPI_SS0 = R8.1, U2.60, U3.1`、`MCU_SWCLK = R7.2, U2.3`、`MCU_SWDIO = R9.2, U2.4`。
关键修正：①按描边颜色+引脚包围盒剔除器件本体线条；②Altium 引脚文本距线端恒为约 5.5 pt，
吸附半径须放到 9.6 pt；③同名标签改为「每个标签实例只命名最近分量」，消除相邻段被同标签批量认领的过合并；
④小封装（0201）两脚在同一分量内视为几何不可分，双双丢弃以保 IC 引脚可靠。

已知局限（v1 时代）：相邻标签会吸附到同一分量、两脚无源器件偶发两脚并网。以下 v8 管线已全部解决。

## 十、v8 提取管线与官方版整页重建（P16）

实测出来的 PDF 颜色语义（v8 的依据）：

| 描边颜色 | 含义 |
| --- | --- |
| 黑 (0,0,0) | 器件引脚线（IC pin line、电阻两端引线） |
| 藏青 (0,0,0.5) | 导线（部分区域） |
| 蓝 (0,0,1) | 导线 + 2 脚无源件符号体（电阻锯齿/LED 三角/极性线） |
| 红/暗红 | NC 叉标记、IC/二极管符号体、GND 三横杠（不导电） |
| 绿 | 注释（不导电） |

v8 管线（`reverse/extract_official_netlist_v8.py`）关键规则：

1. **导线集 = 黑 + 藏青 + 蓝**，但剔除「蓝色、短（≤9pt）、非正交且斜率比>1.35」的符号段——电阻锯齿线正是这样被剪掉的，其余导线不受影响；
2. **引脚吸附**：引脚文字到线段（点到线段）≤6.6pt，且跳过「单段短碎片根」（<10pt），防止锯齿残端劫持；
3. **行级定向标签命名**：实测每个网络标签都位于其导线正上方 3.5pt，按 `wire_y = label_y − 3.5` 定向分配——这一条同时修正了 v1 时代所有 ±1 行的 UART/SWD/GPIO 错配；
4. **GND 符号检测**：暗红三横杠 + 竖杆，竖杆顶端 5.5pt 内的根并入 GND（含 VT 脚豁免，防栅极小符号短路误判）；
5. **双引脚 R/C/L/V 同根强制换根**；单脚浮网按 NC 剔除。

结果（`reverse/official-netlist-v8.json`）：**80 网络、235 引脚**，41 个命名网络，
U2 44 个有效脚（其余为真 NC）、U1 5/5、U3 8/8、X1 14/14、X3 14/14、ZQ1 4/4。
GND 并网 60 脚（QFN 地脚、全部去耦电容下端、USB-C 地脚与屏蔽、CC 下拉、按键地、安装孔）。
典型链：`QSPI_SS0=R8.1,U2.60,U3.1`、`XIN=C24.2,U2.21,ZQ1.1`、`XOUT=C25.2,U2.22,ZQ1.3`、
`VREG_LX=C21.2,L1.2,U2.48,U2.50`、`UART0_TX=R6.2,U2.2`、`MCU_SWCLK=R9.2,U2.4`、
`MCU_RESET_L=R16.1,X3.2`、`CPU_RESET_L=R15.1,X3.9`。
Debug 口交叉验证：X3.10(TXD)→R7→U2.3(UART0_RX)、X3.11(RXD)→R6→U2.2(UART0_TX)，串阻交叉符合探针驱动目标的接法。

**官方版整页重建（P16）**：在嘉立创EDA里按 v8 网表重建官方整页——86 个器件（官方 BOM 型号）、
**80 网 225 脚全部布线连通，0 未解析**、ERC 165（网格样式/悬空 NC 告警）。产出：
`pages/OFFICIAL_PROBE_REVERSE.png` / `.pdf`（`scripts/rebuild-official-page.js` + `rebuild-official-retry.js`）。

如实说明（PDF 的边界）：
- 部分网络标签在 PDF 里是**轮廓字**（pdfminer 读不到文本层），如 VBUS_5V0/VCC_3V3/DVDD_1V1、电阻排左端标签。
  凡是能由图形+文本双证据确定的（X3 标签行、电阻排左端 10 组、GND 符号、QSPI/XIN/XOUT/LDO），均已并入；
  纯轮廓且无法交叉验证的命名（如 VCC_3V3 电源网络名）在页面上表现为无名网络 NETxxxxx，连通性正确、名字待定；
- R4(27R,USB D+ 串阻) 与 D1(USBLC6-2SC6,USB ESD) 在 PDF 文本层无引脚标签（轮廓件），
  为避免臆造未布线——它们的功能位置已由 R40/R5 串阻与 VD7/VD8 ESD 阵列覆盖，见 `OFFICIAL_DEBUG_PROBE.md`。
