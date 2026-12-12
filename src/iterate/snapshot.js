// 迭代快照：把一次工程状态压成可长期保存、可两两比对的结构。
// 快照必须自包含——历史链上任何两次记录之间都能重新算出差异，不能依赖当时的工程文件还在。
import { extractSchematicGeometry, buildPinNets } from '../semantic/geometry.js';
import { extractPcbGeometry } from '../semantic/pcb.js';
import { buildPcbAttributeIndex, enrichFromPcb } from '../semantic/enrich.js';
import { summarizeSheetGeometry, summarizePcbGeometry } from '../semantic/summary.js';

export function buildSnapshot(project) {
  const sheet = project.sheets.find((s) => s.doc) ?? null;
  const pcb = project.pcbs.find((p) => p.doc) ?? null;

  let schematic = null;
  let pinNets = {};
  let sheetSummary = null;

  if (sheet) {
    const geometry = extractSchematicGeometry(sheet.doc, sheet.documents);
    sheetSummary = summarizeSheetGeometry(geometry);
    const nets = buildPinNets(geometry);
    const enriched = enrichFromPcb(geometry.components, buildPcbAttributeIndex(project));

    schematic = {
      components: enriched.map((c) => ({
        id: c.id,
        designator: c.designator,
        value: c.value,
        footprint: c.footprint,
        manufacturerPart: c.manufacturerPart,
        supplierPart: c.supplierPart,
        partId: c.partId,
        inBom: c.inBom,
        x: c.x,
        y: c.y,
        rotation: c.rotation,
        mirror: c.mirror,
      })),
      wires: geometry.wires.map((w) => ({ id: w.id, net: w.net, segments: w.segments })),
    };

    for (const [id, pins] of nets) pinNets[id] = pins.map((p) => ({ pinId: p.pinId, net: p.net }));
  }

  let board = null;
  let pcbSummary = null;

  if (pcb) {
    const geometry = extractPcbGeometry(pcb.doc, pcb.documents);
    pcbSummary = summarizePcbGeometry(geometry);
    board = {
      layers: geometry.layers,
      components: geometry.components.map((c) => ({
        id: c.id,
        designator: c.designator,
        footprint: c.footprint,
        layerId: c.layerId,
        x: c.x,
        y: c.y,
        angle: c.angle,
      })),
      tracks: geometry.tracks.map((t) => ({ net: t.net, layerId: t.layerId, x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2, width: t.width })),
      vias: geometry.vias.map((v) => ({ net: v.net, x: v.x, y: v.y })),
      pours: geometry.pours.map((p) => ({ net: p.net, layerId: p.layerId })),
      nets: geometry.nets,
      outline: geometry.outline,
    };
  }

  return {
    project: project.name,
    file: project.file,
    sheet: sheet ? { uuid: sheet.uuid, title: sheet.title, file: sheet.file } : null,
    pcb: pcb ? { uuid: pcb.uuid, title: pcb.title, file: pcb.file } : null,
    summary: { sheet: sheetSummary, pcb: pcbSummary },
    schematic,
    pinNets,
    board,
  };
}

// 快照里的引脚网表是普通对象，比对时还原成 Map
export function pinNetsOf(snapshot) {
  return new Map(Object.entries(snapshot?.pinNets ?? {}).map(([id, pins]) => [id, pins]));
}
