// 主板 M.2 Key B 页（官方 Sheet 18 复刻）：建页 + 摆件 + dump 引脚。
const out = { steps: [] };
const info = await eda.dmt_Project.getCurrentProjectInfo();
const schUuid = (info.data.find((b) => b.schematic) || info.data[0]).schematic.uuid;
const pageUuid = await eda.dmt_Schematic.createSchematicPage(schUuid);
await eda.dmt_Project.waitForReady();
const info2 = await eda.dmt_Project.getCurrentProjectInfo();
const mine = info2.data.find((b) => b.schematic) || info2.data[0];
const pages = mine.schematic.page || [];
const pg = pages.find((p) => p.uuid === pageUuid) || pages[pages.length - 1];
const ctx = { projectId: info2.uuid, schematicName: mine.schematic.name, pageName: pg.name };
out.ctx = ctx;
const tab = await eda.dmt_EditorControl.openDocument(pg.uuid);
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
await new Promise((r) => setTimeout(r, 1500));

const PARTS = [
  ['X4', 'NGFFM.2BKEY/8.2', 300, 600, 0],
  ['U8', 'TPS564247DRLR', 700, 700, 0],
  ['L13', 'XRNR6020-1.5uH/N', 850, 700, 0],
  ['VD9', 'RB751S-40', 780, 620, 0],
  ['U20', '74AHC1G125GW-Q100125', 520, 500, 0],
  ['C1', 'CL21A106KAYNNNE', 650, 780, 0],
  ['C2', 'CC0603KRX7R9BB104', 700, 780, 0],
  ['C3', 'CL21A106KAYNNNE', 900, 700, 0],
  ['R1', '0603WAF1002T5E', 560, 430, 0],
];
const pins = {};
for (const [ref, name, x, y, rot] of PARTS) {
  const r = await eda.sch_SourcePrimitiveComponent.add({ ...ctx, libraryUuid: '0819f05c4eef4c71ace90d822a990e87', name, x, y, designator: ref, rotation: rot, mirror: false });
  if (!r.ok) { out.steps.push('FAIL ' + ref + ' ' + JSON.stringify(r.error).slice(0, 70)); continue; }
  const g = await eda.sch_SourcePin.getGeometry({ ...ctx, primitiveId: r.value.primitiveId });
  pins[ref] = (g.value || []).map((p) => (p.pinNumber || '') + ':' + (p.pinName || '') + '/' + (p.side || ''));
  out.steps.push('ok ' + ref);
}
out.pins = pins;
return out;
