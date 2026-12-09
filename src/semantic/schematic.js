// 设计页（SCH_PAGE）里的 COMPONENT 记录只带 partId 和坐标，
// 位号、封装、料号等属性存在以 parentId 关联的 ATTR 记录里。

function resolveValue(attrs) {
  // Value 是器件值本体。Name 常写成模板表达式（={Value}），也可能被直接填成料号
  // （例如 C5 的 Name 是 CC0603KRX7R9BB104，真值 100nF 在 Value 里），所以优先取 Value。
  const value = attrs.Value;
  if (typeof value === 'string' && value !== '' && value !== '-') return value;
  const name = attrs.Name;
  if (typeof name === 'string' && name.startsWith('=')) return null;
  return name ?? null;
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
    // Footprint 存的是指向封装文档的 uuid，Supplier Footprint 才是可读名；
    // 补齐库属性后两者都可能有值，展示与比对一律用可读名。
    footprint: c.attrs['Supplier Footprint'] ?? c.attrs.Footprint ?? null,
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
