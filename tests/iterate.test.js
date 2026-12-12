import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { loadProject } from '../src/format/project.js';
import { diffSchematics, diffPcb } from '../src/semantic/diff.js';
import { buildSnapshot, pinNetsOf } from '../src/iterate/snapshot.js';
import { planChecks } from '../src/iterate/impact.js';
import { appendIteration, listIterations, readIteration, lastIteration, storeDir } from '../src/iterate/store.js';
import { applyPatch, rehearseNetlist } from '../src/iterate/rehearse.js';

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(here, 'fixtures', 'prompt-badge-4layer', 'prompt-badge-4layer.eprj3');

function dev(designator, kind, value, valueText, pins) {
  return { designator, kind, value, valueText, footprint: null, manufacturerPart: null, pins };
}

// 最小 NE555 无稳态：R1 47k / R2 56k / C1 22uF，理论周期 0.693·(R1+2R2)·C = 2.424 s
function astableNetlist() {
  return {
    nodes: ['GND', 'VBAT', 'DISCH', 'TIMING', 'CV', 'OUT'],
    supplies: { VBAT: 3.7 },
    devices: [
      dev('U1', 'ne555', null, 'NE555P', [
        { num: '1', net: 'GND' },
        { num: '2', net: 'TIMING' },
        { num: '3', net: 'OUT' },
        { num: '4', net: 'VBAT' },
        { num: '5', net: 'CV' },
        { num: '6', net: 'TIMING' },
        { num: '7', net: 'DISCH' },
        { num: '8', net: 'VBAT' },
      ]),
      dev('R1', 'resistor', 47e3, '47kΩ', [
        { num: '1', net: 'VBAT' },
        { num: '2', net: 'DISCH' },
      ]),
      dev('R2', 'resistor', 56e3, '56kΩ', [
        { num: '1', net: 'DISCH' },
        { num: '2', net: 'TIMING' },
      ]),
      dev('C1', 'capacitor', 22e-6, '22uF', [
        { num: '1', net: 'TIMING' },
        { num: '2', net: 'GND' },
      ]),
      dev('C2', 'capacitor', 10e-9, '10nF', [
        { num: '1', net: 'CV' },
        { num: '2', net: 'GND' },
      ]),
    ],
  };
}

test('快照：同一工程自比为空，影响面判定全部跳过', () => {
  const snapshot = buildSnapshot(loadProject(FIXTURE));
  const diff = {
    schematic: diffSchematics(snapshot.schematic, snapshot.schematic, pinNetsOf(snapshot), pinNetsOf(snapshot)),
    pcb: diffPcb(snapshot.board, snapshot.board),
  };

  assert.equal(diff.schematic.summary.added, 0);
  assert.equal(diff.schematic.summary.connectivity, 0);
  assert.equal(diff.pcb.summary.placement, 0);
  assert.equal(diff.pcb.summary.netsRerouted, 0);

  const plan = planChecks(diff);
  assert.equal(plan.erc.run, false);
  assert.equal(plan.drc.run, false);
  assert.equal(plan.elec.run, false);
  assert.deepEqual(plan.affected, { devices: [], nets: [] });
});

test('影响面：只有布局改动时 ERC 可跳过', () => {
  const diff = {
    schematic: { summary: { added: 0, removed: 0, electrical: 0, placement: 1, connectivity: 0, netsAdded: 0, netsRemoved: 0 } },
    pcb: { summary: { added: 0, removed: 0, placement: 1, netsAdded: 0, netsRemoved: 0, netsRerouted: 0, viasBefore: 12, viasAfter: 12, outlineChanged: false, layersChanged: false } },
  };
  const plan = planChecks(diff);
  assert.equal(plan.erc.run, false);
  assert.equal(plan.drc.run, true);
  // 网表由 PCB 焊盘与走线反推，挪动器件也可能改变引脚网络
  assert.equal(plan.elec.run, true);
});

test('影响面：只有原理图属性改动时 DRC 可跳过', () => {
  const diff = {
    schematic: { summary: { added: 0, removed: 0, electrical: 1, placement: 0, connectivity: 0, netsAdded: 0, netsRemoved: 0 } },
    pcb: { summary: { added: 0, removed: 0, placement: 0, netsAdded: 0, netsRemoved: 0, netsRerouted: 0, viasBefore: 12, viasAfter: 12, outlineChanged: false, layersChanged: false } },
  };
  const plan = planChecks(diff);
  assert.equal(plan.erc.run, true);
  assert.equal(plan.drc.run, false);
  assert.equal(plan.elec.run, true);
  assert.deepEqual(plan.affected.devices, []);
});

test('影响面：首次记录三项全跑', () => {
  const plan = planChecks(null);
  assert.equal(plan.first, true);
  assert.equal(plan.erc.run, true);
  assert.equal(plan.drc.run, true);
  assert.equal(plan.elec.run, true);
});

test('PCB 比对：能定位被重新布线的网络与板框变化', () => {
  const before = {
    components: [{ designator: 'R1', x: 100, y: 100, angle: 0, layerId: 1, footprint: 'R0603' }],
    tracks: [{ net: 'GND', x1: 0, y1: 0, x2: 100, y2: 0 }, { net: 'VCC', x1: 0, y1: 50, x2: 50, y2: 50 }],
    vias: [],
    nets: ['GND', 'VCC'],
    outline: [{ x: 0, y: 0 }, { x: 100, y: 100 }],
    layers: [{ id: 1 }],
  };
  const after = {
    components: [{ designator: 'R1', x: 120, y: 100, angle: 0, layerId: 1, footprint: 'R0603' }],
    tracks: [{ net: 'GND', x1: 0, y1: 0, x2: 100, y2: 0 }, { net: 'VCC', x1: 0, y1: 50, x2: 80, y2: 50 }],
    vias: [],
    nets: ['GND', 'VCC'],
    outline: [{ x: 0, y: 0 }, { x: 120, y: 100 }],
    layers: [{ id: 1 }],
  };

  const d = diffPcb(before, after);
  assert.equal(d.summary.placement, 1);
  assert.equal(d.summary.netsRerouted, 1);
  assert.equal(d.netsRerouted[0].net, 'VCC');
  assert.equal(d.outlineChanged, true);
  assert.equal(d.layersChanged, false);
});

test('预演补丁：改值、拿掉器件与三类校验错误', () => {
  const netlist = astableNetlist();

  const ok = applyPatch(netlist, { set: { R1: '10k' }, remove: ['C2'] });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.netlist.devices.find((d) => d.designator === 'R1').value, 10e3);
  assert.equal(ok.netlist.devices.find((d) => d.designator === 'C2'), undefined);

  const bad = applyPatch(netlist, { set: { R9: '10k', U1: '10k', R1: 'abc', R2: '22uF' }, remove: ['C9'] });
  assert.equal(bad.errors.length, 5);
  assert.ok(bad.errors.some((e) => e.includes('找不到器件 R9')));
  assert.ok(bad.errors.some((e) => e.includes('找不到器件 C9')));
  assert.ok(bad.errors.some((e) => e.includes('U1')));
  assert.ok(bad.errors.some((e) => e.includes('无法解析')));
  assert.ok(bad.errors.some((e) => e.includes('不能改成')));
  // 校验失败时不返回改坏的网表
  assert.equal(bad.netlist.devices.find((d) => d.designator === 'R1').value, 47e3);
});

test('预演：基线频率与理论值一致，改小 R1 频率升高', () => {
  const netlist = astableNetlist();
  const r = rehearseNetlist(netlist, { set: { R1: '10k' } });

  assert.equal(r.ok, true);
  // 理论周期 0.693·(R1+2R2)·C：47k 时 2.424 s，10k 时 1.860 s
  assert.ok(Math.abs(r.oscillator.before.period - 2.424) < 0.05);
  assert.ok(Math.abs(r.oscillator.after.period - 1.86) < 0.05);
  assert.ok(r.oscillator.frequencyRatio > 1.25);
  assert.equal(r.verdict, 'neutral');
  assert.equal(r.blocked, false);
});

test('预演：拿掉定时电容会被判为引入缺陷', () => {
  const r = rehearseNetlist(astableNetlist(), { remove: ['C1'] });

  assert.equal(r.ok, true);
  assert.equal(r.oscillator.after, null);
  assert.ok(r.newFindings.some((f) => f.code === 'NO_OSCILLATION' && f.level === 'error'));
  assert.equal(r.verdict, 'regression');
  assert.equal(r.blocked, true);
});

test('迭代记录：追加、列出、读回与重建索引', () => {
  const file = join(here, 'fixtures', '__iterate-store-probe__.eprj3');
  try {
    assert.deepEqual(listIterations(file), []);
    assert.equal(lastIteration(file), null);

    appendIteration(file, {
      at: '2026-01-01T00:00:00.000Z',
      note: '第一次',
      snapshot: { project: 'probe', summary: { sheet: { bomComponents: 19 } } },
      verdict: { status: 'pass', reasons: [] },
    });
    const second = appendIteration(file, {
      at: '2026-01-02T00:00:00.000Z',
      note: '第二次',
      snapshot: { project: 'probe', summary: { sheet: { bomComponents: 20 } } },
      verdict: { status: 'blocked', reasons: ['DRC 未通过'] },
    });

    assert.equal(second.index, 2);
    const list = listIterations(file);
    assert.equal(list.length, 2);
    assert.equal(list[1].verdict.status, 'blocked');
    assert.equal(list[1].bomComponents, 20);
    assert.equal(readIteration(file, 1).note, '第一次');
    assert.equal(lastIteration(file).index, 2);
  } finally {
    rmSync(storeDir(file), { recursive: true, force: true });
  }
});
