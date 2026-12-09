// 精细布局 v2：收紧板框并按功能成排对齐，然后重布。
// 用法：node scripts/relayout-v2.js <sessionId>

const MIL = 0.0254;
const BOARD_W_MM = 33.0;
const BOARD_H_MM = 21.0;

const mm2mil = (mm) => mm / MIL;
const yMm2mil = (yMm) => (yMm - BOARD_H_MM) / MIL;

// 阻容一律 rot 90（竖排）成排并齐；IC 与连接器按封装朝向。
const PLAN = [
  // 顶部一排：555 定时网络 + 达林顿驱动
  ['R1', 2.2, 18.6, 90, '定时 R1'],
  ['R2', 3.6, 18.6, 90, '定时 R2'],
  ['C3', 5.2, 18.6, 90, '定时 C3（0805）'],
  ['R4', 10.4, 18.6, 90, '基极电阻'],
  ['Q2', 13.8, 18.2, 180, '达林顿前级'],
  ['Q1', 16.2, 18.2, 180, '驱动管'],
  ['R9', 18.8, 18.6, 90, '射极电阻'],
  ['D1', 21.8, 18.6, 0, 'LED'],
  // 左：555
  ['U1', 5.2, 12.3, 180, '555'],
  ['C4', 2.6, 4.6, 90, 'CV 旁路'],
  // 去耦贴近 U1 的 VCC（脚 8 在 9.01,-12.51）。放 7.2 会让 GND 焊盘正对脚 8 只剩 0.015mm，
  // 下移到 6.4 留 0.8mm；到 VCC 脚距离约 2.5mm，首版是 11.0mm
  ['C5', 8.4, 6.4, 0, '555 去耦'],
  // 中：电池座 + 输出电容
  ['J2', 12.0, 9.4, 270, '电池座'],
  ['C2', 15.2, 9.4, 90, '输出电容'],
  // 右：充电 IC + 输入电容 + PROG + CC 下拉
  ['U2', 19.6, 9.4, 180, '充电 IC'],
  ['C1', 22.4, 15.2, 90, '输入电容'],
  ['R6', 22.4, 3.8, 90, 'PROG'],
  // J1 底部有 23.6x51.2 mil 的开槽孔在 (26.8, 5.1) 附近，R7/R8 必须避开
  ['R7', 24.5, 2.2, 90, 'CC1 下拉'],
  ['R8', 25.9, 2.2, 90, 'CC2 下拉'],
  // USB-C 贴右边缘
  ['J1', 28.6, 9.4, 90, 'USB-C'],
];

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

const pTab = await eda.dmt_EditorControl.openDocument(info.data[0].pcb.uuid);
await eda.dmt_EditorControl.waitForDocumentReady(pTab, 60000);
await sleep(2000);

// 1) 收紧板框
const W = Math.round(mm2mil(BOARD_W_MM));
const H = Math.round(mm2mil(BOARD_H_MM));
try {
  const polys = await eda.pcb_PrimitivePolyline.getAll();
  for (const p of polys) {
    if (p.getState_Layer() === 11) await eda.pcb_PrimitivePolyline.delete(p.getState_PrimitiveId());
  }
} catch (e) { out.steps.push('outline del: ' + String(e.message || e)); }
const poly = eda.pcb_MathPolygon.createPolygon([0, 0, 'L', W, 0, W, -H, 0, -H, 0, 0]);
await eda.pcb_PrimitivePolyline.create('', 11, poly, 10, false);
out.board = { wMil: W, hMil: H, wMm: BOARD_W_MM, hMm: BOARD_H_MM };

// 2) 按计划摆放
const comps = await eda.pcb_PrimitiveComponent.getAll();
const byDes = new Map();
for (const c of comps) {
  const d = c.getState_Designator();
  if (d) byDes.set(d, c);
}
let placed = 0;
for (const [ref, xMm, yMm, rot] of PLAN) {
  const c = byDes.get(ref);
  if (!c) { out.steps.push('missing ' + ref); continue; }
  try {
    await eda.pcb_PrimitiveComponent.modify(c.getState_PrimitiveId(), {
      x: mm2mil(xMm),
      y: yMm2mil(yMm),
      rotation: rot,
    });
    placed++;
  } catch (e) { out.steps.push(ref + ': ' + String(e.message || e)); }
}
out.placed = placed;

// 3) 清线 → 重布
async function runJob(label, start) {
  const { jobId } = await start();
  for (let i = 0; i < 300; i++) {
    const st = await eda.pcb_Document.getAutoJobStatus(jobId);
    if (!st) throw new Error(label + ' not found');
    if (['completed', 'failed', 'canceled'].includes(st.state)) {
      const log = await eda.pcb_Document.getAutoJobLog(jobId);
      return { state: st.state, tail: (log?.logs ?? []).slice(-2).map((l) => l.message) };
    }
    await sleep(1000);
  }
  throw new Error(label + ' timeout');
}
try { await eda.pcb_Document.clearRouting(); out.steps.push('cleared'); } catch (e) { out.steps.push('clear: ' + String(e.message || e)); }
try {
  out.route = await runJob('route', () => eda.pcb_Document.startAutoRouting({ optimization: 2 }));
  out.steps.push('routed ' + out.route.state);
} catch (e) { out.routeErr = String(e.message || e); }

// 4) DRC + 统计
try {
  out.drcPassed = await eda.pcb_Drc.check(true, false, false);
  const r = await eda.pcb_Drc.getDrcResult();
  out.drc = { state: r?.state, total: r?.totalCount };
  out.violations = (r?.violations ?? []).slice(0, 8).map((v) => ({
    rule: v.ruleName,
    pos: { x: Math.round(v.position.x), y: Math.round(v.position.y) },
    a: v.obj1Type, b: v.obj2Type,
  }));
} catch (e) { out.drcErr = String(e.message || e); }

try {
  out.tracks = (await eda.pcb_PrimitiveLine.getAll()).length;
  out.vias = (await eda.pcb_PrimitiveVia.getAll()).length;
  const rat = await eda.pcb_Document.getRatlines();
  out.ratlines = rat?.total ?? 0;
  await eda.pcb_Document.save();
  out.steps.push('saved');
} catch (e) { out.statErr = String(e.message || e); }

return out;
