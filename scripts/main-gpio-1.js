// 主板 GPIO 扩展口页（按官方 Sheet 4 抄录，替代料见 MAIN_BOARD_REVERSE.md）。
// 第一步：新建页 + 摆件 + dump 引脚，用于确定连线。
const out = { steps: [] };
const info = await eda.dmt_Project.getCurrentProjectInfo();
const schUuid = info.data[0].schematic.uuid;
const page = await eda.dmt_Schematic.createSchematicPage(schUuid);
try { await eda.dmt_Schematic.modifySchematicPageName(schUuid, page, 'MAIN_GPIO'); out.steps.push('page renamed'); } catch (e) { out.renameErr = String(e.message || e).slice(0, 60); }
await eda.dmt_Project.waitForReady();

const info2 = await eda.dmt_Project.getCurrentProjectInfo();
const mine = info2.data[0];
const pages = mine.schematic.page || [];
const pg = pages.find((p) => p.uuid === page) || pages[pages.length - 1];
const ctx = { projectId: info2.uuid, schematicName: mine.schematic.name, pageName: pg.name };
out.ctx = ctx;

const PARTS = [
  ['X10', 'CON_2X19PIN_2D54', 200, 600, 0],
  ['U18', 'TPS62913RPUR', 700, 640, 0],
  ['U26', 'TPS62A01DRLR', 700, 480, 0],
  ['U101', 'TPD4E05U06DQAR_C125795', 400, 380, 0],
  ['U102', 'TPD4E05U06DQAR_C125795', 500, 380, 0],
  ['U103', 'TPD4E05U06DQAR_C125795', 600, 380, 0],
  ['U104', 'TPD4E05U06DQAR_C125795', 700, 380, 0],
  ['L1', '4.7uH', 850, 640, 0],
  ['L2', '1.5uH', 850, 480, 0],
];
const pins = {};
const pinDump = {};
for (const [ref, name, x, y, rot] of PARTS) {
  const r = await eda.sch_SourcePrimitiveComponent.add({ ...ctx, libraryUuid: '0819f05c4eef4c71ace90d822a990e87', name, x, y, designator: ref, rotation: rot, mirror: false });
  if (!r.ok) { out.steps.push('FAIL ' + ref + ' ' + JSON.stringify(r.error).slice(0, 80)); continue; }
  const g = await eda.sch_SourcePin.getGeometry({ ...ctx, primitiveId: r.value.primitiveId });
  pins[ref] = (g.value || []).map((p) => ({ ...p }));
  pinDump[ref] = pins[ref].slice(0, 12).map((p) => (p.pinNumber || '') + ':' + (p.pinName || '') + '/' + (p.side || ''));
  out.steps.push('placed ' + ref);
}
out.pinDump = pinDump;
return out;
