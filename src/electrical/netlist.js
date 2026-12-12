// 从工程构建可计算的电路图。
// 引脚编号与网络来自 PCB（焊盘有编号，网络由走线 / 过孔端点反推）；
// 器件值、封装、料号来自原理图（PCB 侧只存 DeviceName，不存 Value）。两者按位号合并。
import { extractPcbGeometry } from '../semantic/pcb.js';
import { extractSchematicGeometry } from '../semantic/geometry.js';
import { collectPads } from '../semantic/pads.js';

const MIL = 0.0254;

// 器件值解析：47kΩ / 22uF / 100nF / 1MΩ / 4.7kΩ / 100Ω
const UNIT = { '': 1, k: 1e3, K: 1e3, M: 1e6, m: 1e-3, u: 1e-6, U: 1e-6, n: 1e-9, N: 1e-9, p: 1e-12, P: 1e-12 };

// assume：值后面没写单位时按这个类型解释（预演时用户会直接写 10k / 22u）
export function parseValue(text, assume = null) {
  if (text === null || text === undefined) return null;
  const s = String(text).trim();
  const m = s.match(/^([0-9]*\.?[0-9]+)\s*([kKmMuUnNpP]?)\s*(Ω|ohm|R|F)?$/i);
  if (!m) return null;
  const mantissa = Number(m[1]);
  const unit = UNIT[m[2]] ?? 1;
  const kind = (m[3] ?? '').toUpperCase();
  if (kind === 'F') return { kind: 'capacitance', value: mantissa * unit };
  if (kind === 'Ω' || kind === 'OHM' || kind === 'R') return { kind: 'resistance', value: mantissa * unit };
  if (!kind && assume) return { kind: assume, value: mantissa * unit };
  return null;
}

// 器件分类：靠封装名与料号特征，不写死具体位号
export function classifyDevice(comp) {
  const fp = String(comp.footprint ?? '');
  const name = String(comp.manufacturerPart ?? comp.value ?? '');
  const v = parseValue(comp.value);

  if (/^R\d{4}/i.test(fp) || (v && v.kind === 'resistance')) return 'resistor';
  if (/^C\d{4}/i.test(fp) || (v && v.kind === 'capacitance')) return 'capacitor';
  if (/LED/i.test(fp)) return 'led';
  if (/555/i.test(name)) return 'ne555';
  if (/SOT-23|TO-92|TO-252/i.test(fp) && /S8050|2N3904|SS8050|NPN|8050|3904/i.test(name)) return 'npn';
  if (/SOT-23|TO-92/i.test(fp) && /S8550|2N3906|PNP|8550|3906/i.test(name)) return 'pnp';
  return 'terminal';
}

function derivePadNets(geometry, pads) {
  const endpoints = [];
  for (const t of geometry.tracks) {
    if (!t.net) continue;
    endpoints.push({ x: t.x1, y: t.y1, net: t.net }, { x: t.x2, y: t.y2, net: t.net });
  }
  for (const v of geometry.vias) if (v.net) endpoints.push({ x: v.x, y: v.y, net: v.net });

  const byPad = new Map();
  for (const p of pads) {
    const r = Math.max(p.w, p.h) / 2;
    const near = endpoints.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) <= r + 2);
    const nets = [...new Set(near.map((e) => e.net))];
    // 多个网络落在同一焊盘范围内说明反推有歧义，宁可留空
    byPad.set(`${p.designator}.${p.num}`, nets.length === 1 ? nets[0] : null);
  }
  return byPad;
}

// 电源网络：与电池 / USB 相连且不是信号网络的，通常是供电轨
function pickSupplies(geometry, devices) {
  const rail = new Set(['VBAT', 'VBUS', 'VCC', 'VDD']);
  const supplies = {};
  for (const net of geometry.nets) {
    if (rail.has(String(net).toUpperCase())) supplies[net] = 3.7;
  }
  return supplies;
}

export function buildCircuit(project, { supplyVoltage = 3.7 } = {}) {
  const pcb = project.pcbs.find((x) => x.doc);
  if (!pcb) throw new Error('工程里没有可解析的 PCB 设计文档');
  const sheet = project.sheets.find((x) => x.doc);
  if (!sheet) throw new Error('工程里没有可解析的原理图设计页');

  const geometry = extractPcbGeometry(pcb.doc, pcb.documents);
  const pads = collectPads(geometry, pcb.documents);
  const padNets = derivePadNets(geometry, pads);

  const sch = extractSchematicGeometry(sheet.doc, sheet.documents);
  const schByDes = new Map(sch.components.filter((c) => c.designator).map((c) => [c.designator, c]));

  const devices = [];
  for (const comp of geometry.components) {
    if (!comp.designator) continue;
    const s = schByDes.get(comp.designator);
    const pins = pads
      .filter((p) => p.designator === comp.designator)
      .sort((a, b) => Number(a.num) - Number(b.num))
      .map((p) => ({ num: String(p.num), net: padNets.get(`${comp.designator}.${p.num}`) ?? null }));

    const valueText = s?.value ?? null;
    const parsed = parseValue(valueText);
    // 分类用 PCB 侧封装名（LED0603-RD / SOT-23-3 / DIP-8 这类真实封装），
    // 原理图侧的 Supplier Footprint 只写了 0603 / 0805，区分不出器件类型
    const merged = {
      designator: comp.designator,
      kind: classifyDevice({
        footprint: comp.footprint,
        manufacturerPart: s?.manufacturerPart ?? comp.manufacturerPart,
        value: valueText,
      }),
      value: parsed?.value ?? null,
      valueText,
      footprint: comp.footprint ?? s?.footprint ?? null,
      manufacturerPart: s?.manufacturerPart ?? comp.manufacturerPart ?? null,
      x: comp.x,
      y: comp.y,
      pins,
    };
    devices.push(merged);
  }

  const supplies = pickSupplies(geometry, devices);
  for (const k of Object.keys(supplies)) supplies[k] = supplyVoltage;

  const nodes = new Set(['GND']);
  for (const d of devices) for (const p of d.pins) if (p.net) nodes.add(p.net);

  return {
    nodes: [...nodes],
    devices,
    supplies,
    geometry,
    pads,
    padNets,
  };
}

export { MIL };
