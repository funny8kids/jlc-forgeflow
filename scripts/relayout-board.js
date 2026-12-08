// 重排：把板框缩到实际需要的尺寸，重新布局布线。
// 用法：node scripts/relayout-board.js <sessionId>

const out = { steps: [] };
const sleep = (ms) => new Promise((r) => {
  if (eda.sys_Timer && eda.sys_Timer.setTimeoutTimer) {
    if (!eda.sys_Timer.setTimeoutTimer('ff-' + Math.random(), ms, r)) setTimeout(r, ms);
  } else setTimeout(r, ms);
});

let info = null;
for (let i = 0; i < 60; i++) {
  try { info = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) { info = null; }
  if (info && info.data && info.data[0]) break;
  await sleep(500);
}
if (!info) return { error: 'project not current' };

const pcbUuid = info.data[0].pcb.uuid;
const pTab = await eda.dmt_EditorControl.openDocument(pcbUuid);
await eda.dmt_EditorControl.waitForDocumentReady(pTab, 60000);
await sleep(2000);

async function runJob(label, start) {
  const { jobId } = await start();
  for (let i = 0; i < 300; i++) {
    const st = await eda.pcb_Document.getAutoJobStatus(jobId);
    if (!st) throw new Error(label + ' job not found');
    if (['completed', 'failed', 'canceled'].includes(st.state)) {
      const log = await eda.pcb_Document.getAutoJobLog(jobId);
      return { state: st.state, tail: (log?.logs ?? []).slice(-2).map((l) => l.message) };
    }
    await sleep(1000);
  }
  throw new Error(label + ' timeout');
}

// 1) 板框缩到 1400 x 1000 mil（35.6 x 25.4 mm）
const W = 1400;
const H = 1000;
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
await eda.pcb_PrimitivePolyline.create('', 11, poly, 10, false);
out.board = { wMil: W, hMil: H, wMm: W * 0.0254, hMm: H * 0.0254 };

// 2) 清线 → 重新布局 → 布线
try {
  await eda.pcb_Document.clearRouting();
  out.steps.push('cleared routing');
} catch (e) { out.steps.push('clear: ' + String(e.message || e)); }

try {
  out.layout = await runJob('autoLayout', () => eda.pcb_Document.startAutoLayout({}));
  out.steps.push('autoLayout ' + out.layout.state);
} catch (e) { out.layoutErr = String(e.message || e); }

try {
  out.route = await runJob('autoRouting', () => eda.pcb_Document.startAutoRouting({ optimization: 2 }));
  out.steps.push('autoRouting ' + out.route.state);
} catch (e) { out.routeErr = String(e.message || e); }

// 3) DRC
try {
  out.drcPassed = await eda.pcb_Drc.check(true, false, false);
  const r = await eda.pcb_Drc.getDrcResult();
  out.drc = { state: r?.state, totalCount: r?.totalCount };
  out.violations = (r?.violations ?? []).slice(0, 6).map((v) => ({
    rule: v.ruleName, type: v.errorType,
    pos: { x: Math.round(v.position.x), y: Math.round(v.position.y) },
    a: v.obj1Type, b: v.obj2Type,
  }));
} catch (e) { out.drcErr = String(e.message || e); }

// 4) 统计 + 保存
try {
  out.tracks = (await eda.pcb_PrimitiveLine.getAll()).length;
  out.vias = (await eda.pcb_PrimitiveVia.getAll()).length;
  const comps = await eda.pcb_PrimitiveComponent.getAll();
  out.compCount = comps.length;
  const xs = comps.map((c) => c.getState_X());
  const ys = comps.map((c) => c.getState_Y());
  out.compXRange = [Math.round(Math.min(...xs)), Math.round(Math.max(...xs))];
  out.compYRange = [Math.round(Math.min(...ys)), Math.round(Math.max(...ys))];
  const rat = await eda.pcb_Document.getRatlines();
  out.ratlines = rat?.total ?? 0;
} catch (e) { out.statErr = String(e.message || e); }

try {
  await eda.pcb_Document.save();
  out.steps.push('saved');
} catch (e) { out.saveErr = String(e.message || e); }

return out;
