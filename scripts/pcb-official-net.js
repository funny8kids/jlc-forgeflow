// 用 Protel2 网表直接绑定焊盘网络，并回读校验。
const NETTEXT = "(\nBOOTSEL\nR2-1\nR3-2\nSW1-3\nSW1-4\nVD1-1\n)\n(\nCPU_RESET_L\nR15-1\nVD8-13\nX3-9\n)\n(\nDVDD_1V1\nC13-2\nC14-2\nC15-2\nC21-2\nL1-2\nU2-23\nU2-39\nU2-50\nU2-6\n)\n(\nGND\nC1-1\nC10-1\nC11-1\nC13-1\nC14-1\nC15-1\nC17-1\nC19-1\nC2-1\nC20-1\nC21-1\nC22-1\nC23-1\nC24-1\nC25-1\nC26-1\nC4-1\nC5-1\nC6-1\nC7-1\nC8-1\nC9-1\nR12-1\nR13-1\nR23-1\nR24-1\nR25-1\nR26-1\nR39-1\nR40-1\nR45-1\nR46-1\nSW1-1\nSW1-2\nSW2-3\nSW2-4\nU1-2\nU2-47\nU3-4\nVD2-1\nVD7-10\nVD7-5\nVD8-10\nVD8-5\nX1-A1B12\nX1-B1A12\nX1-S1\nX1-S2\nX1-S3\nX1-S4\nX2-5\nX3-14\nZQ1-2\nZQ1-4\n)\n(\nGPIO0_D2_DEBUG\nR18-1\nR43-1\nVD8-9\n)\n(\nGPIO0_D3_DEBUG\nR17-1\nR37-1\nVD8-8\n)\n(\nGPIO10\nR17-2\nU2-14\n)\n(\nGPIO11\nR18-2\nU2-15\n)\n(\nGPIO12\nR19-2\nU2-16\n)\n(\nGPIO13\nR21-2\nU2-17\n)\n(\nGPIO18\nU2-29\n)\n(\nGPIO7\nR15-2\nU2-10\n)\n(\nGPIO8\nR16-2\nU2-12\n)\n(\nMCU_GPIO40_ADC0\nR19-1\nR30-1\nR44-1\nVD8-14\nX3-8\n)\n(\nMCU_GPIO41_ADC1\nR21-1\nR29-1\nR38-1\nVD7-8\nX3-7\n)\n(\nMCU_RESET_L\nR16-1\nVD7-14\nX3-2\n)\n(\nMCU_SWCLK\nR9-2\nU2-4\n)\n(\nMCU_SWDIO\nR10-2\nU2-5\n)\n(\nMCU_SWD_SWCLK\nR9-1\nVD7-13\nX3-3\n)\n(\nMCU_SWD_SWDIO\nR10-1\nVD7-12\nX3-4\n)\n(\nMCU_UART_RX\nR11-1\nVD4-1\nVD7-9\nX3-6\n)\n(\nMCU_UART_TX\nR14-1\nVD3-1\nVD7-11\nX3-5\n)\n(\nQSPI_SCLK\nU2-56\nU3-6\n)\n(\nQSPI_SD0\nU2-57\nU3-5\n)\n(\nQSPI_SD1\nU2-59\nU3-2\n)\n(\nQSPI_SD2\nU2-58\nU3-3\n)\n(\nQSPI_SD3\nU2-55\nU3-7\n)\n(\nQSPI_SS0\nR8-1\nU2-60\nU3-1\n)\n(\nRUN\nU2-26\n)\n(\nSWCLK\nU2-24\n)\n(\nSWDIO\nU2-25\n)\n(\nUART0_RX\nR7-2\nU2-3\n)\n(\nUART0_RX_M0_DEBUG\nR6-1\nVD6-1\nVD8-11\nX3-11\n)\n(\nUART0_TX\nR6-2\nU2-2\n)\n(\nUART0_TX_M0_DEBUG\nR7-1\nVD5-1\nVD8-12\nX3-10\n)\n(\nUART1_RX\nR14-2\nU2-8\n)\n(\nUART1_TX\nR11-2\nU2-7\n)\n(\nUSB_D_N\nR5-2\nU2-51\n)\n(\nUSB_D_P\nR4-2\nU2-52\n)\n(\nVBUS_5V0\nC1-2\nU1-1\nU1-3\nX1-A4B9\nX1-B4A9\n)\n(\nVCC_3V3\nC10-2\nC11-2\nC19-2\nC2-2\nC22-2\nC23-2\nC5-2\nC6-2\nC7-2\nC8-2\nC9-2\nR1-2\nR2-2\nR34-2\nR35-2\nR41-2\nR42-2\nU1-5\nU2-1\nU2-11\nU2-20\nU2-30\nU2-38\nU2-44\nU2-45\nU2-49\nU2-53\nU2-54\nU3-8\n)\n(\nVREG_AVDD\nC17-2\nR1-1\nU2-46\n)\n(\nVREG_LX\nL1-1\nU2-48\n)\n(\nXIN\nC24-2\nU2-21\nZQ1-1\n)\n(\nXOUT\nR20-1\nU2-22\n)\n(\nNET00001\nR22-1\nX3-1\n)\n(\nNET00002\nVD11-1\nVT3-3\n)\n(\nNET00003\nR42-1\nVD12-2\n)\n(\nNET00004\nR32-2\nX2-4\n)\n(\nNET00005\nR12-2\nX1-B5\n)\n(\nNET00006\nC4-2\nU1-4\n)\n(\nNET00007\nR34-1\nVD9-2\n)\n(\nNET00008\nR23-2\nVD3-2\n)\n(\nNET00009\nR31-2\nX2-3\n)\n(\nNET00010\nVD9-1\nVT1-3\n)\n(\nNET00011\nR5-1\nX1-A7\nX1-B7\n)\n(\nNET00012\nVD10-1\nVT2-3\n)\n(\nNET00013\nC20-2\nR3-1\n)\n(\nNET00014\nR44-2\nR46-2\nVT4-1\nVT4-2\n)\n(\nNET00015\nR35-1\nVD10-2\n)\n(\nNET00016\nR8-2\nVD1-2\n)\n(\nNET00017\nR4-1\nX1-A6\nX1-B6\n)\n(\nNET00018\nR31-1\nX3-12\n)\n(\nNET00019\nR41-1\nVD11-2\n)\n(\nNET00020\nC25-2\nR20-2\nZQ1-3\n)\n(\nNET00021\nR43-2\nR45-2\nVT3-1\nVT3-2\n)\n(\nNET00022\nR25-2\nVD5-2\n)\n(\nNET00023\nR26-2\nVD6-2\n)\n(\nNET00024\nR48-1\nU2-32\n)\n(\nNET00025\nR29-2\nX2-1\n)\n(\nNET00026\nR32-1\nX3-13\n)\n(\nNET00027\nR38-2\nR40-2\nVT2-1\nVT2-2\n)\n(\nNET00028\nVD12-1\nVT4-3\n)\n(\nNET00029\nR24-2\nVD4-2\n)\n(\nNET00030\nR30-2\nX2-2\n)\n(\nNET00031\nR33-2\nSW2-1\nSW2-2\n)\n(\nNET00032\nR13-2\nX1-A5\n)\n(\nNET00033\nR48-2\nVD13-2\n)\n(\nNET00034\nC26-2\nR33-1\n)\n(\nNET00035\nR22-2\nVD2-2\n)\n(\nNET00036\nR37-2\nR39-2\nVT1-1\nVT1-2\n)";
const out = {};
const tab = await eda.dmt_EditorControl.openDocument('7da819e35a1de41a');
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
await new Promise((r) => setTimeout(r, 1200));
try { out.set = await eda.pcb_Net.setNetlist('PROTEL2', NETTEXT); } catch (e) { out.setErr = String(e.message || e).slice(0, 150); }
await new Promise((r) => setTimeout(r, 3000));
const comps = await eda.pcb_PrimitiveComponent.getAll();
let withNet = 0, noNet = 0;
const noNetRefs = {};
for (const c of comps) {
  const d = c.getState_Designator();
  let pads = [];
  try { pads = c.getState_Pads() || []; } catch (e) {}
  for (const pad of pads) {
    if (pad && pad.net) withNet++;
    else {
      noNet++;
      if (pads.length <= 3) noNetRefs[d] = (noNetRefs[d] || 0) + 1;
    }
  }
}
out.withNet = withNet; out.noNet = noNet; out.noNetSample = noNetRefs;
try { await eda.pcb_Document.save(); out.saved = true; } catch (e) { out.saveErr = String(e).slice(0, 80); }
return out;
