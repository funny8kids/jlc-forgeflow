# Flipper One 外壳 — 官方模型复刻

## 结论：官方公开了整机外壳

来源仓库：[flipperdevices/flipperone-mechanics](https://github.com/flipperdevices/flipperone-mechanics)
许可证：**CERN Open Hardware Licence Version 2 – Permissive**
当前版本：**B.1**（`CURRENT/B.1/`），旧版 A.1 / A.2 在 `OLD/`

| 文件 | 内容 |
| --- | --- |
| `CURRENT/B.1/Flipper One (B.1).stp` | 整机外壳 STEP，14.9 MB |
| `CURRENT/B.1/Graphics/*.ai` / `*.pdf` | 每个外表面零件的印刷图稿（12 组） |
| `CURRENT/B.1/Modules/Third party/Fan shield/Fan shield_A.2.stp` | 第三方风扇罩模块 |
| `OLD/A.1`、`OLD/A.2` | 已弃用版本，含 `m2-module.stp`、`antenna-rail-A.3.1.stp`、`Wires_x4.stp` |

## 官方公开边界（必须照实说明）

官方 README 明确写了三件事：

- **Body（机身）**：公开版是**单一实体外壳、内部掏空**，这是官方故意做的，为的是防止直接复制内部结构设计。
  但**所有外表面与尺寸与真机完全一致**，足够做配件、保护壳、支架和外接模块。
- **Back plate（后盖）**：**完全公开，含全部内表面**，官方希望第三方厂商自己做后盖。
- **Antenna rail（天线导轨）**：**完全公开**，可按模块互换，官方鼓励第三方自制。

也就是说：**外壳外观可以 1:1 复刻，机身内部结构官方不给**。任何声称"连内部结构一起复刻"的方案都不是官方数据。

## 零件清单（FreeCAD 实测自官方 STEP）

| 零件 | 实体数 | 面数 | X (mm) | Y (mm) | Z (mm) | 体积 (mm³) |
| --- | --- | --- | --- | --- | --- | --- |
| flipper-one-body | 1 | 3434 | 154.90 | 67.11 | 38.07 | 254943.3 |
| back-plate | 1 | 299 | 109.12 | 50.34 | 34.91 | 7563.5 |
| antenna-rail | 1 | 465 | 104.02 | 20.57 | 34.88 | 3391.4 |
| m2-module | 1 | 802 | 52.00 | 30.00 | 2.30 | 1889.9 |
| sma-connector | 1 | 354 | 39.30 | 21.38 | 18.21 | 462.1 |
| screw-M2.5 | 1 | 61 | 6.28 | 6.28 | 7.65 | 29.9 |
| nut-insert | 1 | 282 | 3.40 | 3.40 | 3.10 | 14.4 |

整机外廓（含 SMA 与螺丝凸出）：**154.88 × 67.11 × 49.35 mm**。
零件装配坐标与逐零件包围盒见 `parts.md`。

B.1 相对 A 版的官方变更：后盖卡扣位置调整、天线导轨增加 SMA 走线槽、Loop 加大到能过网口/HDMI/USB-A 线、
后盖增加一颗螺丝、后盖与导轨螺丝改为 DIN 965H M2.5×6、App 切换键加高 0.25 mm、
LAN 口重开使指示灯可见、microSD 与 nanoSIM 开口加大加深、功率计显示面抬高、
Wi-Fi 模块上方重做并新增天线走线件、3.5 mm 耳机孔外移、Link LED 导光改圆形、触摸板加同心圆。

## 产出

| 文件 | 内容 |
| --- | --- |
| `renders/front-iso.png` | 正面等轴测（屏幕、方向键、返回键、侧接口） |
| `renders/back-iso.png` | 背面等轴测（散热齿、后盖、橙色天线导轨、SMA、Loop） |
| `renders/exploded.png` | 爆炸图（后盖、M.2 模块、天线导轨、SMA、螺丝、螺母） |
| `parts.md` | 零件表与整体尺寸 |
| `analyze_official_enclosure.py` | FreeCAD 脚本：解析 STEP → 零件表 + 逐零件 STL |
| `render_official_enclosure.py` | Blender 脚本：三张渲染图 |

三张图都是 Blender Cycles 真实渲染官方几何，不是示意图。

## 重新生成

官方 STEP **不入库**（许可证允许，但按本项目"不把官方设计文件放进仓库"的规矩，只保留来源与脚本）。
先自己下载：

```bash
curl -L -o flipperone-mechanics.zip \
  https://codeload.github.com/flipperdevices/flipperone-mechanics/zip/refs/heads/dev
```

然后跑解析与渲染（路径必须是绝对路径，Blender 会把相对路径解析到盘符根）：

```bash
STEP_PATH="<绝对路径>/CURRENT/B.1/Flipper One (B.1).stp" OUT_DIR="<绝对路径>/out" \
  freecadcmd.exe analyze_official_enclosure.py

blender --background --python render_official_enclosure.py -- "<绝对路径>/out" "<绝对路径>/renders"
```

网格误差取 `LinearDeflection=0.05 mm`、`AngularDeflection=0.35 rad`；
用 FreeCAD 默认 `exportStl` 会得到 296 MB 的机身网格，没必要。

## 归属

- 模型、图稿与设计归 Flipper Devices 所有，按 CERN-OHL-P v2 授权。
- 本目录的渲染图、零件表与脚本是我们自己做的衍生工作，如需再分发请保留上述归属声明。
- Debug Probe 的外壳**不在**这个仓库里（官方未公开），仍是 `docs/cases/debug-probe/enclosure/` 下按 `board.json` 参数化自建的版本。

## 产品级渲染（2026-12-13）

按官方 B.1 STEP 重新出三张产品视角渲染（深色机身、背面橙色天线导轨）：
`renders-product/front-iso.png`、`front-close.png`、`back-iso.png`。

如实说明：与官方产品图相比，**橙色饰圈、按键组、屏幕 UI 与 FLIPPER 丝印无法出现在渲染里**——
这些属于 Graphics 印刷层与独立按键件（官方只给了 AI/PDF 印刷图稿，STEP 里没有对应实体），
我们不会用臆造的几何去冒充。

## 官方口径（2026-12-13 引证）

Mechanics 文档 about 页原文：「The 3D model consists of three parts: Body / Back Plate / Antenna Rail」，
并注明全部表面与尺寸与真机一致、许可证 CERN-OHL-P-2.0 允许据此制造与销售。
按键、饰圈、屏幕界面不在公开的三件之内。
