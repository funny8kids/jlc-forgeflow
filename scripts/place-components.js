// 手动按功能分区摆放器件，替代不认电气约束的自动布局。
// 用法：node scripts/place-components.js <sessionId>

const MIL = 0.0254;
const BOARD_W_MM = 35.56;
const BOARD_H_MM = 25.4;

const mm2mil = (mm) => mm / MIL;
// PCB 的 y=0 在板子上边，向下为负
const yMm2mil = (yMm) => (yMm - BOARD_H_MM) / MIL;

// 功能分区：
//   右侧 —— USB-C → 输入电容 → 充电 IC → 输出电容 → 电池座
//   左上 —— 555 定时器 + 定时网络
//   顶部 —— LED 驱动
// 阻容用 rot 0（竖排，宽 0.86mm）以便紧凑并排。
const PLAN = [
  // —— 充电链路（右）——
  ['J1', 31.0, 12.7, 90, 'USB-C'],
  ['C1', 26.4, 18.4, 90, '输入电容'],
  ['U2', 22.0, 12.7, 180, '充电 IC'],
  ['R6', 26.4, 7.4, 90, 'PROG'],
  ['C2', 17.4, 12.7, 90, '输出电容'],
  ['J2', 13.6, 12.7, 270, '电池座'],
  ['R7', 29.8, 5.4, 90, 'CC1 下拉'],
  ['R8', 31.1, 5.4, 90, 'CC2 下拉'],
  // —— 555 定时器（左）——
  ['U1', 6.8, 16.5, 180, '555'],
  ['R1', 2.4, 23.2, 90, '定时 R1'],
  ['R2', 3.8, 23.2, 90, '定时 R2'],
  ['C3', 5.2, 23.2, 90, '定时 C3'],
  ['R3', 12.4, 7.6, 90, 'CV 上拉'],
  ['C4', 13.8, 7.6, 90, 'CV 电容'],
  ['C5', 9.0, 10.6, 0, '555 去耦'],
  // —— LED 驱动（顶部）——
  ['R4', 18.2, 22.5, 90, '基极电阻'],
  ['Q1', 21.0, 22.2, 180, '驱动管'],
  ['D1', 25.0, 22.5, 0, 'LED'],
  ['R5', 28.0, 22.5, 90, '限流'],
];

const out = { placed: [], errors: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

const comps = await eda.pcb_PrimitiveComponent.getAll();
const byDes = new Map();
for (const c of comps) {
  const d = c.getState_Designator();
  if (d) byDes.set(d, c);
}
out.found = byDes.size;

for (const [ref, xMm, yMm, rot, note] of PLAN) {
  const c = byDes.get(ref);
  if (!c) { out.errors.push(ref + ' 未找到'); continue; }
  const id = c.getState_PrimitiveId();
  const x = mm2mil(xMm);
  const y = yMm2mil(yMm);
  try {
    await eda.pcb_PrimitiveComponent.modify(id, { x, y, rotation: rot });
    out.placed.push({ ref, x: Math.round(x), y: Math.round(y), rot, note });
  } catch (e) {
    out.errors.push(ref + ': ' + String(e.message || e));
  }
}

await eda.pcb_Document.save();
return out;
