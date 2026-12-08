// 设计页（SCH_PAGE）里的 COMPONENT 记录只带 partId 和坐标，
// 位号、封装、料号等属性存在以 parentId 关联的 ATTR 记录里。

function resolveValue(attrs) {
  const name = attrs.Name;
  // 器件库里 Name 常写成模板表达式（={Value}），真值在 Value 属性里
  if (typeof name === 'string' && name.startsWith('=')) return attrs.Value ?? null;
  return name ?? attrs.Value ?? null;
}

export function extractComponents(pageDoc) {
  const byId = new Map();

  for (const { header, payload } of pageDoc.records) {
    if (header.type !== 'COMPONENT' || !payload) continue;
    byId.set(header.id, {
      id: header.id,
      partId: payload.partId ?? null,
      x: payload.x ?? null,
      y: payload.y ?? null,
      rotation: payload.rotation ?? null,
      mirror: payload.isMirror ?? null,
      attrs: {},
    });
  }

  for (const { header, payload } of pageDoc.records) {
    if (header.type !== 'ATTR' || !payload) continue;
    const owner = byId.get(payload.parentId);
    if (!owner) continue;
    owner.attrs[payload.key] = payload.value;
  }

  return [...byId.values()].map((c) => ({
    id: c.id,
    designator: c.attrs.Designator ?? null,
    value: resolveValue(c.attrs),
    // 原理图侧的 Footprint 可能未绑定，此时以器件库给出的封装为准
    footprint: c.attrs.Footprint ?? c.attrs['Supplier Footprint'] ?? null,
    manufacturer: c.attrs.Manufacturer ?? null,
    manufacturerPart: c.attrs['Manufacturer Part'] ?? null,
    supplier: c.attrs.Supplier ?? null,
    supplierPart: c.attrs['Supplier Part'] ?? null,
    inBom: c.attrs['Add into BOM'] ?? null,
    partId: c.partId,
    x: c.x,
    y: c.y,
    rotation: c.rotation,
    mirror: c.mirror,
    attrs: c.attrs,
  }));
}

// 位号是电路工程的唯一身份标识，只有带位号的器件才计入 BOM。
export function bomComponents(components) {
  return components.filter((c) => c.designator);
}
