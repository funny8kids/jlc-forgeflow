// 官方规格 PCB 摆件：按功能布局直接创建器件并设定位号（绕过原理图多页导入）。
const PLAN = [["U2", "RP2354A", 1280, -985, 0], ["U1", "AP2210K-3.3TRG1", 2150, -700, 0], ["U3", "W25Q128JVPIQ", 1850, -1400, 0], ["ZQ1", "ABM8-272-T3", 900, -800, 0], ["X1", "TYPE-C 16PIN 2MD(073)", 2430, -985, 90], ["X3", "HX PM1.27-2x7P TP", 150, -985, 0], ["X2", "HX PM1.27-1x5P TP-YQ", 150, -1650, 0], ["SW1", "SKSCLCE010", 2100, -330, 0], ["SW2", "SKSCLCE010", 1280, -180, 0], ["VT1", "DMN26D0UT-7", 620, -1420, 0], ["VT2", "DMN26D0UT-7", 900, -1420, 0], ["VT3", "DMN26D0UT-7", 1180, -1420, 0], ["VT4", "DMN26D0UT-7", 1460, -1420, 0], ["L1", "AOTA-B201610S3R3-101-T", 1680, -1050, 0], ["VD7", "TPD6E05U06RVZR", 450, -1100, 0], ["VD8", "TPD6E05U06RVZR", 450, -1400, 0], ["C5", "CC0603KRX7R9BB104", 750, -760, 0], ["C6", "CC0603KRX7R9BB104", 850, -760, 0], ["C7", "CC0603KRX7R9BB104", 950, -760, 0], ["C8", "CC0603KRX7R9BB104", 1050, -760, 0], ["C9", "CC0603KRX7R9BB104", 1150, -760, 0], ["C10", "CC0603KRX7R9BB104", 1350, -760, 0], ["C11", "CC0603KRX7R9BB104", 1450, -760, 0], ["C13", "CC0603KRX7R9BB104", 1550, -760, 0], ["C14", "CC0603KRX7R9BB104", 1650, -760, 0], ["C23", "CC0603KRX7R9BB104", 1950, -1500, 0], ["C4", "0603CG150J500NT", 2050, -780, 0], ["C15", "0402X475M6R3NT", 1700, -900, 0], ["C17", "0402X475M6R3NT", 1800, -900, 0], ["C19", "0402X475M6R3NT", 1700, -1000, 0], ["C21", "0402X475M6R3NT", 1800, -1000, 0], ["C22", "0402X475M6R3NT", 1900, -950, 0], ["R1", "RC0603FR-0733RL", 1950, -880, 90], ["C1", "0402X475M6R3NT", 2050, -620, 0], ["C2", "0402X475M6R3NT", 2250, -620, 0], ["C20", "C1005JB1H103K050BB", 1950, -620, 0], ["C24", "0603CG150J500NT", 830, -900, 90], ["C25", "0603CG150J500NT", 970, -900, 90], ["R33", "0603WAF1001T5E", 950, -300, 90], ["C26", "C1005JB1H103K050BB", 1050, -300, 90], ["R2", "0603WAF1002T5E", 2200, -430, 90], ["R3", "0603WAF1000T5E", 2050, -550, 0], ["VD1", "B5819W", 2150, -550, 0], ["R4", "RC0603FR-0727RL", 1900, -1000, 0], ["R5", "RC0603FR-0727RL", 1900, -1080, 0], ["R12", "0603WAF5101T5E", 2250, -800, 90], ["R13", "0603WAF5101T5E", 2250, -1150, 90], ["R6", "0603WAF1000T5E", 700, -1150, 0], ["R7", "0603WAF1000T5E", 790, -1150, 0], ["R9", "0603WAF1000T5E", 880, -1150, 0], ["R10", "0603WAF1000T5E", 970, -1150, 0], ["R11", "0603WAF1000T5E", 1060, -1150, 0], ["R14", "0603WAF1000T5E", 1150, -1150, 0], ["R15", "CH0603-330RJFW", 700, -1250, 0], ["R16", "CH0603-330RJFW", 790, -1250, 0], ["R17", "CH0603-330RJFW", 880, -1250, 0], ["R18", "CH0603-330RJFW", 970, -1250, 0], ["R19", "CH0603-330RJFW", 1060, -1250, 0], ["R21", "CH0603-330RJFW", 1150, -1250, 0], ["R8", "0603WAF1001T5E", 1500, -1250, 90], ["R20", "0603WAF1000T5E", 1300, -600, 90], ["R29", "0603WAF1000T5E", 350, -1580, 90], ["R30", "0603WAF1000T5E", 450, -1580, 90], ["R31", "0603WAF1000T5E", 350, -1700, 90], ["R32", "0603WAF1000T5E", 450, -1700, 90], ["R34", "0603WAF1201T5E", 520, -1520, 90], ["VD9", "APTD1608SYC/J3", 520, -1620, 90], ["R37", "0603WAF1000T5E", 760, -1420, 0], ["R39", "CPF0603B510KE1", 680, -1560, 90], ["R35", "0603WAF1201T5E", 800, -1520, 90], ["VD10", "APTD1608SYC/J3", 800, -1620, 90], ["R38", "0603WAF1000T5E", 1040, -1420, 0], ["R40", "CPF0603B510KE1", 960, -1560, 90], ["R41", "0603WAF1201T5E", 1080, -1520, 90], ["VD11", "APTD1608SYC/J3", 1080, -1620, 90], ["R43", "0603WAF1000T5E", 1320, -1420, 0], ["R45", "CPF0603B510KE1", 1240, -1560, 90], ["R42", "0603WAF1201T5E", 1360, -1520, 90], ["VD12", "APTD1608SYC/J3", 1360, -1620, 90], ["R44", "0603WAF1000T5E", 1600, -1420, 0], ["R46", "CPF0603B510KE1", 1520, -1560, 90], ["VD3", "APTD1608ZGCK", 1750, -1650, 90], ["R23", "SR0603FR-7T680RL", 1840, -1650, 0], ["VD5", "APTD1608ZGCK", 1930, -1650, 90], ["R25", "SR0603FR-7T680RL", 2020, -1650, 0], ["VD4", "APTD1608LSECK/J4-PF", 2110, -1650, 90], ["R24", "0603WAF1201T5E", 2200, -1650, 0], ["VD6", "APTD1608LSECK/J4-PF", 2290, -1650, 90], ["R26", "0603WAF1201T5E", 2380, -1650, 0], ["VD2", "APTD1608ZGCK", 400, -380, 90], ["R22", "SR0603FR-7T680RL", 400, -500, 90], ["VD13", "APTD1608ZGCK", 550, -380, 90], ["R48", "SR0603FR-7T680RL", 550, -500, 90]];
const LIB = '0819f05c4eef4c71ace90d822a990e87';
const out = { created: 0, fail: [] };
const tab = await eda.dmt_EditorControl.openDocument('7da819e35a1de41a');
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
await new Promise((r) => setTimeout(r, 1500));
const cache = {};
async function findDev(name) {
  if (cache[name]) return cache[name];
  const r = await eda.lib_Device.search(name, LIB);
  const list = r?.value ?? r ?? [];
  const hit = (Array.isArray(list) ? list : []).find((x) => x && x.name === name);
  cache[name] = hit || null;
  return cache[name];
}
for (const [ref, name, x, y, rot] of PLAN) {
  try {
    const dev = await findDev(name);
    if (!dev) { out.fail.push(ref + ' NO_DEV ' + name); continue; }
    const comp = await eda.pcb_PrimitiveComponent.create(
      { uuid: dev.uuid, libraryUuid: dev.libraryUuid ?? LIB },
      1, x, y, rot, false
    );
    const pid = comp && comp.getState_PrimitiveId ? comp.getState_PrimitiveId() : comp;
    await eda.pcb_PrimitiveComponent.modify(pid, { designator: ref });
    out.created++;
  } catch (e) { out.fail.push(ref + ' ' + name + ' ' + String(e.message || e).slice(0, 60)); }
}
await eda.pcb_Document.save();
const comps = await eda.pcb_PrimitiveComponent.getAll();
out.total = comps.length;
out.missing = PLAN.map((p) => p[0]).filter((d) => !comps.some((c) => c.getState_Designator() === d));
return out;
