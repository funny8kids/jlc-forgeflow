// Debug Probe 重建板的精细布局：按功能成排摆放，然后清线重布、DRC。
// 用法：node scripts/relayout-probe.js <sessionId>
//
// 坐标与 docs/cases/debug-probe/board.json 一致（mm，原点左下角，y 向上），
// 板框 46 x 30 mm。这样布局与外壳开口是同一份数据，改 board.json 后两边一起变。
//
// 摆放原则：
//   - 连接器、按键、LED 的位置直接取 board.json，保证与外壳开口对齐
//   - 每颗 LED 的限流电阻紧贴它（LED 在内排，电阻在外排）
//   - U1 的片内稳压电路（L1/C6/C7/C9/R3）与去耦（C8/C10/C11/C12）贴近 U1
//   - USB 串联终端 R7/R8 靠近 U1，走线再去 J1
//   - 晶振与负载电容靠近 XIN/XOUT

const MIL = 0.0254;
const BOARD_W_MM = 46.0;
const BOARD_H_MM = 30.0;

const mm2mil = (mm) => mm / MIL;
const yMm2mil = (yMm) => (yMm - BOARD_H_MM) / MIL;

const PLAN = [
  // 左侧：debug 口与 5-pin 引出
  ['J2', 4.0, 15.0, 0, 'debug 口 2x7'],
  ['J3', 10.5, 15.0, 0, '5-pin 引出'],

  // 中央：主控
  ['U1', 20.0, 15.0, 0, 'RP2350A'],

  // 片内开关稳压：电感与三颗 4.7uF 必须贴近 U1
  ['L1', 15.0, 19.5, 0, '稳压电感'],
  ['C6', 13.5, 15.0, 90, '稳压输入'],
  ['C7', 15.0, 10.5, 90, '稳压输出'],
  ['C9', 17.5, 20.5, 90, 'VREG_AVDD 滤波'],
  ['R3', 13.5, 11.5, 90, 'AVDD 滤波电阻'],

  // 去耦：围在 U1 四周
  ['C8', 20.0, 20.0, 90, '去耦'],
  ['C10', 24.0, 20.0, 90, '去耦'],
  ['C11', 24.0, 10.0, 90, '去耦'],
  ['C12', 20.0, 10.0, 90, '去耦'],

  // 晶振
  ['Y1', 29.0, 16.0, 0, '12MHz 晶振'],
  ['C3', 27.0, 19.0, 90, '晶振负载'],
  ['C4', 31.0, 19.0, 90, '晶振负载'],
  ['R2', 29.0, 13.0, 0, '晶振阻尼'],

  // Flash 与启动相关
  ['U3', 33.0, 9.5, 0, 'QSPI Flash'],
  ['R1', 36.5, 12.0, 90, 'QSPI_SS 上拉（DNF）'],
  ['R6', 36.5, 9.0, 90, 'BOOT 串联'],

  // USB：串联终端靠近 U1
  ['R7', 26.0, 12.5, 0, 'USB_DP 终端'],
  ['R8', 26.0, 17.5, 0, 'USB_DM 终端'],

  // 右侧：USB-C、LDO、CC 下拉
  ['J1', 42.5, 15.0, 90, 'USB-C'],
  ['U2', 39.0, 9.0, 0, 'LDO 3.3V'],
  ['C1', 42.0, 9.0, 90, 'LDO 输入'],
  ['C5', 36.0, 6.5, 90, 'LDO 输出'],
  ['R11', 39.5, 18.5, 90, 'CC1 下拉'],
  ['R12', 39.5, 11.5, 90, 'CC2 下拉'],

  // 按键
  ['SW1', 34.0, 15.0, 0, 'CPU RESET'],
  ['SW2', 32.5, 26.8, 0, 'MCU RESET（侧按）'],
  ['SW3', 35.5, 26.8, 0, 'PROBE BOOT（侧按）'],

  // 上排 LED 与限流电阻
  ['D1', 18.0, 24.5, 0, 'MCU IO41'],
  ['D2', 22.0, 24.5, 0, 'MCU IO40'],
  ['D3', 26.0, 24.5, 0, 'MCU TX'],
  ['D4', 30.0, 24.5, 0, 'MCU RX'],
  ['D10', 38.0, 24.5, 0, 'PROBE IO20'],
  ['R13', 18.0, 27.5, 90, 'D1 限流'],
  ['R14', 22.0, 27.5, 90, 'D2 限流'],
  ['R15', 26.0, 27.5, 90, 'D3 限流'],
  ['R16', 30.0, 27.5, 90, 'D4 限流'],
  ['R22', 38.0, 27.5, 90, 'D10 限流'],

  // 下排 LED 与限流电阻
  ['D5', 18.0, 5.5, 0, 'CPU 0D2'],
  ['D6', 22.0, 5.5, 0, 'CPU 0D3'],
  ['D7', 26.0, 5.5, 0, 'CPU TX'],
  ['D8', 30.0, 5.5, 0, 'CPU RX'],
  ['D9', 38.0, 5.5, 0, 'MCU PWR'],
  ['R17', 18.0, 2.5, 90, 'D5 限流'],
  ['R18', 22.0, 2.5, 90, 'D6 限流'],
  ['R19', 26.0, 2.5, 90, 'D7 限流'],
  ['R20', 30.0, 2.5, 90, 'D8 限流'],
  ['R21', 38.0, 2.5, 90, 'D9 限流'],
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

// 1) 板框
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
const missing = [];
let placed = 0;
for (const [ref, xMm, yMm, rot] of PLAN) {
  const c = byDes.get(ref);
  if (!c) { missing.push(ref); continue; }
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
out.missing = missing;

// 3) 清线 → 重布
async function runJob(label, start) {
  const { jobId } = await start();
  for (let i = 0; i < 600; i++) {
    const st = await eda.pcb_Document.getAutoJobStatus(jobId);
    if (!st) throw new Error(label + ' not found');
    if (['completed', 'failed', 'canceled'].includes(st.state)) {
      const log = await eda.pcb_Document.getAutoJobLog(jobId);
      return { state: st.state, tail: (log?.logs ?? []).slice(-3).map((l) => l.message) };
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
  out.violations = (r?.violations ?? []).slice(0, 12).map((v) => ({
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
