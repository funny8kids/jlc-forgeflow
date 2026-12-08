// PCB 设计文档的图元：走线 LINE、过孔 VIA、铺铜 POUR、器件 COMPONENT、网络 NET。
// 注意 header.id 可能是字符串，也可能是数组（如 ["NET","GND"]、["PAD_NET",compId,padNo,padId]）。

function idKey(id) {
  return Array.isArray(id) ? id.join('|') : String(id ?? '');
}

function parseJsonAttr(value) {
  if (typeof value !== 'string') return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

// 网络名在文件里有三种形态：普通字符串、["NET", "<name>"] 数组、以及该数组的 JSON 字符串。
// 走线 / 过孔的 netName 字段同样如此，必须统一成字符串。
function netName(value) {
  if (Array.isArray(value)) return value[1] ?? null;
  if (typeof value !== 'string' || value === '') return null;
  if (value.startsWith('[')) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed[1] ?? null;
    } catch {
      // 不是合法 JSON 就按普通字符串处理
    }
  }
  return value;
}

// 封装属性存的是指向 FOOTPRINT 文档的 uuid，需要回到库文档里取可读名称
function buildFootprintNames(documents) {
  const names = new Map();
  for (const doc of documents ?? []) {
    if (doc.docType !== 'FOOTPRINT') continue;
    const meta = doc.records.find((r) => r.header.type === 'META');
    const title = meta?.payload?.title;
    if (doc.uuid && title) names.set(doc.uuid, title);
  }
  return names;
}

export function extractPcbGeometry(pcbDoc, documents = null) {
  const footprintNames = buildFootprintNames(documents);
  const layers = new Map();
  const components = new Map();
  const tracks = [];
  const vias = [];
  const pours = [];
  const nets = new Set();

  for (const { header, payload } of pcbDoc.records) {
    if (!payload) continue;

    switch (header.type) {
      case 'LAYER':
        layers.set(payload.layerId, {
          id: payload.layerId,
          type: payload.layerType ?? null,
          name: payload.layerName ?? null,
          color: payload.activeColor ?? null,
        });
        break;

      case 'NET':
        nets.add(netName(header.id));
        break;

      case 'COMPONENT':
        components.set(idKey(header.id), {
          id: idKey(header.id),
          layerId: payload.layerId ?? null,
          x: payload.x ?? null,
          y: payload.y ?? null,
          angle: payload.angle ?? 0,
          attrs: { ...(payload.attrs ?? {}) },
        });
        break;

      case 'LINE':
        if (payload.startX === undefined) break;
        tracks.push({
          id: idKey(header.id),
          net: netName(payload.netName),
          layerId: payload.layerId ?? null,
          x1: payload.startX,
          y1: payload.startY,
          x2: payload.endX,
          y2: payload.endY,
          width: payload.width ?? 0,
        });
        if (netName(payload.netName)) nets.add(netName(payload.netName));
        break;

      case 'VIA':
        vias.push({
          id: idKey(header.id),
          net: netName(payload.netName),
          x: payload.centerX,
          y: payload.centerY,
          diameter: payload.viaDiameter ?? 0,
          hole: payload.holeDiameter ?? 0,
        });
        if (netName(payload.netName)) nets.add(netName(payload.netName));
        break;

      case 'POUR':
        pours.push({
          id: idKey(header.id),
          net: netName(payload.netName),
          layerId: payload.layerId ?? null,
          name: payload.name ?? null,
          path: payload.path ?? null,
        });
        break;

      default:
        break;
    }
  }

  // 位号、封装等属性挂在以 parentId 关联的 ATTR 记录上
  for (const { header, payload } of pcbDoc.records) {
    if (header.type !== 'ATTR' || !payload) continue;
    const owner = components.get(idKey(payload.parentId));
    if (!owner) continue;
    owner.attrs[payload.key] = payload.value;
  }

  // 板框：layer 11 的 POLY 记录，path 形如 [x,y,'L',x,y,...]
  let outline = null;
  for (const { header, payload } of pcbDoc.records) {
    if (header.type !== 'POLY' || !payload || payload.layerId !== 11) continue;
    const flat = (payload.path ?? []).filter((v) => typeof v === 'number');
    if (flat.length < 4) continue;
    const pts = [];
    for (let i = 0; i + 1 < flat.length; i += 2) pts.push({ x: flat[i], y: flat[i + 1] });
    outline = pts;
    break;
  }

  const componentList = [...components.values()].map((c) => {
    const device = parseJsonAttr(c.attrs.DeviceName);
    const footprintRef = c.attrs.Footprint ?? null;
    // Name 常写成模板表达式（={Value}），此时以器件库料号为准
    const rawName = c.attrs.Name;
    const value =
      typeof rawName === 'string' && rawName.startsWith('=') ? device?.name ?? null : rawName ?? device?.name ?? null;

    return {
      id: c.id,
      designator: c.attrs.Designator ?? null,
      value,
      footprint: footprintNames.get(footprintRef) ?? footprintRef,
      manufacturerPart: device?.name ?? null,
      supplierPart: c.attrs['Supplier Part'] ?? null,
      layerId: c.layerId,
      x: c.x,
      y: c.y,
      angle: c.angle,
      attrs: c.attrs,
    };
  });

  return {
    layers: [...layers.values()].sort((a, b) => a.id - b.id),
    components: componentList,
    tracks,
    vias,
    pours,
    nets: [...nets].filter(Boolean).sort(),
    outline,
  };
}

export function pcbBounds(geometry) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const grow = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const t of geometry.tracks) {
    grow(t.x1, t.y1);
    grow(t.x2, t.y2);
  }
  for (const v of geometry.vias) grow(v.x, v.y);
  for (const c of geometry.components) grow(c.x, c.y);

  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  return { minX, minY, maxX, maxY };
}
