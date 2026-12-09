// 原理图 / PCB 几何的统计摘要。
// 离线解析（.eprj3）与实时提取（.eprj2）共用同一套口径，避免两处实现走样。
import { bomComponents } from './schematic.js';

export function summarizeSheetGeometry(geometry) {
  const nets = new Set(geometry.wires.map((w) => w.net).filter(Boolean));
  return {
    componentRecords: geometry.components.length,
    bomComponents: bomComponents(geometry.components).length,
    wires: geometry.wires.length,
    segments: geometry.wires.reduce((n, w) => n + (w.segments?.length ?? 0), 0),
    nets: nets.size,
    netLabels: geometry.netLabels?.length ?? 0,
  };
}

export function summarizePcbGeometry(geometry) {
  return {
    layers: geometry.layers.filter((l) => l.type === 'TOP' || l.type === 'BOTTOM' || l.type === 'SIGNAL').length,
    components: geometry.components.length,
    bomComponents: bomComponents(geometry.components).length,
    tracks: geometry.tracks.length,
    vias: geometry.vias.length,
    pours: geometry.pours.length,
    nets: geometry.nets.length,
  };
}
