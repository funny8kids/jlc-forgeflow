# Flipper One Debug Probe — 官方发布数据（从 Altium 365 制造门户读取）

来源：`flipper.365.altium.com` → Manufacturing Portal → Releas `Flipper_One_Debug_Probe_V1 A.1`
（Release_Date 20260326，`Flipper-One-Debug-Probe-V1-2026-03-25`）

## 官方板参数（vs 我们的重建）

| 项 | 官方 | 我们的重建 |
| --- | --- | --- |
| 尺寸 | **65.00 × 50.00 mm** | 52 × 34 mm |
| 层数 | **2 层** | 4 层 |
| 板厚 | 1.60 mm | 1.6 mm |
| 最小线宽/间距 | 0.1 mm / 0.1 mm（min trace 3 mils，max 196 mils） | 6 mil |
| 过孔 | 781 个通孔，0 盲孔/埋孔（0.4/0.2、0.6/0.3） | 100 |
| 器件数 | **97**（默认装配 96） | 50 |
| 网络数 | **78**，未布 0，隐藏 1 | 130+ |
| 电源网络 | DVDD_1V1、GND、GND_COVER、VBUS_5V0、VCC_3V… | 3V3/VBUS/GND |
| 表面处理 | 黑油（Mask: Black） | — |
| PCB_Name | `Debug_Probe`，Project_Title `ONE` | — |

## 官方 BOM（Top side，从装配视图读取）

| 型号 | 位号 | 数量 |
| --- | --- | --- |
| 3220-14-0300-00-TR | X3 | 1 |
| ABM8-272-T3 | ZQ1 | 1 |
| AP2210K-3.3TRG1 | U1 | 1 |
| APTD1608LBQC/D（蓝） | VD2、VD13 | 2 |
| APTD1608LSURCK（红） | VD4、VD6 | 2 |
| APTD1608SYCK（黄） | VD9、VD10、VD11、VD12 | 4 |
| APTD1608ZGC（绿） | VD3、VD5 | 2 |
| Capacitor 4.7uF ±20% | C1、C2、C15、C17、C19、C21、C22 | 7 |
| Capacitor 10nF ±10% | C20、C26 | 2 |
| Capacitor 15pF ±5% | C24、C25 | 2 |
| Capacitor 100nF ±10% | C5、C6、C7、C8、C9、C10、C11、C13、C14、C23 | 10 |
| Capacitor 100pF ±5% | C4 | 1 |
| Inductor 3.3uH ±20% | L1 | 1 |
| Resistor 330R ±1% | R15、R16、R17、R18、R19、R21 | 6 |
| Resistor 27R ±5% | R4、R5 | 2 |
| Resistor 510k ±1% | R39、R40、R45、R46 | 4 |
| Resistor 1k ±5% | R8 | 1 |
| Resistor 680R ±1% | R22、R23、R25、R48 | 4 |
| Resistor 33R ±1% | R1 | 1 |
| Resistor 100R ±5% | R3、R6、R7、R9、R10、R11、R12、R14、R29、R30、R31、… | 12+ |
| DMN26D0UT-7（N-MOS） | VT1、VT2、VT3、VT4 | 4 |
| GT-TC084B-H040-L5 | SW2 | 1 |

## 与重建设计的关键差异（必须照官方改）

1. **LDO 是 AP2210K-3.3**，不是 NCP1117。
2. **SW2 是单键 + 4 颗 DMN26D0UT 三极管**实现「复位 + BOOT」双功能，不是双刀开关。
3. **LED 是 APTD1608 系列**：2 蓝、2 红、4 黄、2 绿（颜色有含义）。
4. 晶振位号 **ZQ1**，14 脚连接器 **X3（3220-14-0300-00-TR）**，侧键 **SW2（GT-TC084B）**。
5. 官方是 **2 层 65×50 mm 大板**，我们的 4 层 52×34 重建方案尺寸与层数都不对。

## 装配视图坐标提示

装配视图中板子渲染：6 颗侧灯（MCU IO41/IO40/TX/RX、PROBE BOOT、PROBE IO20）、CPU RESET 键、
右侧 USB-C、左侧 14 脚排针、四角 M2.5 孔、右缘竖排丝印 `Flipper One / Debug Probe V1`。

## 待办

- 源文件（SRC 包 710KB SCH + 8.5MB PCB）待下载：门户 Files → SRC → 下载
- 拿到后按官方 BOM/网表在嘉立创EDA重建，替换当前近似版本

## 官方原理图 PDF（已获取）

通过 Altium Web Viewer（flipper.365.altium.com 工程页 → Downloads → Derived Files → PDF Schematic）
下载到官方原理图打印 PDF（`_reference/official-sch.pdf`，596 KB，单页矢量）。

- PDF 文本层可直接检索，已提取 11.3K 字符（`_reference/official-sch.txt`）：
  含 `AP2210K-3.3TRG1`、`W25Q128`、`ABM8-272-T3`、`BOOTSEL`、`DEBUG`（14 脚口，出现 23 次）、
  `GPIO0_D2/GPIO0_D3`、`MCU_RESET`、`CPU_RESET` ——与本仓库重建板的网络一一对应。
- Project Source Files（整包源文件）在该会话下不可下载（个人查看器按注册账号限制）；
  Derived Files 中 PDF 可下，Gerber/STEP/BOM 下载在本次会话中未成功。
- 按「不把官方设计文件入库」的约定，PDF 存于 `_reference/`，仅文档引用其出处。
