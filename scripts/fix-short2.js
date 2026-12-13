// 把 QSPI_SS / QSPI_SD1 的 U3 侧过孔与顶层连线移到 GND 走线缺口的右半段，消除间距错误。
const out = { deleted: 0, created: 0, errors: [] };
const near = (a, b, t = 8) => Math.abs(a[0] - b[0]) <= t && Math.abs(a[1] - b[1]) <= t;

// 1) 删除旧的 SS/SD1 U3 侧过孔与顶层连线
const lines = await eda.pcb_PrimitiveLine.getAll();
for (const l of lines) {
  const net = l.getState_Net();
  const layer = l.getState_Layer();
  if (layer !== 1) continue;
  const a = [l.getState_StartX(), l.getState_StartY()];
  const b = [l.getState_EndX(), l.getState_EndY()];
  const hit =
    (net === 'QSPI_SS' && (near(a, [1040, -1160]) || near(b, [1040, -1160]))) ||
    (net === 'QSPI_SD1' && (near(a, [1100, -1160]) || near(b, [1100, -1160])));
  if (hit) { try { await eda.pcb_PrimitiveLine.delete(l.getState_PrimitiveId()); out.deleted++; } catch (e) {} }
}
const vias = await eda.pcb_PrimitiveVia.getAll();
for (const v of vias) {
  const net = v.getState_Net ? v.getState_Net() : '';
  const x = v.getState_X(), y = v.getState_Y();
  if ((net === 'QSPI_SS' && near([x, y], [1040, -1160])) || (net === 'QSPI_SD1' && near([x, y], [1100, -1160]))) {
    try { await eda.pcb_PrimitiveVia.delete(v.getState_PrimitiveId()); out.deleted++; } catch (e) {}
  }
}
// 内层斜线终点也变了：删除旧斜线，重建
const lines2 = await eda.pcb_PrimitiveLine.getAll();
for (const l of lines2) {
  const net = l.getState_Net();
  const layer = l.getState_Layer();
  if (layer !== 16) continue;
  const a = [l.getState_StartX(), l.getState_StartY()];
  const b = [l.getState_EndX(), l.getState_EndY()];
  const hit =
    (net === 'QSPI_SS' && (near(a, [677, -660]) || near(b, [677, -660]))) ||
    (net === 'QSPI_SD1' && (near(a, [693, -660]) || near(b, [693, -660])));
  if (hit) { try { await eda.pcb_PrimitiveLine.delete(l.getState_PrimitiveId()); out.deleted++; } catch (e) {} }
}
// SS 的底层 R6 连线也接在旧过孔上，删掉重建
const lines3 = await eda.pcb_PrimitiveLine.getAll();
for (const l of lines3) {
  const net = l.getState_Net();
  const layer = l.getState_Layer();
  if (layer !== 2 || net !== 'QSPI_SS') continue;
  const a = [l.getState_StartX(), l.getState_StartY()];
  const b = [l.getState_EndX(), l.getState_EndY()];
  if (near(a, [1040, -1160]) || near(b, [1040, -1160]) || near(a, [1437, -1130]) && near(b, [1040, -1160])) {
    try { await eda.pcb_PrimitiveLine.delete(l.getState_PrimitiveId()); out.deleted++; } catch (e) {}
  }
}

async function line(net, layer, x1, y1, x2, y2) { return eda.pcb_PrimitiveLine.create(net, layer, x1, y1, x2, y2, 6, false); }
async function via(net, x, y) { return eda.pcb_PrimitiveVia.create(net, x, y, 12, 24); }

try {
  // SS：内层2 (677,-660)→(1080,-1160)，过孔，顶层接 (984,-1063)
  await line('QSPI_SS', 16, 677, -660, 1080, -1160);
  await via('QSPI_SS', 1080, -1160);
  await line('QSPI_SS', 1, 1080, -1160, 984, -1063);
  // SD1：内层2 (693,-660)→(1130,-1160)，过孔，顶层接 (984,-1102)
  await line('QSPI_SD1', 16, 693, -660, 1130, -1160);
  await via('QSPI_SD1', 1130, -1160);
  await line('QSPI_SD1', 1, 1130, -1160, 984, -1102);
  // R6 的 SS 连线接到新过孔
  await line('QSPI_SS', 2, 1437, -1130, 1080, -1160);
  out.created = 5;
} catch (e) { out.errors.push(String(e.message || e).slice(0, 80)); }

await eda.pcb_Document.save();
const v = await eda.pcb_Drc.check(true, false, true);
out.drcGroups = Array.isArray(v) ? v.length : -1;
out.drcHead = JSON.stringify(v).slice(0, 300);
const rat = await eda.pcb_Document.getRatlines();
out.rat = rat && rat.total;
return out;
