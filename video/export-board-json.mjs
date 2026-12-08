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

// 板框从 layer 11 的 POLY 记录读取（字段是 path，形如 [x,y,'L',x,y,...]）
let outlineBox = null;
for (const { header, payload } of pcb.doc.records) {
  if (header.type !== 'POLY' || !payload) continue;
  if (payload.layerId !== 11) continue;
  const path = payload.path;
  if (!Array.isArray(path)) continue;
  const flat = path.filter((v) => typeof v === 'number');
  if (flat.length < 4) continue;
  const xs = flat.filter((_, i) => i % 2 === 0);
  const ys = flat.filter((_, i) => i % 2 === 1);
  outlineBox = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  break;
}

if (!outlineBox) {
  outlineBox = { minX, maxX, minY, maxY };
}

const W = outlineBox.maxX - outlineBox.minX;
const H = outlineBox.maxY - outlineBox.minY;

// 把坐标平移到以板框左下角为原点
const ox = outlineBox.minX;
const oy = outlineBox.minY;
const shiftX = (v) => v - ox;
const shiftY = (v) => v - oy;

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
      x: toMm(shiftX((bb.minX + bb.maxX) / 2)),
      y: toMm(shiftY((bb.minY + bb.maxY) / 2)),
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
    x: toMm(shiftX(p.x)),
    y: toMm(shiftY(p.y)),
    w: toMm(p.w),
    h: toMm(p.h),
    rotation: p.rotation ?? 0,
    hole: toMm(p.hole ?? 0),
    shape: p.shape,
  })),
  tracks: geometry.tracks.map((t) => ({
    x1: toMm(shiftX(t.x1)),
    y1: toMm(shiftY(t.y1)),
    x2: toMm(shiftX(t.x2)),
    y2: toMm(shiftY(t.y2)),
    width: toMm(Math.max(t.width, 6)),
    layerId: t.layerId,
  })),
  vias: geometry.vias.map((v) => ({
    x: toMm(shiftX(v.x)),
    y: toMm(shiftY(v.y)),
    diameter: toMm(v.diameter),
    hole: toMm(v.hole),
  })),
};

const file = join(here, 'board.json');
writeFileSync(file, JSON.stringify(out, null, 1), 'utf8');

console.log(`板框 ${out.board.width} × ${out.board.height} mm`);
console.log(`器件 ${out.components.length} · 焊盘 ${out.pads.length} · 走线 ${out.tracks.length} · 过孔 ${out.vias.length}`);
console.log(`输出：${file}`);
