// Debug Probe 重建板的 PCB：画板框 → 导入原理图变更 → 自动布局 → 自动布线 → DRC → 保存。
// 用法：node scripts/pcb-probe.js <sessionId>
//
// 板框取自 docs/cases/debug-probe/board.json（52 x 34 mm），换算成 mil。
// PCB 单位是 1 mil，y 轴向下，所以多边形的 y 取负。

const out = { steps: [] };

const MM = 39.3700787;
const W = Math.round(52 * MM); // 2047 mil
const H = Math.round(34 * MM); // 1339 mil

const sleep = (ms) =>
  new Promise((resolve) => {
    if (eda.sys_Timer && eda.sys_Timer.setTimeoutTimer) {
      if (!eda.sys_Timer.setTimeoutTimer('ff-poll-' + Math.random(), ms, resolve)) setTimeout(resolve, ms);
    } else {
      setTimeout(resolve, ms);
    }
  });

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

// 1) 清掉旧板框，画新的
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
out.outlineMil = { W, H };

// 2) 从原理图导入变更
try {
  await eda.pcb_Document.importChanges(undefined, true);
  out.steps.push('importChanges ok');
} catch (e) {
  out.importErr = String(e.message || e);
}

async function runJob(label, start) {
  const { jobId } = await start();
  for (let i = 0; i < 600; i++) {
    const status = await eda.pcb_Document.getAutoJobStatus(jobId);
    if (!status) throw new Error(label + ' job not found');
    if (['completed', 'failed', 'canceled'].includes(status.state)) {
      const log = await eda.pcb_Document.getAutoJobLog(jobId);
      return {
        jobId,
        state: status.state,
        progress: status.progress,
        error: status.error ?? null,
        logs: (log?.logs ?? []).slice(-8),
      };
    }
    await sleep(1000);
  }
  throw new Error(label + ' timeout');
}

// 3) 自动布局/布线交给 relayout-probe.js（这里只做导入与板框）

// 5) DRC
try {
  const passed = await eda.pcb_Drc.check(true, false, false);
  const details = await eda.pcb_Drc.check(true, false, true);
  const byRule = {};
  for (const v of details || []) byRule[v.rule] = (byRule[v.rule] || 0) + 1;
  out.drc = {
    passed,
    total: (details || []).length,
    byRule,
    sample: (details || []).slice(0, 10).map((v) => ({
      rule: v.rule,
      type: v.type,
      prims: (v.primitives || []).map((p) => p.name).join('|'),
    })),
  };
} catch (e) {
  out.drcErr = String(e.message || e);
}

// 6) 统计与保存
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
