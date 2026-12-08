#!/usr/bin/env node
// 生成 555 呼吸灯板的成品图（阻焊 + 焊盘 + 走线 + 过孔 + 丝印位号）。
// 用法：node video/make-product.mjs [工程路径]

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadProject } from '../src/format/project.js';
import { extractPcbGeometry } from '../src/semantic/pcb.js';
import { collectPads, renderProductSvg } from '../src/render/productSvg.js';

const here = dirname(fileURLToPath(import.meta.url));

const PROJECT =
  process.argv[2] ?? 'C:/Users/15240/Documents/LCEDA-Pro/projects/555 Breathing LED/555 Breathing LED.eprj3';

const project = loadProject(PROJECT);
const pcb = project.pcbs.find((x) => x.doc);
if (!pcb) {
  console.error('未找到 PCB 设计文档');
  process.exit(1);
}

const geometry = extractPcbGeometry(pcb.doc, pcb.documents);
const pads = collectPads(geometry, pcb.documents);
const svg = renderProductSvg(geometry, pads);

const out = join(here, 'frames', 'product.svg');
writeFileSync(out, svg, 'utf8');

console.log(`器件 ${geometry.components.length} · 走线 ${geometry.tracks.length} · 过孔 ${geometry.vias.length} · 焊盘 ${pads.length}`);
console.log(`输出：${out}`);
