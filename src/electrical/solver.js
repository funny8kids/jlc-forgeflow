// 瞬态电路求解：改进节点法（MNA）+ 后向欧拉 + 分段线性器件模型。
// 覆盖 R / C / 电压源 / 开关 / NPN / PNP / LED / NE555 行为级模型。
// 嘉立创 CLI 不提供 SPICE，这层是 ForgeFlow 做电路工作点复核的基础。

// 标准引脚定义。器件引脚顺序必须来自封装约定，这里列出所用到的标准定义。
export const PINOUT = {
  ne555: { 1: 'GND', 2: 'TRIG', 3: 'OUT', 4: 'RESET', 5: 'CV', 6: 'THRES', 7: 'DISCH', 8: 'VCC' },
  npn: { 1: 'B', 2: 'E', 3: 'C' },   // SOT-23 / TO-92 的 S8050、2N3904 通用定义
  pnp: { 1: 'B', 2: 'E', 3: 'C' },
  led: { 1: 'A', 2: 'K' },
  resistor: { 1: 'P', 2: 'N' },
  capacitor: { 1: 'P', 2: 'N' },
};

const V_BE = 0.65;
const GMIN = 1e-12;      // 节点对地最小电导，避免关断态器件把节点悬空
const OFF_R = 1e9;       // 关断态等效电阻
const SAT_R = 20;        // 三极管饱和时 C-E 等效电阻
const V_CE_SAT = 0.2;    // 低于此值判为饱和
const MAX_STATE_ITER = 16;

export class Circuit {
  constructor() {
    this.nodeIndex = new Map([['GND', 0]]);
    this.elements = [];
    this.vprev = [];
  }

  node(name) {
    if (!name) return -1;
    if (!this.nodeIndex.has(name)) this.nodeIndex.set(name, this.nodeIndex.size);
    return this.nodeIndex.get(name);
  }

  get nodeCount() {
    return this.nodeIndex.size;
  }

  addResistor(a, b, ohms) {
    this.elements.push({ type: 'R', a: this.node(a), b: this.node(b), g: 1 / ohms });
  }

  addCapacitor(a, b, farads, v0 = 0) {
    this.elements.push({ type: 'C', a: this.node(a), b: this.node(b), c: farads, v0 });
  }

  addVoltageSource(a, b, volts, name) {
    this.elements.push({ type: 'V', a: this.node(a), b: this.node(b), v: volts, name });
  }

  addSwitch(a, b, onResistance, offResistance, name) {
    const el = { type: 'SW', a: this.node(a), b: this.node(b), on: false, ron: onResistance, roff: offResistance, name };
    this.elements.push(el);
    return el;
  }

  // NPN 三端模型：未知量 j = 射极电流。
  // 导通时 V_E = V_B - V_BE，基极抽取 j/(β+1)、集电极抽取 j·β/(β+1)；截止时退化为基-射高阻。
  addNpn(base, collector, emitter, { vbe = V_BE, beta = 100, on = false } = {}, name) {
    const el = { type: 'NPN', b: this.node(base), c: this.node(collector), e: this.node(emitter), vbe, beta, on, sat: false, name };
    this.elements.push(el);
    return el;
  }

  addLed(anode, cathode, vf, name) {
    const el = { type: 'LED', a: this.node(anode), k: this.node(cathode), vf, on: false, name };
    this.elements.push(el);
    return el;
  }

  // NE555：内部分压 + 双比较器 + 触发器 + 放电开关
  addNe555({ vcc, gnd, trig, thres, disch, cv, out }, name) {
    const nVcc = this.node(vcc);
    const nGnd = this.node(gnd);
    const nCv = this.node(cv);
    const nThres = this.node(thres);
    const nTrig = this.node(trig);
    const nDisch = this.node(disch);
    const nRef = this.node(`${name}.VREF`);

    // 内部 5k-5k-5k 分压，CV 是 2/3 点，VREF 是 1/3 点
    this.elements.push({ type: 'R', a: nVcc, b: nCv, g: 1 / 5000 });
    this.elements.push({ type: 'R', a: nCv, b: nRef, g: 1 / 5000 });
    this.elements.push({ type: 'R', a: nRef, b: nGnd, g: 1 / 5000 });

    const discharge = this.addSwitch(disch, gnd, 20, OFF_R, `${name}.DISCH`);
    // OUT 必须真的驱动：输出高时接 VCC，低时接 GND，否则下游三极管基极悬空
    const outHigh = out ? this.addSwitch(out, vcc, 20, OFF_R, `${name}.OUT_H`) : null;
    const outLow = out ? this.addSwitch(out, gnd, 20, OFF_R, `${name}.OUT_L`) : null;
    const state = { outputHigh: true };
    const el = { type: 'NE555', name, nVcc, nGnd, nCv, nRef, nThres, nTrig, nDisch, nOut: out ? this.node(out) : -1, discharge, outHigh, outLow, state };
    this.elements.push(el);
    return el;
  }

  // 求解一个时间步。分段线性器件的状态在步内迭代到自洽，
  // 否则状态切换的那一步会用关断电阻乘以工作电流，算出荒谬电压。
  step(h) {
    const n = this.nodeCount;
    let v = null;
    for (let iter = 0; iter < MAX_STATE_ITER; iter++) {
      const { A, b, dim, branchIndex } = this.assemble(h, n);
      v = solveLinear(A, b, dim);
      if (!this.updateStates(v, n, branchIndex)) break;
    }
    this.vprev = v.slice(0, n);
    return v;
  }

  assemble(h, n) {
    const branch = this.elements.filter((e) => e.type === 'V' || e.type === 'NPN' || (e.type === 'LED' && e.on));
    const branchIndex = new Map(branch.map((e, i) => [e, i]));
    const dim = n + branch.length;
    const A = Array.from({ length: dim }, () => new Float64Array(dim));
    const b = new Float64Array(dim);

    const conduct = (a, bb, g) => {
      if (a > 0) A[a][a] += g;
      if (bb > 0) A[bb][bb] += g;
      if (a > 0 && bb > 0) { A[a][bb] -= g; A[bb][a] -= g; }
    };

    for (let i = 1; i < n; i++) A[i][i] += GMIN;

    for (const el of this.elements) {
      const j = n + (branchIndex.get(el) ?? -1);
      switch (el.type) {
        case 'R':
          conduct(el.a, el.b, el.g);
          break;

        case 'C': {
          // 后向欧拉伴随模型：i = C/h·(v - v_prev)
          const g = el.c / h;
          const vprev = this.vprev.length ? this.vprev[el.a] - this.vprev[el.b] : el.v0;
          conduct(el.a, el.b, g);
          if (el.a > 0) b[el.a] += g * vprev;
          if (el.b > 0) b[el.b] -= g * vprev;
          break;
        }

        case 'SW':
          conduct(el.a, el.b, 1 / (el.on ? el.ron : el.roff));
          break;

        case 'V':
          if (el.a > 0) { A[el.a][j] += 1; A[j][el.a] += 1; }
          if (el.b > 0) { A[el.b][j] -= 1; A[j][el.b] -= 1; }
          b[j] = el.v;
          break;

        case 'NPN':
          if (el.on) {
            // B-E 二极管支路 j = 基极电流
            if (el.b > 0) A[el.b][j] += 1;
            if (el.e > 0) A[el.e][j] -= 1;
            if (el.sat) {
              // 饱和时集电极电流由外部负载决定，不是 β·I_B。
              // 继续盖 CCCS 会强推几百毫安、节点电压发散。
              conduct(el.c, el.e, 1 / SAT_R);
            } else {
              // 放大区：集电极电流 = β·I_B，CCCS 直接盖在控制支路那一列上
              if (el.c > 0) A[el.c][j] += el.beta;
              if (el.e > 0) A[el.e][j] -= el.beta;
            }
            // 约束：V_B - V_E = V_BE。地节点是参考点，不能写进矩阵
            if (el.b > 0) A[j][el.b] += 1;
            if (el.e > 0) A[j][el.e] -= 1;
            b[j] = el.vbe;
          } else {
            conduct(el.b, el.e, 1 / OFF_R);
          }
          break;

        case 'LED':
          if (el.on) {
            if (el.a > 0) { A[el.a][j] += 1; A[j][el.a] += 1; }
            if (el.k > 0) { A[el.k][j] -= 1; A[j][el.k] -= 1; }
            b[j] = el.vf;
          } else {
            conduct(el.a, el.k, 1 / OFF_R);
          }
          break;

        default:
          break;
      }
    }

    return { A, b, dim, branchIndex };
  }

  // 返回是否有状态发生变化（有则需要在本时间步内重解）
  updateStates(v, n, branchIndex) {
    let changed = false;
    for (const el of this.elements) {
      const j = n + (branchIndex.get(el) ?? -1);
      if (el.type === 'NE555') {
        const was = el.state.outputHigh;
        if (v[el.nThres] > v[el.nCv]) el.state.outputHigh = false;
        else if (v[el.nTrig] < v[el.nRef]) el.state.outputHigh = true;
        const now = !el.state.outputHigh;
        if (el.discharge.on !== now) { el.discharge.on = now; changed = true; }
        if (el.outHigh && el.outHigh.on !== el.state.outputHigh) { el.outHigh.on = el.state.outputHigh; changed = true; }
        if (el.outLow && el.outLow.on !== now) { el.outLow.on = now; changed = true; }
        if (was !== el.state.outputHigh) changed = true;
      } else if (el.type === 'LED') {
        // 导通时约束方程把 V_a-V_k 钉在 V_f，电压判据会自锁；
        // 关断只认反向电流，正向偏置但零电流时保持导通
        const now = el.on ? v[j] > -1e-9 : v[el.a] - v[el.k] > el.vf;
        if (now !== el.on) { el.on = now; changed = true; }
      } else if (el.type === 'NPN') {
        const now = el.on ? v[j] > -1e-9 : v[el.b] - v[el.e] > el.vbe;
        if (now !== el.on) { el.on = now; changed = true; }
        const sat = now && v[el.c] - v[el.e] < V_CE_SAT;
        if (sat !== el.sat) { el.sat = sat; changed = true; }
      }
    }
    return changed;
  }
}

function solveLinear(A, b, n) {
  const M = A.map((row, i) => {
    const r = new Float64Array(n + 1);
    r.set(row.subarray(0, n));
    r[n] = b[i];
    return r;
  });

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-18) continue;
    if (pivot !== col) { const t = M[col]; M[col] = M[pivot]; M[pivot] = t; }
    const d = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / d;
      if (f === 0) continue;
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }

  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let c = r + 1; c < n; c++) s -= M[r][c] * x[c];
    x[r] = Math.abs(M[r][r]) < 1e-18 ? 0 : s / M[r][r];
  }
  return x;
}

// 把网表器件实例化成求解器元件
export function instantiate(circuit, netlist, { ledVf = 1.95, beta = 100 } = {}) {
  for (const [net, volts] of Object.entries(netlist.supplies)) {
    circuit.addVoltageSource(net, 'GND', volts, `supply:${net}`);
  }

  // LED 极性不能按「脚 1 = 阳极」硬编码：不同封装的焊盘编号顺序可能相反。
  // 用电路结构判定：接在驱动管集电极那端是阴极，另一端是阳极。
  const collectorNets = new Set();
  for (const dev of netlist.devices) {
    if (dev.kind !== 'npn' && dev.kind !== 'pnp') continue;
    const c = dev.pins.find((p) => p.num === '3')?.net;
    if (c) collectorNets.add(c);
  }

  for (const dev of netlist.devices) {
    const pin = (num) => dev.pins.find((p) => p.num === String(num))?.net ?? null;
    switch (dev.kind) {
      case 'resistor':
        if (dev.value && pin(1) && pin(2)) circuit.addResistor(pin(1), pin(2), dev.value);
        break;
      case 'capacitor':
        if (dev.value && pin(1) && pin(2)) circuit.addCapacitor(pin(1), pin(2), dev.value);
        break;
      case 'led': {
        const p1 = pin(1);
        const p2 = pin(2);
        if (!p1 || !p2) break;
        const cathodeOnPin1 = collectorNets.has(p1) && !collectorNets.has(p2);
        const cathodeOnPin2 = collectorNets.has(p2) && !collectorNets.has(p1);
        const anode = cathodeOnPin1 ? p2 : p1;
        const cathode = cathodeOnPin1 ? p1 : cathodeOnPin2 ? p2 : p2;
        circuit.addLed(anode, cathode, ledVf, dev.designator);
        break;
      }
      case 'npn':
        // 两颗 NPN 串成达林顿时，基极电流自然按 (β+1)² 衰减，无需特殊处理
        if (pin(1) && pin(2) && pin(3)) circuit.addNpn(pin(1), pin(3), pin(2), { beta }, dev.designator);
        break;
      case 'pnp':
        if (pin(1) && pin(2) && pin(3)) circuit.addNpn(pin(2), pin(3), pin(1), { vbe: -V_BE, beta }, dev.designator);
        break;
      default:
        break;
    }
  }

  for (const dev of netlist.devices) {
    if (dev.kind !== 'ne555') continue;
    const role = {};
    for (const p of dev.pins) {
      const fn = PINOUT.ne555[p.num];
      if (fn && p.net) role[fn.toLowerCase()] = p.net;
    }
    if (role.vcc && role.gnd && role.trig && role.thres && role.disch && role.cv) {
      circuit.addNe555(
        { vcc: role.vcc, gnd: role.gnd, trig: role.trig, thres: role.thres, disch: role.disch, cv: role.cv, out: role.out },
        dev.designator,
      );
    }
  }
}

export function transient(circuit, { duration, dt, probes }) {
  const index = new Map();
  for (const [key, node] of Object.entries(probes)) index.set(key, circuit.node(node));

  const series = {};
  for (const key of Object.keys(probes)) series[key] = [];

  const steps = Math.round(duration / dt);
  for (let i = 0; i <= steps; i++) {
    const v = circuit.step(dt);
    for (const [key, idx] of index) series[key].push(v[idx] ?? 0);
  }
  return { series, steps, dt };
}

export { V_BE };
