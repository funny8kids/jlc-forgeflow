// PCB 第二阶段：重设板框 → 自动布局 → 自动布线 → DRC → 保存。
// 用法：node scripts/pcb-stage2.js <sessionId>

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
      return { jobId, state: status.state, progress: status.progress, error: status.error ?? null, logs: (log?.logs ?? []).slice(-5) };
    }
    await sleep(1000);
  }
  throw new Error(label + ' timeout');
}

// 1) 板框改为 2400 x 1600 mil（61mm x 40.6mm）
const W = 2400;
const H = 1600;
try {
  const polys = await eda.pcb_PrimitivePolyline.getAll();
  for (const p of polys) {
    if (p.getState_Layer() === 11) await eda.pcb_PrimitivePolyline.delete(p.getState_PrimitiveId());
  }
  out.steps.push('removed old outline');
} catch (e) {
  out.steps.push('outline delete: ' + String(e.message || e));
}
const poly = eda.pcb_MathPolygon.createPolygon([0, 0, 'L', W, 0, W, -H, 0, -H, 0, 0]);
const outline = await eda.pcb_PrimitivePolyline.create('', 11, poly, 10, false);
out.outline = outline && outline.getState_PrimitiveId ? outline.getState_PrimitiveId() : String(outline);

// 2) 自动布局
try {
  out.layout = await runJob('autoLayout', () => eda.pcb_Document.startAutoLayout({}));
  out.steps.push('autoLayout ' + out.layout.state);
} catch (e) {
  out.layoutErr = String(e.message || e);
}

// 3) 自动布线（超快引擎）
try {
  out.route = await runJob('autoRouting', () => eda.pcb_Document.startAutoRouting({ optimization: 2 }));
  out.steps.push('autoRouting ' + out.route.state);
} catch (e) {
  out.routeErr = String(e.message || e);
}

// 4) DRC
try {
  const passed = await eda.pcb_Drc.check(true, false, false);
  const details = await eda.pcb_Drc.check(true, false, true);
  const byRule = {};
  for (const v of details || []) byRule[v.rule] = (byRule[v.rule] || 0) + 1;
  out.drc = { passed, total: (details || []).length, byRule, sample: (details || []).slice(0, 8).map((v) => ({ rule: v.rule, type: v.type, prims: (v.primitives || []).map((p) => p.name).join('|') })) };
} catch (e) {
  out.drcErr = String(e.message || e);
}

// 5) 统计与保存
try {
  out.tracks = (await eda.pcb_PrimitiveLine.getAll()).length;
  out.vias = (await eda.pcb_PrimitiveVia.getAll()).length;
  const comps = await eda.pcb_PrimitiveComponent.getAll();
  out.compCount = comps.length;
  const xs = comps.map((c) => c.getState_X());
  const ys = comps.map((c) => c.getState_Y());
  out.compXRange = [Math.min(...xs), Math.max(...xs)];
  out.compYRange = [Math.min(...ys), Math.max(...ys)];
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
