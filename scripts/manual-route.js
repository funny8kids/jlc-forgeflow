// 手工补布 Debug Probe 的 QSPI 总线与 BOOT_BTN。
// QSPI 五根线用「直斜线扇出」：U1 底排焊盘顺序与 U3 侧过孔顺序一致，斜线互不相交，全部走 Inner1。
const out = { steps: [], errors: [] };
const L_TOP = 1, L_BOT = 2, L_IN1 = 15;
const W = 6;        // 6 mil 线宽
const HOLE = 12, VIA_D = 24;

const BUS = [
  // [net, u1x, u3targetX, u3padX, u3padY]
  ['QSPI_SS', 677, 950, 984, -1063],
  ['QSPI_SD1', 693, 980, 984, -1102],
  ['QSPI_SD2', 709, 1010, 1063, -1063],
  ['QSPI_SD0', 724, 1040, 1024, -1102],
  ['QSPI_SD3', 756, 1070, 1063, -1102],
];

async function via(net, x, y) { return eda.pcb_PrimitiveVia.create(net, x, y, HOLE, VIA_D); }
async function line(net, layer, x1, y1, x2, y2) { return eda.pcb_PrimitiveLine.create(net, layer, x1, y1, x2, y2, W, false); }

for (const [net, u1x, tx, px, py] of BUS) {
  try {
    // U1 焊盘 → 过孔（顶层短竖线）
    await line(net, L_TOP, u1x, -607, u1x, -660);
    await via(net, u1x, -660);
    // 内层直斜线
    await line(net, L_IN1, u1x, -660, tx, -1130);
    await via(net, tx, -1130);
    // 过孔 → U3 焊盘（顶层短斜线）
    await line(net, L_TOP, tx, -1130, px, py);
    out.steps.push(net);
  } catch (e) {
    out.errors.push(net + ': ' + String(e.message || e).slice(0, 80));
  }
}

// BOOT_BTN：SW3(1315,-320) → R6(1437,-955)，走底层 L 形
try {
  await line('BOOT_BTN', L_BOT, 1315, -320, 1315, -955);
  await line('BOOT_BTN', L_BOT, 1315, -955, 1437, -955);
  out.steps.push('BOOT_BTN');
} catch (e) { out.errors.push('BOOT_BTN: ' + String(e.message || e).slice(0, 80)); }

// QSPI_SS 还要接 R6.1(1437,-1014)：底层下引后左行到 (950,-1130) 的 SS 过孔
try {
  await line('QSPI_SS', L_BOT, 1437, -1014, 1437, -1130);
  await line('QSPI_SS', L_BOT, 1437, -1130, 950, -1130);
  out.steps.push('SS-R6');
} catch (e) { out.errors.push('SS-R6: ' + String(e.message || e).slice(0, 80)); }

await eda.pcb_Document.save();
const rat = await eda.pcb_Document.getRatlines();
out.ratlines = rat && rat.total;
out.nets = [...new Set(((rat&&rat.items)||[]).map(i => i.net))];
return out;
