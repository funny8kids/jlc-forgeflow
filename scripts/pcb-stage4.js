// PCB 第四阶段：加大板框 → 重新布局布线 → DRC → 导出生产文件。
// 用法：node scripts/pcb-stage4.js <sessionId>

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
      return { jobId, state: status.state, progress: status.progress, error: status.error ?? null, tail: (log?.logs ?? []).slice(-3) };
    }
    await sleep(1000);
  }
  throw new Error(label + ' timeout');
}

// 1) 板框加大到 3000 x 2000 mil（76mm x 51mm），给 USB-C 开槽留出间距
const W = 3000;
const H = 2000;
try {
  const polys = await eda.pcb_PrimitivePolyline.getAll();
  for (const p of polys) {
    if (p.getState_Layer() === 11) await eda.pcb_PrimitivePolyline.delete(p.getState_PrimitiveId());
  }
} catch (e) {
  out.steps.push('outline delete: ' + String(e.message || e));
}
const poly = eda.pcb_MathPolygon.createPolygon([0, 0, 'L', W, 0, W, -H, 0, -H, 0, 0]);
const outline = await eda.pcb_PrimitivePolyline.create('', 11, poly, 10, false);
out.outline = outline && outline.getState_PrimitiveId ? outline.getState_PrimitiveId() : String(outline);

// 2) 清线后重新布局 + 布线
try {
  await eda.pcb_Document.clearRouting();
  out.steps.push('cleared routing');
} catch (e) {
  out.steps.push('clearRouting: ' + String(e.message || e));
}
try {
  out.layout = await runJob('autoLayout', () => eda.pcb_Document.startAutoLayout({}));
  out.steps.push('autoLayout ' + out.layout.state);
} catch (e) {
  out.layoutErr = String(e.message || e);
}
try {
  out.route = await runJob('autoRouting', () => eda.pcb_Document.startAutoRouting({ optimization: 2 }));
  out.steps.push('autoRouting ' + out.route.state);
} catch (e) {
  out.routeErr = String(e.message || e);
}

// 3) DRC
try {
  const passed = await eda.pcb_Drc.check(true, false, false);
  const result = await eda.pcb_Drc.getDrcResult();
  out.drc = {
    passed,
    state: result?.state,
    totalCount: result?.totalCount,
    violations: (result?.violations ?? []).map((v) => ({
      rule: v.ruleName,
      type: v.errorType,
      layers: v.layerIds,
      pos: v.position,
      obj1: v.obj1Type,
      obj2: v.obj2Type,
      minDistance: v.minDistance,
      clearance: v.clearance,
    })),
  };
} catch (e) {
  out.drcErr = String(e.message || e);
}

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

// 5) 导出：用完整文件路径，避免依赖不存在的目录
const dir = 'C:/Users/15240/Documents/LCEDA-Pro/projects/555 Breathing LED/';
out.exports = {};
const save = async (file) => {
  try {
    const ok = await eda.sys_FileSystem.saveFileToFileSystem(dir + file.name, file, undefined);
    return { name: file.name, size: file.size, saved: ok };
  } catch (e) {
    return { name: file?.name, err: String(e.message || e) };
  }
};
try {
  out.exports.gerber = await save(await eda.pcb_ManufactureData.getGerberFile('BreathingLED-Gerber'));
  out.exports.bom = await save(await eda.pcb_ManufactureData.getBomFile('BreathingLED-BOM', 'csv'));
  out.exports.pnp = await save(await eda.pcb_ManufactureData.getPickAndPlaceFile('BreathingLED-PnP', 'csv'));
} catch (e) {
  out.exportErr = String(e.message || e);
}

return out;
