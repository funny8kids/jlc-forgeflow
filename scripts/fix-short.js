// 修 SS/SD1 与 GND 顶层走线的短路：删掉旧线，改走 Inner2，并把 U3 侧过孔挪到 GND 缺口（x 1016..1102）。
const out = { deleted: 0, created: 0, errors: [] };
const near = (a, b, t = 6) => Math.abs(a[0] - b[0]) <= t && Math.abs(a[1] - b[1]) <= t;

const lines = await eda.pcb_PrimitiveLine.getAll();
const del = [];
for (const l of lines) {
  const net = l.getState_Net();
  const layer = l.getState_Layer();
  const a = [l.getState_StartX(), l.getState_StartY()];
  const b = [l.getState_EndX(), l.getState_EndY()];
  if (net === 'QSPI_SS' && layer === 15 && (near(a, [677, -660]) || near(b, [677, -660]))) del.push(l);
  else if (net === 'QSPI_SD1' && layer === 15 && (near(a, [693, -660]) || near(b, [693, -660]))) del.push(l);
  else if (net === 'QSPI_SS' && layer === 1 && (near(a, [950, -1130]) || near(b, [950, -1130]))) del.push(l);
  else if (net === 'QSPI_SD1' && layer === 1 && (near(a, [980, -1130]) || near(b, [980, -1130]))) del.push(l);
  else if (net === 'QSPI_SS' && layer === 2 && (near(a, [950, -1130]) || near(b, [950, -1130]))) del.push(l);
}
for (const l of del) { try { await eda.pcb_PrimitiveLine.delete(l.getState_PrimitiveId()); out.deleted++; } catch (e) { out.errors.push('delL ' + String(e.message || e).slice(0, 40)); } }

const vias = await eda.pcb_PrimitiveVia.getAll();
for (const v of vias) {
  const net = v.getState_Net ? v.getState_Net() : '';
  const x = v.getState_X(), y = v.getState_Y();
  if ((net === 'QSPI_SS' && near([x, y], [950, -1130])) || (net === 'QSPI_SD1' && near([x, y], [980, -1130]))) {
    try { await eda.pcb_PrimitiveVia.delete(v.getState_PrimitiveId()); out.deleted++; } catch (e) { out.errors.push('delV ' + String(e.message || e).slice(0, 40)); }
  }
}

async function line(net, layer, x1, y1, x2, y2) { return eda.pcb_PrimitiveLine.create(net, layer, x1, y1, x2, y2, 6, false); }
async function via(net, x, y) { return eda.pcb_PrimitiveVia.create(net, x, y, 12, 24); }

try {
  // SS：内层2 斜线 → 过孔(1040,-1160) → 顶层接 U3.C2(984,-1063)
  await line('QSPI_SS', 16, 677, -660, 1040, -1160);
  await via('QSPI_SS', 1040, -1160);
  await line('QSPI_SS', 1, 1040, -1160, 984, -1063);
  // SD1：内层2 斜线 → 过孔(1100,-1160) → 顶层接 U3.D2(984,-1102)
  await line('QSPI_SD1', 16, 693, -660, 1100, -1160);
  await via('QSPI_SD1', 1100, -1160);
  await line('QSPI_SD1', 1, 1100, -1160, 984, -1102);
  // R6.1 的 SS 连线改接到新过孔
  await line('QSPI_SS', 2, 1437, -1130, 1040, -1160);
  out.created = 6;
} catch (e) { out.errors.push('create ' + String(e.message || e).slice(0, 60)); }

await eda.pcb_Document.save();
await eda.pcb_Document.stopCalculatingRatline();
await new Promise(r => setTimeout(r, 500));
await eda.pcb_Document.startCalculatingRatline();
await new Promise(r => setTimeout(r, 3000));
const v2 = await eda.pcb_Drc.check(true, false, true);
const list = Array.isArray(v2) ? v2 : [];
out.drcGroups = list.length;
out.drcText = JSON.stringify(list).slice(0, 400);
const rat = await eda.pcb_Document.getRatlines();
out.rat = rat && rat.total;
return out;
