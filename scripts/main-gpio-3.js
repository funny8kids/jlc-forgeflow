// GPIO 扩展口页（官方 Sheet 4 复刻）：建页 + 官方件摆件 + dump 引脚。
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
  ['X10', 'HDR2X10', 200, 600, 0],
  ['U18', 'TPS259521DSGR', 650, 700, 0],
  ['U39', 'TPS62A02DRLR', 650, 560, 0],
  ['L25', 'XRNR6020-1.5uH/N', 800, 560, 0],
  ['VD26', 'RCLAMP0524P', 350, 420, 0],
  ['VD27', 'RCLAMP0524P', 500, 420, 0],
  ['VD41', 'RCLAMP0524P', 650, 420, 0],
  ['VD51', 'RCLAMP0524P', 800, 420, 0],
  ['VD52', 'ESD230B1W0201E6327XTSA1', 350, 340, 0],
  ['VD53', 'ESD230B1W0201E6327XTSA1', 450, 340, 0],
  ['C532', 'CL21A106KAYNNNE', 900, 560, 0],
  ['C533', 'CL21A106KAYNNNE', 950, 560, 0],
  ['C405', 'CC0603KRX7R9BB104', 750, 700, 0],
  ['C406', 'CL21A106KAYNNNE', 800, 700, 0],
];
const pins = {};
for (const [ref, name, x, y, rot] of PARTS) {
  const r = await eda.sch_SourcePrimitiveComponent.add({ ...ctx, libraryUuid: '0819f05c4eef4c71ace90d822a990e87', name, x, y, designator: ref, rotation: rot, mirror: false });
  if (!r.ok) { out.steps.push('FAIL ' + ref + ' ' + JSON.stringify(r.error).slice(0, 60)); continue; }
  const g = await eda.sch_SourcePin.getGeometry({ ...ctx, primitiveId: r.value.primitiveId });
  pins[ref] = (g.value || []).map((p) => (p.pinNumber || '') + ':' + (p.pinName || '') + '/' + (p.side || ''));
  out.steps.push('ok ' + ref);
}
out.pins = pins;
return out;
