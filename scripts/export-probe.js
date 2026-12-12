// 把 Debug Probe 板的制造与文档资料导出到本地（走编辑器下载）。
// 用法：lceda-pro invoke --session <id> --code-file scripts/export-probe.js

const out = { saved: [], failed: [] };

async function save(file, name) {
  if (!file) throw new Error('empty file');
  await eda.sys_FileSystem.saveFile(file, name);
  out.saved.push(name);
}

// 先回到 PCB 文档
const info = await eda.dmt_Project.getCurrentProjectInfo();
const pcbUuid = info.data[0].pcb.uuid;
const tab = await eda.dmt_EditorControl.openDocument(pcbUuid);
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
await new Promise((r) => setTimeout(r, 1500));

try { await save(await eda.pcb_ManufactureData.getGerberFile('DebugProbe_Gerber'), 'DebugProbe_Gerber.zip'); } catch (e) { out.failed.push('gerber ' + e.message); }
try { await save(await eda.pcb_ManufactureData.getBomFile('DebugProbe_BOM', 'xlsx'), 'DebugProbe_BOM.xlsx'); } catch (e) { out.failed.push('bom ' + e.message); }
try { await save(await eda.pcb_ManufactureData.getPickAndPlaceFile('DebugProbe_PickPlace'), 'DebugProbe_PickPlace.zip'); } catch (e) { out.failed.push('pickplace ' + e.message); }
try { await save(await eda.pcb_ManufactureData.getNetlistFile('DebugProbe_Netlist', ESYS_NetlistType.JLCEDA_PRO), 'DebugProbe_Netlist.net'); } catch (e) { out.failed.push('netlist ' + e.message); }
try { await save(await eda.pcb_ManufactureData.getPdfFile('DebugProbe_PCB_PDF'), 'DebugProbe_PCB.pdf'); } catch (e) { out.failed.push('pcbpdf ' + e.message); }
try { await save(await eda.pcb_ManufactureData.get3DFile('DebugProbe_3D'), 'DebugProbe_3D.step'); } catch (e) { out.failed.push('3d ' + e.message); }

// 原理图 PNG
try {
  const page = info.data[0].schematic.page[0];
  const stab = await eda.dmt_EditorControl.openDocument(page.uuid);
  await eda.dmt_EditorControl.waitForDocumentReady(stab, 60000);
  await new Promise((r) => setTimeout(r, 1200));
  await save(await eda.sch_ManufactureData.getPngFile('DebugProbe_SCH', { dpi: 300 }), 'DebugProbe_SCH.png');
  try { await save(await eda.sch_ManufactureData.getNetlistFile('DebugProbe_SCH_Netlist', ESYS_NetlistType.JLCEDA_PRO), 'DebugProbe_SCH_Netlist.net'); } catch (e) { out.failed.push('schnet ' + e.message); }
} catch (e) {
  out.failed.push('schpng ' + e.message);
}

// 回到 PCB 再收尾（getRatlines 只在 PCB 画布可用）
const ptab = await eda.dmt_EditorControl.openDocument(pcbUuid);
await eda.dmt_EditorControl.waitForDocumentReady(ptab, 60000);
await new Promise((r) => setTimeout(r, 800));
const rat = await eda.pcb_Document.getRatlines();
out.ratlines = rat && rat.total;
return out;
