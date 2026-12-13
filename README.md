# ForgeFlow

**AI-Native Hardware Engineering Quality Infrastructure**

> From Circuit Design to Continuous Delivery.
> 让硬件工程每一次变化都能被理解、验证和追溯。

`#嘉立创EDA AI生态热身赛`

ForgeFlow 不是重新开发一套 EDA，也不是简单包装 Git 或嘉立创 EDA CLI，而是构建连接
**EDA、Git、CI/CD 与 AI Agent** 的硬件工程质量控制层。

---

## 一、要解决的问题

当 Codex、Claude Code 这类 AI Agent 开始参与原理图和 PCB 设计，硬件工程出现了新的问题：

1. AI 修改了哪些器件、引脚和网络？
2. 修改是否破坏了原有电路功能？
3. 哪些功能模块受到影响？
4. 修改后是否需要重新执行 ERC、DRC 或其他测试？
5. 如何阻止未经验证的工程进入下一阶段？
6. 如何追踪 AI 每次修改及其验证结果？

传统 Git Diff、普通 ERC/DRC 和基础版本管理无法完整回答这些问题。

---

## 二、为什么文本 Diff 不够用（实测数据）

以官方参考工程 `prompt-badge`（4 层板，294 器件）为例：

| 指标 | 数值 |
| --- | --- |
| `.esch2` 总行数 | 51,411 |
| 串接的文档数 | 58（57 个库文档 + 1 个设计页） |
| 设计页内的 COMPONENT | 336 |
| 设计页内的 ATTR | 11,791 |

**约 73% 的行是库数据，不是设计数据**；再加上图元 `id` 是编辑器生成的随机 16 位十六进制，
每次保存都可能变化——Git 文本 diff 在硬件工程上天然不稳定。

### ForgeFlow 抓到的真实问题

在改版工程里把 U1 平移 50 个单位后，ForgeFlow 报出：

```
布局变更 · 1    U1  X 470 → 520
连接变更 · 1    U1  e5  3V3 → 悬空
                    e21 OSC_IN → 悬空
                    ... 共 48 个引脚全部断开
```

**文本 diff 只会显示一个坐标变化**，看不出电路已经断了。这是 ForgeFlow 的核心价值。

---

## 三、已验证的技术事实

| 事实 | 依据 |
| --- | --- |
| `.eprj3` 是纯 JSON 工程清单 | boards / schematics / sheets / pcbs / panels 的 UUID 映射 |
| `.esch2` / `.epcb2` 是 UTF-8 文本 | 每行一条 `{header}\|\|{payload}\|`，空 payload 时为 `{header}\|\|\|` |
| 文件内串接多个文档 | 按 `DOCHEAD` 切分，设计页 uuid 与清单交叉印证 |
| **大量记录是空 payload 存根** | 原理图 527 条 WIRE / 686 条 COMPONENT 无几何，渲染与比对必须跳过 |
| PCB 网络名有三种形态 | 字符串、`["NET", name]` 数组、该数组的 JSON 字符串 |
| PCB 单位为 1 mil，原理图单位为 10 mil | 0603 焊盘 31.5 mil ≈ 0.8 mm |
| CLI 可查设计格式 schema | `lceda-pro doc format`（199 个类型） |
| CLI 可作为 MCP Server | `lceda-pro --mcp stdio\|http` |
| **官方禁止 AI 直接改写磁盘工程** | 编辑器与磁盘双向同步，并发写入会损坏工程 |
| **`.eprj2` 文档内容是私有压缩** | SQLite + 自定义压缩（brotli 解出 0 字节），无法离线解码 |
| **`.eprj2` 上器件 / 焊盘 API 不可用** | 编辑器抛 `null.map`，只能读到走线、过孔与网络 |
| **3D 模型导出必须在在线模式** | `pcb_ManufactureData.get3DFile` 在 HALF_OFFLINE 下返回 null，切到 ONLINE 后返回 OBJ + STEP |
| **导出 OBJ 的 Y 轴朝上由物体旋转承载** | 导入器把轴向转换写进 `rotation_euler`，不是烘进网格；按本地坐标算包围盒会判错厚度轴 |

**因此 ForgeFlow 的边界是：只读解析快照（安全），一切写入走 CLI / invoke。**

### 已知能力边界

- CLI 不支持 SPICE 仿真、不支持电磁 / 热仿真
- ForgeFlow 的"验证"建立在 ERC / DRC / 网表等价性 / BOM 一致性之上

| 工程格式 | 原理图 | PCB | 语义比对 | 门禁 |
| --- | --- | --- | --- | --- |
| `.eprj3`（文件夹工程） | 离线解析，完整 | 离线解析，完整 | ✅ | ✅ |
| `.eprj2`（旧版单文件） | 实时提取，完整 | 实时提取，**仅走线 / 过孔 / 网络** | ❌ | ✅ |

`.eprj2` 的限制来自编辑器本身：其文档内容是私有压缩，且 `pcb_PrimitiveComponent` /
`pcb_PrimitivePad` 在该格式上抛 `null.map`，因此拿不到器件标记与焊盘几何。

---

## 四、功能

| 模块 | 能力 |
| --- | --- |
| **Forge Version** | 工程快照、文档结构识别、库文档与设计文档分离 |
| **Forge Diff** | 语义比对：器件增删、电气变更、布局变更、**引脚级连接变更**、网络增删 |
| **Forge Impact** | 从导线端点几何反查「器件.引脚 → 网络」，定位受影响连接 |
| **Forge Gate** | 通过嘉立创 EDA 执行真实 ERC / DRC，给出阻断结论 |
| **Forge Elec** | 电路工作点复核：自研 MNA 瞬态求解，抓出 ERC / DRC 查不出的功能性缺陷 |
| **Forge Iterate** | 迭代版本链、变更影响面驱动重跑、一条命令跑完检查、改动前预演 |
| **Forge Live** | `.eprj2` 实时通道：复用已打开的编辑器会话读出图元，绕开无法离线解码的限制 |
| **Forge Studio** | 可视化界面：原理图 / PCB 渲染、器件检查器、BOM 筛选、语义比对面板、门禁面板、迭代历史 |

---

## 五、运行

环境要求：Node.js >= 20（**零依赖**）；门禁功能需要嘉立创 EDA 专业版 4.1.118+ 且编辑器运行中。

```bash
# 启动可视化界面
npm start                     # http://127.0.0.1:4173

# 命令行（与界面共用同一套语义层，可直接接进 CI）
P=tests/fixtures/prompt-badge-4layer/prompt-badge-4layer.eprj3
node bin/forge.js stats    $P     # 工程统计
node bin/forge.js snapshot $P     # 硬件语义快照：BOM、位号、料号、引脚网表
node bin/forge.js pcb      $P     # PCB 几何统计
node bin/forge.js diff     $P <改版.eprj3>   # 语义比对
node bin/forge.js gate     $P     # 质量门禁，有违规时退出码为 1
node bin/forge.js elec     $P     # 电路工作点复核，有缺陷时退出码为 1

# 迭代闭环
node bin/forge.js check    $P     # 一次迭代检查：快照 → 比对上一版 → 按影响面重跑 → 落盘 → Markdown 报告
node bin/forge.js check    $P --base <基准.eprj3> --note "换了 R1" --no-eda
node bin/forge.js history  $P     # 迭代版本链：每次记录的时间、备注与结论
node bin/forge.js rehearse $P --set R1=10k --remove C3   # 改动前预演，不动工程文件

# 测试
npm test                      # 28 个测试

# 生成改版测试工程（用于端到端验证语义比对）
npm run make:variant
```

### 架构

```
format/    行格式、文档切分、工程装载          ← 无依赖
semantic/  语义提取、引脚网表、比对、摘要、跨源补全、封装焊盘
render/    SVG 渲染                            ← 依赖 semantic
electrical/ 电路工作点复核：网表装配 + MNA 求解 + 波形结论  ← 依赖 semantic
iterate/   快照、版本链、影响面判定、改动前预演  ← 依赖 semantic + electrical + gate
live/      .eprj2 实时通道                      ← 依赖 eda
eda.js     CLI 调用封装        gate.js  质量门禁
workspace.js  根目录发现 + 按 mtime 失效的工程缓存
server.js  HTTP 装配（路由表）  bin/forge.js  CLI 入口
```

两个入口共用同一套语义层：CLI 与界面的统计口径、比对结果、门禁结论完全一致。
工程解析结果按文件 mtime 缓存——官方参考工程 5 万行，冷解析约 70ms，
命中缓存后一次 `/api/project` 从 33ms 降到 9ms，编辑器写盘后自动失效。

### 界面操作流程

顶部流程条引导五步：**① 选择工程 → ② 查看原理图 / PCB → ③ 设为基准 → ④ 载入改版并比对 → ⑤ 运行质量门禁**

快捷键：`1` 原理图 · `2` PCB · `F` 适应窗口 · `B` 设为基准 · `G` 运行门禁 · `/` 搜索 BOM · 滚轮缩放 · 拖拽平移

---

## 六、测试案例

### 案例 1：官方参考工程结构校验

**输入**：`tests/fixtures/prompt-badge-4layer/`（取自官方教程仓库）
**运行**：`npm test`
**预期**：
- 文件被切分为 58 个文档，恰好 1 个 `SCH_PAGE`，uuid 与 `.eprj3` 清单一致
- 提取出 **294** 个带位号的 BOM 器件，位号唯一
- 位号前缀分布 `LED`=256 / `U`=5 / `C`=17 / `R`=9 / `SW`=3 / `J`=2 / `Y`=1 / `F`=1

这些数字与官方教程的验收清单逐项对应。

### 案例 2：引脚级网表反查

**预期**：`R1` 两侧分别落在 `GND` 与 `CC1`；全页引脚连接率 > 85%。

### 案例 3：语义比对精确检出四类变更

**输入**：`prompt-badge-4layer` 与 `prompt-badge-4layer-variant`
（后者由 `npm run make:variant` 生成：R1 换值、C1 删除、U1 平移）
**预期**：
- `removed` = `["C1"]`
- `electrical` = `["R1"]`，字段 `value` / `supplierPart`
- `placement` = `["U1"]`，字段 `x`
- `connectivity` = `["U1"]`（平移导致引脚脱离导线）

### 案例 4：PCB 提取与渲染

**预期**：295 个带位号器件、走线 > 2000、过孔 > 300、包含 `GND` 网络、识别 TOP / BOTTOM 层。

---

## 七、真实任务验证：555 呼吸灯板

用 `scripts/build-board.js` 等 6 个阶段脚本，通过嘉立创 EDA CLI 真实做出一块板：

**电路**：NE555 慢速无稳态（47 kΩ / 56 kΩ / 22 µF，周期 2.42 s），定时电容三角波
经 Q2 / Q1 达林顿射极负反馈做恒流驱动 LED，电流 0 → 11.7 mA；
TP4056 + Type-C 16P 充电（CC1 / CC2 各接 5.1 kΩ 下拉）；PH2.0 电池座。

| 验证项 | 结果 |
| --- | --- |
| 网表 | 14 个网络与设计完全一致 |
| ERC | 5 项告警，无错误 |
| 布线 | 217 走线 + 12 过孔，飞线 0（全部布通） |
| **DRC** | **通过，0 违规** |
| BOM | 16 行 19 颗料，每颗料都有立创编号 |
| 导出 | Gerber / BOM / 坐标文件 / 3D（OBJ + STEP）齐全 |

**为什么不用「快 PWM + CV 调制」**：555 的 CV 脚内部是 5k-5k-5k 分压（戴维南 3.33 kΩ），
1 MΩ 上拉被压制 300 倍——CV 时间常数只有 3.3 ms 而非设计的 1 s，CV 稳态 2.4708 V 与
2/3·VBAT 的 2.4667 V 仅差 4 mV，输出锁死在 48 Hz / 67% 占空比。**板子根本不会呼吸**，
而 ERC / DRC 全过、飞线为零。这个缺陷由下面的电路工作点复核抓出来。

**LED 换红光**：蓝光 `19-217/BHC-ZL1M2RY/3T` Vf 2.8 V，在 3.7 V 锂电上做模拟恒流
只剩 0.6 V 余量，不够 1.3 V 的达林顿压降；且该型号已停产。改用同封装在售的
`19-217/R6C-AL1M2VY/3T`（Vf 1.95 V），亏电 3.0 V 时 Q1 仍有 0.35 V 的 V_CE 余量。

**DRC 清零的关键**：自动布线始终让走线贴着 USB-C 的开槽区，
加禁布区（`EPCB_PrimitiveRegionRuleType.NO_WIRES`）后重布才清零——见 `scripts/pcb-stage6.js`。

**属性补齐**：用 CLI 放置器件时未传 `properties`，编辑器只写了位号、其余 ATTR 值为 null。
`scripts/patch-schematic-attrs.js` 直接改写 `.esch2` 里的 ATTR 记录补上库属性
（格式已知，且编辑器会重读磁盘改动）。注意 `partId` 记的是**符号名**，
和器件库里的器件名不一定相同，需要别名映射。

**图纸边框不是器件**：新建图纸会自带一个标题栏图符，它也是一条 `COMPONENT` 记录，
位号写成未分配的 `U?`、无引脚、无封装、无值。把它当器件会让原理图比 PCB 多出一颗料，
BOM 与比对结果一起失真。`bomComponents` 因此剔除带 `?` 的位号；
修好后原理图与 PCB 的器件集完全一致（各 19 颗）。

### 布局返工

首版自动布局板框 76 × 51 mm、器件覆盖率 7.3%，走线绕远且大片空板。
`scripts/relayout-v2.js` 按功能成排重排后：

| 指标 | 首版 | 返工后 |
| --- | --- | --- |
| 板框 | 76 × 51 mm（3871 mm²） | **33.0 × 21.0 mm（693 mm²）** |
| 器件覆盖率 | 7.3% | **40.9%** |
| 走线总长 | 503 mm | **241 mm** |
| 最长单段走线 | 25.7 mm | **7.0 mm** |

返工时踩到的坑：J1（USB-C）底部有 23.6 × 51.2 mil 的开槽孔，R7 / R8 压上去会触发 24 条 DRC 违规，
必须避开；旧禁布区残留会挡住新布线，要先清空再重布。

产出位于 `C:\Users\15240\Documents\LCEDA-Pro\projects\555 Breathing LED v2\`：
`BreathingLED-Gerber`、`BreathingLED-BOM.csv`、`BreathingLED-PnP`、
`BreathingLED-3D.obj` + `.mtl`、`BreathingLED-3D.step`。

---

## 八、电路工作点复核

ERC / DRC 查的是**结构**：网表连不连、走线违不违规则。
它们查不出**功能对不对**——原板「不会呼吸」就是个反例，规则全过但电路不工作。

`src/electrical/` 从原理图取器件值、从 PCB 焊盘取引脚编号与网络，建出电路图后
做瞬态仿真（MNA + 后向欧拉 + 分段线性器件模型），再从波形提取结论：

```bash
node bin/forge.js elec <工程.eprj3>     # 有 error 级结论时退出码为 1
```

| 指标 | 原板（不会呼吸） | 新板（已修） |
| --- | --- | --- |
| 主振荡 | 48.31 Hz | **0.40 Hz（周期 2.482 s）** |
| CV 调制网络 | **C4 压差恒定 → error** | 识别为旁路电容，正常 |
| LED 导通占比 | 100.0%，无调制 | **94.9%，有呼吸** |
| 三极管 V_CE 最小 | 0.292 V | 0.595 V |
| 退出码 | **1** | 0 |

检查项都是通用的，不针对具体板子：

- **RC 网络里的电容若电压恒定** → 电阻没能驱动它，这个网络没有在工作（error）
- **LED 全程不导通** → 正向压差始终低于 V_f（error）
- **LED 导通占比 100%** → 没有调制效果（info）
- **三极管 V_CE 过低** → 已进饱和，恒流控制失效（error）
- **无节点周期性摆动** → 电路里有 NE555 却不起振才是 error；
  没有被建模的定时器件（MCU / 晶振 / 振荡器）时只报 info——不能拿没有模型的东西判缺陷
- **节点电压超出合理范围** → 该节点没有直流回路（悬空），读数作废并报 error；
  只连到未建模器件（连接器 / IC 引脚）的节点降级成 info，因为板外通路不在仿真里

建模时踩到的坑：器件引脚顺序不能假设「脚 1 = 阳极」（不同封装焊盘编号相反），
改用电路结构判定——接在驱动管集电极那端是阴极。

**这条链路的三个边界**（都由真实用例逼出来）：

1. **覆盖范围要交代清楚**：结论里带 `coverage`，列出已建模的器件类型与未建模的位号。
   拿掉定时电容做预演时，求解器会在悬空节点上算出 1200 万伏的 V_CE——
   现在这类读数会被标为作废，而不是当成正常值报出去。
2. **规模上限**：求解用稠密高斯消元，每步 O(n³)。超过 150 个未知量直接拒绝并提示按功能模块拆分，
   不让它在 CI 里跑几个小时。
3. **模型覆盖**：只有 R / C / 电压源 / 开关 / NPN / PNP / LED / NE555 有模型。
   数字板上「没有振荡」是正常结论，不是缺陷。

---

## 九、迭代闭环

一条命令跑完一次迭代检查：

```bash
node bin/forge.js check <工程.eprj3>                      # 与上一条迭代记录比
node bin/forge.js check <工程.eprj3> --base <基准.eprj3> --note "换了 R1"
node bin/forge.js history <工程.eprj3>                     # 版本链
```

它做四件事：

1. **快照**：把原理图语义、引脚网表、PCB 几何压成一条自包含记录，落在 `.forge/iterations/`（已 gitignore）。
2. **比对**：与上一条记录（或 `--base`）做原理图 + PCB 两侧语义比对。
   历史链上任意两次都能重新算出差异，不依赖当时的工程文件还在。
3. **按影响面决定重跑**：

   | 检查 | 依赖 | 只有布局改动 | 只有原理图改动 | 无改动 |
   | --- | --- | --- | --- | --- |
   | ERC | 原理图语义 | 跳过 | 重跑 | 跳过 |
   | DRC | PCB 几何 | 重跑 | 跳过 | 跳过 |
   | 电气复核 | 原理图的值 + PCB 反推的引脚网络 | 重跑 | 重跑 | 跳过 |

   电气复核必须重跑的原因是它的网表两侧拼出来的：器件挪了位置，焊盘落到的走线就可能变了。
4. **落盘 + 报告**：记录时间、备注、变更、检查计划、各项结论与最终判定，输出 Markdown；阻断时退出码 1。

**改动前预演**（不动工程文件）：

```bash
node bin/forge.js rehearse <工程.eprj3> --set R1=10k --remove C3
```

在内存里把改动施加到网表上重跑瞬态，对比改动前后的振荡频率、LED 导通占比、三极管 V_CE 与结论集合，
给出 `regression / improvement / neutral / unchanged`。实测：把呼吸灯板的 R1 从 47 kΩ 改成 10 kΩ，
主振荡 0.403 → 0.532 Hz（理论 0.4126 → 0.5377 Hz），结论 neutral；
拿掉定时电容则立刻报出悬空节点与「不起振」，结论 regression——不用上板就知道这个改动不能做。

---

## 十、3D 渲染

成图用的是**嘉立创官方 3D 模型库**导出的模型，不是自行建模：

```bash
# 1. 导出：需在在线模式下用 CLI 取 3D 文件（OBJ + STEP）
#    pcb_ManufactureData.get3DFile('BreathingLED-3D', 'OBJ', ...)
#    产物放到 video/eda3d/

# 2. 渲染
blender --background --python video/render-eda3d.py -- --azimuth 90 --elevation 50 --exposure -2.8
```

| 成图 | 说明 |
| --- | --- |
| `docs/product-555-breathing-led.png` | 2D 成品图，由 `src/render/productSvg.js` 按真实板框渲染 |
| `docs/render-3d-jlc-eda.png` | 3D 实体渲染，Blender Cycles |

**两个必须注意的坑**：

- **在线模式**：`get3DFile` 在 HALF_OFFLINE 下返回 null，只有 ONLINE 才拿得到模型。
- **近裁剪面**：板子只有几厘米，Blender 相机默认 `clip_start = 0.1 m` 会把模型切掉大半，
  表现为「板子偏右 / 只剩一条边 / 整张图全空」。必须显式调小。

脚本按包围盒投影迭代取景，保证板子居中且填满画幅，不依赖手调距离。

---

## 十一、演示视频

演示视频由**真实界面截图**合成，不含任何伪造数据：

```bash
cd video && npm install          # 仅视频工具需要依赖（ffmpeg-static）
node video/make-product.mjs      # 生成 2D 成品图（供视频采集）
node video/make-elec-card.mjs     # 生成电气复核对照卡（内容取自真实复核结果）
node video/capture.mjs           # 无头 Edge 逐帧采集真实界面
node video/assemble.mjs          # ffmpeg 合成 MP4（缓推镜头 + 淡入淡出）
```

界面提供 `?film=<scene>` 演示模式，自动把界面驱动到指定场景并叠加字幕：

| 场景 | 内容 |
| --- | --- |
| `schematic` | 载入官方参考工程（294 器件 / 229 导线 / 74 网络） |
| `pcb` | 切换 PCB 视图（295 器件 / 2475 走线 / 380 过孔） |
| `baseline` | 设为对比基准 |
| `diff` | 语义比对：U1 平移 50 单位，48 个引脚全部断开 |
| `gate` | 运行质量门禁，通过嘉立创 EDA 执行真实 ERC / DRC |
| `board` / `board-pcb` | 555 呼吸灯板 v2 的原理图与 PCB |
| `09d-elec` | 电路工作点复核：原板与新板的结论对照 |

成片共 13 个场景、1 分 49 秒，除界面截图外还插入了 2D 成品图、3D 渲染成图与电气复核对照卡。

场景定义见 `public/film.js`，字幕卡见 `video/cards/`。

---

## 十一·五、案例成品：Flipper One 复刻（真实工程）

三个成品都来自官方公开资料，逐条可查证：

| 成品 | 内容 | 入口 |
| --- | --- | --- |
| 整机外壳 | 官方 `flipperone-mechanics` B.1 STEP 逐零件复刻（CERN-OHL-P v2），三张 Cycles 渲染 | `docs/cases/flipper-one/enclosure/` |
| Debug Probe 完整板 | 50 器件原理图（全连通）、四层 PCB（1237 线/134 孔）、Gerber/BOM/坐标/网表 | `docs/cases/debug-probe/` |
| 主板公开页 | GPIO / M.2 Key B / SIM-eSIM 三页按官方电路在嘉立创EDA落地（56/90/75 线，0 未解析），PDF 合订 | `docs/cases/flipper-one/pages/` |

- 成品页（渲染+图纸+边界一页看完）：`docs/cases/flipper-one/PRODUCT.md`
- 总装清单：`docs/cases/flipper-one/DELIVERABLES.md`
- 主板逆向（架构 + 官方三页 BOM 原表 + 未公开边界）：`docs/cases/flipper-one/MAIN_BOARD_REVERSE.md`
- 官方发布参数对照：`docs/cases/flipper-one/OFFICIAL_DEBUG_PROBE.md`

## 十二、目录结构

```
jlc-forgeflow/
├── server.js                 HTTP 装配与路由表
├── bin/forge.js              CLI 入口（stats / snapshot / pcb / diff / gate / elec / check / history / rehearse）
├── src/
│   ├── eda.js                CLI 调用封装（统一 JSON 信封）
│   ├── gate.js               质量门禁（真实 ERC / DRC）
│   ├── workspace.js          根目录发现 + 工程缓存
│   ├── live/                 .eprj2 实时提取通道（编辑器脚本 + 适配器）
│   ├── format/               eprj3 行格式、文档切分、工程装载
│   ├── semantic/             原理图 / PCB 语义提取、引脚网表、语义比对、摘要、跨源补全、封装焊盘
│   ├── electrical/           电路工作点复核：网表装配、MNA 瞬态求解、波形结论提取
│   ├── iterate/              迭代闭环：快照、版本链落盘、影响面判定、改动前预演、报告
│   └── render/               原理图 / PCB 的 SVG 渲染
├── public/                   可视化界面（含 ?film= 演示模式）
├── scripts/                  建板脚本（6 阶段 + 精细布局）、导出脚本与改版工程生成器
├── docs/                     成品图与 3D 渲染成图
├── tests/                    测试与官方参考工程夹具
└── video/                    演示视频与 3D 渲染工具（独立依赖）
```

---

## 十三、许可

MIT
