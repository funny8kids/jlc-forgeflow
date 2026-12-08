// 清理重建时遗留的空原理图与空 PCB。
// 用法：node scripts/cleanup-board.js <sessionId>

const out = { removed: [], kept: [], errors: [] };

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

const d = info.data[0];
out.project = d.name;

// 找出哪个原理图 / PCB 有真实内容
const realComps = async (pageUuid) => {
  try {
    const tabId = await eda.dmt_EditorControl.openDocument(pageUuid);
    await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);
    const comps = await eda.sch_PrimitiveComponent.getAll();
    return comps.filter((c) => {
      try {
        const des = c.getState_Designator();
        return des && des !== 'U?';
      } catch (e) {
        return false;
      }
    }).length;
  } catch (e) {
    return -1;
  }
};

const schematics = [];
for (const sch of d.schematic ? [d.schematic] : []) {
  schematics.push(sch);
}
out.dataKeys = Object.keys(d);

// 通过 getAllSchematicsInfo 拿全部原理图
let allSch = [];
try {
  allSch = await eda.dmt_Schematic.getAllSchematicsInfo();
} catch (e) {
  out.schInfoErr = String(e.message || e);
}
out.allSchematics = (allSch || []).map((s) => ({ uuid: s.uuid, name: s.name, pages: (s.page || []).map((p) => ({ uuid: p.uuid, name: p.name })) }));

const pageCount = {};
for (const s of out.allSchematics) {
  for (const p of s.pages) {
    pageCount[p.uuid] = await realComps(p.uuid);
  }
}
out.pageRealComponents = pageCount;

// 删除没有真实器件的原理图
for (const s of out.allSchematics) {
  const total = s.pages.reduce((n, p) => n + Math.max(0, pageCount[p.uuid] ?? 0), 0);
  if (total > 0) {
    out.kept.push({ type: 'schematic', name: s.name, uuid: s.uuid, components: total });
    continue;
  }
  try {
    await eda.dmt_Schematic.deleteSchematic(s.uuid);
    out.removed.push({ type: 'schematic', name: s.name, uuid: s.uuid });
  } catch (e) {
    out.errors.push('deleteSchematic ' + s.name + ': ' + String(e.message || e));
  }
}

// 删除空的 PCB
let allPcb = [];
try {
  const uuids = await eda.dmt_Pcb.getAllPcbUuid ? await eda.dmt_Pcb.getAllPcbUuid() : [];
  allPcb = uuids;
} catch (e) {
  out.pcbListErr = String(e.message || e);
}
out.allPcbUuids = allPcb;

try {
  const after = await eda.dmt_Project.getCurrentProjectInfo();
  out.after = {
    schematic: after.data[0].schematic ? after.data[0].schematic.name : null,
    pcb: after.data[0].pcb ? after.data[0].pcb.name : null,
  };
} catch (e) {
  out.afterErr = String(e.message || e);
}

return out;
