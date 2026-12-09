import { extractPcbGeometry } from './pcb.js';
import { extractSchematicGeometry } from './geometry.js';

// 用 CLI 放置器件时原理图侧的库属性可能为空（编辑器只写了位号），
// 此时按位号从 PCB 侧补全，保证 BOM 与检查器有可读的值。

export function buildPcbAttributeIndex(project) {
  const index = new Map();
  const pcb = project.pcbs.find((x) => x.doc);
  if (!pcb) return index;

  for (const c of extractPcbGeometry(pcb.doc, pcb.documents).components) {
    if (c.designator) index.set(c.designator, c);
  }
  return index;
}

export function enrichFromPcb(components, pcbIndex) {
  return components.map((c) => {
    const pcb = c.designator ? pcbIndex.get(c.designator) : null;
    return {
      ...c,
      value: c.value ?? pcb?.value ?? null,
      footprint: c.footprint ?? pcb?.footprint ?? null,
      manufacturerPart: c.manufacturerPart ?? pcb?.manufacturerPart ?? null,
      supplierPart: c.supplierPart ?? pcb?.supplierPart ?? null,
    };
  });
}

// 反向补全：PCB 侧只存 DeviceName，器件值（22uF / 47kΩ）只存在于原理图，
// 不回填的话界面上的 BOM 会把料号当成值显示。
export function buildSchematicAttributeIndex(project) {
  const index = new Map();
  const sheet = project.sheets.find((x) => x.doc);
  if (!sheet) return index;
  const sch = extractSchematicGeometry(sheet.doc, sheet.documents);
  for (const c of sch.components) {
    if (c.designator) index.set(c.designator, c);
  }
  return index;
}

export function enrichPcbFromSchematic(components, schIndex) {
  return components.map((c) => {
    const s = c.designator ? schIndex.get(c.designator) : null;
    if (!s) return c;
    return {
      ...c,
      value: s.value ?? c.value ?? null,
      footprint: c.footprint ?? s.footprint ?? null,
      manufacturerPart: c.manufacturerPart ?? s.manufacturerPart ?? null,
      supplierPart: c.supplierPart ?? s.supplierPart ?? null,
    };
  });
}
