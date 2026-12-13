// 主板 SIM/eSIM 页（官方 Sheet 23 复刻）：建页 + 按官方型号摆件 + dump 引脚。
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

// 打开页面（Source API 需要活动文档）
const tab = await eda.dmt_EditorControl.openDocument(pg.uuid);
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
await new Promise((r) => setTimeout(r, 1500));

const PARTS = [
  ['X9', 'SMN-315-ARP7', 200, 500, 0],
  ['U5', 'FSA2567MPX-TP', 450, 650, 0],
  ['U16', 'ST4SIM-200M', 720, 700, 0],
  ['U19', 'SN74LVC1G3157DCKR', 450, 400, 0],
  ['U40', 'MX66100T', 700, 560, 0],
  ['U42', 'MX66100T', 700, 470, 0],
  ['VT24', 'DMN26D0UT-7', 560, 430, 0],
  ['VT25', 'DMN26D0UT-7', 560, 380, 0],
  ['VD72', 'RB751S-40', 800, 620, 0],
  ['VD74', 'RB751S-40', 800, 560, 0],
  ['VD21', 'ESD241B1W0201E6327XTSA1', 300, 340, 0],
  ['VD22', 'ESD241B1W0201E6327XTSA1', 360, 340, 0],
  ['VD23', 'ESD241B1W0201E6327XTSA1', 420, 340, 0],
  ['VD24', 'ESD241B1W0201E6327XTSA1', 480, 340, 0],
  ['VD25', 'ESD241B1W0201E6327XTSA1', 540, 340, 0],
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
