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
| **Forge Live** | `.eprj2` 实时通道：复用已打开的编辑器会话读出图元，绕开无法离线解码的限制 |
| **Forge Studio** | 可视化界面：原理图 / PCB 渲染、器件检查器、BOM 筛选、语义比对面板、门禁面板 |

---

## 五、运行

环境要求：Node.js >= 20（**零依赖**）；门禁功能需要嘉立创 EDA 专业版 4.1.118+ 且编辑器运行中。

```bash
# 启动可视化界面
npm start                     # http://127.0.0.1:4173

# 命令行
node bin/forge.js stats tests/fixtures/prompt-badge-4layer/prompt-badge-4layer.eprj3
node bin/forge.js snapshot tests/fixtures/prompt-badge-4layer/prompt-badge-4layer.eprj3

# 测试
npm test                      # 11 个测试

# 生成改版测试工程（用于端到端验证语义比对）
npm run make:variant
```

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

**电路**：NE555 无稳态 + 1 MΩ / 1 µF 调制 CV 脚实现呼吸，S8050 驱动 LED；
TP4056 + Type-C 16P 充电（CC1 / CC2 各接 5.1 kΩ 下拉）；PH2.0 电池座。

| 验证项 | 结果 |
| --- | --- |
| 网表 | 13 个网络与设计完全一致 |
| ERC | 5 项告警，无错误 |
| 布线 | 275 走线 + 28 过孔，飞线 0（全部布通） |
| **DRC** | **通过，0 违规** |
| BOM | 14 行，每颗料都有立创编号 |

**DRC 清零的关键**：自动布线始终让走线贴着 USB-C 的开槽区，
加禁布区（`EPCB_PrimitiveRegionRuleType.NO_WIRES`）后重布才清零——见 `scripts/pcb-stage6.js`。

**属性补齐**：用 CLI 放置器件时未传 `properties`，编辑器只写了位号、其余 ATTR 值为 null。
`scripts/patch-schematic-attrs.js` 直接改写 `.esch2` 里的 ATTR 记录补上库属性
（格式已知，且编辑器会重读磁盘改动）。注意 `partId` 记的是**符号名**，
和器件库里的器件名不一定相同，需要别名映射。

产出位于 `C:\Users\15240\Documents\LCEDA-Pro\projects\555 Breathing LED\`：
`BreathingLED-Gerber`、`BreathingLED-BOM.csv`、`BreathingLED-PnP`。

---

## 八、演示视频

演示视频由**真实界面截图**合成，不含任何伪造数据：

```bash
cd video && npm install          # 仅视频工具需要依赖（ffmpeg-static）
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
| `board` / `board-pcb` | 555 呼吸灯板的原理图与 PCB |

场景定义见 `public/film.js`，字幕卡见 `video/cards/`。

---

## 九、目录结构

```
jlc-forgeflow/
├── server.js                 HTTP 服务 + API
├── bin/forge.js              CLI 入口
├── src/
│   ├── eda.js                CLI 调用封装（统一 JSON 信封）
│   ├── gate.js               质量门禁（真实 ERC / DRC）
│   ├── live/                 .eprj2 实时提取通道（编辑器脚本 + 适配器）
│   ├── format/               eprj3 行格式、文档切分、工程装载
│   ├── semantic/             原理图 / PCB 语义提取、引脚网表、语义比对
│   └── render/               原理图 / PCB 的 SVG 渲染
├── public/                   可视化界面（含 ?film= 演示模式）
├── scripts/                  建板脚本（6 阶段）与改版工程生成器
├── tests/                    测试与官方参考工程夹具
└── video/                    演示视频制作工具（独立依赖）
```

---

## 十、许可

MIT
