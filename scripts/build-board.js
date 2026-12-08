// 通过嘉立创 EDA CLI 创建「555 呼吸灯板」工程：锂电池供电 + Type-C 充电。
// 用法：node scripts/build-board.js <sessionId>
// 依赖：编辑器已打开且 lceda-pro 可用。

const LIB = '0819f05c4eef4c71ace90d822a990e87';

// A4 图纸 = 1169 x 827（10 mil 单位），标题栏占 x 459-1169 / y 0-190。
const PLAN = [
  ['J1', 'TYPE-C 16PIN 2MD(073)', 110, 680, 0],
  ['C1', 'CL21A106KAYNNNE_C15850', 230, 680, 0],
  ['R7', '0603WAF5101T5E', 310, 680, 90],
  ['R8', '0603WAF5101T5E', 380, 680, 90],
  ['U2', 'TP4056-42-ESOP8', 500, 680, 0],
  ['C2', 'CL21A106KAYNNNE_C15850', 640, 680, 0],
  ['R6', '0603WAF1001T5E', 740, 680, 0],
  ['J2', 'B2B-PH-K-S(LF)(SN)', 850, 680, 0],
  ['C5', 'CC0603KRX7R9BB104', 960, 680, 0],
  ['D1', '19-217/BHC-ZL1M2RY/3T', 1080, 680, 0],
  ['U1', 'NE555P', 160, 430, 0],
  ['R1', '0603WAF1002T5E', 290, 430, 90],
  ['R2', '0603WAF1002T5E', 360, 430, 90],
  ['C3', 'CL10A105KB8NNNC', 430, 430, 90],
  ['R3', '0603WAF1004T5E', 500, 430, 90],
  ['C4', 'CL10A105KB8NNNC', 570, 430, 90],
  ['R4', '0603WAF1001T5E', 640, 430, 90],
  ['Q1', 'S8050 J3Y(RANGE:200-350)', 720, 430, 0],
  ['R5', '0603WAF1000T5E', 800, 430, 90],
];

// 引脚 → 网络。索引对应 getGeometry 返回的顺序。
const NETS = [
  ['J1', 0, 'GND'], ['J1', 1, 'VBUS'], ['J1', 3, 'CC1'], ['J1', 9, 'CC2'],
  ['J1', 10, 'VBUS'], ['J1', 11, 'GND'], ['J1', 12, 'GND'], ['J1', 13, 'GND'],
  ['U2', 0, 'VBAT'], ['U2', 1, 'GND'], ['U2', 2, 'PROG'], ['U2', 3, 'GND'],
  ['U2', 4, 'VBUS'], ['U2', 5, 'VBUS'], ['U2', 8, 'GND'],
  ['U1', 0, 'GND'], ['U1', 1, 'TIMING'], ['U1', 2, 'OUT'], ['U1', 3, 'VBAT'],
  ['U1', 4, 'CV'], ['U1', 5, 'TIMING'], ['U1', 6, 'DISCH'], ['U1', 7, 'VBAT'],
  ['Q1', 0, 'LED_N'], ['Q1', 1, 'BASE'], ['Q1', 2, 'GND'],
  ['D1', 0, 'LED_A'], ['D1', 1, 'LED_N'],
  ['R1', 0, 'VBAT'], ['R1', 1, 'DISCH'],
  ['R2', 0, 'DISCH'], ['R2', 1, 'TIMING'],
  ['C3', 0, 'TIMING'], ['C3', 1, 'GND'],
  ['R3', 0, 'VBAT'], ['R3', 1, 'CV'],
  ['C4', 0, 'CV'], ['C4', 1, 'GND'],
  ['R4', 0, 'OUT'], ['R4', 1, 'BASE'],
  ['R5', 0, 'VBAT'], ['R5', 1, 'LED_A'],
  ['C1', 0, 'VBUS'], ['C1', 1, 'GND'],
  ['C2', 0, 'VBAT'], ['C2', 1, 'GND'],
  ['C5', 0, 'VBAT'], ['C5', 1, 'GND'],
  ['J2', 0, 'VBAT'], ['J2', 1, 'GND'],
  ['R6', 0, 'PROG'], ['R6', 1, 'GND'],
  ['R7', 0, 'CC1'], ['R7', 1, 'GND'],
  ['R8', 0, 'CC2'], ['R8', 1, 'GND'],
];

const STUB = 20;
const DIR = { left: [-STUB, 0], right: [STUB, 0], top: [0, STUB], bottom: [0, -STUB] };

const out = { steps: [] };

// 1) 清掉同名草稿工程
try {
  for (const u of await eda.dmt_Project.getAllProjectsUuid()) {
    const info = await eda.dmt_Project.getProjectInfo(u);
    if (info && info.name === 'breathing-led-555') {
      await eda.dmt_Project.deleteProject(u);
      out.steps.push('deleted ' + u);
    }
  }
} catch (e) {
  out.delErr = String(e.message || e);
}

// 2) 新建工程
let uuid;
for (let i = 0; i < 3 && !uuid; i++) {
  uuid = await eda.dmt_Project.createProject(
    '555 Breathing LED', 'breathing-led-555', undefined, undefined,
    '锂电池供电 555 呼吸灯板，Type-C 充电', undefined, EDMT_ProjectFileFormat.EPRJ3,
  );
  if (!uuid) await new Promise((r) => setTimeout(r, 1500));
}
out.projectUuid = uuid;
if (!uuid) return out;

await eda.dmt_Project.openProject(uuid);
await eda.dmt_Project.waitForReady();
const schUuid = await eda.dmt_Schematic.createSchematic();
const pageUuid = await eda.dmt_Schematic.createSchematicPage(schUuid);
const pcbUuid = await eda.dmt_Pcb.createPcb();
await eda.dmt_Board.createBoard(schUuid, pcbUuid);
await eda.dmt_Project.waitForReady();

const info = await eda.dmt_Project.getCurrentProjectInfo();
const ctx = {
  projectId: info.uuid,
  schematicName: info.data[0].schematic.name,
  pageName: info.data[0].schematic.page[0].name,
};
out.ctx = ctx;

// 3) A4 图框
const frames = await eda.lib_Device.search('Drawing-Symbol_A4');
const frame = (frames || []).find((i) => i.name === 'Drawing-Symbol_A4');
if (frame) {
  const r = await eda.sch_SourcePrimitiveComponent.add({
    ...ctx, libraryUuid: frame.libraryUuid, name: frame.name,
    x: 0, y: 0, designator: 'U?', rotation: 0, mirror: false,
  });
  out.frame = r.ok ? r.value.primitiveId : JSON.stringify(r.error);
}

// 4) 放置器件并抓取引脚几何
const pins = {};
const placeErr = [];
for (const [ref, name, x, y, rotation] of PLAN) {
  const r = await eda.sch_SourcePrimitiveComponent.add({
    ...ctx, libraryUuid: LIB, name, x, y, designator: ref, rotation, mirror: false,
  });
  if (!r.ok) { placeErr.push(ref + ': ' + JSON.stringify(r.error)); continue; }
  const g = await eda.sch_SourcePin.getGeometry({ ...ctx, primitiveId: r.value.primitiveId });
  if (!g.ok) { placeErr.push(ref + ' pins: ' + JSON.stringify(g.error)); continue; }
  pins[ref] = (g.value || []).map((p) => ({ x: p.x, y: p.y, s: p.side }));
}
out.placeErr = placeErr;
out.pinCounts = Object.fromEntries(Object.entries(pins).map(([k, v]) => [k, v.length]));

// 5) 每个引脚拉线桩 + 网络标签
const wErr = [];
let wires = 0;
let labels = 0;
for (const [ref, idx, net] of NETS) {
  const pin = pins[ref] && pins[ref][idx];
  if (!pin) { wErr.push(ref + '[' + idx + '] 无几何'); continue; }
  const [dx, dy] = DIR[pin.s] || [STUB, 0];
  const ex = pin.x + dx;
  const ey = pin.y + dy;

  const w = await eda.sch_SourcePrimitiveWire.add({ ...ctx, line: [pin.x, pin.y, ex, ey], net });
  if (!w.ok) { wErr.push(ref + '[' + idx + '] wire ' + JSON.stringify(w.error)); continue; }
  wires++;

  const l = await eda.sch_SourcePrimitiveAttribute.addNetLabel({ ...ctx, net, x: ex, y: ey, rotation: 0, mirror: false });
  if (!l.ok) { wErr.push(ref + '[' + idx + '] label ' + JSON.stringify(l.error)); continue; }
  labels++;
}
out.wires = wires;
out.labels = labels;
out.wErr = wErr.slice(0, 15);

await eda.sch_SourceDocument.waitForPersistReady({ projectId: ctx.projectId, timeoutMs: 60000 });

// 6) ERC
const tabId = await eda.dmt_EditorControl.openDocument(info.data[0].schematic.page[0].uuid);
await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);
await eda.sch_Document.waitForAllDocsConsistent();
const violations = await eda.sch_Drc.check(true, false, true);
const byRule = {};
for (const v of violations || []) byRule[v.rule] = (byRule[v.rule] || 0) + 1;
out.erc = { total: (violations || []).length, byRule };

return out;
