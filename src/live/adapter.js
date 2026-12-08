// 把编辑器实时读出的图元数据转换成渲染器使用的几何结构。
// 引脚朝向在实时数据里只有 side，没有 rotation，需要按 side 推算。

const SIDE_TO_ROTATION = { left: 180, right: 0, top: 90, bottom: 270 };

export function adaptLiveSheet(sheet) {
  const components = (sheet.components ?? []).map((c) => {
    const pins = (c.pins ?? []).map((p) => ({
      id: p.id,
      number: p.number,
      name: p.name,
      x: p.x,
      y: p.y,
      length: p.length ?? 0,
      rotation: SIDE_TO_ROTATION[p.side] ?? 0,
    }));

    const bb = c.bodyBBox;
    const bbox = bb ? [bb.minX - c.x, bb.minY - c.y, bb.maxX - c.x, bb.maxY - c.y] : null;

    return {
      id: c.id,
      designator: c.designator,
      value: c.value ?? c.lcscPartName ?? null,
      footprint: c.footprint,
      manufacturerPart: c.manufacturerPart,
      supplierPart: c.supplierPart,
      inBom: c.inBom,
      partId: null,
      x: c.x,
      y: c.y,
      rotation: c.rotation,
      mirror: c.mirror,
      symbol: { partId: null, bbox, pins, docType: 'LIVE' },
      attrs: {},
    };
  });

  return {
    components,
    wires: sheet.wires ?? [],
    netLabels: sheet.netLabels ?? [],
  };
}

export function adaptLivePcb(pcb) {
  const nets = new Set();
  for (const t of pcb.tracks ?? []) if (t.net) nets.add(t.net);
  for (const v of pcb.vias ?? []) if (v.net) nets.add(v.net);

  return {
    layers: [],
    components: pcb.components ?? [],
    tracks: pcb.tracks ?? [],
    vias: pcb.vias ?? [],
    pours: pcb.pours ?? [],
    nets: [...nets].sort(),
  };
}

export function summarizeLiveSheet(geometry) {
  const bom = geometry.components.filter((c) => c.designator);
  const nets = new Set(geometry.wires.map((w) => w.net).filter(Boolean));
  return {
    componentRecords: geometry.components.length,
    bomComponents: bom.length,
    wires: geometry.wires.length,
    segments: geometry.wires.reduce((n, w) => n + (w.segments?.length ?? 0), 0),
    nets: nets.size,
    netLabels: geometry.netLabels.length,
  };
}
