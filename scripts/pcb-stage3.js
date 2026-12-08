// PCB 第三阶段：DRC 详情 + 导出 Gerber / BOM / 坐标文件。
// 用法：node scripts/pcb-stage3.js <sessionId>

const out = {};
const info = await eda.dmt_Project.getCurrentProjectInfo();
const pcbUuid = info.data[0].pcb.uuid;
const tabId = await eda.dmt_EditorControl.openDocument(pcbUuid);
await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);

// 1) DRC 详情
try {
  const passed = await eda.pcb_Drc.check(true, false, false);
  out.passed = passed;
  try {
    const result = await eda.pcb_Drc.getDrcResult();
    out.drcResult = result;
  } catch (e) {
    out.drcResultErr = String(e.message || e);
  }
  try {
    const detail = await eda.pcb_Drc.checkDetailed();
    out.checkDetailed = detail;
  } catch (e) {
    out.checkDetailedErr = String(e.message || e);
  }
} catch (e) {
  out.drcErr = String(e.message || e);
}

// 2) 飞线（未布线连接）
try {
  const rat = await eda.pcb_Document.getRatlines();
  out.ratlines = Array.isArray(rat) ? rat.length : rat;
} catch (e) {
  out.ratlineErr = String(e.message || e);
}

// 3) 导出生产文件
const dir = 'C:/Users/15240/Documents/LCEDA-Pro/projects/555 Breathing LED/outputs/';
out.exports = {};
try {
  const gerber = await eda.pcb_ManufactureData.getGerberFile('BreathingLED-Gerber');
  const bom = await eda.pcb_ManufactureData.getBomFile('BreathingLED-BOM', 'csv');
  const pnp = await eda.pcb_ManufactureData.getPickAndPlaceFile('BreathingLED-PnP', 'csv');

  out.exports.gerber = await eda.sys_FileSystem.saveFileToFileSystem(dir, gerber);
  out.exports.bom = await eda.sys_FileSystem.saveFileToFileSystem(dir, bom);
  out.exports.pnp = await eda.sys_FileSystem.saveFileToFileSystem(dir, pnp);
  out.exports.files = await eda.sys_FileSystem.listFilesOfFileSystem(dir);
} catch (e) {
  out.exportErr = String(e.message || e);
}

// 4) BOM 文本（便于核对料号）
try {
  const bom2 = await eda.pcb_ManufactureData.getBomFile('BreathingLED-BOM-check', 'csv');
  out.bomText = (await bom2.text()).slice(0, 3000);
} catch (e) {
  out.bomTextErr = String(e.message || e);
}

return out;
