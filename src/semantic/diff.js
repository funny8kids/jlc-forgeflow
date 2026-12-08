// 硬件语义比对：按位号对齐器件，区分「电气变更」和「布局变更」。
// 文本 diff 做不到这一点——它既分不清这两类，也无法跨随机图元 ID 对齐。

const ELECTRICAL_FIELDS = [
  ['value', '值'],
  ['footprint', '封装'],
  ['manufacturerPart', '厂商料号'],
  ['supplierPart', '立创编号'],
  ['partId', '符号'],
  ['inBom', '计入 BOM'],
];

const PLACEMENT_FIELDS = [
  ['x', 'X'],
  ['y', 'Y'],
  ['rotation', '旋转'],
  ['mirror', '镜像'],
];

function norm(v) {
  return v === undefined ? null : v;
}

function byDesignator(list) {
  return new Map(list.filter((c) => c.designator).map((c) => [c.designator, c]));
}

function diffFields(before, after, fields) {
  const changes = [];
  for (const [key, label] of fields) {
    const a = norm(before[key]);
    const b = norm(after[key]);
    if (a !== b) changes.push({ field: key, label, before: a, after: b });
  }
  return changes;
}

function pinSignature(pins) {
  if (!pins) return '';
  return pins
    .map((p) => `${p.pinId}:${p.net ?? '-'}`)
    .sort()
    .join(';');
}

export function diffSchematics(before, after, pinNetsBefore, pinNetsAfter) {
  const A = byDesignator(before.components);
  const B = byDesignator(after.components);

  const added = [];
  const removed = [];
  const electrical = [];
  const placement = [];
  const connectivity = [];

  for (const [designator, compB] of B) {
    const compA = A.get(designator);
    if (!compA) {
      added.push({ designator, value: compB.value, footprint: compB.footprint, supplierPart: compB.supplierPart });
      continue;
    }

    const e = diffFields(compA, compB, ELECTRICAL_FIELDS);
    if (e.length) electrical.push({ designator, changes: e });

    const p = diffFields(compA, compB, PLACEMENT_FIELDS);
    if (p.length) placement.push({ designator, changes: p });

    const sigA = pinSignature(pinNetsBefore?.get(compA.id));
    const sigB = pinSignature(pinNetsAfter?.get(compB.id));
    if (sigA !== sigB) {
      const pinsA = pinNetsBefore?.get(compA.id) ?? [];
      const pinsB = pinNetsAfter?.get(compB.id) ?? [];
      const mapA = new Map(pinsA.map((x) => [x.pinId, x.net]));
      const mapB = new Map(pinsB.map((x) => [x.pinId, x.net]));
      const pinChanges = [];
      for (const [pinId, netB] of mapB) {
        const netA = mapA.get(pinId);
        if (netA !== netB) pinChanges.push({ pinId, before: netA ?? null, after: netB ?? null });
      }
      connectivity.push({ designator, pinChanges });
    }
  }

  for (const [designator, compA] of A) {
    if (!B.has(designator)) {
      removed.push({ designator, value: compA.value, footprint: compA.footprint, supplierPart: compA.supplierPart });
    }
  }

  const netsBefore = new Set(before.wires.map((w) => w.net).filter(Boolean));
  const netsAfter = new Set(after.wires.map((w) => w.net).filter(Boolean));
  const netsAdded = [...netsAfter].filter((n) => !netsBefore.has(n)).sort();
  const netsRemoved = [...netsBefore].filter((n) => !netsAfter.has(n)).sort();

  const segBefore = before.wires.reduce((n, w) => n + w.segments.length, 0);
  const segAfter = after.wires.reduce((n, w) => n + w.segments.length, 0);

  return {
    summary: {
      added: added.length,
      removed: removed.length,
      electrical: electrical.length,
      placement: placement.length,
      connectivity: connectivity.length,
      netsAdded: netsAdded.length,
      netsRemoved: netsRemoved.length,
      segmentsBefore: segBefore,
      segmentsAfter: segAfter,
    },
    added,
    removed,
    electrical,
    placement,
    connectivity,
    netsAdded,
    netsRemoved,
  };
}
