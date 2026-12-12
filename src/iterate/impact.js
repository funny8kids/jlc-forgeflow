// 变更影响面 → 该重跑哪些检查。
// 判定依据是各检查项真正依赖什么：
//   ERC  只看原理图语义（器件、属性、连接、网络），纯布局改动不影响它；
//   DRC  只看 PCB 几何，原理图改了而板子没动就不必重跑；
//   电气复核的网表是把原理图的值和 PCB 反推的引脚网络拼起来的，
//   任何一侧变动都可能让结论翻转，所以只要有改动就必须重跑。

const ZERO = {
  added: 0,
  removed: 0,
  electrical: 0,
  placement: 0,
  connectivity: 0,
  netsAdded: 0,
  netsRemoved: 0,
  netsRerouted: 0,
  viasBefore: 0,
  viasAfter: 0,
  outlineChanged: false,
  layersChanged: false,
};

function collectAffected(diff) {
  const devices = new Set();
  const nets = new Set();

  const sch = diff?.schematic;
  if (sch) {
    for (const c of sch.added ?? []) devices.add(c.designator);
    for (const c of sch.removed ?? []) devices.add(c.designator);
    for (const c of sch.electrical ?? []) devices.add(c.designator);
    for (const c of sch.placement ?? []) devices.add(c.designator);
    for (const c of sch.connectivity ?? []) {
      devices.add(c.designator);
      for (const p of c.pinChanges ?? []) {
        if (p.before) nets.add(p.before);
        if (p.after) nets.add(p.after);
      }
    }
    for (const n of sch.netsAdded ?? []) nets.add(n);
    for (const n of sch.netsRemoved ?? []) nets.add(n);
  }

  const pcb = diff?.pcb;
  if (pcb) {
    for (const c of pcb.added ?? []) devices.add(c.designator);
    for (const c of pcb.removed ?? []) devices.add(c.designator);
    for (const c of pcb.placement ?? []) devices.add(c.designator);
    for (const n of pcb.netsAdded ?? []) nets.add(n);
    for (const n of pcb.netsRemoved ?? []) nets.add(n);
    for (const n of pcb.netsRerouted ?? []) nets.add(n.net);
  }

  return { devices: [...devices].filter(Boolean).sort(), nets: [...nets].filter(Boolean).sort() };
}

export function planChecks(diff) {
  if (!diff) {
    return {
      first: true,
      affected: { devices: [], nets: [] },
      erc: { run: true, reason: '首次记录，没有上一版可比，ERC 要建立基线' },
      drc: { run: true, reason: '首次记录，没有上一版可比，DRC 要建立基线' },
      elec: { run: true, reason: '首次记录，没有上一版可比，电气复核要建立基线' },
    };
  }

  const s = { ...ZERO, ...(diff.schematic?.summary ?? {}) };
  const p = { ...ZERO, ...(diff.pcb?.summary ?? {}) };

  const schematicSemantics =
    s.added + s.removed + s.electrical + s.connectivity + s.netsAdded + s.netsRemoved > 0;
  const pcbChanged =
    p.added + p.removed + p.placement + p.netsAdded + p.netsRemoved + p.netsRerouted > 0 ||
    p.outlineChanged ||
    p.layersChanged ||
    p.viasBefore !== p.viasAfter;
  const anyChange = schematicSemantics || pcbChanged;

  return {
    first: false,
    affected: collectAffected(diff),
    erc: {
      run: schematicSemantics,
      reason: schematicSemantics
        ? '原理图语义变了（器件 / 属性 / 引脚连接 / 网络），ERC 必须重跑'
        : '原理图语义未变，ERC 可跳过',
    },
    drc: {
      run: pcbChanged,
      reason: pcbChanged ? 'PCB 几何变了（位置 / 布线 / 过孔 / 板框 / 层），DRC 必须重跑' : 'PCB 没有变化，DRC 可跳过',
    },
    elec: {
      run: anyChange,
      reason: anyChange
        ? '电气复核的网表由原理图的值与 PCB 反推的引脚网络拼成，任何一侧变动都可能让结论翻转'
        : '工程没有任何变化，电气复核可跳过',
    },
  };
}
