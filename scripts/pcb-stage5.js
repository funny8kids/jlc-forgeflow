// PCB 第五阶段：删除违规走线后重新布线，尝试清零 DRC。
// 用法：node scripts/pcb-stage5.js <sessionId>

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
      return { jobId, state: status.state, tail: (log?.logs ?? []).slice(-3) };
    }
    await sleep(1000);
  }
  throw new Error(label + ' timeout');
}

const getViolations = async () => {
  const result = await eda.pcb_Drc.getDrcResult();
  return (result?.violations ?? []).map((v) => ({
    rule: v.ruleName,
    type: v.errorType,
    obj1: v.obj1,
    obj1Type: v.obj1Type,
    obj2: v.obj2,
    obj2Type: v.obj2Type,
    pos: v.position,
  }));
};

// 1) 读出违规对象
let violations = await getViolations();
out.before = violations.length;
out.beforeSample = violations.slice(0, 5);

// 2) 删除违规的 Track
const trackIds = [...new Set(violations.filter((v) => v.obj1Type === 'Track').map((v) => v.obj1))];
out.trackIds = trackIds;
let deleted = 0;
for (const id of trackIds) {
  try {
    await eda.pcb_PrimitiveLine.delete(id);
    deleted++;
  } catch (e) {
    out.steps.push('delete ' + id + ': ' + String(e.message || e));
  }
}
out.deleted = deleted;

// 3) 重新布线
try {
  out.route = await runJob('autoRouting', () => eda.pcb_Document.startAutoRouting({ optimization: 2 }));
  out.steps.push('autoRouting ' + out.route.state);
} catch (e) {
  out.routeErr = String(e.message || e);
}

// 4) 再查 DRC
violations = await getViolations();
out.after = violations.length;
out.afterSample = violations.slice(0, 8);

// 5) 统计 + 保存
try {
  out.tracks = (await eda.pcb_PrimitiveLine.getAll()).length;
  out.vias = (await eda.pcb_PrimitiveVia.getAll()).length;
  const rat = await eda.pcb_Document.getRatlines();
  out.ratlines = rat?.total ?? (Array.isArray(rat) ? rat.length : null);
  out.passed = await eda.pcb_Drc.check(true, false, false);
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
