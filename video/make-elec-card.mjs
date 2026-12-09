#!/usr/bin/env node
// 生成「电路工作点复核」字幕卡：内容直接来自真实复核结果，不手写。
// 用法：node video/make-elec-card.mjs [旧工程] [新工程]

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { reviewElectrical } from '../src/electrical/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = 'C:/Users/15240/Documents/LCEDA-Pro/projects';

const [oldPath, newPath] = process.argv.slice(2);
const OLD = oldPath ?? `${BASE}/555 Breathing LED/555 Breathing LED.eprj3`;
const NEW = newPath ?? `${BASE}/555 Breathing LED v2/555 Breathing LED v2.eprj3`;

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function panel(label, file, accent) {
  const r = reviewElectrical(file);
  const osc = r.metrics.oscillators.sort((a, b) => b.swing - a.swing)[0];
  const lines = r.findings.map((f) => {
    const tag = f.level === 'error' ? 'ERROR' : f.level === 'warn' ? 'WARN ' : 'INFO ';
    return `<div class="f ${f.level}"><span class="tag">${tag}</span><span class="msg">${esc(f.message)}</span></div>`;
  });

  const metrics = [];
  if (osc) {
    metrics.push(`振荡 ${osc.node} · ${osc.period.toFixed(3)} s (${osc.frequency.toFixed(2)} Hz)`);
  }
  for (const c of r.metrics.capacitors.filter((c) => c.static && c.hasExternalResistor && !c.isDecoupling)) {
    metrics.push(`电容 ${c.designator} 跨接 ${c.nodes.join('–')} 压差恒定`);
  }
  for (const l of r.metrics.leds) {
    metrics.push(`LED ${l.designator} 导通占比 ${(l.duty * 100).toFixed(1)}%`);
  }

  const blocked = r.findings.some((f) => f.level === 'error');

  return `
  <div class="panel ${accent}">
    <div class="head">
      <span class="dot"></span>
      <span class="name">${esc(label)}</span>
      <span class="code ${blocked ? 'bad' : 'ok'}">forge elec → 退出码 ${blocked ? 1 : 0}</span>
    </div>
    <div class="body">
      <div class="cmd">$ forge elec ${esc(file.split('/').pop())}</div>
      ${metrics.map((m) => `<div class="metric">${esc(m)}</div>`).join('\n      ')}
      <div class="findings">
      ${lines.join('\n      ')}
      </div>
    </div>
  </div>`;
}

const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<style>
html,body{margin:0;height:100%;background:#0d1117;color:#dbe4ee;
  font-family:"Segoe UI","Microsoft YaHei",system-ui,sans-serif;overflow:hidden}
.wrap{height:100%;display:flex;flex-direction:column;padding:44px 56px 34px;box-sizing:border-box}
h2{font-size:40px;margin:0 0 6px;color:#fff}
.sub{font-size:20px;color:#7d8b9b;margin-bottom:26px}
.panels{display:grid;grid-template-columns:1fr 1fr;gap:26px;align-items:start}
.panel{background:#11161d;border:1px solid #26303c;border-radius:10px;overflow:hidden}
.panel.bad{border-color:#5a2b2b}
.panel.good{border-color:#2b5a44}
.head{display:flex;align-items:center;gap:12px;padding:13px 18px;background:#161d26;border-bottom:1px solid #26303c}
.dot{width:10px;height:10px;border-radius:50%;background:#7d8b9b}
.panel.bad .dot{background:#ff6b6b}
.panel.good .dot{background:#58d68d}
.name{font-size:19px;color:#fff;font-weight:600}
.code{margin-left:auto;font-size:15px;padding:3px 11px;border-radius:5px;
  font-family:"Cascadia Mono",Consolas,monospace}
.code.bad{background:#3a1d1d;color:#ff8f8f}
.code.ok{background:#16301f;color:#7ee0a0}
.body{padding:16px 18px 18px;font-size:16px;line-height:1.75;
  font-family:"Cascadia Mono",Consolas,monospace;color:#9fb0c3}
.cmd{color:#e6edf3;margin-bottom:12px}
.metric{color:#7ee0c0}
.f{margin-top:9px;display:flex;gap:10px}
.tag{flex:0 0 52px;font-size:13px;padding-top:2px}
.f.error .tag{color:#ff6b6b}
.f.warn .tag{color:#ffb454}
.f.info .tag{color:#58d68d}
.f.error .msg{color:#ffb3b3}
.f.warn .msg{color:#ffd79a}
.f.info .msg{color:#b6c8d8}
</style></head><body><div class="wrap">
<h2>电路工作点复核</h2>
<div class="sub">规则全过、DRC 0 违规，并不代表电路是工作的 —— 电气复核补上 ERC/DRC 查不出的那一类缺陷</div>
<div class="panels">
${panel('原板：规则全过但不会呼吸', OLD, 'bad')}
${panel('新板：达林顿恒流呼吸', NEW, 'good')}
</div>
</div></body></html>
`;

const out = join(here, 'cards', 'elec.html');
writeFileSync(out, html, 'utf8');
console.log(`输出：${out}`);
