# Flipper One 复刻案例

目标：用嘉立创EDA复刻 Flipper One，并作为 ForgeFlow 的真实工程样本。

## 进度

| 部分 | 状态 | 位置 |
| --- | --- | --- |
| 整机外壳（官方 B.1 模型） | 完成：STEP 解析 + 三张真实渲染 | `enclosure/ENCLOSURE.md` |
| Debug Probe 电气（原理图 + PCB） | 原理图 50 器件全连通；PCB 四层 1237 线/134 孔，全连通（剩 6 个零长贴合点）；Gerber/BOM/坐标/网表/PNG 已导出 | `../debug-probe/BUILD.md` |
| Debug Probe 外壳 | 自建参数化外壳（按 50 器件布局更新后壁开口 8×3 mm） | `../debug-probe/enclosure/` |
| 整机电气（原理图 / PCB） | 官方未公开：架构逆向完成；**GPIO / M.2 / SIM 三页已在嘉立创EDA按官方电路落地（成品图 pages/）** | `MAIN_BOARD_REVERSE.md` |

## 电气文件的获取方式

Flipper 的电气设计只放在 Altium 365 公共空间，必须登录才能看项目和下载：

- 工程列表：https://flipper.365.altium.com/designs/folder-A78C8D02-EA07-49E1-AC7A-E84FAA2AF410
- Debug Probe 工程：https://flipper.365.altium.com/designs/14B8CA82-B532-4581-BF6F-641FED8AF7F5
- 下载：右上角 Downloads → Project Source Files；派生文件（Gerber / STEP / BOM / PDF 原理图）在 Derived Files

官方规则（`flipperone-hardware` README）：**Altium 空间里没列出的板子，就是设计文件未公开。**
主板（14 层）是否在其中，登录后以列表为准。

下载后放到 `H:\游戏\嘉立创\_reference\`，再由 `scripts/` 下的构建脚本导入嘉立创EDA。
