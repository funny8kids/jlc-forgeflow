# Flipper One 复刻 — 成品总装清单

> 一句话：外壳官方 1:1；Debug Probe（官方公开板）完整成品；主板按公开资料逆向到「GPIO / M.2 / SIM 三页 1:1 落地 + 全板架构」，SoC 核心页官方未公开。

## 1. 整机外壳（官方 1:1）
| 交付 | 位置 |
| --- | --- |
| 官方 B.1 STEP 解析、7 零件实测、三视图 Cycles 渲染、零件表、CERN-OHL-P v2 归属 | `docs/cases/flipper-one/enclosure/` |

## 2. Debug Probe 完整板（官方公开项目）
| 交付 | 位置 |
| --- | --- |
| **官方版整页反推重建**：93 器件 / 81 网 / 283 脚全布通，电源轨实名（VBUS_5V0/VCC_3V3/DVDD_1V1/GND_COVER/BOOTSEL） | `pages/OFFICIAL_PROBE_REVERSE.png` / `.pdf` |
| **官方规格 PCB**：65×50 mm / 2 层 / 93 器件，已绑网（286 焊盘/81 网）已布线（1467 线/154 孔/0 飞线），Gerber+BOM+PnP+网表+3D STEP+渲染 | `official-pcb/` |
| 原理图 50 器件 / 174 网络 / 全连通（DVDD 已按官方 PDF 修正），PNG 成品 | `docs/cases/flipper-one/pages/DEBUG_PROBE_FIXED.png` |
| PCB 四层 52×34，1237 线 / 134 孔，全连通 | 工程 `Board1 / PCB1` |
| Gerber / BOM / 坐标 / 网表 | `docs/cases/debug-probe/exports/`（已按 DVDD 修正后的新工程重出：1172 线/130 孔） |
| 参数化外壳 57×39×13.1 + 渲染 | `docs/cases/debug-probe/enclosure/` |
| 官方发布参数对照（97 器件 / 65×50 / 2 层 / 官方 BOM） | `docs/cases/flipper-one/OFFICIAL_DEBUG_PROBE.md` |

反推管线：`reverse/extract_official_netlist_v8.py`（颜色语义 + 行级定向标签命名 + GND 符号并网）、
网表 `reverse/official-netlist-v8.json`、重建脚本 `scripts/rebuild-official-page.js`；细节与 PDF 边界见
`MAIN_BOARD_REVERSE.md` 第十节。

## 3. 主板（14 层）逆向与落地
| 交付 | 位置 |
| --- | --- |
| 架构、电源树、接口全表、未公开项 | `docs/cases/flipper-one/MAIN_BOARD_REVERSE.md` |
| **GPIO 页（官方 Sheet 4）**：14 器件、56 线全通 | `pages/MAIN_GPIO.png` |
| **M.2 Key B 页（官方 Sheet 18）**：9 器件、90 线全通、67 脚逐脚官方映射 | `pages/MAIN_M2.png` |
| **SIM/eSIM 页（官方 Sheet 23）**：15 器件、75 线全通 | `pages/MAIN_SIM.png` |
| 三页 + Debug Probe 页 PDF 合订 | `pages/SCHEMATIC_PACK.pdf` |
| 官方三页 BOM 原表（可直接采购） | `MAIN_BOARD_REVERSE.md` 第七节 |
| 官方公开子电路原始截图 | `official-sch-gpio.png` / `official-sch-m2.png` / `official-sch-sim.png` |

## 4. 复现管线（脚本）
`scripts/`：`build-debug-probe.js`（原理图）、`place-probe.js`（布局位号）、`manual-route.js`、`fix-short.js`、`main-sim-1/2.js`、`main-m2-1/2.js`、`main-gpio-3/4.js`、`export-probe.js`。

## 5. 官方数据实锤
- 官方 Debug Probe：65.00×50.00 mm、2 层、1.6 mm、97 器件、78 网络、0 飞线、781 过孔、黑油
- 官方 BOM：AP2210K-3.3、DMN26D0UT-7×4、APTD1608 四色 LED、3220-14 连接器、GT-TC084B 侧键
- 主板公开页器件：TPS259521 eFUSE、TPS56242/TPS564247 降压、RCLAMP0524P×4、ST4SIM、FSA2567MPX、MX66100T×2、SMN-315-ARP7、MDT670B0242、0015453620

## 6. 边界（不粉饰）
- 主板 32 页原理图官方只公开 3 页；RK3576/PMIC/DDR 核心页无公开资料，未编造。
- Debug Probe 官方源文件（SRC 整包）未能下载；但**官方原理图 PDF 已通过 Web Viewer 下载**（`_reference/official-sch.pdf`，矢量、可检索），重建板与其网络逐项对应。
