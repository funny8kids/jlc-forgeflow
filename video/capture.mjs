#!/usr/bin/env node
// 采集演示视频的每一帧：无头 Edge 截图真实界面与字幕卡。
// 用法：node video/capture.mjs

import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FRAMES = join(here, 'frames');
mkdirSync(FRAMES, { recursive: true });

const EDGE = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p));

if (!EDGE) {
  console.error('未找到 Edge，无法截图');
  process.exit(1);
}

const BASE = process.env.FORGE_URL ?? 'http://127.0.0.1:4173';
const SIZE = '1600,900';

// 本地 file:// 页面会被无头浏览器缓存，加时间戳强制取最新
const bust = `?t=${Date.now()}`;

const SCENES = [
  { name: '01-title', url: `file:///${join(here, 'cards', 'title.html').replace(/\\/g, '/')}${bust}`, budget: 3000 },
  { name: '02-problem', url: `file:///${join(here, 'cards', 'problem.html').replace(/\\/g, '/')}${bust}`, budget: 3000 },
  { name: '03-schematic', url: `${BASE}/?film=schematic`, budget: 30000 },
  { name: '04-pcb', url: `${BASE}/?film=pcb`, budget: 40000 },
  { name: '05-baseline', url: `${BASE}/?film=baseline`, budget: 30000 },
  { name: '06-diff', url: `${BASE}/?film=diff`, budget: 35000 },
  { name: '07-gate', url: `${BASE}/?film=gate`, budget: 90000 },
  { name: '08-board', url: `${BASE}/?film=board`, budget: 30000 },
  { name: '09-board-pcb', url: `${BASE}/?film=board-pcb`, budget: 40000 },
  { name: '09b-product', url: `file:///${join(here, 'frames', 'product.html').replace(/\\/g, '/')}${bust}`, budget: 3000 },
  { name: '09c-render3d', url: `file:///${join(here, 'cards', 'render3d.html').replace(/\\/g, '/')}${bust}`, budget: 3000 },
  { name: '09d-elec', url: `file:///${join(here, 'cards', 'elec.html').replace(/\\/g, '/')}${bust}`, budget: 3000 },
  { name: '10-limits', url: `file:///${join(here, 'cards', 'limits.html').replace(/\\/g, '/')}${bust}`, budget: 3000 },
];

const only = process.argv.slice(2);

for (const s of SCENES) {
  if (only.length && !only.some((o) => s.name.includes(o))) continue;
  const out = join(FRAMES, `${s.name}.png`);
  try {
    rmSync(out, { force: true });
  } catch {}

  const t0 = Date.now();
  try {
    execFileSync(
      EDGE,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        `--window-size=${SIZE}`,
        `--virtual-time-budget=${s.budget}`,
        `--screenshot=${out}`,
        s.url,
      ],
      { stdio: 'pipe', timeout: 180000 },
    );
    console.log(`✓ ${s.name}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    console.log(`✗ ${s.name}  ${String(e.message).slice(0, 120)}`);
  }
}
