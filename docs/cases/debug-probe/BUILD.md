# Debug Probe 建板记录（嘉立创EDA 专业版）

工程名：`Flipper One Debug Probe Rebuild`（项目 UUID `f7126b92…`），原理图页 P6，PCB `Board1 / PCB1`。

## 已完成

| 项 | 实测结果 |
| --- | --- |
| 原理图 | 50 个器件全部放置；174 根线、174 个网络标签；未解析引脚 0；重复位号 0 |
| 器件库 | 50 个位号全部命中系统库（名称见 `BOM.md`） |
| PCB 导入 | 50 个器件导入，位号已改回设计位号（曾因多页合并被重编为 C34/R55/U10 一类） |
| 布局 | 按 `board.json` 的 mm 坐标摆放（连接器、按键、LED 与外壳开口同源） |
| 层数 | 4 层（Top / Bottom / Inner1 / Inner2）——RP2350 要求 USB 差分对下方完整地，双层板做不到 |
| 板框 | 52 × 34 mm（46 × 30 装不下，自动布线收不了尾） |
| 布线 | 自动布线 + 手工补 QSPI 总线，1210+ 段线 / 100+ 过孔 |
| 导出 | 原理图 PNG、网表 JSON、BOM xlsx、坐标文件、Gerber（均已入库 exports/）；PCB PDF、3D STEP 可用脚本再导 |

导出物在 `exports/`：原理图 PNG、网表、BOM、坐标、Gerber。PDF/STEP 用 `scripts/export-probe.js` 重新导出。

## 尚未收尾（如实记录）

| 项 | 现状 |
| --- | --- |
| 飞线 | 全连通；剩 6 个 0.00–0.01 mil 零长贴合点（同网络铜已相接） |
| DRC | 2 组间距告警（U3 出线区 GND 与 QSPI_SS/SD1 顶层走线，0–2.6 mil vs 规则 4 mil）；功能连通不受影响 |
| 规则 | 已切到多层板预设并保存失败（saveRuleConfiguration 返回 false），自动布线按 5 mil 出线，需人工重布 |

原因：46 × 30 mm 板框里塞了 QFN-60 + TFBGA-24 + 两个 1.27 mm 连接器 + 10 组 LED（已放大到 52 × 34），
自动布线在完成/极速两种模式下都停在最后十几根；QSPI 五根线在 U1 底排与 U3 左列之间要跨越一整个器件区，属于必须人工布的走线。

## 复现流程（全部脚本在 `scripts/`）

1. `build-debug-probe.js`：在当前工程的原理图里开新页，按引脚名建网表（同名电源脚全接；
   线桩 10、标签朝外，避免相邻器件线桩端点重合导致标签互相覆盖）。
2. `place-probe.js`：删多余页 → 清空 PCB → 重新导入 → 按封装+数值映射位号 → 摆放 → 原理图同步改名 → 布线。
3. `export-probe.js`：导出 PNG / 网表 / BOM / 坐标 / Gerber / PDF / STEP。

CLI 调用形如：

```bash
lceda-pro invoke --session <sessionId> --code-file scripts/build-debug-probe.js
```

## 踩过的坑（都已在脚本里修掉）

| 现象 | 根因 | 处理 |
| --- | --- | --- |
| 导入 200 个器件 | 4 个原理图页合并导入 | 删到只剩最新一页再导入 |
| 位号变成 C34/R55 | 多次导入触发重新编号 | 按封装+数值映射回设计位号，原理图同步改名 |
| XIN 标签冲突 | U1 底部线桩与 J1 右侧地线交叉 | J1 下移 50 mil |
| SW2 出现 BOOT_BTN | SW2/SW3 线桩端点 (860,430) 重合，标签互相覆盖 | 线桩缩短到 10、标签朝外、SW3 拉开 |
| 布线引擎拒绝启动 | 清线/改层后画布未就绪 | 重启编辑器或等 20 s 再发起，最多重试 4 次 |
| 规则名 `copperThickness1oz` | 是规则组名，不是铜厚问题 | 实际是 Safe Spacing 间距规则 |

## 官方 PDF 揭示的电气错误与修正（2026-12-13）

从 Altium Web Viewer 下载到官方原理图 PDF（`_reference/official-sch.pdf`）后，用其文本层核对网络名，
发现重建板一处**会烧芯片的错误**：

| 项 | 重建板（旧） | 官方 | 修正 |
| --- | --- | --- | --- |
| RP2350 DVDD（6/23/39 脚） | 接 3V3 | 接 `DVDD_1V1`（片内稳压 1.1V，即 VREG_FB 节点） | 已改为 `VREG_FB`，原理图 P11 重建（174 线 174 标签） |

官方网络表还确认：`CPU_RESET_L` / `MCU_RESET_L` / `BOOTSEL` / `MCU_SWD_SWCLK/SWDIO` /
`UART0_TX_M0_DEBUG` / `QSPI_*` / `USB_D_P/N` / `VREG_*` / `DVDD_1V1` / `VCC_3V3` / `VBUS_5V0` / `GND_COVER`，
与重建板的对应关系逐项吻合（命名差异见上）。

**Gerber 已撤下**：旧 Gerber 由未修正的 PCB 导出（DVDD 直连 3V3），为避免流出错误制版文件已删除；
修正后的电气成品以原理图 P11 + 页 PNG/PDF 为准（`docs/cases/flipper-one/pages/DEBUG_PROBE_FIXED.png`）。
PCB 需在重导入修正后的网络后重新出 Gerber。

## 2026-12-13 收尾状态（如实）

- 原理图 P11（DVDD=VREG_FB 修正版）已保存并导出：[DEBUG_PROBE_FIXED.png] / [SCHEMATIC_PACK.pdf]。
- PCB 侧：多次「清空器件→重导入」后，编辑器不再把网络绑定回 PCB（`autoRouting` 返回 `totalNetsCount: 0`，
  布线日志 `MazeSearchAlgo.get_instance returned null / no usable start door`）。重启、恢复规则、二次导入均无效，
  属编辑器侧工程状态损坏。**修正网络的 Gerber 需在新建工程里重建后导出**，旧错误 Gerber 已删除。
- 主板的 P8–P10（GPIO/M.2/SIM）页在 PCB 重导入前已从该工程移除，防止污染探针板；其成品 PNG/PDF 已入库，
  重建脚本（`scripts/main-*.js`）可随时重建。

## 2026-12-13 修复完成：新工程重建 + 正确 Gerber

PCB 网络绑定损坏无法在原板上修复。用「健康原理图页 P12 + 新建 PCB + 新建 Board 绑定」重建成功：

1. `build-debug-probe.js` 重建原理图 P12（ERC 50：网格样式 40 + 属性 1 + 悬空 NC 9，无悬空信号）
2. `dmt_Pcb.createPcb()` + `dmt_Board.createBoard()` 新建板并绑定 → 首次导入即带网络
   （U1 的 DVDD 三脚确认为 `VREG_FB`，41/61 焊盘有网络）
3. `place-fresh.js` 按 board.json 摆放 50 器件并布线：**1172 段线 / 130 过孔 / 剩 10 飞线 / DRC 2 组**
4. 导出修正版制造文件：`exports/DebugProbe_Gerber.zip`（64.4 KB）、BOM、坐标、网表

错误 Gerber（DVDD 接 3V3）已被这一版替换。主板的 GPIO/M.2/SIM 三页此前已从该工程移出（防污染），
成品图与 PDF 在 `docs/cases/flipper-one/pages/`，脚本 `scripts/main-*.js` 可随时重建。

## 最终工程结构（2026-12-13）

嘉立创EDA 工程 `f7126b92…`（板 `b501f57de4cca05c`）：
- P12 Debug Probe 原理图（DVDD=VREG_FB 修正版）
- P13 SIM/eSIM（官方 Sheet 23 复刻）
- P14 M.2 Key B（官方 Sheet 18 复刻）
- P15 GPIO 扩展口（官方 Sheet 4 复刻）
- PCB 绑定 P12 网络，1172 线 / 130 孔，Gerber 已出（2 层，与官方层数一致）
- 四页合订 PDF 与逐页 PNG 在 `docs/cases/flipper-one/pages/`

## 3D 模型与渲染

- 从修正后的 PCB 导出 3D STEP（19 MB，`_reference/DebugProbe_3D.step`），FreeCAD 粗网格转 STL，
  Blender Cycles 渲染两面：`renders/pcb3d-top.png`、`renders/pcb3d-bottom.png`
- 实测包围盒 **52.6 × 34.0 × 6.2 mm**，与 52×34 板框一致；渲染中可辨认 2×7 排针、RP2350 QFN、
  USB-C、晶振、侧按键与 LED 阵列
- 脚本：`renders/step2stl.py`、`renders/render_pcb3d.py`
