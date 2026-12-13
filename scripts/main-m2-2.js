// M.2 页连线：按官方引脚表（docs/hardware/M2-port.md）逐脚标网络 + 电源电路。
const out = { wires: 0, labels: 0, unresolved: {}, errors: [] };
const info = await eda.dmt_Project.getCurrentProjectInfo();
const mine = info.data.find((b) => b.schematic) || info.data[0];
const pages = mine.schematic.page || [];
const pg = pages[pages.length - 1];
const ctx = { projectId: info.uuid, schematicName: mine.schematic.name, pageName: pg.name };
out.page = pg.name;
const tab = await eda.dmt_EditorControl.openDocument(pg.uuid);
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
await new Promise((r) => setTimeout(r, 1200));

const comps = await eda.sch_PrimitiveComponent.getAll();
const byDes = {};
for (const c of comps) byDes[c.designator] = c;
const pins = {};
for (const ref of Object.keys(byDes)) {
  try {
    const g = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(byDes[ref].primitiveId);
    pins[ref] = (g || []).map((p) => ({ ...p }));
  } catch (e) {}
}

// 官方 75 脚表（Key B 缺口 12-19）：仅列有信号的脚
const X4NETS = {
  1: 'M2_CONFIG_3', 2: 'VCC3V3_M2', 3: 'GND', 4: 'VCC3V3_M2', 5: 'GND',
  6: 'M2_FULL_CARD_POWER_OFF', 7: 'USB_DP_M2', 8: 'M2_WDISABLE1', 9: 'USB_DM_M2',
  10: 'M2_GPIO9_LED1', 11: 'GND',
  20: 'M2_GPIO5', 21: 'M2_CONFIG_0', 22: 'M2_GPIO6', 23: 'M2_GPIO11', 24: 'M2_GPIO7',
  25: 'M2_DPR', 26: 'M2_GPIO10', 27: 'GND', 28: 'M2_GPIO8_PLA_S2',
  29: 'M2_USB3_RX_N', 30: 'M2_SIM_RST', 31: 'M2_USB3_RX_P', 32: 'M2_SIM_CLK',
  33: 'GND', 34: 'M2_SIM_IO', 35: 'M2_USB3_TX_N', 36: 'M2_SIM_VCC',
  37: 'M2_USB3_TX_P', 38: 'M2_DEVSLP', 39: 'GND', 40: 'M2_GPIO0_SMB_CLK',
  41: 'M2_PCIE_RX_N', 42: 'M2_GPIO1_SMB_DATA', 43: 'M2_PCIE_RX_P', 44: 'M2_GPIO2_ALERT',
  45: 'GND', 46: 'M2_GPIO3', 47: 'M2_PCIE_TX_N', 48: 'M2_GPIO4', 49: 'M2_PCIE_TX_P',
  50: 'M2_PERST', 51: 'GND', 52: 'M2_CLKREQ', 53: 'M2_REFCLK_N', 54: 'M2_PEWAKE',
  55: 'M2_REFCLK_P', 56: 'NC', 57: 'GND', 58: 'NC', 59: 'M2_ANTCTL0', 60: 'M2_COEX3',
  61: 'M2_ANTCTL1', 62: 'M2_COEX_TXD', 63: 'M2_ANTCTL2', 64: 'M2_COEX_RXD',
  65: 'M2_ANTCTL3', 66: 'M2_SIM_DETECT', 67: 'M2_RESET', 68: 'M2_SUSCLK',
  69: 'M2_CONFIG_1', 70: 'VCC3V3_M2', 71: 'GND', 72: 'VCC3V3_M2', 73: 'GND', 74: 'VCC3V3_M2', 75: 'M2_CONFIG_2',
};
const NETS = Object.entries(X4NETS).map(([pin, net]) => ['X4', String(pin), net]);
NETS.push(
  ['U8', 'VIN', 'VCCB4V8_SYS'], ['U8', 'EN', 'M2_PWR_EN'], ['U8', 'SW', 'M2_SW'],
  ['U8', 'FB', 'VCC3V3_M2'], ['U8', 'GND', 'GND'], ['U8', 'AGND', 'GND'],
  ['L13', '1', 'M2_SW'], ['L13', '2', 'VCC3V3_M2'],
  ['VD9', 'A', 'VCC3V3_M2'], ['VD9', 'K', 'VCC3V3_ALT'],
  ['U20', 'OE#', 'GND'], ['U20', 'A', 'M2_WDISABLE1'], ['U20', 'Y', 'M2_WDIS_OD'],
  ['U20', 'VCC', 'VCC3V3_M2'], ['U20', 'GND', 'GND'],
  ['C1', '1', 'VCCB4V8_SYS'], ['C1', '2', 'GND'],
  ['C2', '1', 'VCCB4V8_SYS'], ['C2', '2', 'GND'],
  ['C3', '1', 'VCC3V3_M2'], ['C3', '2', 'GND'],
  ['R1', '1', 'VCC3V3_M2'], ['R1', '2', 'M2_FB_SENSE'],
);

const norm = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const STUB = 10;
const DIR = { left: [-STUB, 0], right: [STUB, 0], top: [0, STUB], bottom: [0, -STUB] };
const ROT = { left: 180, right: 0, top: 90, bottom: 270 };

for (const [ref, pinName, net] of NETS) {
  const list = pins[ref] || [];
  const hits = list.filter((p) => norm(p.pinName) === norm(pinName) || norm(p.pinNumber) === norm(pinName));
  if (!hits.length) { (out.unresolved[ref] ??= []).push(pinName); continue; }
  for (const p of hits) {
    const [dx, dy] = DIR[p.side] ?? [STUB, 0];
    const ex = p.x + dx, ey = p.y + dy;
    const w = await eda.sch_SourcePrimitiveWire.add({ ...ctx, line: [p.x, p.y, ex, ey], net });
    if (!w.ok) { out.errors.push(ref + '.' + pinName + ' ' + JSON.stringify(w.error).slice(0, 50)); continue; }
    out.wires++;
    const l = await eda.sch_SourcePrimitiveAttribute.addNetLabel({ ...ctx, net, x: ex, y: ey, rotation: ROT[p.side] ?? 0, mirror: false });
    if (l.ok) out.labels++; else out.errors.push('L ' + ref + '.' + pinName);
  }
}
await eda.sch_SourceDocument.waitForPersistReady({ projectId: ctx.projectId, timeoutMs: 60000 });
const viol = await eda.sch_Drc.check(true, false, true);
const byRule = {};
for (const v of viol || []) byRule[v.rule] = (byRule[v.rule] || 0) + 1;
out.erc = { total: (viol || []).length, byRule };
return out;
