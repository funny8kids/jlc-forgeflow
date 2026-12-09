// PCB 第一阶段：画板框、从原理图导入变更、读回器件状态。
// 用法：node scripts/pcb-stage1.js <sessionId>

const out = {};
// open --path 之后工程不会立刻成为「当前工程」，需要轮询等待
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
if (!info || !info.data || !info.data[0]) return { error: 'project not current' };

const pcbUuid = info.data[0].pcb.uuid;
out.pcbUuid = pcbUuid;

const tabId = await eda.dmt_EditorControl.openDocument(pcbUuid);
await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);

// 1) 板框：50mm x 35mm（PCB 单位为 10 mil，y 轴向上取负）
const W = 500;
const H = 350;
const poly = eda.pcb_MathPolygon.createPolygon([0, 0, 'L', W, 0, W, -H, 0, -H, 0, 0]);
const outline = await eda.pcb_PrimitivePolyline.create('', 11, poly, 10, false);
out.outline = outline && outline.getState_PrimitiveId ? outline.getState_PrimitiveId() : String(outline);

// 2) 导入原理图变更
try {
  await eda.pcb_Document.importChanges(undefined, true);
  out.importChanges = 'ok';
} catch (e) {
  out.importChanges = 'ERR ' + String(e.message || e);
}

// 3) 读回器件
const comps = await eda.pcb_PrimitiveComponent.getAll();
out.compCount = comps.length;

function methodsOf(o) {
  const names = new Set();
  let cur = o;
  while (cur && cur !== Object.prototype) {
    for (const k of Object.getOwnPropertyNames(cur)) if (k.startsWith('getState_')) names.add(k);
    cur = Object.getPrototypeOf(cur);
  }
  return [...names].sort();
}

if (comps.length) {
  out.compMethods = methodsOf(comps[0]);
  out.comps = comps.map((c) => {
    const o = {};
    for (const m of ['PrimitiveId', 'Designator', 'X', 'Y', 'Rotation', 'Layer', 'Name', 'Footprint']) {
      const fn = 'getState_' + m;
      try { o[m] = c[fn](); } catch (e) { o[m] = null; }
    }
    return o;
  });
}

// 4) 现有走线 / 过孔数量
try { out.tracks = (await eda.pcb_PrimitiveLine.getAll()).length; } catch (e) { out.tracksErr = String(e.message); }
try { out.vias = (await eda.pcb_PrimitiveVia.getAll()).length; } catch (e) { out.viasErr = String(e.message); }
try { out.pads = (await eda.pcb_PrimitivePad.getAll()).length; } catch (e) { out.padsErr = String(e.message); }

return out;
