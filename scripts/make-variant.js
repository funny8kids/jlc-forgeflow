#!/usr/bin/env node
// 基于官方参考工程生成一个「改版」工程，用于端到端验证语义比对。
// 改动是真实且可核对的：R1 换值、C1 删除、U1 平移。
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SRC = join(here, '..', 'tests', 'fixtures', 'prompt-badge-4layer');
const DST = join(here, '..', 'tests', 'fixtures', 'prompt-badge-4layer-variant');

function parse(line) {
  const i = line.indexOf('||');
  if (i < 0) return null;
  const header = JSON.parse(line.slice(0, i));
  const rest = line.slice(i + 2);
  const body = rest.endsWith('|') ? rest.slice(0, -1) : rest;
  return { header, payload: body === '' ? null : JSON.parse(body) };
}

function build(line, payload) {
  return `${JSON.stringify(line.header)}||${payload === null ? '' : JSON.stringify(payload)}|`;
}

const schPath = join(SRC, 'sch', 'Schematic1', 'P1.esch2');
const lines = readFileSync(schPath, 'utf8').split(/\r?\n/);

// 先定位目标器件的图元 id
const idOf = {};
for (const line of lines) {
  const rec = parse(line);
  if (!rec || rec.header.type !== 'ATTR' || !rec.payload) continue;
  if (rec.payload.key !== 'Designator') continue;
  if (['R1', 'C1', 'U1'].includes(rec.payload.value)) idOf[rec.payload.value] = rec.payload.parentId;
}

for (const d of ['R1', 'C1', 'U1']) {
  if (!idOf[d]) throw new Error(`未找到器件 ${d}`);
}

const out = [];
let changedValue = false;
let movedU1 = false;
let removedC1 = 0;

for (const line of lines) {
  if (line === '') {
    out.push(line);
    continue;
  }
  const rec = parse(line);
  if (!rec) {
    out.push(line);
    continue;
  }

  const { header, payload } = rec;

  // 删除 C1：COMPONENT 与其 ATTR 必须成组删除，否则会留下悬空引用
  if (header.type === 'COMPONENT' && header.id === idOf.C1) {
    removedC1++;
    continue;
  }
  if (header.type === 'ATTR' && payload && payload.parentId === idOf.C1) {
    removedC1++;
    continue;
  }

  // R1 换值：10kΩ → 4.7kΩ
  if (header.type === 'ATTR' && payload && payload.parentId === idOf.R1 && payload.key === 'Value') {
    out.push(build(rec, { ...payload, value: '4.7kΩ' }));
    changedValue = true;
    continue;
  }

  // U1 平移 50 个单位
  if (header.type === 'COMPONENT' && header.id === idOf.U1 && payload) {
    out.push(build(rec, { ...payload, x: payload.x + 50 }));
    movedU1 = true;
    continue;
  }

  out.push(line);
}

if (!changedValue) throw new Error('R1 换值未生效');
if (!movedU1) throw new Error('U1 平移未生效');
if (removedC1 === 0) throw new Error('C1 删除未生效');

mkdirSync(join(DST, 'sch', 'Schematic1'), { recursive: true });
mkdirSync(join(DST, 'pcb'), { recursive: true });

writeFileSync(join(DST, 'sch', 'Schematic1', 'P1.esch2'), out.join('\n'));
copyFileSync(join(SRC, 'sch', 'Schematic1', 'Schematic1.ecfg'), join(DST, 'sch', 'Schematic1', 'Schematic1.ecfg'));
copyFileSync(join(SRC, 'pcb', 'PCB1.epcb2'), join(DST, 'pcb', 'PCB1.epcb2'));

const manifest = JSON.parse(readFileSync(join(SRC, 'prompt-badge-4layer.eprj3'), 'utf8'));
manifest.name = 'prompt-badge-4layer-variant';
manifest.content = `${manifest.content} [改版测试夹具：R1 换值 / C1 删除 / U1 平移]`;
writeFileSync(join(DST, 'prompt-badge-4layer-variant.eprj3'), JSON.stringify(manifest, null, 2));

process.stdout.write(
  `已生成改版工程：${DST}\n` +
    `  R1 换值 → 4.7kΩ\n` +
    `  C1 删除（移除 ${removedC1} 条记录）\n` +
    `  U1 平移 +50\n`,
);
