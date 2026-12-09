#!/usr/bin/env node
// 把采集到的帧合成为 MP4：每帧缓推镜头 + 淡入淡出转场。
// 用法：node video/assemble.mjs

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpegPath from 'ffmpeg-static';

const here = dirname(fileURLToPath(import.meta.url));
const FRAMES = join(here, 'frames');
const OUT = join(here, 'forgeflow-demo.mp4');

const FPS = 25;
const W = 1600;
const H = 900;

// 每个场景的停留秒数：重点场景（比对、门禁、板卡）留更久
const DURATIONS = {
  '01-title': 4.5,
  '02-problem': 8,
  '03-schematic': 7,
  '04-pcb': 6,
  '05-baseline': 5,
  '06-diff': 13,
  '07-gate': 11,
  '08-board': 8,
  '09-board-pcb': 8,
  '09b-product': 9,
  '09c-render3d': 9,
  '09d-elec': 11,
  '10-limits': 10,
};

const FADE = 0.4;

const names = Object.keys(DURATIONS).filter((n) => existsSync(join(FRAMES, `${n}.png`)));
if (!names.length) {
  console.error('没有可用帧，请先运行 node video/capture.mjs');
  process.exit(1);
}

const inputs = [];
const filters = [];

names.forEach((name, i) => {
  const dur = DURATIONS[name];
  // 单帧输入：zoompan 的 d 参数决定输出帧数。不能用 -loop 1，
  // 否则每帧输入都会各生成 d 帧，时长会被放大成数倍。
  inputs.push('-i', join(FRAMES, `${name}.png`));

  const frames = Math.round(dur * FPS);
  const fadeOutStart = (dur - FADE).toFixed(3);
  // 只有留白充裕的字幕卡才做缓推镜头；界面场景信息密集，推镜会裁掉边缘内容
  const isCard = name.startsWith('01') || name.startsWith('02') || name.startsWith('09b') || name.startsWith('10');
  const zoomSpeed = isCard ? '0.00012' : '0';

  filters.push(
    `[${i}:v]scale=${W * 2}:${H * 2},` +
      `zoompan=z='min(zoom+${zoomSpeed},${isCard ? '1.025' : '1'})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=${FPS},` +
      `fade=t=in:st=0:d=${FADE},fade=t=out:st=${fadeOutStart}:d=${FADE},format=yuv420p[v${i}]`,
  );
});

const concatInputs = names.map((_, i) => `[v${i}]`).join('');
filters.push(`${concatInputs}concat=n=${names.length}:v=1:a=0[out]`);

const args = [
  '-y',
  ...inputs,
  '-filter_complex',
  filters.join(';'),
  '-map',
  '[out]',
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-crf',
  '23',
  '-pix_fmt',
  'yuv420p',
  '-movflags',
  '+faststart',
  OUT,
];

console.log(`合成 ${names.length} 个场景，总时长 ${names.reduce((s, n) => s + DURATIONS[n], 0)} 秒`);
execFileSync(ffmpegPath, args, { stdio: 'inherit' });
console.log(`输出：${OUT}`);
