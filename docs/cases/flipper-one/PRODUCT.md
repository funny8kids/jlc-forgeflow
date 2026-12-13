# Flipper One 复刻 — 成品页

> 一份可直接审阅的成品索引：能复刻的都在这里，不能复刻的写清原因。

## 一、整机外壳（官方几何 1:1）

官方 `flipperone-mechanics` B.1 STEP 逐零件解析（CERN-OHL-P v2）：机身 154.90 × 67.11 × 38.07 mm、
后盖 109.12 × 50.34 × 34.91 mm、天线导轨 104.02 × 20.57 × 34.88 mm、M.2 模块、SMA、螺丝、螺母。

| 产品级渲染（深色机身 / 橙色天线导轨） |
| --- |
| ![front](enclosure/renders-product/front-iso.png) |
| ![close](enclosure/renders-product/front-close.png) |
| ![back](enclosure/renders-product/back-iso.png) |

橙色件说明：官方 Mechanics 文档原文「The 3D model consists of three parts」——只公开 Body / Back Plate / Antenna Rail。
渲染中的三处橙色饰圈是**我们按机身圆孔实测尺寸自设计的配件**（Φ13.4 大旋钮圈、Φ12 触摸圈、Φ7.2 小按键圈，
圆心取自官方 STEP 的圆柱实测：47.97/3.68、-45.68/-15.42、61.10/-13.07），不是官方件；
按键排、屏幕 UI、FLIPPER 丝印仍未做，官方只给了 2D 印刷稿。

## 二、Debug Probe（官方公开板）

| 交付 | 图 |
| --- | --- |
| 官方整页反推重建（**93 器件 / 81 网 / 283 脚全布通**，电源轨实名） | ![official](pages/OFFICIAL_PROBE_REVERSE.png) |
| 修正版原理图（DVDD=VREG_FB，50 器件 / 174 网络全连通） | ![sch](pages/DEBUG_PROBE_FIXED.png) |
| 四层 PCB（1172 线 / 130 孔）3D 渲染 | ![3d-top](../debug-probe/renders/pcb3d-top.png) |
| Gerber / BOM / 坐标 / 网表 | `docs/cases/debug-probe/exports/` |

官方整页反推说明：网表从官方 PDF 矢量层按颜色语义（黑=引脚线、藏青/蓝/黄=导线、蓝锯齿=电阻符号、
红=NC 叉）提取，行级定向标签命名（标签恒在导线上方 3.5pt），GND 由三横杠符号并网；
补零脚号解析恢复了 R1/R2/R3/R4/C1/C2/VD1（RB751S-40 BOOTSEL 二极管），
VBUS_5V0/VCC_3V3/DVDD_1V1/GND_COVER/BOOTSEL 全部实名，详见 `MAIN_BOARD_REVERSE.md` 第十一节。

官方规格 PCB（65×50 mm / 2 层 / 93 器件）：**已绑网（286 焊盘 / 81 网）、已布线（1467 线 / 154 孔 / 0 飞线）**，
`official-pcb/` 提供 Gerber、BOM、Pick&Place、网表与 3D STEP + 三视角实渲染。

## 三、主板公开页（官方电路 1:1 落地）

| GPIO 口（官方 Sheet 4） | M.2 Key B（官方 Sheet 18） | SIM/eSIM（官方 Sheet 23） |
| --- | --- | --- |
| ![gpio](pages/MAIN_GPIO.png) | ![m2](pages/MAIN_M2.png) | ![sim](pages/MAIN_SIM.png) |

M.2 的 67 个引脚逐脚照官方引脚表；三页 BOM 为官方查看器原表（可直接采购）。

## 四、官方溯源

- 官方原理图 PDF（Web Viewer → Derived Files）：`_reference/official-sch.pdf`
- 装配视图、制造门户、官方 BOM：`OFFICIAL_DEBUG_PROBE.md`
- 主板逆向报告：`MAIN_BOARD_REVERSE.md`
- 官方 PDF 矢量网表逆向管线：`reverse/`

## 五、边界（不粉饰）

1. 主板 32 页原理图中官方只公开 3 页，SoC/PMIC/DDR 无公开资料；
2. 橙色按键件、屏幕界面、品牌丝印只有 2D 印刷稿；
3. Debug Probe 官方源文件整包受查看器注册限制未能下载（官方 PDF 已获得）。

以上三点之外的公开材料，本仓库已全部做成可验证的成品件。
