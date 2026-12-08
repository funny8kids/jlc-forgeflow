#!/usr/bin/env node
// 把 555 呼吸灯板的几何导出成 JSON，供 FreeCAD 建模使用。
// PCB 单位是 1 mil，这里统一换算成 mm。
// 用法：node video/export-board-json.mjs [工程路径]

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadProject } from '../src/format/project.js';
import { extractPcbGeometry } from '../src/semantic/pcb.js';
import { collectPads } from '../src/render/productSvg.js';

const here = dirname(fileURLToPath(import.meta.url));

const PROJECT =
  process.argv[2] ??
  'C:/Users/15240/Documents/LCEDA-Pro/projects/555 Breathing LED/555 Breathing LED.eprj3';

const MIL = 0.0254;

// 器件高度（mm），按封装类型估算
const HEIGHT_BY_FOOTPRINT = [
  [/^R0?603|^C0?603|^LED0?603/i, 0.55],
  [/^0?805|^C0?805/i, 0.7],
  [/^SOT-23/i, 1.1],
  [/^ESOP-8/i, 1.2],
  [/^DIP-8/i, 3.9],
  [/^USB-C/i, 3.4],
  [/^CONN-TH/i, 6.2],
];

function heightFor(footprint) {
  for (const [re, h] of HEIGHT_BY_FOOTPRINT) if (re.test(String(footprint ?? ''))) return h;
  return 1.0;
}

const project = loadProject(PROJECT);
const pcb = project.pcbs.find((x) => x.doc);
if (!pcb) {
  console.error('未找到 PCB 设计文档');
  process.exit(1);
}

const geometry = extractPcbGeometry(pcb.doc, pcb.documents);
const pads = collectPads(geometry, pcb.documents);

// 板框：从板框范围推出来，并把坐标平移到 (0,0)-(w,h)
let minX = Infinity;
let minY = Infinity;
let maxX = -Infinity;
let maxY = -Infinity;
const grow = (x, y) => {
  minX = Math.min(minX, x);
  maxX = Math.max(maxX, x);
  minY = Math.min(minY, y);
  maxY = Math.max(maxY, y);
};
for (const t of geometry.tracks) { grow(t.x1, t.y1); grow(t.x2, t.y2); }
for (const v of geometry.vias) grow(v.x, v.y);
for (const c of geometry.components) if (c.x !== null) grow(c.x, c.y);

const W = 3000; // 板框实际尺寸（mil），见 build-board.js 与 pcb-stage4.js
const H = 2000;
void maxX; void maxY;

const toMm = (v) => Number((v * MIL).toFixed(4));

// 每器件的焊盘包围盒 → 本体尺寸
const bboxByDes = new Map();
for (const pad of pads) {
  if (!pad.designator) continue;
  const r = Math.max(pad.w, pad.h) / 2;
  const cur = bboxByDes.get(pad.designator) ?? { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  cur.minX = Math.min(cur.minX, pad.x - r);
  cur.maxX = Math.max(cur.maxX, pad.x + r);
  cur.minY = Math.min(cur.minY, pad.y - r);
  cur.maxY = Math.max(cur.maxY, pad.y + r);
  bboxByDes.set(pad.designator, cur);
}

const components = geometry.components
  .filter((c) => c.designator && c.designator !== 'U?' && c.x !== null)
  .map((c) => {
    const bb = bboxByDes.get(c.designator);
    if (!bb) return null;
    const w = Math.max(bb.maxX - bb.minX, 40) + 16;
    const h = Math.max(bb.maxY - bb.minY, 40) + 16;
    return {
      designator: c.designator,
      x: toMm((bb.minX + bb.maxX) / 2),
      y: toMm((bb.minY + bb.maxY) / 2),
      w: toMm(w),
      h: toMm(h),
      height: heightFor(c.footprint),
      footprint: c.footprint ?? null,
    };
  })
  .filter(Boolean);

const out = {
  board: { width: toMm(W), height: toMm(H), thickness: 1.6 },
  components,
  pads: pads.map((p) => ({
    x: toMm(p.x),
    y: toMm(p.y),
    w: toMm(p.w),
    h: toMm(p.h),
    rotation: p.rotation ?? 0,
    hole: toMm(p.hole ?? 0),
    shape: p.shape,
  })),
  tracks: geometry.tracks.map((t) => ({
    x1: toMm(t.x1),
    y1: toMm(t.y1),
    x2: toMm(t.x2),
    y2: toMm(t.y2),
    width: toMm(Math.max(t.width, 6)),
    layerId: t.layerId,
  })),
  vias: geometry.vias.map((v) => ({
    x: toMm(v.x),
    y: toMm(v.y),
    diameter: toMm(v.diameter),
    hole: toMm(v.hole),
  })),
};

const file = join(here, 'board.json');
writeFileSync(file, JSON.stringify(out, null, 1), 'utf8');

console.log(`板框 ${out.board.width} × ${out.board.height} mm`);
console.log(`器件 ${out.components.length} · 焊盘 ${out.pads.length} · 走线 ${out.tracks.length} · 过孔 ${out.vias.length}`);
console.log(`输出：${file}`);
