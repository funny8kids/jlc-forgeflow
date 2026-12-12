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

const PCB_PLACEMENT_FIELDS = [
  ['x', 'X'],
  ['y', 'Y'],
  ['angle', '旋转'],
  ['layerId', '层'],
  ['footprint', '封装'],
];

// 按网络统计走线段数与总长，用来判断「哪个网络被重新布过」。
function trackStats(geometry) {
  const stats = new Map();
  for (const t of geometry.tracks) {
    const key = t.net ?? '(无网络)';
    const cur = stats.get(key) ?? { segments: 0, length: 0 };
    cur.segments += 1;
    cur.length += Math.hypot(t.x2 - t.x1, t.y2 - t.y1);
    stats.set(key, cur);
  }
  return stats;
}

// PCB 语义比对：器件位置、重新布线的网络、板框与层。
// 原理图比对管「电路对不对」，这一侧管「板子还能不能投板」，两者决定的重跑项不同。
export function diffPcb(before, after) {
  const A = byDesignator(before.components ?? []);
  const B = byDesignator(after.components ?? []);

  const added = [];
  const removed = [];
  const placement = [];

  for (const [designator, compB] of B) {
    const compA = A.get(designator);
    if (!compA) {
      added.push({ designator, footprint: compB.footprint ?? null });
      continue;
    }
    const p = diffFields(compA, compB, PCB_PLACEMENT_FIELDS);
    if (p.length) placement.push({ designator, changes: p });
  }
  for (const [designator, compA] of A) {
    if (!B.has(designator)) removed.push({ designator, footprint: compA.footprint ?? null });
  }

  const netsBefore = new Set(before.nets ?? []);
  const netsAfter = new Set(after.nets ?? []);
  const netsAdded = [...netsAfter].filter((n) => !netsBefore.has(n)).sort();
  const netsRemoved = [...netsBefore].filter((n) => !netsAfter.has(n)).sort();

  const ta = trackStats(before);
  const tb = trackStats(after);
  const netsRerouted = [];
  for (const net of new Set([...ta.keys(), ...tb.keys()])) {
    const a = ta.get(net) ?? { segments: 0, length: 0 };
    const b = tb.get(net) ?? { segments: 0, length: 0 };
    // 0.5 mil 的长度差只是取整噪声，不算重布
    if (a.segments !== b.segments || Math.abs(a.length - b.length) > 0.5) {
      netsRerouted.push({
        net,
        segmentsBefore: a.segments,
        segmentsAfter: b.segments,
        lengthBefore: a.length,
        lengthAfter: b.length,
      });
    }
  }

  const outlineChanged = JSON.stringify(before.outline ?? null) !== JSON.stringify(after.outline ?? null);
  const layerIds = (g) => (g.layers ?? []).map((l) => l.id).join(',');
  const layersChanged = layerIds(before) !== layerIds(after);

  return {
    summary: {
      added: added.length,
      removed: removed.length,
      placement: placement.length,
      netsAdded: netsAdded.length,
      netsRemoved: netsRemoved.length,
      netsRerouted: netsRerouted.length,
      viasBefore: (before.vias ?? []).length,
      viasAfter: (after.vias ?? []).length,
      outlineChanged,
      layersChanged,
    },
    added,
    removed,
    placement,
    netsAdded,
    netsRemoved,
    netsRerouted,
    outlineChanged,
    layersChanged,
  };
}
