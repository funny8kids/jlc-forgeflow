// 官方反推重建页：新建页摆放全部 86 器件并按最终网表布线。
const NETLIST = {"BOOTSEL": ["R2.1", "R3.2", "SW1.3", "SW1.4", "VD1.1"], "CPU_RESET_L": ["R15.1", "VD8.13", "X3.9"], "DVDD_1V1": ["C13.2", "C14.2", "C15.2", "C21.2", "L1.2", "U2.23", "U2.39", "U2.50", "U2.6"], "GND": ["C1.1", "C10.1", "C11.1", "C13.1", "C14.1", "C15.1", "C17.1", "C19.1", "C2.1", "C20.1", "C21.1", "C22.1", "C23.1", "C24.1", "C25.1", "C26.1", "C4.1", "C5.1", "C6.1", "C7.1", "C8.1", "C9.1", "R12.1", "R13.1", "R23.1", "R24.1", "R25.1", "R26.1", "R39.1", "R40.1", "R45.1", "R46.1", "SW1.1", "SW1.2", "SW2.3", "SW2.4", "U1.2", "U2.47", "U3.4", "VD2.1", "VD7.10", "VD7.5", "VD8.10", "VD8.5", "X1.A1_B12", "X1.B1_A12", "X1.S1", "X1.S2", "X1.S3", "X1.S4", "X2.5", "X3.14", "ZQ1.2", "ZQ1.4"], "GPIO0_D2_DEBUG": ["R18.1", "R43.1", "VD8.9"], "GPIO0_D3_DEBUG": ["R17.1", "R37.1", "VD8.8"], "GPIO10": ["R17.2", "U2.14"], "GPIO11": ["R18.2", "U2.15"], "GPIO12": ["R19.2", "U2.16"], "GPIO13": ["R21.2", "U2.17"], "GPIO18": ["U2.29"], "GPIO7": ["R15.2", "U2.10"], "GPIO8": ["R16.2", "U2.12"], "MCU_GPIO40_ADC0": ["R19.1", "R30.1", "R44.1", "VD8.14", "X3.8"], "MCU_GPIO41_ADC1": ["R21.1", "R29.1", "R38.1", "VD7.8", "X3.7"], "MCU_RESET_L": ["R16.1", "VD7.14", "X3.2"], "MCU_SWCLK": ["R9.2", "U2.4"], "MCU_SWDIO": ["R10.2", "U2.5"], "MCU_SWD_SWCLK": ["R9.1", "VD7.13", "X3.3"], "MCU_SWD_SWDIO": ["R10.1", "VD7.12", "X3.4"], "MCU_UART_RX": ["R11.1", "VD4.1", "VD7.9", "X3.6"], "MCU_UART_TX": ["R14.1", "VD3.1", "VD7.11", "X3.5"], "QSPI_SCLK": ["U2.56", "U3.6"], "QSPI_SD0": ["U2.57", "U3.5"], "QSPI_SD1": ["U2.59", "U3.2"], "QSPI_SD2": ["U2.58", "U3.3"], "QSPI_SD3": ["U2.55", "U3.7"], "QSPI_SS0": ["R8.1", "U2.60", "U3.1"], "RUN": ["U2.26"], "SWCLK": ["U2.24"], "SWDIO": ["U2.25"], "UART0_RX": ["R7.2", "U2.3"], "UART0_RX_M0_DEBUG": ["R6.1", "VD6.1", "VD8.11", "X3.11"], "UART0_TX": ["R6.2", "U2.2"], "UART0_TX_M0_DEBUG": ["R7.1", "VD5.1", "VD8.12", "X3.10"], "UART1_RX": ["R14.2", "U2.8"], "UART1_TX": ["R11.2", "U2.7"], "USB_D_N": ["R5.2", "U2.51"], "USB_D_P": ["R4.2", "U2.52"], "VBUS_5V0": ["C1.2", "U1.1", "U1.3", "X1.A4_B9", "X1.B4_A9"], "VCC_3V3": ["C10.2", "C11.2", "C19.2", "C2.2", "C22.2", "C23.2", "C5.2", "C6.2", "C7.2", "C8.2", "C9.2", "R1.2", "R2.2", "R34.2", "R35.2", "R41.2", "R42.2", "U1.5", "U2.1", "U2.11", "U2.20", "U2.30", "U2.38", "U2.44", "U2.45", "U2.49", "U2.53", "U2.54", "U3.8"], "VREG_AVDD": ["C17.2", "R1.1", "U2.46"], "VREG_LX": ["L1.1", "U2.48"], "XIN": ["C24.2", "U2.21", "ZQ1.1"], "XOUT": ["R20.1", "U2.22"], "NET00001": ["R22.1", "X3.1"], "NET00002": ["VD11.1", "VT3.3"], "NET00003": ["R42.1", "VD12.2"], "NET00004": ["R32.2", "X2.4"], "NET00005": ["R12.2", "X1.B5"], "NET00006": ["C4.2", "U1.4"], "NET00007": ["R34.1", "VD9.2"], "NET00008": ["R23.2", "VD3.2"], "NET00009": ["R31.2", "X2.3"], "NET00010": ["VD9.1", "VT1.3"], "NET00011": ["R5.1", "X1.A7", "X1.B7"], "NET00012": ["VD10.1", "VT2.3"], "NET00013": ["C20.2", "R3.1"], "NET00014": ["R44.2", "R46.2", "VT4.1", "VT4.2"], "NET00015": ["R35.1", "VD10.2"], "NET00016": ["R8.2", "VD1.2"], "NET00017": ["R4.1", "X1.A6", "X1.B6"], "NET00018": ["R31.1", "X3.12"], "NET00019": ["R41.1", "VD11.2"], "NET00020": ["C25.2", "R20.2", "ZQ1.3"], "NET00021": ["R43.2", "R45.2", "VT3.1", "VT3.2"], "NET00022": ["R25.2", "VD5.2"], "NET00023": ["R26.2", "VD6.2"], "NET00024": ["R48.1", "U2.32"], "NET00025": ["R29.2", "X2.1"], "NET00026": ["R32.1", "X3.13"], "NET00027": ["R38.2", "R40.2", "VT2.1", "VT2.2"], "NET00028": ["VD12.1", "VT4.3"], "NET00029": ["R24.2", "VD4.2"], "NET00030": ["R30.2", "X2.2"], "NET00031": ["R33.2", "SW2.1", "SW2.2"], "NET00032": ["R13.2", "X1.A5"], "NET00033": ["R48.2", "VD13.2"], "NET00034": ["C26.2", "R33.1"], "NET00035": ["R22.2", "VD2.2"], "NET00036": ["R37.2", "R39.2", "VT1.1", "VT1.2"]};
const out = { steps: [] };
let info = await eda.dmt_Project.getCurrentProjectInfo();
if (!info || !info.data || !info.data.find((b) => b.schematic)) {
  await eda.dmt_Project.openProject('f7126b92ca2a48acbc8ca3f7ca0fe4f1');
  await eda.dmt_Project.waitForReady();
  info = await eda.dmt_Project.getCurrentProjectInfo();
}
const schU = info.data.find((b) => b.schematic);
// 删除旧的 P16 官方页（若存在）
try {
  const old = (schU.schematic.page || []).filter((p) => /^P16/.test(p.name));
  for (const p of old) {
    await eda.dmt_Schematic.deleteSchematicPage?.(p.uuid);
  }
  out.deletedOld = old.length;
} catch (e) { out.delErr = String(e).slice(0, 80); }
await eda.dmt_Project.waitForReady();
const infoA = await eda.dmt_Project.getCurrentProjectInfo();
const schA = infoA.data.find((b) => b.schematic);
const pageUuid = await eda.dmt_Schematic.createSchematicPage(schA.schematic.uuid);
await eda.dmt_Project.waitForReady();
const info2 = await eda.dmt_Project.getCurrentProjectInfo();
const mine = info2.data.find((b) => b.schematic);
const pages = mine.schematic.page || [];
const pg = pages.find((p) => p.uuid === pageUuid) || pages[pages.length - 1];
const ctx = { projectId: info2.uuid, schematicName: mine.schematic.name, pageName: pg.name };
out.page = pg.name;
const tab = await eda.dmt_EditorControl.openDocument(pg.uuid);
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
await new Promise((r) => setTimeout(r, 1500));
const LIB = '0819f05c4eef4c71ace90d822a990e87';
const PARTS = [["U2", "RP2354A", 250, 620, 0], ["U1", "AP2210K-3.3TRG1", 640, 760, 0], ["U3", "W25Q128JVPIQ", 640, 620, 0], ["ZQ1", "ABM8-272-T3", 520, 700, 0], ["X1", "TYPE-C 16PIN 2MD(073)", 120, 430, 0], ["X3", "HX PM1.27-2x7P TP", 330, 430, 0], ["X2", "HX PM1.27-1x5P TP-YQ", 480, 430, 0], ["SW1", "SKSCLCE010", 620, 430, 0], ["SW2", "SKSCLCE010", 740, 430, 0], ["VT1", "DMN26D0UT-7", 850, 700, 0], ["VT2", "DMN26D0UT-7", 850, 640, 0], ["VT3", "DMN26D0UT-7", 850, 580, 0], ["VT4", "DMN26D0UT-7", 850, 520, 0], ["L1", "AOTA-B201610S3R3-101-T", 760, 760, 0], ["VD7", "TPD6E05U06RVZR", 900, 760, 0], ["VD8", "TPD6E05U06RVZR", 1000, 760, 0], ["C4", "0603CG150J500NT", 60, 330, 90], ["C5", "CC0603KRX7R9BB104", 140, 330, 90], ["C6", "CC0603KRX7R9BB104", 220, 330, 90], ["C7", "CC0603KRX7R9BB104", 300, 330, 90], ["C8", "CC0603KRX7R9BB104", 380, 330, 90], ["C9", "CC0603KRX7R9BB104", 60, 294, 90], ["C10", "CC0603KRX7R9BB104", 140, 294, 90], ["C11", "CC0603KRX7R9BB104", 220, 294, 90], ["C13", "CC0603KRX7R9BB104", 300, 294, 90], ["C14", "CC0603KRX7R9BB104", 380, 294, 90], ["C23", "CC0603KRX7R9BB104", 60, 258, 90], ["C15", "0402X475M6R3NT", 140, 258, 90], ["C17", "0402X475M6R3NT", 220, 258, 90], ["C19", "0402X475M6R3NT", 300, 258, 90], ["C21", "0402X475M6R3NT", 380, 258, 90], ["C22", "0402X475M6R3NT", 60, 222, 90], ["C20", "C1005JB1H103K050BB", 140, 222, 90], ["C26", "C1005JB1H103K050BB", 220, 222, 90], ["C24", "0603CG150J500NT", 300, 222, 90], ["C25", "0603CG150J500NT", 380, 222, 90], ["VD2", "APTD1608ZGCK", 60, 186, 90], ["VD13", "APTD1608ZGCK", 140, 186, 90], ["VD3", "APTD1608ZGCK", 220, 186, 90], ["VD5", "APTD1608ZGCK", 300, 186, 90], ["VD4", "APTD1608LSECK/J4-PF", 380, 186, 90], ["VD6", "APTD1608LSECK/J4-PF", 60, 150, 90], ["VD9", "APTD1608SYC/J3", 140, 150, 90], ["VD10", "APTD1608SYC/J3", 220, 150, 90], ["VD11", "APTD1608SYC/J3", 300, 150, 90], ["VD12", "APTD1608SYC/J3", 380, 150, 90], ["R5", "RC0603FR-0727RL", 60, 114, 90], ["R6", "0603WAF1000T5E", 140, 114, 90], ["R7", "0603WAF1000T5E", 220, 114, 90], ["R8", "0603WAF1001T5E", 300, 114, 90], ["R9", "0603WAF1000T5E", 380, 114, 90], ["R10", "0603WAF1000T5E", 60, 78, 90], ["R11", "0603WAF1000T5E", 140, 78, 90], ["R12", "0603WAF5101T5E", 220, 78, 90], ["R13", "0603WAF5101T5E", 300, 78, 90], ["R14", "0603WAF1000T5E", 380, 78, 90], ["R15", "CH0603-330RJFW", 460, 330, 90], ["R16", "CH0603-330RJFW", 540, 330, 90], ["R17", "CH0603-330RJFW", 620, 330, 90], ["R18", "CH0603-330RJFW", 700, 330, 90], ["R19", "CH0603-330RJFW", 780, 330, 90], ["R20", "0603WAF1000T5E", 860, 330, 90], ["R21", "CH0603-330RJFW", 940, 330, 90], ["R22", "SR0603FR-7T680RL", 1020, 330, 90], ["R23", "SR0603FR-7T680RL", 460, 294, 90], ["R24", "0603WAF1201T5E", 540, 294, 90], ["R25", "SR0603FR-7T680RL", 620, 294, 90], ["R26", "0603WAF1201T5E", 700, 294, 90], ["R29", "0603WAF1000T5E", 780, 294, 90], ["R30", "0603WAF1000T5E", 860, 294, 90], ["R31", "0603WAF1000T5E", 940, 294, 90], ["R32", "0603WAF1000T5E", 1020, 294, 90], ["R33", "0603WAF1001T5E", 460, 258, 90], ["R34", "0603WAF1001T5E", 540, 258, 90], ["R35", "0603WAF1001T5E", 620, 258, 90], ["R37", "0603WAF1000T5E", 700, 258, 90], ["R38", "0603WAF1000T5E", 780, 258, 90], ["R39", "CPF0603B510KE1", 860, 258, 90], ["R40", "CPF0603B510KE1", 940, 258, 90], ["R41", "CPF0603B510KE1", 1020, 258, 90], ["R42", "CPF0603B510KE1", 460, 222, 90], ["R43", "0603WAF1000T5E", 540, 222, 90], ["R44", "CPF0603B510KE1", 620, 222, 90], ["R45", "CPF0603B510KE1", 700, 222, 90], ["R46", "CPF0603B510KE1", 780, 222, 90], ["R48", "SR0603FR-7T680RL", 860, 222, 90], ["R4", "RC0603FR-0727RL", 100, 368, 90], ["C1", "0402X475M6R3NT", 180, 368, 90], ["R1", "0603WAF33R0T5E", 260, 368, 90], ["C2", "0402X475M6R3NT", 340, 368, 90], ["R2", "0603WAF1002T5E", 420, 368, 90], ["R3", "0603WAF1000T5E", 500, 368, 90], ["VD1", "RB751S-40-7-F", 580, 368, 90]];
let placedN = 0;
for (const [ref, name, x, y, rot] of PARTS) {
  const r = await eda.sch_SourcePrimitiveComponent.add({ ...ctx, libraryUuid: LIB, name, x, y, designator: ref, rotation: rot, mirror: false });
  if (!r.ok) { out.steps.push('FAIL ' + ref + ' ' + JSON.stringify(r.error).slice(0, 60)); continue; }
  placedN++;
}
out.placed = placedN;
const comps = await eda.sch_PrimitiveComponent.getAll();
const pinsBy = {};
for (const c of comps) {
  try {
    const g = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(c.primitiveId);
    pinsBy[c.designator] = (g || []).map((p) => ({ ...p }));
  } catch (e) {}
}
const STUB = 10;
const DIR = { left: [-STUB, 0], right: [STUB, 0], top: [0, STUB], bottom: [0, -STUB] };
const ROT = { left: 180, right: 0, top: 90, bottom: 270 };
const norm = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
let wired = 0;
const unresolved = {};
const errors = [];
for (const [net, list] of Object.entries(NETLIST)) {
  for (const ref of list) {
    const dev = ref.split('.')[0];
    const pn = ref.slice(dev.length + 1);
    const pins = pinsBy[dev] || [];
    const p = pins.find((q) => norm(q.pinNumber) === norm(pn));
    if (!p) { (unresolved[dev] ??= []).push(pn); continue; }
    const [dx, dy] = DIR[p.side] ?? [STUB, 0];
    const ex = p.x + dx, ey = p.y + dy;
    try {
      await eda.sch_SourcePrimitiveWire.add({ ...ctx, line: [p.x, p.y, ex, ey], net });
      await eda.sch_SourcePrimitiveAttribute.addNetLabel({ ...ctx, net, x: ex, y: ey, rotation: ROT[p.side] ?? 0, mirror: false });
      wired++;
    } catch (e) { errors.push(net + ' ' + ref + ' ' + String(e.message || e).slice(0, 40)); }
  }
}
out.wired = wired;
out.unresolved = unresolved;
out.errors = errors;
await eda.sch_SourceDocument.waitForPersistReady({ projectId: ctx.projectId, timeoutMs: 60000 });
const v = await eda.sch_Drc.check(true, false, true);
out.erc = (v || []).length;
return out;
