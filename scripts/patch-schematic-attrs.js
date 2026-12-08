#!/usr/bin/env node
// 补齐原理图器件的库属性。
// 建板时 add 未传 properties，编辑器只写了位号，其余 ATTR 值为 null。
// 这里直接改写 .esch2 里的 ATTR 记录——格式已知，且编辑器会重读磁盘改动。
// 用法：node scripts/patch-schematic-attrs.js <工程目录> <器件属性 JSON>

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [projectDir, propsFile] = process.argv.slice(2);
if (!projectDir || !propsFile) {
  console.error('用法：node patch-schematic-attrs.js <工程目录> <器件属性JSON>');
  process.exit(2);
}

const deviceProps = JSON.parse(readFileSync(propsFile, 'utf8'));

// partId 记的是符号名，和器件库里的器件名不一定相同，需要别名映射
const ALIASES = {
  CL21A106KAYNNNE: 'CL21A106KAYNNNE_C15850',
  TP4056: 'TP4056-42-ESOP8',
  S8050_C2146: 'S8050 J3Y(RANGE:200-350)',
};

function resolveDevice(partId) {
  const name = String(partId).replace(/\.\d+$/, '');
  if (deviceProps[name]) return name;
  const alias = ALIASES[name];
  return alias && deviceProps[alias] ? alias : null;
}

function parseLine(line) {
  const i = line.indexOf('||');
  if (i < 0) return null;
  const header = JSON.parse(line.slice(0, i));
  const rest = line.slice(i + 2);
  const body = rest.endsWith('|') ? rest.slice(0, -1) : rest;
  return { header, payload: body === '' ? null : JSON.parse(body), i };
}

function buildLine(header, payload) {
  return `${JSON.stringify(header)}||${payload === null ? '' : JSON.stringify(payload)}|`;
}

const schPath = join(projectDir, 'sch', 'Schematic1_1', 'P1.esch2');
const lines = readFileSync(schPath, 'utf8').split(/\r?\n/);

// 1) 器件 id → 器件名（partId 去掉 .N 后缀）
const deviceByCompId = new Map();
for (const line of lines) {
  const rec = parseLine(line);
  if (!rec || rec.header.type !== 'COMPONENT' || !rec.payload) continue;
  const partId = rec.payload.partId;
  if (typeof partId !== 'string') continue;
  const name = resolveDevice(partId);
  if (name) deviceByCompId.set(rec.header.id, name);
}

// 2) 填充 null 的 ATTR
const filled = {};
const out = [];
let changed = 0;

for (const line of lines) {
  const rec = parseLine(line);
  if (!rec || rec.header.type !== 'ATTR' || !rec.payload) {
    out.push(line);
    continue;
  }
  const { header, payload } = rec;
  const device = deviceByCompId.get(payload.parentId);
  if (!device || payload.value !== null) {
    out.push(line);
    continue;
  }
  const props = deviceProps[device];
  if (!(payload.key in props) || props[payload.key] === null) {
    out.push(line);
    continue;
  }

  out.push(buildLine(header, { ...payload, value: props[payload.key] }));
  filled[device] = (filled[device] ?? 0) + 1;
  changed++;
}

if (changed > 0) {
  writeFileSync(schPath, out.join('\n'), 'utf8');
}

console.log(`器件数：${deviceByCompId.size}`);
console.log(`填充 ATTR：${changed} 条`);
for (const [k, v] of Object.entries(filled)) console.log(`  ${k}: ${v}`);
