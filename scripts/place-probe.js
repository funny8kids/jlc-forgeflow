// 把原理图器件落到 PCB：按封装+阻容值建立 位号映射，摆到 board.json 的布局位置，
// 同时把 PCB 与原理图的位号改回设计位号（导入把位号重新编号成了 C34/R55 这类）。
// 用法：node scripts/place-probe.js <sessionId>  （通过 lceda-pro invoke --code-file 执行）

const MM = 39.3700787;
const BOARD_H_MM = 30.0;
const mm2mil = (mm) => mm / 0.0254;
const yMm2mil = (mm) => (mm - BOARD_H_MM) / 0.0254;

const PLAN = [
  ['J2', 4.0, 15.0, 0],
  ['J3', 10.5, 15.0, 0],
  ['U1', 20.0, 15.0, 0],
  ['L1', 15.0, 19.5, 0],
  ['C6', 13.5, 15.0, 90],
  ['C7', 15.0, 10.5, 90],
  ['C9', 17.5, 20.5, 90],
  ['R3', 13.5, 11.5, 90],
  ['C8', 20.0, 20.0, 90],
  ['C10', 24.0, 20.0, 90],
  ['C11', 24.0, 10.0, 90],
  ['C12', 20.0, 10.0, 90],
  ['Y1', 29.0, 16.0, 0],
  ['C3', 27.0, 19.0, 90],
  ['C4', 31.0, 19.0, 90],
  ['R2', 29.0, 13.0, 0],
  ['U3', 33.0, 9.5, 0],
  ['R1', 36.5, 12.0, 90],
  ['R6', 36.5, 9.0, 90],
  ['R7', 26.0, 12.5, 0],
  ['R8', 26.0, 17.5, 0],
  ['J1', 42.5, 15.0, 90],
  ['U2', 39.0, 9.0, 0],
  ['C1', 42.0, 9.0, 90],
  ['C5', 36.0, 6.5, 90],
  ['R11', 39.5, 18.5, 90],
  ['R12', 39.5, 11.5, 90],
  ['SW1', 34.0, 15.0, 0],
  ['SW2', 32.5, 26.8, 0],
  ['SW3', 35.5, 26.8, 0],
  ['D1', 18.0, 24.5, 0],
  ['D2', 22.0, 24.5, 0],
  ['D3', 26.0, 24.5, 0],
  ['D4', 30.0, 24.5, 0],
  ['D10', 38.0, 24.5, 0],
  ['R13', 18.0, 27.5, 90],
  ['R14', 22.0, 27.5, 90],
  ['R15', 26.0, 27.5, 90],
  ['R16', 30.0, 27.5, 90],
  ['R22', 38.0, 27.5, 90],
  ['D5', 18.0, 5.5, 0],
  ['D6', 22.0, 5.5, 0],
  ['D7', 26.0, 5.5, 0],
  ['D8', 30.0, 5.5, 0],
  ['D9', 38.0, 5.5, 0],
  ['R17', 18.0, 2.5, 90],
  ['R18', 22.0, 2.5, 90],
  ['R19', 26.0, 2.5, 90],
  ['R20', 30.0, 2.5, 90],
  ['R21', 38.0, 2.5, 90],
];

const out = { steps: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1) 只保留最后一页原理图
let info = await eda.dmt_Project.getCurrentProjectInfo();
const pages = info.data[0].schematic.page || [];
const keep = pages[pages.length - 1];
for (const p of pages) {
  if (p.uuid === keep.uuid) continue;
  try { await eda.dmt_Schematic.deleteSchematicPage(p.uuid); out.steps.push('del page ' + p.name); } catch (e) { out.steps.push('del page err ' + p.name); }
}
out.keepPage = keep.name;

// 2) 清空 PCB 后重新导入
const pcbUuid = info.data[0].pcb.uuid;
let tabId = await eda.dmt_EditorControl.openDocument(pcbUuid);
await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);
await sleep(1000);
try { await eda.pcb_Document.clearRouting(); } catch (e) {}
const oldIds = await eda.pcb_PrimitiveComponent.getAllPrimitiveId();
for (const id of oldIds || []) { try { await eda.pcb_PrimitiveComponent.delete(id); } catch (e) {} }
await sleep(800);
try { await eda.pcb_Document.importChanges(undefined, true); out.steps.push('import ok'); } catch (e) { out.importErr = String(e.message || e); }
await sleep(800);

// 3) 位号映射：封装 + Value
const comps = await eda.pcb_PrimitiveComponent.getAll();
const items = comps.map((c) => {
  const p = (c.getState_OtherProperty && c.getState_OtherProperty()) || {};
  return {
    id: c.getState_PrimitiveId(),
    des: c.getState_Designator(),
    fp: (c.footprint && c.footprint.name) || '',
    val: String(p.Value || ''),
    x: c.getState_X(),
    y: c.getState_Y(),
  };
});
const byX = (a, b) => a.x - b.x;
const take = (pred, n) => {
  const hits = items.filter(pred).sort(byX);
  return hits.slice(0, n);
};
const map = {}; // oldDes -> newDes
const used = new Set();
const put = (list, names) => {
  list.forEach((it, i) => { if (names[i] && !used.has(names[i])) { map[it.des] = names[i]; used.add(names[i]); } });
};

const fpIs = (it, s) => it.fp.startsWith(s);
put(take((i) => fpIs(i, 'QFN-60'), 1), ['U1']);
put(take((i) => fpIs(i, 'TO-252'), 1), ['U2']);
put(take((i) => fpIs(i, 'TFBGA-24'), 1), ['U3']);
put(take((i) => fpIs(i, 'CRYSTAL-SMD'), 1), ['Y1']);
put(take((i) => fpIs(i, 'IND-SMD'), 1), ['L1']);
put(take((i) => fpIs(i, 'USB-C-SMD'), 1), ['J1']);
put(take((i) => fpIs(i, 'HDR-SMD_14P'), 1), ['J2']);
put(take((i) => fpIs(i, 'HDR-SMD_HX-PM1.27-1X5P'), 1), ['J3']);
put(take((i) => fpIs(i, 'SW-SMD_4P'), 1), ['SW1']);
put(take((i) => fpIs(i, 'SW-SMD_L7.0-W3.5'), 2), ['SW2', 'SW3']);
put(take((i) => fpIs(i, 'LED0603'), 10), ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10']);

// 电阻：1k 分两行（y≈-2515 是 LED 限流，y≈-1837 是 R2/R6）
const r1k = items.filter((i) => fpIs(i, 'R0603') && i.val === '1kΩ');
const rowLow = r1k.filter((i) => i.y < -2000).sort(byX);
const rowHigh = r1k.filter((i) => i.y >= -2000).sort(byX);
put(rowLow, ['R13', 'R14', 'R15', 'R16', 'R17', 'R18', 'R19', 'R20', 'R21', 'R22']);
put(rowHigh, ['R2', 'R6']);
put(take((i) => fpIs(i, 'R0603') && i.val === '10kΩ', 1), ['R1']);
put(take((i) => fpIs(i, 'R0603') && i.val === '270Ω', 2), ['R7', 'R8']);
put(take((i) => fpIs(i, 'R0603') && i.val === '5.1kΩ', 2), ['R11', 'R12']);
put(take((i) => fpIs(i, 'R0402'), 1), ['R3']);

// 电容
put(take((i) => fpIs(i, 'C0805'), 2), ['C1', 'C5']);
put(take((i) => fpIs(i, 'C0603') && i.val === '15pF', 2), ['C3', 'C4']);
put(take((i) => fpIs(i, 'C0603') && i.val === '100nF', 4), ['C8', 'C10', 'C11', 'C12']);
put(take((i) => fpIs(i, 'C0402'), 3), ['C6', 'C7', 'C9']);

out.mapped = Object.keys(map).length;
const missing = PLAN.map((p) => p[0]).filter((n) => !used.has(n));
out.unmapped = missing;

// 4) 摆放 + 改位号
const pos = Object.fromEntries(PLAN.map(([ref, x, y, rot]) => [ref, { x, y, rot }]));
const rev = Object.fromEntries(Object.entries(map).map(([o, n]) => [n, o]));
const placeErr = [];
let placed = 0;
for (const [ref, p] of Object.entries(pos)) {
  const oldDes = rev[ref];
  const it = items.find((i) => i.des === oldDes);
  if (!it) { placeErr.push(ref + ': no match'); continue; }
  try {
    await eda.pcb_PrimitiveComponent.modify(it.id, {
      x: mm2mil(p.x), y: yMm2mil(p.y), rotation: p.rot, designator: ref,
    });
    placed++;
  } catch (e) { placeErr.push(ref + ': ' + String(e.message || e)); }
}
out.placed = placed;
out.placeErr = placeErr.slice(0, 10);
await eda.pcb_Document.save();

// 5) 原理图同步改位号
try {
  const schTab = await eda.dmt_EditorControl.openDocument(keep.uuid);
  await eda.dmt_EditorControl.waitForDocumentReady(schTab, 60000);
  await sleep(800);
  const schComps = await eda.sch_PrimitiveComponent.getAll();
  let renamed = 0;
  for (const c of schComps) {
    const d = c.designator;
    if (map[d]) {
      try { await eda.sch_PrimitiveComponent.modify(c.primitiveId, { designator: map[d] }); renamed++; } catch (e) { out.schRenameErr = String(e.message || e); break; }
    }
  }
  out.schRenamed = renamed;
} catch (e) {
  out.schErr = String(e.message || e);
}

// 6) 回到 PCB，布线 + DRC
tabId = await eda.dmt_EditorControl.openDocument(pcbUuid);
await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);
await sleep(800);
try { await eda.pcb_Document.clearRouting(); } catch (e) {}
try {
  const { jobId } = await eda.pcb_Document.startAutoRouting({ optimization: 2 });
  for (let i = 0; i < 900; i++) {
    const st = await eda.pcb_Document.getAutoJobStatus(jobId);
    if (st && ['completed', 'failed', 'canceled'].includes(st.state)) { out.route = st.state; break; }
    await sleep(1000);
  }
} catch (e) { out.routeErr = String(e.message || e); }

try {
  out.drcPassed = await eda.pcb_Drc.check(true, false, false);
  const r = await eda.pcb_Drc.getDrcResult();
  out.drc = { state: r && r.state, total: r && r.totalCount };
} catch (e) { out.drcErr = String(e.message || e); }

out.tracks = (await eda.pcb_PrimitiveLine.getAll()).length;
out.vias = (await eda.pcb_PrimitiveVia.getAll()).length;
const rat = await eda.pcb_Document.getRatlines();
out.ratlines = rat && rat.total;
await eda.pcb_Document.save();
return out;
