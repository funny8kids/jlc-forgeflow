// 改动前预演：在不动工程文件的前提下，把改动施加到网表上跑一遍瞬态，
// 看结论会不会翻转。用来回答「这个改动值不值得动板」。
import { loadProject } from '../format/project.js';
import { buildCircuit, parseValue } from '../electrical/netlist.js';
import { analyzeCircuit } from '../electrical/analyze.js';

const KIND_LABEL = { resistor: '电阻', capacitor: '电容' };

export function applyPatch(netlist, patch = {}) {
  const devices = netlist.devices.map((d) => ({ ...d, pins: d.pins.map((p) => ({ ...p })) }));
  const applied = [];
  const errors = [];

  for (const [designator, text] of Object.entries(patch.set ?? {})) {
    const dev = devices.find((d) => d.designator === designator);
    if (!dev) {
      errors.push(`找不到器件 ${designator}`);
      continue;
    }
    if (dev.kind !== 'resistor' && dev.kind !== 'capacitor') {
      errors.push(`${designator} 的类型是 ${dev.kind}，预演只支持改阻容值`);
      continue;
    }
    const parsed = parseValue(text);
    const want = dev.kind === 'resistor' ? 'resistance' : 'capacitance';
    const value = parsed ?? parseValue(text, want);
    if (!value) {
      errors.push(`${designator} 的新值「${text}」无法解析`);
      continue;
    }
    if (value.kind !== want) {
      errors.push(`${designator} 是${KIND_LABEL[dev.kind]}，不能改成「${text}」`);
      continue;
    }
    applied.push({ designator, from: dev.valueText ?? null, to: text });
    dev.value = value.value;
    dev.valueText = text;
  }

  for (const designator of patch.remove ?? []) {
    const i = devices.findIndex((d) => d.designator === designator);
    if (i < 0) {
      errors.push(`找不到器件 ${designator}`);
      continue;
    }
    applied.push({ designator, removed: true, value: devices[i].valueText ?? null });
    devices.splice(i, 1);
  }

  return { netlist: { ...netlist, devices }, applied, errors };
}

function findingKey(f) {
  const ev = f.evidence ?? {};
  return `${f.code}|${ev.designator ?? ev.node ?? ev.nodes?.join('-') ?? ''}`;
}

function mainOscillator(metrics) {
  const list = metrics.oscillators ?? [];
  if (!list.length) return null;
  return [...list].sort((a, b) => b.swing - a.swing)[0];
}

function byDesignator(list) {
  const map = new Map();
  for (const item of list ?? []) map.set(item.designator ?? '(未定位)', item);
  return map;
}

export function compareReviews(base, after) {
  const baseKeys = new Map(base.findings.map((f) => [findingKey(f), f]));
  const afterKeys = new Map(after.findings.map((f) => [findingKey(f), f]));

  const newFindings = [...afterKeys].filter(([k]) => !baseKeys.has(k)).map(([, f]) => f);
  const resolvedFindings = [...baseKeys].filter(([k]) => !afterKeys.has(k)).map(([, f]) => f);
  const newErrors = newFindings.filter((f) => f.level === 'error');

  const baseOsc = mainOscillator(base.metrics);
  const afterOsc = mainOscillator(after.metrics);
  const oscillator = {
    before: baseOsc ? { node: baseOsc.node, frequency: baseOsc.frequency, period: baseOsc.period } : null,
    after: afterOsc ? { node: afterOsc.node, frequency: afterOsc.frequency, period: afterOsc.period } : null,
  };
  if (oscillator.before && oscillator.after) {
    oscillator.frequencyRatio = oscillator.after.frequency / oscillator.before.frequency;
  }

  const ledsBefore = byDesignator(base.metrics.leds);
  const ledsAfter = byDesignator(after.metrics.leds);
  const leds = [...new Set([...ledsBefore.keys(), ...ledsAfter.keys()])].map((designator) => {
    const b = ledsBefore.get(designator);
    const a = ledsAfter.get(designator);
    return { designator, dutyBefore: b?.duty ?? null, dutyAfter: a?.duty ?? null, conductsBefore: b?.conducts ?? null, conductsAfter: a?.conducts ?? null };
  });

  const trBefore = byDesignator(base.metrics.transistors);
  const trAfter = byDesignator(after.metrics.transistors);
  const transistors = [...new Set([...trBefore.keys(), ...trAfter.keys()])].map((designator) => {
    const b = trBefore.get(designator);
    const a = trAfter.get(designator);
    return { designator, vceMinBefore: b?.vceMin ?? null, vceMinAfter: a?.vceMin ?? null, saturatedBefore: b?.saturated ?? null, saturatedAfter: a?.saturated ?? null };
  });

  let verdict = 'neutral';
  if (newErrors.length) verdict = 'regression';
  else if (resolvedFindings.some((f) => f.level === 'error')) verdict = 'improvement';
  else if (!newFindings.length && !resolvedFindings.length && oscillator.before?.frequency === oscillator.after?.frequency) verdict = 'unchanged';

  return {
    oscillator,
    leds,
    transistors,
    newFindings,
    resolvedFindings,
    newErrors,
    blocked: newErrors.length > 0,
    verdict,
  };
}

export function rehearseNetlist(baseNetlist, patch, options = {}) {
  const { netlist, applied, errors } = applyPatch(baseNetlist, patch);
  if (errors.length) return { ok: false, errors, applied };

  const base = analyzeCircuit(baseNetlist, options);
  const after = analyzeCircuit(netlist, options);
  return { ok: true, applied, base, after, ...compareReviews(base, after) };
}

export function rehearse(projectFile, patch, options = {}) {
  const project = loadProject(projectFile);
  const netlist = buildCircuit(project, options);
  return { project: project.name, file: project.file, ...rehearseNetlist(netlist, patch, options) };
}
