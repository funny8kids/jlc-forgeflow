# Flipper One Debug Probe — 外壳设计

## 结论：官方没有公开 Debug Probe 的外壳

查证范围：`flipperdevices/flipperone-hardware`、`flipperone-docs`（`docs/hardware/` 全部 17 个页面）、
`flipperone-debug-probe`，以及官方文档里「Hardware 子项目」页面对 Altium 365 空间的说明。

官方公开的 Mechanics 设计在 [flipperone-mechanics](https://github.com/flipperdevices/flipperone-mechanics)
（CERN-OHL-P v2），但里面只有**整机 Flipper One** 的机身、后盖、天线导轨与风扇罩模块，
**没有任何 Debug Probe 的外壳**（整机外壳的复刻见 `docs/cases/flipper-one/enclosure/ENCLOSURE.md`）。
所以下面这套外壳是**自行设计**，不是复刻——它按我们重建的板子参数生成，装得进我们的板子，
外形不保证与原厂一致。

## 方案

两件式：底壳（托盘）+ 顶板，四角 M2.5 螺丝从顶板穿入底壳安装柱。

| 项目 | 取值 | 依据 |
| --- | --- | --- |
| 外形 | 57.0 × 39.0 × 13.1 mm | 板框 52 × 34 + 四周 0.5 间隙 + 2.0 壁厚 |
| 壁厚 | 2.0 mm | 常规注塑/3D 打印壁厚 |
| 底板厚 | 1.5 mm | — |
| 板底抬高 | 1.0 mm | 安装柱高度，给板底走线与焊点留空 |
| 顶板厚 | 1.5 mm | — |
| 内腔高度 | 9.1 mm | 1.0 抬高 + 1.6 板厚 + 6.5 最高器件 + 1.0 余量 |

### 开口

| 位置 | 开口 | 对应器件 |
| --- | --- | --- |
| 顶板 | 10 个 Ø3 圆孔 | D1–D10 状态灯 |
| 顶板 | 1 个 Ø3.6 圆孔 | SW1 CPU RESET |
| 顶板 | 4.0 × 9.0 长方孔 | J3 5-pin 槽 |
| 左壁 | 13.0 × 6.0 | J2 debug 口（2×7 排母） |
| 右壁 | 9.0 × 3.2 | J1 USB-C |
| 后壁 | 4.0 × 3.0 | SW2 MCU RESET & PROBE BOOT（侧按） |
| 顶板四角 | Ø2.7 通孔 + Ø5 沉头 1.0 | M2.5 螺丝 |

### 尺寸全部来自 board.json

脚本里不写死任何板子尺寸。板子定稿后只改 `../board.json`，重新跑一遍就出新外壳：

```bash
"/i/嘉立创EDA/FreeCAD/bin/freecadcmd.exe" enclosure/make_enclosure.py board.json enclosure/out
"G:/Common-Tools/Blender/blender.exe" --background --python enclosure/render_enclosure.py -- \
  "<绝对路径>/enclosure/out" "<绝对路径>/enclosure/renders"
```

> Blender 会把相对路径解析到盘符根目录，渲染脚本已强制转绝对路径，调用时也请传绝对路径。
> freecadcmd 会在脚本跑完后尝试把多余参数当文件打开，报 `File format not supported`，
> 属于噪声，不影响输出。

## 产出

| 文件 | 内容 |
| --- | --- |
| `out/bottom.step` / `.stl` | 底壳，体积 5774 mm³ |
| `out/top.step` / `.stl` | 顶板，体积 2412 mm³ |
| `out/assembled.step` / `.stl` | 装配体 |
| `renders/enclosure-assembled.png` | 装配图（Blender Cycles，1920×1080） |
| `renders/enclosure-open.png` | 开盖图，能看到内腔、侧壁开口与安装柱 |

两张渲染图都是真实渲染出来的，不是示意图。渲染脚本还会按 `board.json` 在顶板上生成
金色丝印（10 个 LED 标签 + `Flipper One / Debug Probe V1`）和四颗金色螺丝，
位置与孔位同源，不是手摆的。

## 仍是占位值的地方

- **板框 52 × 34 mm 与四角孔位**：原板尺寸未公开，这是按器件数量估的；46 × 30 装不下布线，已放大。
- **连接器位置与外形尺寸**：按文档图的比例摆的，没有实物量测。
  debug 口按 1.27 mm 2×7 排母估，5-pin 按 1.27 mm 估——间距一旦不对，开口就要改。
- **LED 孔径 Ø3**：原板是圆形窗，尺寸未公开。

板子画完后，把 `board.json` 里的板框、孔位、器件位置按真实 PCB 改一遍，
重新生成即可；外壳脚本本身不用动。
