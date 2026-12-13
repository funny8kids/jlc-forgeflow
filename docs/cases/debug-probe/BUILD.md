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
| 布线 | 自动布线完成，691 段线 / 85 个过孔 |
| 导出 | 原理图 PNG（300 dpi）、网表 JSON、BOM xlsx、坐标文件、Gerber、PCB PDF、3D STEP |

导出物在 `exports/`（Gerber/PDF/STEP 因体积未入库，用 `scripts/export-probe.js` 重新导出）。

## 尚未收尾（如实记录）

| 项 | 现状 |
| --- | --- |
| 飞线 | 14 根未连通：QSPI_SS/SD0/SD2/SD3、BOOT_BTN、USB_DP_CHIP/USB_DM_CHIP、PROBE_IO20、3V3、3V3_MCU_PWR、GND 等 |
| DRC | 128 条：102 条轨道-焊盘间距 4.4–5.4 mil（规则要求 6 mil），25 条 Common，1 条 Import Changes |
| 规则 | 已切换为多层板预设，但自动布线按 5 mil 出线，需人工重布或把间距规则降到 5 mil 后重新出线 |

原因：46 × 30 mm 板框里塞了 QFN-60 + TFBGA-24 + 两个 1.27 mm 连接器 + 10 组 LED（已放大到 52 × 34），
自动布线在完成/极速两种模式下都停在最后十几根。这是布局密度问题，不是数据错误。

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
