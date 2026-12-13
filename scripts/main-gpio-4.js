// GPIO 页连线：官方文档 20 脚信号表 + eFUSE/buck/ESD。
const out = { wires: 0, labels: 0, unresolved: {}, errors: [] };
const info = await eda.dmt_Project.getCurrentProjectInfo();
const mine = info.data.find((b) => b.schematic) || info.data[0];
const pages = mine.schematic.page || [];
const pg = pages[pages.length - 1];
const ctx = { projectId: info.uuid, schematicName: mine.schematic.name, pageName: pg.name };
out.page = pg.name;
const tab = await eda.dmt_EditorControl.openDocument(pg.uuid);
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
await new Promise((r) => setTimeout(r, 1200));

const comps = await eda.sch_PrimitiveComponent.getAll();
const byDes = {};
for (const c of comps) byDes[c.designator] = c;
const pins = {};
for (const ref of Object.keys(byDes)) {
  try {
    const g = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(byDes[ref].primitiveId);
    pins[ref] = (g || []).map((p) => ({ ...p }));
  } catch (e) {}
}

// X10 20 脚信号（官方 docs/hardware/GPIO-port.md 表序）
const X10NETS = {
  1: 'GPIO_3V3', 2: 'GND', 3: 'MCU_GPIO40', 4: 'MCU_GPIO41',
  5: 'CPU_GPIO4_B4', 6: 'CPU_GPIO4_B5', 7: 'CPU_GPIO4_B2', 8: 'CPU_GPIO4_B3',
  9: 'CPU_GPIO4_B0', 10: 'CPU_GPIO4_B1', 11: 'CPU_GPIO4_A6', 12: 'CPU_GPIO4_A7',
  13: 'CPU_GPIO4_A4', 14: 'CPU_GPIO4_A5', 15: 'CPU_GPIO4_A2', 16: 'CPU_GPIO4_A3',
  17: 'VBUS_5V0', 18: 'GND', 19: 'USB_DP', 20: 'USB_DM',
};
const NETS = Object.entries(X10NETS).map(([pin, net]) => ['X10', String(pin), net]);
NETS.push(
  ['U18', 'dVdt', 'GPIO_EFUSE_DVDT'], ['U18', 'EN/UVLO', 'GPIO_3V3_EN'],
  ['U18', 'IN', 'VCC4V8_GPIO'], ['U18', 'OUT', 'GPIO_3V3_FILT'],
  ['U18', 'FLT#', 'NC'], ['U18', 'ILM', 'GPIO_ILM'], ['U18', 'GND', 'GND'], ['U18', 'EP', 'GND'],
  ['U39', 'VIN', 'VCCB4V8_SYS'], ['U39', 'EN', 'GPIO_3V0_EN'], ['U39', 'SW', 'GPIO_3V0_SW'],
  ['U39', 'FB', 'GPIO_3V0_FB'], ['U39', 'GND', 'GND'], ['U39', 'PG', 'NC'],
  ['L25', '1', 'GPIO_3V0_SW'], ['L25', '2', 'GPIO_3V0_FILT'],
  ['C532', '1', 'GPIO_3V0_FILT'], ['C532', '2', 'GND'],
  ['C533', '1', 'GPIO_3V0_FILT'], ['C533', '2', 'GND'],
  ['C405', '1', 'VCC4V8_GPIO'], ['C405', '2', 'GND'],
  ['C406', '1', 'VCC4V8_GPIO'], ['C406', '2', 'GND'],
  // ESD 通道
  ['VD26', 'IN', 'CPU_GPIO4_B4'], ['VD27', 'IN', 'CPU_GPIO4_B5'],
  ['VD41', 'IN', 'CPU_GPIO4_B2'], ['VD51', 'IN', 'CPU_GPIO4_B3'],
  ['VD26', 'GND', 'GND'], ['VD27', 'GND', 'GND'], ['VD41', 'GND', 'GND'], ['VD51', 'GND', 'GND'],
  ['VD52', 'C', 'USB_DP'], ['VD52', 'A', 'GND'],
  ['VD53', 'C', 'USB_DM'], ['VD53', 'A', 'GND'],
);

const norm = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const STUB = 10;
const DIR = { left: [-STUB, 0], right: [STUB, 0], top: [0, STUB], bottom: [0, -STUB] };
const ROT = { left: 180, right: 0, top: 90, bottom: 270 };
const used = {};
for (const [ref, pinName, net] of NETS) {
  const list = pins[ref] || [];
  const key = ref + '.' + norm(pinName);
  const hits = list.filter((p) => (norm(p.pinName) === norm(pinName) || norm(p.pinNumber) === norm(pinName)));
  if (!hits.length) { (out.unresolved[ref] ??= []).push(pinName); continue; }
  const idx = used[key] || 0;
  const p = hits[Math.min(idx, hits.length - 1)];
  used[key] = idx + 1;
  const [dx, dy] = DIR[p.side] ?? [STUB, 0];
  const ex = p.x + dx, ey = p.y + dy;
  const w = await eda.sch_SourcePrimitiveWire.add({ ...ctx, line: [p.x, p.y, ex, ey], net });
  if (!w.ok) { out.errors.push(ref + '.' + pinName + ' ' + JSON.stringify(w.error).slice(0, 50)); continue; }
  out.wires++;
  const l = await eda.sch_SourcePrimitiveAttribute.addNetLabel({ ...ctx, net, x: ex, y: ey, rotation: ROT[p.side] ?? 0, mirror: false });
  if (l.ok) out.labels++; else out.errors.push('L ' + ref + '.' + pinName);
}
await eda.sch_SourceDocument.waitForPersistReady({ projectId: ctx.projectId, timeoutMs: 60000 });
const viol = await eda.sch_Drc.check(true, false, true);
const byRule = {};
for (const v of viol || []) byRule[v.rule] = (byRule[v.rule] || 0) + 1;
out.erc = { total: (viol || []).length, byRule };
return out;
