// 用旧网表的规则骨架 + 现板器件 + v10 网络，构建 JLCEDA_PRO 网表并回灌。
const SKEL = {"designRule": {"trackPhysics": {"copperThickness1oz": {"name": "copperThickness1oz", "isDefault": true, "unit": "mm", "strokeValue": {"1": {"default": 0.254, "min": 0.127, "max": 2.54}}}, "copperThickness2oz": {"name": "copperThickness2oz", "isDefault": false, "unit": "mm", "strokeValue": {"1": {"default": 0.254, "min": 0.20299934, "max": 2.54}}}}, "netRule": {"GND": {"net": "GND", "ruleMap": {"TrackPhysics": ""}}, "VBUS": {"net": "VBUS", "ruleMap": {"TrackPhysics": ""}}, "XIN": {"net": "XIN", "ruleMap": {"TrackPhysics": ""}}, "XOUT": {"net": "XOUT", "ruleMap": {"TrackPhysics": ""}}, "3V3": {"net": "3V3", "ruleMap": {"TrackPhysics": ""}}, "VREG_FB": {"net": "VREG_FB", "ruleMap": {"TrackPhysics": ""}}, "VREG_AVDD": {"net": "VREG_AVDD", "ruleMap": {"TrackPhysics": ""}}, "LED1_A": {"net": "LED1_A", "ruleMap": {"TrackPhysics": ""}}, "LED2_A": {"net": "LED2_A", "ruleMap": {"TrackPhysics": ""}}, "LED3_A": {"net": "LED3_A", "ruleMap": {"TrackPhysics": ""}}, "LED4_A": {"net": "LED4_A", "ruleMap": {"TrackPhysics": ""}}, "LED5_A": {"net": "LED5_A", "ruleMap": {"TrackPhysics": ""}}, "LED6_A": {"net": "LED6_A", "ruleMap": {"TrackPhysics": ""}}, "LED7_A": {"net": "LED7_A", "ruleMap": {"TrackPhysics": ""}}, "LED8_A": {"net": "LED8_A", "ruleMap": {"TrackPhysics": ""}}, "LED9_A": {"net": "LED9_A", "ruleMap": {"TrackPhysics": ""}}, "LED10_A": {"net": "LED10_A", "ruleMap": {"TrackPhysics": ""}}, "CC1": {"net": "CC1", "ruleMap": {"TrackPhysics": ""}}, "USB_DM": {"net": "USB_DM", "ruleMap": {"TrackPhysics": ""}}, "USB_DP": {"net": "USB_DP", "ruleMap": {"TrackPhysics": ""}}, "CC2": {"net": "CC2", "ruleMap": {"TrackPhysics": ""}}, "CPU_GPIO0_D3": {"net": "CPU_GPIO0_D3", "ruleMap": {"TrackPhysics": ""}}, "CPU_GPIO0_D2": {"net": "CPU_GPIO0_D2", "ruleMap": {"TrackPhysics": ""}}, "CPU_UART_RX": {"net": "CPU_UART_RX", "ruleMap": {"TrackPhysics": ""}}, "CPU_UART_TX": {"net": "CPU_UART_TX", "ruleMap": {"TrackPhysics": ""}}, "CPU_RESET": {"net": "CPU_RESET", "ruleMap": {"TrackPhysics": ""}}, "MCU_GPIO40": {"net": "MCU_GPIO40", "ruleMap": {"TrackPhysics": ""}}, "MCU_GPIO41": {"net": "MCU_GPIO41", "ruleMap": {"TrackPhysics": ""}}, "MCU_UART_RX": {"net": "MCU_UART_RX", "ruleMap": {"TrackPhysics": ""}}, "MCU_UART_TX": {"net": "MCU_UART_TX", "ruleMap": {"TrackPhysics": ""}}, "MCU_SWD_IO": {"net": "MCU_SWD_IO", "ruleMap": {"TrackPhysics": ""}}, "MCU_SWD_CLK": {"net": "MCU_SWD_CLK", "ruleMap": {"TrackPhysics": ""}}, "MCU_RESET": {"net": "MCU_RESET", "ruleMap": {"TrackPhysics": ""}}, "3V3_MCU_PWR": {"net": "3V3_MCU_PWR", "ruleMap": {"TrackPhysics": ""}}, "VREG_LX": {"net": "VREG_LX", "ruleMap": {"TrackPhysics": ""}}, "QSPI_SS": {"net": "QSPI_SS", "ruleMap": {"TrackPhysics": ""}}, "XTAL": {"net": "XTAL", "ruleMap": {"TrackPhysics": ""}}, "BOOT_BTN": {"net": "BOOT_BTN", "ruleMap": {"TrackPhysics": ""}}, "USB_DP_CHIP": {"net": "USB_DP_CHIP", "ruleMap": {"TrackPhysics": ""}}, "USB_DM_CHIP": {"net": "USB_DM_CHIP", "ruleMap": {"TrackPhysics": ""}}, "PROBE_IO20": {"net": "PROBE_IO20", "ruleMap": {"TrackPhysics": ""}}, "QSPI_SD1": {"net": "QSPI_SD1", "ruleMap": {"TrackPhysics": ""}}, "QSPI_SD2": {"net": "QSPI_SD2", "ruleMap": {"TrackPhysics": ""}}, "QSPI_SD0": {"net": "QSPI_SD0", "ruleMap": {"TrackPhysics": ""}}, "QSPI_SCK": {"net": "QSPI_SCK", "ruleMap": {"TrackPhysics": ""}}, "QSPI_SD3": {"net": "QSPI_SD3", "ruleMap": {"TrackPhysics": ""}}}}, "netClass": {}, "equalLengthNetGroup": {}, "differentialPair": {}, "differentialPairGroups": {}};
const MAP = {"R2": {"1": "BOOTSEL", "2": "VCC_3V3"}, "R3": {"2": "BOOTSEL", "1": "NET00013"}, "SW1": {"3": "BOOTSEL", "4": "BOOTSEL", "1": "GND", "2": "GND"}, "VD1": {"1": "BOOTSEL", "2": "NET00016"}, "R15": {"1": "CPU_RESET_L", "2": "GPIO7"}, "VD8": {"13": "CPU_RESET_L", "10": "GND", "5": "GND", "9": "GPIO0_D2_DEBUG", "8": "GPIO0_D3_DEBUG", "14": "MCU_GPIO40_ADC0", "11": "UART0_RX_M0_DEBUG", "12": "UART0_TX_M0_DEBUG"}, "X3": {"9": "CPU_RESET_L", "14": "GND", "8": "MCU_GPIO40_ADC0", "7": "MCU_GPIO41_ADC1", "2": "MCU_RESET_L", "3": "MCU_SWD_SWCLK", "4": "MCU_SWD_SWDIO", "6": "MCU_UART_RX", "5": "MCU_UART_TX", "11": "UART0_RX_M0_DEBUG", "10": "UART0_TX_M0_DEBUG", "1": "NET00001", "12": "NET00018", "13": "NET00026"}, "C13": {"2": "DVDD_1V1", "1": "GND"}, "C14": {"2": "DVDD_1V1", "1": "GND"}, "C15": {"2": "DVDD_1V1", "1": "GND"}, "C21": {"2": "DVDD_1V1", "1": "GND"}, "L1": {"2": "DVDD_1V1", "1": "VREG_LX"}, "U2": {"23": "DVDD_1V1", "39": "DVDD_1V1", "50": "DVDD_1V1", "6": "DVDD_1V1", "47": "GND", "14": "GPIO10", "15": "GPIO11", "16": "GPIO12", "17": "GPIO13", "29": "GPIO18", "10": "GPIO7", "12": "GPIO8", "4": "MCU_SWCLK", "5": "MCU_SWDIO", "56": "QSPI_SCLK", "57": "QSPI_SD0", "59": "QSPI_SD1", "58": "QSPI_SD2", "55": "QSPI_SD3", "60": "QSPI_SS0", "26": "RUN", "24": "SWCLK", "25": "SWDIO", "3": "UART0_RX", "2": "UART0_TX", "8": "UART1_RX", "7": "UART1_TX", "51": "USB_D_N", "52": "USB_D_P", "1": "VCC_3V3", "11": "VCC_3V3", "20": "VCC_3V3", "30": "VCC_3V3", "38": "VCC_3V3", "44": "VCC_3V3", "45": "VCC_3V3", "49": "VCC_3V3", "53": "VCC_3V3", "54": "VCC_3V3", "46": "VREG_AVDD", "48": "VREG_LX", "21": "XIN", "22": "XOUT", "32": "NET00024"}, "C1": {"1": "GND", "2": "VBUS_5V0"}, "C10": {"1": "GND", "2": "VCC_3V3"}, "C11": {"1": "GND", "2": "VCC_3V3"}, "C17": {"1": "GND", "2": "VREG_AVDD"}, "C19": {"1": "GND", "2": "VCC_3V3"}, "C2": {"1": "GND", "2": "VCC_3V3"}, "C20": {"1": "GND", "2": "NET00013"}, "C22": {"1": "GND", "2": "VCC_3V3"}, "C23": {"1": "GND", "2": "VCC_3V3"}, "C24": {"1": "GND", "2": "XIN"}, "C25": {"1": "GND", "2": "NET00020"}, "C26": {"1": "GND", "2": "NET00034"}, "C4": {"1": "GND", "2": "NET00006"}, "C5": {"1": "GND", "2": "VCC_3V3"}, "C6": {"1": "GND", "2": "VCC_3V3"}, "C7": {"1": "GND", "2": "VCC_3V3"}, "C8": {"1": "GND", "2": "VCC_3V3"}, "C9": {"1": "GND", "2": "VCC_3V3"}, "NUT1": {"1": "GND"}, "NUT2": {"1": "GND"}, "NUT3": {"1": "GND"}, "NUT4": {"1": "GND"}, "R12": {"1": "GND", "2": "NET00005"}, "R13": {"1": "GND", "2": "NET00032"}, "R23": {"1": "GND", "2": "NET00008"}, "R24": {"1": "GND", "2": "NET00029"}, "R25": {"1": "GND", "2": "NET00022"}, "R26": {"1": "GND", "2": "NET00023"}, "R39": {"1": "GND", "2": "NET00036"}, "R40": {"1": "GND", "2": "NET00027"}, "R45": {"1": "GND", "2": "NET00021"}, "R46": {"1": "GND", "2": "NET00014"}, "SW2": {"3": "GND", "4": "GND", "1": "NET00031", "2": "NET00031"}, "U1": {"2": "GND", "1": "VBUS_5V0", "3": "VBUS_5V0", "5": "VCC_3V3", "4": "NET00006"}, "U3": {"4": "GND", "6": "QSPI_SCLK", "5": "QSPI_SD0", "2": "QSPI_SD1", "3": "QSPI_SD2", "7": "QSPI_SD3", "1": "QSPI_SS0", "8": "VCC_3V3"}, "VD2": {"1": "GND", "2": "NET00035"}, "VD7": {"10": "GND", "5": "GND", "8": "MCU_GPIO41_ADC1", "14": "MCU_RESET_L", "13": "MCU_SWD_SWCLK", "12": "MCU_SWD_SWDIO", "9": "MCU_UART_RX", "11": "MCU_UART_TX"}, "X1": {"A1B12": "GND", "B1A12": "GND", "S1": "GND", "S2": "GND", "S3": "GND", "S4": "GND", "A4B9": "VBUS_5V0", "B4A9": "VBUS_5V0", "B5": "NET00005", "A7": "NET00011", "B7": "NET00011", "A6": "NET00017", "B6": "NET00017", "A5": "NET00032"}, "X2": {"5": "GND", "4": "NET00004", "3": "NET00009", "1": "NET00025", "2": "NET00030"}, "ZQ1": {"2": "GND", "4": "GND", "1": "XIN", "3": "NET00020"}, "SH1": {"1": "GND_COVER"}, "SH2": {"1": "GND_COVER"}, "SH3": {"1": "GND_COVER"}, "SH4": {"1": "GND_COVER"}, "R18": {"1": "GPIO0_D2_DEBUG", "2": "GPIO11"}, "R43": {"1": "GPIO0_D2_DEBUG", "2": "NET00021"}, "R17": {"1": "GPIO0_D3_DEBUG", "2": "GPIO10"}, "R37": {"1": "GPIO0_D3_DEBUG", "2": "NET00036"}, "R19": {"2": "GPIO12", "1": "MCU_GPIO40_ADC0"}, "R21": {"2": "GPIO13", "1": "MCU_GPIO41_ADC1"}, "R16": {"2": "GPIO8", "1": "MCU_RESET_L"}, "R30": {"1": "MCU_GPIO40_ADC0", "2": "NET00030"}, "R44": {"1": "MCU_GPIO40_ADC0", "2": "NET00014"}, "R29": {"1": "MCU_GPIO41_ADC1", "2": "NET00025"}, "R38": {"1": "MCU_GPIO41_ADC1", "2": "NET00027"}, "R9": {"2": "MCU_SWCLK", "1": "MCU_SWD_SWCLK"}, "R10": {"2": "MCU_SWDIO", "1": "MCU_SWD_SWDIO"}, "R11": {"1": "MCU_UART_RX", "2": "UART1_TX"}, "VD4": {"1": "MCU_UART_RX", "2": "NET00029"}, "R14": {"1": "MCU_UART_TX", "2": "UART1_RX"}, "VD3": {"1": "MCU_UART_TX", "2": "NET00008"}, "R8": {"1": "QSPI_SS0", "2": "NET00016"}, "R7": {"2": "UART0_RX", "1": "UART0_TX_M0_DEBUG"}, "R6": {"1": "UART0_RX_M0_DEBUG", "2": "UART0_TX"}, "VD6": {"1": "UART0_RX_M0_DEBUG", "2": "NET00023"}, "VD5": {"1": "UART0_TX_M0_DEBUG", "2": "NET00022"}, "R5": {"2": "USB_D_N", "1": "NET00011"}, "R4": {"2": "USB_D_P", "1": "NET00017"}, "R1": {"2": "VCC_3V3", "1": "VREG_AVDD"}, "R34": {"2": "VCC_3V3", "1": "NET00007"}, "R35": {"2": "VCC_3V3", "1": "NET00015"}, "R41": {"2": "VCC_3V3", "1": "NET00019"}, "R42": {"2": "VCC_3V3", "1": "NET00003"}, "R20": {"1": "XOUT", "2": "NET00020"}, "R22": {"1": "NET00001", "2": "NET00035"}, "VD11": {"1": "NET00002", "2": "NET00019"}, "VT3": {"3": "NET00002", "1": "NET00021", "2": "NET00021"}, "VD12": {"2": "NET00003", "1": "NET00028"}, "R32": {"2": "NET00004", "1": "NET00026"}, "VD9": {"2": "NET00007", "1": "NET00010"}, "R31": {"2": "NET00009", "1": "NET00018"}, "VT1": {"3": "NET00010", "1": "NET00036", "2": "NET00036"}, "VD10": {"1": "NET00012", "2": "NET00015"}, "VT2": {"3": "NET00012", "1": "NET00027", "2": "NET00027"}, "VT4": {"1": "NET00014", "2": "NET00014", "3": "NET00028"}, "R48": {"1": "NET00024", "2": "NET00033"}, "R33": {"2": "NET00031", "1": "NET00034"}, "VD13": {"2": "NET00033"}};
const out = {};
const tab = await eda.dmt_EditorControl.openDocument('7da819e35a1de41a');
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
try { out.activated = await eda.dmt_EditorControl.activateDocument(tab); } catch (e) { out.actErr = String(e.message || e).slice(0, 80); }
await new Promise((r) => setTimeout(r, 1500));
const comps = await eda.pcb_PrimitiveComponent.getAll();
const norm = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const doc = Object.assign({ version: '2.0.0', projectId: 'f7126b92ca2a48acbc8ca3f7ca0fe4f1', components: {} }, SKEL);
let netPads = 0;
for (const c of comps) {
  const des = c.getState_Designator();
  if (!des) continue;
  const uid = c.getState_UniqueId() || des;
  const pm = MAP[des] || {};
  const pinInfoMap = {};
  for (const pad of (c.getState_Pads() || [])) {
    const pn = String(pad.padNumber ?? '');
    if (!pn) continue;
    let target = '';
    for (const [k, v] of Object.entries(pm)) {
      if (norm(k) === norm(pn)) { target = v; break; }
    }
    pinInfoMap[pn] = { name: '', number: pn, net: target, pinClass: '', pinDifferentialPairClass: '' };
    if (target) netPads++;
  }
  const dev = c.getState_Component ? c.getState_Component() : null;
  const fp = c.getState_Footprint ? c.getState_Footprint() : null;
  const devUuid = (dev && dev.uuid && (dev.uuid.uuid || dev.uuid)) || '';
  const fpUuid = (fp && fp.uuid && (fp.uuid.uuid || fp.uuid)) || '';
  doc.components[uid] = {
    props: {
      Designator: des,
      Name: c.getState_Name ? c.getState_Name() : des,
      'Unique ID': uid,
      Device: devUuid,
      Footprint: fpUuid,
      'Convert to PCB': 'yes',
    },
    footprintAttrKeys: ['Footprint', 'Designator'],
    pinInfoMap,
  };
}
out.netPads = netPads;
const text = JSON.stringify(doc);
out.chars = text.length;
try { out.try1 = await eda.pcb_Net.setNetlist('JLCEDA', text);
out.try2 = await eda.pcb_Net.setNetlist('JLCEDA_PRO', text);; } catch (e) { out.setErr = String(e.message || e).slice(0, 200); }
await new Promise((r) => setTimeout(r, 3000));
const comps2 = await eda.pcb_PrimitiveComponent.getAll();
const check = [];
const u2 = comps2.find((c) => c.getState_Designator() === 'U2');
if (u2) {
  for (const pad of (u2.getState_Pads() || []).slice(0, 6)) {
    try {
      const p = await eda.pcb_PrimitivePad.get(pad.primitiveId ?? pad.id);
      check.push((p?.padNumber ?? '?') + ':' + (p?.net ?? 'null'));
    } catch (e) { check.push('ERR'); }
  }
}
out.check = check;
try { const r = await eda.pcb_Document.getRatlines(1, 5000); out.ratlines = r && (r.total ?? (r.value && r.value.total)); } catch (e) {}
await eda.pcb_Document.save();
return out;
