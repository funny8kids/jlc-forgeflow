// 官方规格 PCB：65 x 50 mm、2 层；新建 PCB + 板子绑定，画板框，导入原理图变更。
const out = { steps: [] };
const MM = 39.3700787;
const W = Math.round(65 * MM); // 2559 mil
const H = Math.round(50 * MM); // 1969 mil
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let info = await eda.dmt_Project.getCurrentProjectInfo();
const sch = info.data.find((b) => b.schematic);
if (!sch) return { error: 'no schematic' };

const pcbUuid = await eda.dmt_Pcb.createPcb();
await eda.dmt_Project.waitForReady();
const bind = await eda.dmt_Board.createBoard(sch.schematic.uuid, pcbUuid);
out.bind = JSON.stringify(bind).slice(0, 120);
await eda.dmt_Project.waitForReady();

const tab = await eda.dmt_EditorControl.openDocument(pcbUuid);
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
await sleep(2000);

const info2 = await eda.dmt_Project.getCurrentProjectInfo();
out.pcbUuid = pcbUuid;
const boardRec = (info2.data || []).find((b) => b.pcb && b.pcb.uuid === pcbUuid);
if (boardRec && boardRec.board && boardRec.board.uuid) {
  try { await eda.dmt_Board.modifyBoardName(boardRec.board.uuid, 'DebugProbe_Official_65x50'); out.renamed = true; } catch (e) { out.renameErr = String(e.message || e).slice(0, 80); }
}

try { await eda.pcb_Layer.setTheNumberOfCopperLayers(2); out.layers = 2; } catch (e) { out.layerErr = String(e.message || e).slice(0, 80); }

try {
  const polys = await eda.pcb_PrimitivePolyline.getAll();
  for (const p of polys) {
    if (p.getState_Layer() === 11) await eda.pcb_PrimitivePolyline.delete(p.getState_PrimitiveId());
  }
} catch (e) {}
const poly = eda.pcb_MathPolygon.createPolygon([0, 0, 'L', W, 0, W, -H, 0, -H, 0, 0]);
await eda.pcb_PrimitivePolyline.create('', 11, poly, 10, false);
out.outline = { W, H };

try {
  await eda.pcb_Document.importChanges(undefined, true);
  out.steps.push('importChanges ok');
} catch (e) { out.importErr = String(e.message || e).slice(0, 120); }

try {
  await eda.pcb_Document.save();
  out.saved = true;
} catch (e) { out.saveErr = String(e.message || e).slice(0, 80); }

const comps = await eda.pcb_PrimitiveComponent.getAll();
out.compCount = comps.length;
out.sample = comps.slice(0, 5).map((c) => c.getState_Designator());
return out;
