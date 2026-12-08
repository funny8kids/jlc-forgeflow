import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { loadProject } from '../src/format/project.js';
import { extractSchematicGeometry, buildPinNets } from '../src/semantic/geometry.js';
import { extractPcbGeometry } from '../src/semantic/pcb.js';
import { renderSchematicSvg } from '../src/render/svg.js';
import { renderPcbSvg } from '../src/render/pcbSvg.js';
import { diffSchematics } from '../src/semantic/diff.js';

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(here, 'fixtures', 'prompt-badge-4layer', 'prompt-badge-4layer.eprj3');

function loadGeometry() {
  const project = loadProject(FIXTURE);
  const sheet = project.sheets[0];
  const geometry = extractSchematicGeometry(sheet.doc, sheet.documents);
  return { project, geometry, pinNets: buildPinNets(geometry) };
}

test('引脚网络：R1 两侧分别落在 GND 与 CC1', () => {
  const { geometry, pinNets } = loadGeometry();
  const r1 = geometry.components.find((c) => c.designator === 'R1');
  const pins = pinNets.get(r1.id);

  assert.equal(pins.length, 2);
  assert.deepEqual(pins.map((p) => p.net).sort(), ['CC1', 'GND']);
});

test('引脚网络：绝大多数引脚已连到网络', () => {
  const { pinNets } = loadGeometry();
  let total = 0;
  let connected = 0;
  for (const pins of pinNets.values()) {
    for (const p of pins) {
      total++;
      if (p.net) connected++;
    }
  }
  assert.ok(total > 700, `引脚总数应超过 700，实际 ${total}`);
  assert.ok(connected / total > 0.85, `连接率应超过 85%，实际 ${((connected / total) * 100).toFixed(1)}%`);
});

test('语义比对：相同工程比对结果为空', () => {
  const { geometry, pinNets } = loadGeometry();
  const d = diffSchematics(geometry, geometry, pinNets, pinNets);

  assert.equal(d.summary.added, 0);
  assert.equal(d.summary.removed, 0);
  assert.equal(d.summary.electrical, 0);
  assert.equal(d.summary.placement, 0);
  assert.equal(d.summary.connectivity, 0);
});

test('语义比对：精确检出电气 / 布局 / 增删 / 连接四类变更', () => {
  const { geometry, pinNets } = loadGeometry();

  // 在副本上做四类改动
  const after = {
    components: geometry.components.map((c) => ({ ...c })),
    wires: geometry.wires.map((w) => ({ ...w, segments: [...w.segments] })),
  };
  const afterPinNets = new Map(pinNets);

  const r1 = after.components.find((c) => c.designator === 'R1');
  r1.value = '10kΩ'; // 电气变更
  r1.supplierPart = 'C25804';

  const u1 = after.components.find((c) => c.designator === 'U1');
  u1.x += 50; // 布局变更

  const c1Index = after.components.findIndex((c) => c.designator === 'C1');
  const [c1] = after.components.splice(c1Index, 1); // 删除器件
  afterPinNets.delete(c1.id);

  const led1 = after.components.find((c) => c.designator === 'LED1');
  afterPinNets.set(led1.id, (afterPinNets.get(led1.id) ?? []).map((p) => ({ ...p, net: 'NEW_NET' }))); // 连接变更

  const d = diffSchematics(geometry, after, pinNets, afterPinNets);

  assert.deepEqual(
    d.removed.map((x) => x.designator),
    ['C1'],
  );
  assert.deepEqual(
    d.electrical.map((x) => x.designator),
    ['R1'],
  );
  const r1Changes = d.electrical[0].changes.map((c) => c.field).sort();
  assert.deepEqual(r1Changes, ['supplierPart', 'value']);

  assert.deepEqual(
    d.placement.map((x) => x.designator),
    ['U1'],
  );
  assert.deepEqual(
    d.connectivity.map((x) => x.designator),
    ['LED1'],
  );
});

test('语义比对：网络增删可检出', () => {
  const { geometry, pinNets } = loadGeometry();
  const after = {
    components: geometry.components,
    wires: geometry.wires
      .filter((w) => w.net !== 'GND')
      .concat([{ id: 'w-new', net: 'BRAND_NEW', zIndex: 0, segments: [{ x1: 0, y1: 0, x2: 10, y2: 0 }] }]),
  };

  const d = diffSchematics(geometry, after, pinNets, pinNets);
  assert.ok(d.netsRemoved.includes('GND'));
  assert.ok(d.netsAdded.includes('BRAND_NEW'));
});

test('PCB 提取：器件 / 走线 / 过孔 / 网络齐全', () => {
  const { project } = loadGeometry();
  const g = extractPcbGeometry(project.pcbs[0].doc, project.pcbs[0].documents);

  assert.equal(g.components.filter((c) => c.designator).length, 295);
  assert.ok(g.tracks.length > 2000, `走线数应超过 2000，实际 ${g.tracks.length}`);
  assert.ok(g.vias.length > 300, `过孔数应超过 300，实际 ${g.vias.length}`);
  assert.ok(g.nets.includes('GND'));
  assert.ok(g.layers.some((l) => l.type === 'TOP'));
  assert.ok(g.layers.some((l) => l.type === 'BOTTOM'));
});

test('渲染：原理图与 PCB 都能生成 SVG', () => {
  const { project, geometry } = loadGeometry();
  const sch = renderSchematicSvg(geometry);
  const pcb = renderPcbSvg(extractPcbGeometry(project.pcbs[0].doc, project.pcbs[0].documents));

  assert.match(sch, /<svg[^>]*class="sch"/);
  assert.match(sch, /data-designator="R1"/);
  assert.match(pcb, /<svg[^>]*class="pcb"/);
  assert.match(pcb, /class="track"/);
  assert.match(pcb, /class="via"/);
});
