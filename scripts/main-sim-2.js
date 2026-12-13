// SIM/eSIM 页连线（按官方 Sheet 23 的连接关系）。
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

const NETS = [
  ['X9','VCC','SIM_VCC_SOCK'],['X9','RST','SIM_RST_SOCK'],['X9','CLK','SIM_CLK_SOCK'],['X9','I/O','SIM_IO_SOCK'],
  ['X9','DSW','SIM_DET_SOCK'],
  ['X9','GND','GND'],['X9','VPP','NC'],['X9','CSW','NC'],['X9','RESVERED','NC'],
  ['U5','1VSIM','SIM_VCC_SOCK'],['U5','2VSIM','ESIM_VCC'],['U5','VSIM','M2_SIM_VCC'],
  ['U5','VCC','VCC13V2_SIM'],['U5','GND','GND'],['U5','EP','GND'],['U5','Sel','SIM_SEL'],
  ['U5','1RST','SIM_RST_SOCK'],['U5','RST','M2_SIM_RST'],['U5','2RST','ESIM_RST'],
  ['U5','1CLK','SIM_CLK_SOCK'],['U5','CLK','M2_SIM_CLK'],['U5','2CLK','ESIM_CLK'],
  ['U5','1DAT','SIM_IO_SOCK'],['U5','DAT','M2_SIM_IO'],['U5','2DAT','ESIM_IO'],
  ['U16','VCC','ESIM_VCC'],['U16','GND','GND'],['U16','EP','GND'],
  ['U16','RESET#','ESIM_RST'],['U16','CLK','ESIM_CLK'],['U16','I/O','ESIM_IO'],['U16','SWIO','ESIM_SWIO'],
  ['U19','A','M2_SIM_DETECT'],['U19','B0','SIM_DET_SOCK'],['U19','B1','ESIM_SWIO'],
  ['U19','Select','SIM_SEL'],['U19','VCC','VCC13V2_SIM'],['U19','GND','GND'],
  ['U40','VIN','VCC18_1V8_S0'],['U40','VOUT','ESIM_VCC_1V8'],['U40','ON','ESIM_PWR_EN'],['U40','GND','GND'],
  ['U42','VIN','VCC13V2_SIM'],['U42','VOUT','ESIM_VCC_3V3'],['U42','ON','ESIM_PWR_EN'],['U42','GND','GND'],
  ['VD72','A','ESIM_VCC_1V8'],['VD72','K','ESIM_VCC'],
  ['VD74','A','ESIM_VCC_3V3'],['VD74','K','ESIM_VCC'],
  ['VT24','G','SIM_SEL'],['VT24','S','GND'],['VT24','D','SIM_SEL_OD'],
  ['VT25','G','SIM_SEL'],['VT25','S','GND'],['VT25','D','SIM_DET_OD'],
  ['VD21','1','M2_SIM_VCC'],['VD21','2','GND'],
  ['VD22','1','M2_SIM_RST'],['VD22','2','GND'],
  ['VD23','1','M2_SIM_CLK'],['VD23','2','GND'],
  ['VD24','1','M2_SIM_IO'],['VD24','2','GND'],
  ['VD25','1','M2_SIM_DETECT'],['VD25','2','GND'],
];

const norm = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const STUB = 10;
const DIR = { left: [-STUB, 0], right: [STUB, 0], top: [0, STUB], bottom: [0, -STUB] };
const ROT = { left: 180, right: 0, top: 90, bottom: 270 };

for (const [ref, pinName, net] of NETS) {
  const list = pins[ref] || [];
  const hits = list.filter((p) => norm(p.pinName) === norm(pinName) || norm(p.pinNumber) === norm(pinName));
  if (!hits.length) { (out.unresolved[ref] ??= []).push(pinName); continue; }
  for (const p of hits) {
    const [dx, dy] = DIR[p.side] ?? [STUB, 0];
    const ex = p.x + dx, ey = p.y + dy;
    const w = await eda.sch_SourcePrimitiveWire.add({ ...ctx, line: [p.x, p.y, ex, ey], net });
    if (!w.ok) { out.errors.push(ref + '.' + pinName + ' ' + JSON.stringify(w.error).slice(0, 60)); continue; }
    out.wires++;
    const l = await eda.sch_SourcePrimitiveAttribute.addNetLabel({ ...ctx, net, x: ex, y: ey, rotation: ROT[p.side] ?? 0, mirror: false });
    if (l.ok) out.labels++; else out.errors.push('L ' + ref + '.' + pinName);
  }
}
await eda.sch_SourceDocument.waitForPersistReady({ projectId: ctx.projectId, timeoutMs: 60000 });
const viol = await eda.sch_Drc.check(true, false, true);
const byRule = {};
for (const v of viol || []) byRule[v.rule] = (byRule[v.rule] || 0) + 1;
out.erc = { total: (viol || []).length, byRule };
return out;
