// PCB 第六阶段：在 USB-C 开槽区域外圈加禁布区，重新布线后复查 DRC。
// 用法：node scripts/pcb-stage6.js <sessionId>

const out = { steps: [] };
const info = await eda.dmt_Project.getCurrentProjectInfo();
const pcbUuid = info.data[0].pcb.uuid;
const tabId = await eda.dmt_EditorControl.openDocument(pcbUuid);
await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);

const sleep = (ms) =>
  new Promise((resolve) => {
    if (eda.sys_Timer && eda.sys_Timer.setTimeoutTimer) {
      if (!eda.sys_Timer.setTimeoutTimer('ff-poll-' + Math.random(), ms, resolve)) setTimeout(resolve, ms);
    } else {
      setTimeout(resolve, ms);
    }
  });

async function runJob(label, start) {
  const { jobId } = await start();
  for (let i = 0; i < 300; i++) {
    const status = await eda.pcb_Document.getAutoJobStatus(jobId);
    if (!status) throw new Error(label + ' job not found');
    if (['completed', 'failed', 'canceled'].includes(status.state)) {
      const log = await eda.pcb_Document.getAutoJobLog(jobId);
      return { jobId, state: status.state, tail: (log?.logs ?? []).slice(-2) };
    }
    await sleep(1000);
  }
  throw new Error(label + ' timeout');
}

const violations = async () => {
  const r = await eda.pcb_Drc.getDrcResult();
  return (r?.violations ?? []).map((v) => ({ rule: v.ruleName, type: v.errorType, obj1: v.obj1, obj1Type: v.obj1Type, obj2: v.obj2, obj2Type: v.obj2Type, pos: v.position }));
};

const before = await violations();
out.before = before.length;
out.beforeDetail = before;

// 1) 找到 Slot Region 的几何
const slotIds = [...new Set(before.map((v) => v.obj2))];
out.slotIds = slotIds;

let boxes = [];
try {
  const regions = await eda.pcb_PrimitiveRegion.getAll();
  out.regionCount = regions.length;
  for (const r of regions) {
    const id = r.getState_PrimitiveId();
    if (!slotIds.includes(id)) continue;
    const poly = r.getState_ComplexPolygon ? r.getState_ComplexPolygon() : null;
    let pts = [];
    if (poly && poly.getSource) pts = poly.getSource();
    else if (poly && poly.polygon) pts = poly.polygon;
    const nums = [];
    for (const t of pts) if (typeof t === 'number') nums.push(t);
    if (nums.length >= 4) {
      const xs = nums.filter((_, i) => i % 2 === 0);
      const ys = nums.filter((_, i) => i % 2 === 1);
      boxes.push({ id, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) });
    }
  }
} catch (e) {
  out.regionErr = String(e.message || e);
}
out.slotBoxes = boxes;

// 拿不到几何时，用违规点加余量兜底
if (!boxes.length) {
  const xs = before.map((v) => v.pos.x);
  const ys = before.map((v) => v.pos.y);
  boxes = [{ id: 'fallback', minX: Math.min(...xs) - 12, maxX: Math.max(...xs) + 12, minY: Math.min(...ys) - 12, maxY: Math.max(...ys) + 12 }];
  out.usedFallback = true;
}

// 2) 建禁布区（外扩 6 mil，覆盖安全间距）
const MARGIN = 6;
const created = [];
for (const b of boxes) {
  const x1 = b.minX - MARGIN;
  const x2 = b.maxX + MARGIN;
  const y1 = b.minY - MARGIN;
  const y2 = b.maxY + MARGIN;
  try {
    const poly = eda.pcb_MathPolygon.createPolygon([x1, y1, 'L', x2, y1, x2, y2, x1, y2, x1, y1]);
    const region = await eda.pcb_PrimitiveRegion.create(12, poly, [EPCB_PrimitiveRegionRuleType.NO_WIRES], 'USB-C slot keepout', 4, false);
    created.push({ id: region && region.getState_PrimitiveId ? region.getState_PrimitiveId() : String(region), box: { x1, x2, y1, y2 } });
  } catch (e) {
    out.steps.push('keepout ' + b.id + ': ' + String(e.message || e));
  }
}
out.created = created;

// 3) 清线重布
try {
  await eda.pcb_Document.clearRouting();
  out.steps.push('cleared');
} catch (e) {
  out.steps.push('clear: ' + String(e.message || e));
}
try {
  out.route = await runJob('autoRouting', () => eda.pcb_Document.startAutoRouting({ optimization: 2 }));
  out.steps.push('autoRouting ' + out.route.state);
} catch (e) {
  out.routeErr = String(e.message || e);
}

// 4) DRC
const after = await violations();
out.after = after.length;
out.afterDetail = after.slice(0, 8);
try {
  out.passed = await eda.pcb_Drc.check(true, false, false);
  out.tracks = (await eda.pcb_PrimitiveLine.getAll()).length;
  out.vias = (await eda.pcb_PrimitiveVia.getAll()).length;
  const rat = await eda.pcb_Document.getRatlines();
  out.ratlines = rat?.total ?? (Array.isArray(rat) ? rat.length : null);
} catch (e) {
  out.statErr = String(e.message || e);
}
try {
  await eda.pcb_Document.save();
  out.steps.push('saved');
} catch (e) {
  out.saveErr = String(e.message || e);
}

return out;
