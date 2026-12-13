// 通过嘉立创 EDA CLI 创建「Flipper One Debug Probe 重建」工程的原理图。
// 用法：node scripts/build-debug-probe.js <sessionId>
// 依赖：编辑器已打开且 lceda-pro 可用。
//
// 与 build-board.js 的差别：网络按**引脚名**连接，不按下标。
// 库符号的引脚顺序我们无法事先假设，按名字解析才能保证接对。
//
// 器件名目前是占位，编辑器恢复后要先跑器件库检索把 DEVICE 表填实（见 docs/cases/debug-probe/BOM.md）。

const LIB = '0819f05c4eef4c71ace90d822a990e87';

// 器件名取自编辑器器件库检索（系统库 0819f05c...）；带 _C 后缀的是立创商城收录版本
const DEVICE = {
  U1: 'RP2350A_C42411118',
  U2: 'NCP1117DT33T5G',
  U3: 'W25Q128JVBIQ',
  Y1: 'ABM8-272-T3_C20625731',
  L1: 'AOTA-B201610S3R3-101-T',
  J1: 'TYPE-C 16PIN 2MD(073)',
  J2: 'HX PM1.27-2x7P TP',
  J3: 'HX PM1.27-1x5P TP-YQ',
  SW1: 'TS-1187A-B-A-B',
  SW2: '按键3X6侧按键(带定位柱)',
  LED: '19-217/R6C-AL1M2VY/3T',
  R_1K: '0603WAF1001T5E',
  R_5K1: '0603WAF5101T5E',
  R_10K: '0603WAF1002T5E',
  R_27: 'RC0603FR-0727RL',
  R_33_0402: '0402WGF330JTCE',
  C_100N: 'CC0603KRX7R9BB104',
  C_10U: 'CL21A106KAYNNNE',
  C_15P: '0603CG150J500NT',
  C_4U7_0402: '0402X475M6R3NT',
};

// A4 图纸 = 1169 x 827（10 mil），标题栏占 x 459-1169 / y 0-190，器件避开这一块。
const PLAN = [
  ['U1', DEVICE.U1, 220, 640, 0],
  ['U2', DEVICE.U2, 520, 640, 0],
  ['U3', DEVICE.U3, 700, 640, 0],
  ['Y1', DEVICE.Y1, 860, 640, 0],
  ['L1', DEVICE.L1, 980, 640, 0],

  ['J1', DEVICE.J1, 130, 380, 0],
  ['J2', DEVICE.J2, 360, 430, 0],
  ['J3', DEVICE.J3, 560, 430, 0],
  ['SW1', DEVICE.SW1, 700, 430, 0],
  ['SW2', DEVICE.SW2, 820, 430, 0],
  ['SW3', DEVICE.SW2, 1000, 430, 0],

  ['D1', DEVICE.LED, 120, 300, 0],
  ['D2', DEVICE.LED, 220, 300, 0],
  ['D3', DEVICE.LED, 320, 300, 0],
  ['D4', DEVICE.LED, 420, 300, 0],
  ['D5', DEVICE.LED, 520, 300, 0],
  ['D6', DEVICE.LED, 620, 300, 0],
  ['D7', DEVICE.LED, 720, 300, 0],
  ['D8', DEVICE.LED, 820, 300, 0],
  ['D9', DEVICE.LED, 920, 300, 0],
  ['D10', DEVICE.LED, 1020, 300, 0],

  ['R13', DEVICE.R_1K, 120, 230, 0],
  ['R14', DEVICE.R_1K, 220, 230, 0],
  ['R15', DEVICE.R_1K, 320, 230, 0],
  ['R16', DEVICE.R_1K, 420, 230, 0],
  ['R17', DEVICE.R_1K, 520, 230, 0],
  ['R18', DEVICE.R_1K, 620, 230, 0],
  ['R19', DEVICE.R_1K, 720, 230, 0],
  ['R20', DEVICE.R_1K, 820, 230, 0],
  ['R21', DEVICE.R_1K, 920, 230, 0],
  ['R22', DEVICE.R_1K, 1020, 230, 0],

  ['R1', DEVICE.R_10K, 120, 540, 0],
  ['R2', DEVICE.R_1K, 200, 540, 0],
  ['R3', DEVICE.R_33_0402, 280, 540, 0],
  ['R6', DEVICE.R_1K, 360, 540, 0],
  ['R7', DEVICE.R_27, 440, 540, 0],
  ['R8', DEVICE.R_27, 520, 540, 0],
  ['R11', DEVICE.R_5K1, 600, 540, 0],
  ['R12', DEVICE.R_5K1, 680, 540, 0],

  ['C1', DEVICE.C_10U, 780, 540, 0],
  ['C3', DEVICE.C_15P, 860, 540, 0],
  ['C4', DEVICE.C_15P, 940, 540, 0],
  ['C5', DEVICE.C_10U, 1020, 540, 0],
  ['C6', DEVICE.C_4U7_0402, 120, 760, 0],
  ['C7', DEVICE.C_4U7_0402, 200, 760, 0],
  ['C9', DEVICE.C_4U7_0402, 280, 760, 0],
  ['C8', DEVICE.C_100N, 360, 760, 0],
  ['C10', DEVICE.C_100N, 440, 760, 0],
  ['C11', DEVICE.C_100N, 520, 760, 0],
  ['C12', DEVICE.C_100N, 600, 760, 0],
];

// [位号, 引脚名, 网络]。引脚名以库符号实际命名为准，解析失败时脚本会 dump 引脚信息。
// 引脚名的大小写与前缀（如 GPIO0 / IO0）以 dump 结果为准，见 resolvePin()。
const NETS = [
  // 电源与地（同名引脚全部连接：VBUS/GND 在 USB-C 上各有两脚）
  ['J1', 'VBUS', 'VBUS'], ['J1', 'GND', 'GND'], ['J1', 'EH', 'GND'],
  ['J1', 'CC1', 'CC1'], ['J1', 'CC2', 'CC2'],
  ['J1', 'Dp1', 'USB_DP'], ['J1', 'Dp2', 'USB_DP'],
  ['J1', 'Dn1', 'USB_DM'], ['J1', 'Dn2', 'USB_DM'],
  ['U2', 'INPUT', 'VBUS'], ['U2', 'ADJ/GND', 'GND'], ['U2', 'OUTPUT', '3V3'],
  ['C1', '1', 'VBUS'], ['C1', '2', 'GND'],
  ['C5', '1', '3V3'], ['C5', '2', 'GND'],
  ['R3', '1', '3V3'], ['R3', '2', 'VREG_AVDD'],
  ['L1', '1', 'VREG_LX'], ['L1', '2', 'VREG_FB'],
  ['C6', '1', '3V3'], ['C6', '2', 'GND'],
  ['C7', '1', 'VREG_FB'], ['C7', '2', 'GND'],
  ['C9', '1', 'VREG_AVDD'], ['C9', '2', 'GND'],
  ['C8', '1', '3V3'], ['C8', '2', 'GND'],
  ['C10', '1', '3V3'], ['C10', '2', 'GND'],
  ['C11', '1', '3V3'], ['C11', '2', 'GND'],
  ['C12', '1', '3V3'], ['C12', '2', 'GND'],
  ['R1', '1', '3V3'], ['R1', '2', 'QSPI_SS'],
  ['R11', '1', 'CC1'], ['R11', '2', 'GND'],
  ['R12', '1', 'CC2'], ['R12', '2', 'GND'],

  // 主控电源：DVDD 是片内稳压的 1.1V 内核电源（官方网络名 DVDD_1V1），不是 3V3
  ['U1', 'IOVDD', '3V3'], ['U1', 'DVDD', 'VREG_FB'], ['U1', 'QSPI_IOVDD', '3V3'],
  ['U1', 'ADC_AVDD', '3V3'], ['U1', 'USB_OTP_VDD', '3V3'], ['U1', 'GND', 'GND'],
  ['U1', 'VREG_VIN', '3V3'], ['U1', 'VREG_AVDD', 'VREG_AVDD'],
  ['U1', 'VREG_LX', 'VREG_LX'], ['U1', 'VREG_FB', 'VREG_FB'], ['U1', 'VREG_PGND', 'GND'],

  // USB
  ['U1', 'USB_DP', 'USB_DP_CHIP'], ['U1', 'USB_DM', 'USB_DM_CHIP'],
  ['R7', '1', 'USB_DP'], ['R7', '2', 'USB_DP_CHIP'],
  ['R8', '1', 'USB_DM'], ['R8', '2', 'USB_DM_CHIP'],

  // 晶振（Y1 的 2/4 脚是外壳地）
  ['U1', 'XIN', 'XIN'], ['U1', 'XOUT', 'XOUT'],
  ['R2', '1', 'XIN'], ['R2', '2', 'XTAL'],
  ['Y1', '1', 'XOUT'], ['Y1', '3', 'XTAL'],
  ['Y1', '2', 'GND'], ['Y1', '4', 'GND'],
  ['C3', '1', 'XIN'], ['C3', '2', 'GND'],
  ['C4', '1', 'XOUT'], ['C4', '2', 'GND'],

  // QSPI Flash：W25Q128JVBIQ 的 BGA 焊球名
  ['U1', 'QSPI_SS', 'QSPI_SS'], ['U1', 'QSPI_SCLK', 'QSPI_SCK'],
  ['U1', 'QSPI_SD0', 'QSPI_SD0'], ['U1', 'QSPI_SD1', 'QSPI_SD1'],
  ['U1', 'QSPI_SD2', 'QSPI_SD2'], ['U1', 'QSPI_SD3', 'QSPI_SD3'],
  ['U3', 'CS#', 'QSPI_SS'], ['U3', 'CLK', 'QSPI_SCK'],
  ['U3', 'DI(IO0)', 'QSPI_SD0'], ['U3', 'DO(IO1)', 'QSPI_SD1'],
  ['U3', 'WP#(IO2)', 'QSPI_SD2'], ['U3', 'HOLD#(IO3)', 'QSPI_SD3'],
  ['U3', 'VCC', '3V3'], ['U3', 'GND', 'GND'], ['U3', 'RESET#', '3V3'],
  ['R6', '1', 'QSPI_SS'], ['R6', '2', 'BOOT_BTN'],

  // debug 口
  ['J2', '1', '3V3_MCU_PWR'], ['J2', '2', 'MCU_RESET'], ['J2', '3', 'MCU_SWD_CLK'],
  ['J2', '4', 'MCU_SWD_IO'], ['J2', '5', 'MCU_UART_TX'], ['J2', '6', 'MCU_UART_RX'],
  ['J2', '7', 'MCU_GPIO41'], ['J2', '8', 'MCU_GPIO40'], ['J2', '9', 'CPU_RESET'],
  ['J2', '10', 'CPU_UART_TX'], ['J2', '11', 'CPU_UART_RX'], ['J2', '12', 'CPU_GPIO0_D2'],
  ['J2', '13', 'CPU_GPIO0_D3'], ['J2', '14', 'GND'],
  ['J3', '1', 'MCU_GPIO41'], ['J3', '2', 'MCU_GPIO40'], ['J3', '3', 'CPU_GPIO0_D2'],
  ['J3', '4', 'CPU_GPIO0_D3'], ['J3', '5', 'GND'],

  // 主控 GPIO（固件里的映射）
  ['U1', 'GPIO0', 'MCU_UART_RX'], ['U1', 'GPIO1', 'MCU_UART_TX'],
  ['U1', 'GPIO2', 'MCU_SWD_CLK'], ['U1', 'GPIO3', 'MCU_SWD_IO'],
  ['U1', 'GPIO4', 'CPU_UART_RX'], ['U1', 'GPIO5', 'CPU_UART_TX'],
  ['U1', 'GPIO7', 'CPU_RESET'], ['U1', 'GPIO8', 'MCU_RESET'],
  ['U1', 'GPIO10', 'CPU_GPIO0_D3'], ['U1', 'GPIO11', 'CPU_GPIO0_D2'],
  ['U1', 'GPIO12', 'MCU_GPIO40'], ['U1', 'GPIO13', 'MCU_GPIO41'],
  ['U1', 'GPIO20', 'PROBE_IO20'],

  // 按键：只接 1/2 两脚（左右两侧），3/4 是同侧内部短接脚，留空
  ['SW1', '1', 'CPU_RESET'], ['SW1', '2', 'GND'],
  ['SW2', '1', 'MCU_RESET'], ['SW2', '2', 'GND'],
  ['SW3', '1', 'BOOT_BTN'], ['SW3', '2', 'GND'],

  // LED：阳极接限流电阻，阴极（C）接地
  ['R13', '1', 'MCU_GPIO41'], ['R13', '2', 'LED1_A'], ['D1', 'A', 'LED1_A'], ['D1', 'C', 'GND'],
  ['R14', '1', 'MCU_GPIO40'], ['R14', '2', 'LED2_A'], ['D2', 'A', 'LED2_A'], ['D2', 'C', 'GND'],
  ['R15', '1', 'MCU_UART_TX'], ['R15', '2', 'LED3_A'], ['D3', 'A', 'LED3_A'], ['D3', 'C', 'GND'],
  ['R16', '1', 'MCU_UART_RX'], ['R16', '2', 'LED4_A'], ['D4', 'A', 'LED4_A'], ['D4', 'C', 'GND'],
  ['R17', '1', 'CPU_GPIO0_D2'], ['R17', '2', 'LED5_A'], ['D5', 'A', 'LED5_A'], ['D5', 'C', 'GND'],
  ['R18', '1', 'CPU_GPIO0_D3'], ['R18', '2', 'LED6_A'], ['D6', 'A', 'LED6_A'], ['D6', 'C', 'GND'],
  ['R19', '1', 'CPU_UART_TX'], ['R19', '2', 'LED7_A'], ['D7', 'A', 'LED7_A'], ['D7', 'C', 'GND'],
  ['R20', '1', 'CPU_UART_RX'], ['R20', '2', 'LED8_A'], ['D8', 'A', 'LED8_A'], ['D8', 'C', 'GND'],
  ['R21', '1', '3V3_MCU_PWR'], ['R21', '2', 'LED9_A'], ['D9', 'A', 'LED9_A'], ['D9', 'C', 'GND'],
  ['R22', '1', 'PROBE_IO20'], ['R22', '2', 'LED10_A'], ['D10', 'A', 'LED10_A'], ['D10', 'C', 'GND'],
];

// 线桩 10：器件间距 80 时相邻线桩端点相距 20，不会重合丢标签
const STUB = 10;
const DIR = { left: [-STUB, 0], right: [STUB, 0], top: [0, STUB], bottom: [0, -STUB] };
// 标签朝外：左侧引脚的标签向左展开，右侧向右，上下同理，避免相邻标签压字
const LABEL_ROT = { left: 180, right: 0, top: 90, bottom: 270 };

const out = { steps: [] };

// 这版编辑器的 createProject 静默失败，改为在**当前打开的工程**里新建一页原理图重建。
// 每次运行开新页，旧页保留，互不干扰。
await eda.dmt_Project.waitForReady();
let info = await eda.dmt_Project.getCurrentProjectInfo();
if (!info || !info.data || !info.data.find((b) => b.schematic)) {
  out.error = 'no project open in editor';
  return out;
}
const schUuid = info.data.find((b) => b.schematic).schematic.uuid;
const newPage = await eda.dmt_Schematic.createSchematicPage(schUuid);
out.newPage = newPage;
await eda.dmt_Project.waitForReady();

info = await eda.dmt_Project.getCurrentProjectInfo();
const mine = (info?.data ?? []).find((b) => b.schematic?.uuid === schUuid) ?? info?.data?.[0];
if (!mine) {
  out.error = 'no board bound to project';
  return out;
}
const pages = mine.schematic.page || [];
const page = pages.find((p) => p.uuid === newPage) ?? pages[pages.length - 1];
const ctx = {
  projectId: info.uuid,
  schematicName: mine.schematic.name,
  pageName: page.name,
};
out.ctx = ctx;

// A4 图框
const frames = await eda.lib_Device.search('Drawing-Symbol_A4');
const frame = (frames || []).find((i) => i.name === 'Drawing-Symbol_A4');
if (frame) {
  const r = await eda.sch_SourcePrimitiveComponent.add({
    ...ctx, libraryUuid: frame.libraryUuid, name: frame.name,
    x: 0, y: 0, designator: 'U?', rotation: 0, mirror: false,
  });
  out.frame = r.ok ? r.value.primitiveId : JSON.stringify(r.error);
}

// 放置器件并抓引脚
const pins = {};
const placeErr = [];
const pinDump = {};
for (const [ref, name, x, y, rotation] of PLAN) {
  const r = await eda.sch_SourcePrimitiveComponent.add({
    ...ctx, libraryUuid: LIB, name, x, y, designator: ref, rotation, mirror: false,
  });
  if (!r.ok) { placeErr.push(ref + ': ' + JSON.stringify(r.error)); continue; }
  const g = await eda.sch_SourcePin.getGeometry({ ...ctx, primitiveId: r.value.primitiveId });
  if (!g.ok) { placeErr.push(ref + ' pins: ' + JSON.stringify(g.error)); continue; }
  pins[ref] = (g.value || []).map((p) => ({ ...p }));
  // 全量 dump 引脚对象，先确认名称字段到底叫什么
  pinDump[ref] = pins[ref].slice(0, 6).map((p) => JSON.stringify(p));
}
out.placeErr = placeErr;
out.pinCounts = Object.fromEntries(Object.entries(pins).map(([k, v]) => [k, v.length]));
out.pinDump = pinDump;

// 按引脚名解析：优先 name / pinName / number 字段，忽略大小写与常见前缀差异。
// 返回**所有**同名引脚：IOVDD 有 6 个、DVDD 有 3 个、USB-C 的 VBUS/GND 各有 2 个，必须全接。
function resolvePins(ref, want) {
  const list = pins[ref];
  if (!list) return [];
  const norm = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const target = norm(want);
  const hits = [];
  for (const p of list) {
    for (const key of ['pinName', 'name', 'number', 'pinNumber', 'id']) {
      if (p[key] !== undefined && norm(p[key]) === target) { hits.push(p); break; }
    }
  }
  return hits;
}

// 每个引脚拉线桩 + 网络标签
const wErr = [];
let wires = 0;
let labels = 0;
const unresolved = {};
for (const [ref, pinName, net] of NETS) {
  const matched = resolvePins(ref, pinName);
  if (!matched.length) {
    (unresolved[ref] ??= []).push(pinName);
    continue;
  }
  for (const pin of matched) {
    const [dx, dy] = DIR[pin.side] ?? [STUB, 0];
    const ex = pin.x + dx;
    const ey = pin.y + dy;

    const w = await eda.sch_SourcePrimitiveWire.add({ ...ctx, line: [pin.x, pin.y, ex, ey], net });
    if (!w.ok) { wErr.push(ref + '.' + pinName + ' wire ' + JSON.stringify(w.error)); continue; }
    wires++;

    const l = await eda.sch_SourcePrimitiveAttribute.addNetLabel({ ...ctx, net, x: ex, y: ey, rotation: LABEL_ROT[pin.side] ?? 0, mirror: false });
    if (!l.ok) { wErr.push(ref + '.' + pinName + ' label ' + JSON.stringify(l.error)); continue; }
    labels++;
  }
}
out.wires = wires;
out.labels = labels;
out.wErr = wErr.slice(0, 20);
out.unresolved = unresolved;

await eda.sch_SourceDocument.waitForPersistReady({ projectId: ctx.projectId, timeoutMs: 60000 });

// ERC
const tabId = await eda.dmt_EditorControl.openDocument(page.uuid);
await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);
await eda.sch_Document.waitForAllDocsConsistent();
const violations = await eda.sch_Drc.check(true, false, true);
const byRule = {};
for (const v of violations || []) byRule[v.rule] = (byRule[v.rule] || 0) + 1;
out.erc = { total: (violations || []).length, byRule };

return out;
