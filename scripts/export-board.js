// 导出生产文件：Gerber / BOM / 坐标文件 / 3D 模型（OBJ + STEP）。
// 用法：node scripts/export-board.js <sessionId>
// 注意：BOM 与坐标文件的 csv 实际是 UTF-16（b"\xff\xfe" 魔数），不能按普通文本处理。

const DIR = 'C:/Users/15240/Documents/LCEDA-Pro/projects/555 Breathing LED v2/';
const PREFIX = 'BreathingLED';

const out = { steps: [], exports: {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let info = null;
for (let i = 0; i < 60; i++) {
  try {
    info = await eda.dmt_Project.getCurrentProjectInfo();
  } catch (e) {
    info = null;
  }
  if (info && info.data && info.data[0]) break;
  await sleep(500);
}
if (!info || !info.data || !info.data[0]) return { error: 'project not current' };

out.dir = DIR;
out.prefix = PREFIX;

const pcbUuid = info.data[0].pcb.uuid;
const tabId = await eda.dmt_EditorControl.openDocument(pcbUuid);
await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);
await sleep(1500);

// saveFileToFileSystem 没有 force 参数，目标已存在会失败，所以先删。
// asName 用于 3D：OBJ 与 STEP 的 file.name 完全相同，不改名会互相覆盖。
const save = async (file, label, asName) => {
  if (!file) return { label, err: '接口返回空（3D 模型需要在线模式）' };
  const name = asName ?? file.name;
  const path = DIR + name;
  try {
    try {
      await eda.sys_FileSystem.deleteFileInFileSystem(path);
    } catch (e) {
      // 不存在时删除失败是正常的
    }
    const ok = await eda.sys_FileSystem.saveFileToFileSystem(path, file, undefined);
    return { label, name, size: file.size, saved: ok };
  } catch (e) {
    return { label, name, err: String(e.message || e) };
  }
};

try {
  out.exports.gerber = await save(await eda.pcb_ManufactureData.getGerberFile(PREFIX + '-Gerber'), 'Gerber');
  out.steps.push('gerber');
} catch (e) { out.exports.gerber = { err: String(e.message || e) }; }

try {
  out.exports.bom = await save(await eda.pcb_ManufactureData.getBomFile(PREFIX + '-BOM', 'csv'), 'BOM');
  out.steps.push('bom');
} catch (e) { out.exports.bom = { err: String(e.message || e) }; }

try {
  out.exports.pnp = await save(await eda.pcb_ManufactureData.getPickAndPlaceFile(PREFIX + '-PnP', 'csv', 'mm'), 'PnP');
  out.steps.push('pnp');
} catch (e) { out.exports.pnp = { err: String(e.message || e) }; }

// 3D：OBJ 要带丝印与走线才能出图；STEP 只带器件模型，供结构/MCAD 使用
try {
  const obj = await eda.pcb_ManufactureData.get3DFile(
    PREFIX + '-3D', 'obj',
    ['Component Model', 'Via', 'Silkscreen', 'Wire In Signal Layer'],
    'Outfit', true,
  );
  out.exports.obj = await save(obj, '3D OBJ', PREFIX + '-3D.obj');
  out.steps.push('obj');
} catch (e) { out.exports.obj = { err: String(e.message || e) }; }

try {
  const step = await eda.pcb_ManufactureData.get3DFile(
    PREFIX + '-3D', 'step',
    ['Component Model'],
    'Outfit', true,
  );
  out.exports.step = await save(step, '3D STEP', PREFIX + '-3D.step');
  out.steps.push('step');
} catch (e) { out.exports.step = { err: String(e.message || e) }; }

try {
  out.files = await eda.sys_FileSystem.listFilesOfFileSystem(DIR);
} catch (e) {
  out.listErr = String(e.message || e);
}

return out;
