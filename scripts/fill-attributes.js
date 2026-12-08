// 补齐器件的库属性（值 / 封装 / 料号 / 立创编号）。
// 建板时 add 未传 properties，编辑器只写了位号，其余属性全为 null。
// 用法：node scripts/fill-attributes.js <sessionId>

const LIB = '0819f05c4eef4c71ace90d822a990e87';

// 位号 → 库内器件名（与 build-board.js 的 PLAN 一致）
const REF_TO_DEVICE = {
  J1: 'TYPE-C 16PIN 2MD(073)',
  C1: 'CL21A106KAYNNNE_C15850',
  C2: 'CL21A106KAYNNNE_C15850',
  R7: '0603WAF5101T5E',
  R8: '0603WAF5101T5E',
  U2: 'TP4056-42-ESOP8',
  R6: '0603WAF1001T5E',
  J2: 'B2B-PH-K-S(LF)(SN)',
  C5: 'CC0603KRX7R9BB104',
  D1: '19-217/BHC-ZL1M2RY/3T',
  U1: 'NE555P',
  R1: '0603WAF1002T5E',
  R2: '0603WAF1002T5E',
  C3: 'CL10A105KB8NNNC',
  C4: 'CL10A105KB8NNNC',
  R3: '0603WAF1004T5E',
  R4: '0603WAF1001T5E',
  Q1: 'S8050 J3Y(RANGE:200-350)',
  R5: '0603WAF1000T5E',
};

// 这些是内部键，写进 properties 会被拒绝
const INTERNAL_KEYS = new Set(['Symbol', 'Device', 'Footprint', 'Unique ID', 'Designator']);

const out = { updated: [], errors: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let info = null;
for (let i = 0; i < 60; i++) {
  try {
    info = await eda.dmt_Project.getCurrentProjectInfo();
  } catch (e) {
    info = null;
  }
  if (info && info.data && info.data[0]) break;
  await sleep(500);
}
if (!info) return { error: 'project not current' };

const ctx = {
  projectId: info.uuid,
  schematicName: info.data[0].schematic.name,
  pageName: info.data[0].schematic.page[0].name,
};
out.ctx = ctx;

// 必须先激活目标图页，否则读取器件会失败
const pages = await eda.dmt_Schematic.getAllSchematicPagesInfo();
const page = (pages || [])[0];
if (!page) return { error: 'no schematic page' };
const tabId = await eda.dmt_EditorControl.openDocument(page.uuid);
await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);
await sleep(1500);
out.page = { uuid: page.uuid, name: page.name ?? page.title };

// 读回现有器件的位置与位号
const comps = await eda.sch_PrimitiveComponent.getAll();
const existing = [];
for (const c of comps) {
  let des = null;
  try {
    des = c.getState_Designator();
  } catch (e) {}
  if (!des || !REF_TO_DEVICE[des]) continue;
  existing.push({ designator: des, id: c.getState_PrimitiveId(), x: c.getState_X(), y: c.getState_Y(), rotation: c.getState_Rotation(), mirror: c.getState_Mirror() });
}
out.found = existing.length;

// 逐个删除并带属性重放
for (const c of existing) {
  const deviceName = REF_TO_DEVICE[c.designator];
  let props = null;
  try {
    const items = await eda.lib_Device.search(deviceName);
    const dev = (items || []).find((i) => i.name === deviceName);
    if (dev && dev.otherProperty) {
      props = {};
      for (const [k, v] of Object.entries(dev.otherProperty)) {
        if (INTERNAL_KEYS.has(k)) continue;
        if (v === null || v === undefined) continue;
        props[k] = String(v);
      }
    }
  } catch (e) {
    out.errors.push(c.designator + ' search: ' + String(e.message || e));
  }

  try {
    await eda.sch_SourcePrimitiveComponent.remove(c.id);
  } catch (e) {
    out.errors.push(c.designator + ' remove: ' + String(e.message || e));
    continue;
  }

  // remove 之后位号不会立刻释放，直接 add 会触发 DUPLICATE_DESIGNATOR
  await sleep(1200);

  const r = await eda.sch_SourcePrimitiveComponent.add({
    ...ctx,
    libraryUuid: LIB,
    name: deviceName,
    x: c.x,
    y: c.y,
    designator: c.designator,
    rotation: c.rotation,
    mirror: c.mirror,
    ...(props ? { properties: props } : {}),
  });
  if (!r.ok) {
    out.errors.push(c.designator + ' add: ' + JSON.stringify(r.error));
    continue;
  }
  out.updated.push({ designator: c.designator, propKeys: props ? Object.keys(props).length : 0 });
}

await eda.sch_SourceDocument.waitForPersistReady({ projectId: ctx.projectId, timeoutMs: 60000 });

// 验证
await sleep(1500);
const after = await eda.sch_PrimitiveComponent.getAll();
out.verify = [];
for (const c of after) {
  let des = null;
  try {
    des = c.getState_Designator();
  } catch (e) {}
  if (!des) continue;
  const op = c.getState_OtherProperty ? c.getState_OtherProperty() : null;
  out.verify.push({
    designator: des,
    value: op ? (op.Value ?? op.Name ?? null) : null,
    footprint: op ? (op['Supplier Footprint'] ?? op.Footprint ?? null) : null,
    lcsc: op ? (op['Supplier Part'] ?? null) : null,
  });
}

return out;
