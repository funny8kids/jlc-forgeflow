// 新 PCB（a924b6e8）摆放 + 布线：器件位号已是目标位号，直接按 board.json 坐标摆。
const out = { steps: [], errors: [] };
const mm2mil = (mm) => mm / 0.0254;
const yMm2mil = (mm) => (mm - 34.0) / 0.0254;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PLAN = [
  ['J2', 4.0, 15.0, 0], ['J3', 10.5, 15.0, 0], ['U1', 20.0, 15.0, 0],
  ['L1', 15.0, 19.5, 0], ['C6', 13.5, 15.0, 90], ['C7', 15.0, 10.5, 90],
  ['C9', 17.5, 20.5, 90], ['R3', 13.5, 11.5, 90],
  ['C8', 20.0, 20.0, 90], ['C10', 24.0, 20.0, 90], ['C11', 24.0, 10.0, 90], ['C12', 20.0, 10.0, 90],
  ['Y1', 25.0, 19.0, 0], ['C3', 27.0, 19.0, 90], ['C4', 31.0, 19.0, 90], ['R2', 29.0, 13.0, 0],
  ['U3', 26.0, 7.0, 0], ['R1', 36.5, 12.0, 90], ['R6', 36.5, 9.0, 90],
  ['R7', 23.0, 12.5, 0], ['R8', 23.0, 17.0, 0],
  ['J1', 42.5, 15.0, 90], ['U2', 39.0, 9.0, 0], ['C1', 42.0, 9.0, 90], ['C5', 36.0, 6.5, 90],
  ['R11', 39.5, 18.5, 90], ['R12', 39.5, 11.5, 90],
  ['SW1', 34.0, 15.0, 0], ['SW2', 32.5, 26.8, 0], ['SW3', 35.5, 26.8, 0],
  ['D1', 18.0, 24.5, 0], ['D2', 22.0, 24.5, 0], ['D3', 26.0, 24.5, 0], ['D4', 30.0, 24.5, 0], ['D10', 38.0, 24.5, 0],
  ['R13', 18.0, 27.5, 90], ['R14', 22.0, 27.5, 90], ['R15', 26.0, 27.5, 90], ['R16', 30.0, 27.5, 90], ['R22', 38.0, 27.5, 90],
  ['D5', 18.0, 5.5, 0], ['D6', 22.0, 5.5, 0], ['D7', 26.0, 5.5, 0], ['D8', 30.0, 5.5, 0], ['D9', 38.0, 5.5, 0],
  ['R17', 18.0, 2.5, 90], ['R18', 22.0, 2.5, 90], ['R19', 26.0, 2.5, 90], ['R20', 30.0, 2.5, 90], ['R21', 38.0, 2.5, 90],
];

const comps = await eda.pcb_PrimitiveComponent.getAll();
const byDes = {};
for (const c of comps) byDes[c.getState_Designator()] = c;
let placed = 0;
for (const [ref, x, y, rot] of PLAN) {
  const c = byDes[ref];
  if (!c) { out.errors.push('missing ' + ref); continue; }
  try {
    await eda.pcb_PrimitiveComponent.modify(c.getState_PrimitiveId(), {
      x: mm2mil(x), y: yMm2mil(y), rotation: rot,
    });
    placed++;
  } catch (e) { out.errors.push(ref + ': ' + String(e.message || e).slice(0, 40)); }
}
out.placed = placed;
await eda.pcb_Document.save();
await sleep(1500);

let jobId = null;
for (let a = 0; a < 3 && !jobId; a++) {
  try { const r = await eda.pcb_Document.startAutoRouting({ optimization: 2 }); jobId = r.jobId; }
  catch (e) { out['routeErr' + a] = String(e.message || e).slice(0, 40); await sleep(12000); }
}
if (jobId) {
  for (let i = 0; i < 300; i++) {
    const st = await eda.pcb_Document.getAutoJobStatus(jobId);
    if (st && ['completed', 'failed', 'canceled'].includes(st.state)) { out.state = st.state; break; }
    await sleep(1000);
  }
}
out.tracks = (await eda.pcb_PrimitiveLine.getAll()).length;
out.vias = (await eda.pcb_PrimitiveVia.getAll()).length;
const rat = await eda.pcb_Document.getRatlines();
out.rat = rat && rat.total;
const v = await eda.pcb_Drc.check(true, false, true);
out.drc = Array.isArray(v) ? v.length : -1;
await eda.pcb_Document.save();
return out;
