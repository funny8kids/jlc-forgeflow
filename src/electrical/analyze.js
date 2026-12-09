// 从瞬态结果提取指标并做电气检查。
// 检查项都是通用的，不依赖具体板子：振荡、节点钉死、LED 电流、三极管工作区。
import { Circuit, instantiate, transient } from './solver.js';

const SUPPLY_TOL = 1e-3;

function crossingTimes(samples, level, dt) {
  const out = [];
  for (let i = 1; i < samples.length; i++) {
    if (samples[i - 1] < level && samples[i] >= level) out.push(i * dt);
  }
  return out;
}

function stats(samples) {
  let min = Infinity;
  let max = -Infinity;
  for (const v of samples) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max, swing: max - min };
}

export function analyzeCircuit(netlist, { supplyVoltage = 3.7, ledVf = 1.95, beta = 100, duration, dt } = {}) {
  const circuit = new Circuit();
  instantiate(circuit, netlist, { ledVf, beta });

  const probes = {};
  for (const [name] of circuit.nodeIndex) probes[name] = name;

  // 先粗跑找最快振荡周期，再按周期定步长与时长。
  // 步长必须远小于周期：原板周期 18ms，用 2ms 步长时后向欧拉误差达 11%。
  const probe = transient(circuit, { duration: 6, dt: 0.001, probes });
  const span = estimateSpan(probe);
  const period = span > 0 ? span : 1;
  const step = dt ?? Math.min(Math.max(period / 200, 1e-5), 0.002);
  const total = duration ?? Math.max(6, period * 6);
  const run = transient(circuit, { duration: total, dt: step, probes });

  const settle = Math.floor(run.series[Object.keys(run.series)[0]].length / 2);
  const steady = {};
  for (const [k, a] of Object.entries(run.series)) steady[k] = a.slice(settle);

  const metrics = { oscillators: [], leds: [], transistors: [], capacitors: [] };
  const findings = [];

  // 1) 振荡节点
  for (const [node, samples] of Object.entries(steady)) {
    if (node === 'GND') continue;
    const s = stats(samples);
    if (s.swing < 0.05) continue;
    const level = (s.min + s.max) / 2;
    const rises = crossingTimes(samples, level, run.dt);
    if (rises.length < 2) continue;
    const periods = [];
    for (let i = 1; i < rises.length; i++) periods.push(rises[i] - rises[i - 1]);
    const period = periods.reduce((a, b) => a + b, 0) / periods.length;
    metrics.oscillators.push({ node, period, frequency: 1 / period, min: s.min, max: s.max, swing: s.swing });
  }

  // 2) 电容：挂在电路里却电压不变，说明它所在的网络没在工作（原板 CV 调制失效就是这个特征）
  const nameOf = (idx) => [...circuit.nodeIndex].find(([, i]) => i === idx)?.[0];
  for (const el of circuit.elements) {
    if (el.type !== 'C') continue;
    const nameA = nameOf(el.a);
    const nameB = nameOf(el.b);
    if (!nameA || !nameB) continue;
    const a = steady[nameA];
    const b = steady[nameB];
    if (!a || !b) continue;
    const diff = a.map((v, i) => v - b[i]);
    const s = stats(diff);
    // 两个节点都要对上，否则会把所有接 GND 的电容都算成同一个器件
    const dev = netlist.devices.find(
      (d) => d.pins.some((p) => p.net === nameA) && d.pins.some((p) => p.net === nameB),
    );
    // 只把「RC 网络里的电容」算作可疑：节点上还挂着外部电阻却纹丝不动。
    // 纯去耦电容（两端直接跨电源轨）本来就是静止的，不算缺陷。
    const rails = new Set(['GND', ...Object.keys(netlist.supplies)]);
    const isDecoupling = rails.has(nameA) && rails.has(nameB);
    // 电阻必须接在电容的非电源轨那一端；否则所有接 GND 的电阻都会让判断成立
    const nonRail = rails.has(nameA) ? nameB : nameA;
    const hasExternalResistor = netlist.devices.some(
      (d) => d.kind === 'resistor' && d.pins.some((p) => p.net === nonRail),
    );
    metrics.capacitors.push({
      designator: dev?.designator ?? null,
      nodes: [nameA, nameB],
      value: el.c,
      swing: s.swing,
      static: s.swing < 1e-3,
      isDecoupling,
      hasExternalResistor,
    });
  }

  // 3) LED 电流
  for (const el of circuit.elements) {
    if (el.type !== 'LED') continue;
    const anode = [...circuit.nodeIndex].find(([, i]) => i === el.a)?.[0];
    const cathode = [...circuit.nodeIndex].find(([, i]) => i === el.k)?.[0];
    if (!anode || !cathode) continue;
    const va = steady[anode];
    const vk = steady[cathode];
    const forward = va.map((v, i) => v - vk[i]);
    const conducting = forward.map((v) => (v >= el.vf - 1e-6 ? 1 : 0));
    const ratio = conducting.reduce((a, b) => a + b, 0) / conducting.length;
    const s = stats(forward);
    metrics.leds.push({
      designator: el.name,
      anode,
      cathode,
      vf: el.vf,
      conducts: ratio > 0,
      duty: ratio,
      forwardMin: s.min,
      forwardMax: s.max,
    });
  }

  // 4) 三极管工作区：射极跟随模型下用 V_CE 判定是否进饱和
  for (const el of circuit.elements) {
    if (el.type !== 'NPN') continue;
    const nameOf = (i) => [...circuit.nodeIndex].find(([, idx]) => idx === i)?.[0];
    const nc = nameOf(el.c);
    const ne = nameOf(el.e);
    if (!nc || !ne) continue;
    const vc = steady[nc];
    const ve = steady[ne];
    const vce = vc.map((v, i) => v - ve[i]);
    const s = stats(vce);
    metrics.transistors.push({
      designator: el.name,
      collector: nc,
      emitter: ne,
      vceMin: s.min,
      vceMax: s.max,
      saturated: s.min < 0.2,
    });
  }

  // ---- 结论 ----
  if (!metrics.oscillators.length) {
    findings.push({ level: 'error', code: 'NO_OSCILLATION', message: '电路里没有任何节点周期性摆动，定时电路没有起振' });
  } else {
    const main = metrics.oscillators.sort((a, b) => b.swing - a.swing)[0];
    findings.push({
      level: 'info',
      code: 'OSCILLATION',
      message: `${main.node} 振荡，周期 ${main.period.toFixed(3)} s（${main.frequency.toFixed(3)} Hz），摆幅 ${main.min.toFixed(3)}~${main.max.toFixed(3)} V`,
      evidence: main,
    });
  }

  for (const cap of metrics.capacitors) {
    if (cap.static && cap.hasExternalResistor && !cap.isDecoupling) {
      // 电阻接在非电源轨节点上却没能让电容动起来——这个 RC 网络没有在工作，属于缺陷而非提醒
      findings.push({
        level: 'error',
        code: 'STATIC_CAPACITOR',
        message: `电容 ${cap.designator ?? '(未定位)'} 跨接 ${cap.nodes.join('–')}，但两端压差恒为 ${cap.swing.toExponential(2)} V——它所在的网络没有在工作`,
        evidence: cap,
      });
    }
  }

  for (const led of metrics.leds) {
    if (!led.conducts) {
      findings.push({
        level: 'error',
        code: 'LED_NEVER_ON',
        message: `LED ${led.designator} 全程未导通（正向压差最大 ${led.forwardMax.toFixed(3)} V，低于 Vf ${led.vf} V）`,
        evidence: led,
      });
    } else if (led.duty > 0.995) {
      findings.push({
        level: 'info',
        code: 'LED_ALWAYS_ON',
        message: `LED ${led.designator} 导通占比 ${(led.duty * 100).toFixed(1)}%，没有调制效果`,
        evidence: led,
      });
    }
  }

  for (const t of metrics.transistors) {
    if (t.saturated) {
      findings.push({
        level: 'error',
        code: 'TRANSISTOR_SATURATED',
        message: `三极管 ${t.designator} 的 V_CE 最小 ${t.vceMin.toFixed(3)} V，已进入饱和，恒流控制失效`,
        evidence: t,
      });
    }
  }

  return {
    supply: supplyVoltage,
    duration: total,
    dt: run.dt,
    metrics,
    findings,
  };
}

// 取所有节点里最快的振荡周期，决定步长与时长。
// 只看第一个节点会踩坑：nodeIndex 的首项是 GND，恒定不变。
function estimateSpan(run) {
  let best = Infinity;
  for (const samples of Object.values(run.series)) {
    const s = stats(samples);
    if (s.swing < 0.05) continue;
    const rises = crossingTimes(samples, (s.min + s.max) / 2, run.dt);
    if (rises.length < 2) continue;
    best = Math.min(best, rises[1] - rises[0]);
  }
  return Number.isFinite(best) ? best : 0;
}

export { stats, crossingTimes };
