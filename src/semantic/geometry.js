import { extractComponents } from './schematic.js';

// 库文档里每个 PART 就是一份符号定义；器件通过 partId 引用它。
export function buildSymbolIndex(documents) {
  const index = new Map();

  for (const doc of documents) {
    const parts = doc.records.filter((r) => r.header.type === 'PART' && r.payload);
    for (const part of parts) {
      const partId = part.header.id;
      const pins = doc.records
        .filter((r) => r.header.type === 'PIN' && r.payload && r.payload.partId === partId)
        .map((r) => ({
          id: r.header.id,
          x: r.payload.x,
          y: r.payload.y,
          length: r.payload.length ?? 0,
          rotation: r.payload.rotation ?? 0,
        }));

      index.set(partId, { partId, bbox: part.payload.BBOX ?? null, pins, docType: doc.docType });
    }
  }

  return index;
}

// 文件里有大量空 payload 的存根记录（527 条 WIRE、686 条 COMPONENT），
// 它们没有任何几何，渲染与比对都必须跳过。
export function extractSchematicGeometry(pageDoc, documents) {
  const symbols = buildSymbolIndex(documents);

  const wires = new Map();
  const segments = [];
  const netByOwner = new Map();

  const netLabels = [];

  for (const { header, payload } of pageDoc.records) {
    if (header.type === 'WIRE' && payload) {
      wires.set(header.id, { id: header.id, zIndex: payload.zIndex ?? 0, net: null, segments: [] });
    } else if (header.type === 'LINE' && payload && payload.startX !== undefined) {
      segments.push(payload);
    } else if (header.type === 'ATTR' && payload && payload.key === 'NET') {
      netByOwner.set(payload.parentId, payload.value ?? null);
      if (payload.value && Number.isFinite(payload.x) && Number.isFinite(payload.y)) {
        netLabels.push({ net: payload.value, x: payload.x, y: payload.y });
      }
    }
  }

  for (const s of segments) {
    const wire = wires.get(s.lineGroup);
    if (!wire) continue;
    wire.segments.push({ x1: s.startX, y1: s.startY, x2: s.endX, y2: s.endY });
  }

  const wireList = [...wires.values()].map((w) => ({ ...w, net: netByOwner.get(w.id) ?? null }));

  const components = extractComponents(pageDoc).map((c) => ({
    ...c,
    symbol: symbols.get(c.partId) ?? null,
  }));

  return { components, wires: wireList, netLabels };
}

const DEG = Math.PI / 180;

// 符号定义在器件自身坐标系里，渲染和网表提取都要先变换到图纸坐标。
export function transformPoint(lx, ly, comp) {
  let x = lx;
  let y = ly;
  if (comp.mirror) x = -x;

  const r = (comp.rotation ?? 0) * DEG;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return {
    x: comp.x + x * cos - y * sin,
    y: comp.y + x * sin + y * cos,
  };
}

function pointKey(x, y) {
  return `${Math.round(x * 100)},${Math.round(y * 100)}`;
}

// 引脚的连接点就是 PIN 记录的 (x, y) 变换后的位置；导线端点落在同一坐标即视为相连。
// 由此可以从几何反查出「器件.引脚 → 网络」，这是语义比对的基础。
export function buildPinNets(geometry) {
  const netAtPoint = new Map();

  for (const w of geometry.wires) {
    if (!w.net) continue;
    for (const s of w.segments) {
      netAtPoint.set(pointKey(s.x1, s.y1), w.net);
      netAtPoint.set(pointKey(s.x2, s.y2), w.net);
    }
  }

  const pinNets = new Map();
  for (const c of geometry.components) {
    if (!c.symbol || c.x === null) continue;
    const pins = [];
    for (const pin of c.symbol.pins) {
      const p = transformPoint(pin.x, pin.y, c);
      pins.push({ pinId: pin.id, net: netAtPoint.get(pointKey(p.x, p.y)) ?? null });
    }
    pinNets.set(c.id, pins);
  }

  return pinNets;
}

export function geometryBounds(geometry) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const grow = (x, y) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const w of geometry.wires) {
    for (const s of w.segments) {
      grow(s.x1, s.y1);
      grow(s.x2, s.y2);
    }
  }

  for (const c of geometry.components) {
    if (c.x === null || c.y === null) continue;
    grow(c.x, c.y);
    const bbox = c.symbol?.bbox;
    if (bbox) {
      const half = Math.max(Math.abs(bbox[0]), Math.abs(bbox[2]), Math.abs(bbox[1]), Math.abs(bbox[3]));
      grow(c.x - half, c.y - half);
      grow(c.x + half, c.y + half);
    }
  }

  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  return { minX, minY, maxX, maxY };
}
