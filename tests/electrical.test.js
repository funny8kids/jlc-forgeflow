import { test } from 'node:test';
import assert from 'node:assert/strict';

import { analyzeCircuit } from '../src/electrical/analyze.js';
import { rehearseNetlist } from '../src/iterate/rehearse.js';

function dev(designator, kind, value, valueText, pins) {
  return { designator, kind, value, valueText, footprint: null, manufacturerPart: null, pins };
}

// 555 呼吸灯板 v2 的拓扑缩影：无稳态 → 达林顿射极负反馈恒流 → LED。
// 用它替代真实工程做回归：基线应当与真实板一样只有一条振荡结论。
function breathingLedNetlist() {
  return {
    nodes: ['GND', 'VBAT', 'DISCH', 'TIMING', 'CV', 'OUT', 'BASE', 'DARL', 'LED_N', 'EMIT'],
    supplies: { VBAT: 3.7 },
    devices: [
      dev('U1', 'ne555', null, 'NE555P', [
        { num: '1', net: 'GND' },
        { num: '2', net: 'TIMING' },
        { num: '3', net: 'OUT' },
        { num: '4', net: 'VBAT' },
        { num: '5', net: 'CV' },
        { num: '6', net: 'TIMING' },
        { num: '7', net: 'DISCH' },
        { num: '8', net: 'VBAT' },
      ]),
      dev('R1', 'resistor', 47e3, '47kΩ', [
        { num: '1', net: 'VBAT' },
        { num: '2', net: 'DISCH' },
      ]),
      dev('R2', 'resistor', 56e3, '56kΩ', [
        { num: '1', net: 'DISCH' },
        { num: '2', net: 'TIMING' },
      ]),
      dev('C1', 'capacitor', 22e-6, '22uF', [
        { num: '1', net: 'TIMING' },
        { num: '2', net: 'GND' },
      ]),
      dev('C2', 'capacitor', 10e-9, '10nF', [
        { num: '1', net: 'CV' },
        { num: '2', net: 'GND' },
      ]),
      dev('R3', 'resistor', 10e3, '10kΩ', [
        { num: '1', net: 'TIMING' },
        { num: '2', net: 'BASE' },
      ]),
      dev('Q1', 'npn', null, 'S8050', [
        { num: '1', net: 'BASE' },
        { num: '2', net: 'DARL' },
        { num: '3', net: 'VBAT' },
      ]),
      dev('Q2', 'npn', null, 'S8050', [
        { num: '1', net: 'DARL' },
        { num: '2', net: 'EMIT' },
        { num: '3', net: 'LED_N' },
      ]),
      dev('R4', 'resistor', 100, '100Ω', [
        { num: '1', net: 'EMIT' },
        { num: '2', net: 'GND' },
      ]),
      dev('D1', 'led', null, 'LED', [
        { num: '1', net: 'VBAT' },
        { num: '2', net: 'LED_N' },
      ]),
    ],
  };
}

test('电气复核：呼吸灯拓扑缩影基线只有一条振荡结论', () => {
  const r = rehearseNetlist(breathingLedNetlist(), {});
  assert.equal(r.ok, true);
  assert.deepEqual(r.after.findings.map((f) => f.code), ['OSCILLATION']);
  // 真实 v2 板实测 0.403 Hz，理论 0.4126 Hz
  assert.ok(Math.abs(r.oscillator.after.frequency - 0.403) < 0.02);
  assert.equal(r.blocked, false);
});

test('电气复核：拿掉定时电容会留下悬空节点并判为缺陷', () => {
  const r = rehearseNetlist(breathingLedNetlist(), { remove: ['C1'] });
  const codes = r.newFindings.map((f) => f.code);
  assert.ok(codes.includes('FLOATING_NODE'));
  assert.ok(codes.includes('NO_OSCILLATION'));
  assert.equal(r.verdict, 'regression');
  // 悬空节点的读数必须作废，不能把发散的电压当成正常值报出去
  assert.ok(r.after.metrics.transistors.every((t) => t.invalid || t.vceMin < 50));
  assert.ok(r.after.metrics.leds.every((l) => l.invalid || l.forwardMax < 50));
});

test('电气复核：没有定时器件的数字板不判「没起振」为缺陷', () => {
  const netlist = {
    nodes: ['GND', '3V3', 'RESET_N'],
    supplies: { '3V3': 3.3 },
    devices: [
      dev('U1', 'terminal', null, 'RP2350', [
        { num: '1', net: '3V3' },
        { num: '2', net: 'GND' },
        { num: '3', net: 'RESET_N' },
      ]),
      dev('R1', 'resistor', 10e3, '10kΩ', [
        { num: '1', net: '3V3' },
        { num: '2', net: 'RESET_N' },
      ]),
      dev('C1', 'capacitor', 100e-9, '100nF', [
        { num: '1', net: '3V3' },
        { num: '2', net: 'GND' },
      ]),
    ],
  };
  const r = analyzeCircuit(netlist, { supplyVoltage: 3.3 });
  const oscillation = r.findings.find((f) => f.code.startsWith('NO_OSCILLATION'));
  assert.equal(oscillation.level, 'info');
  assert.equal(oscillation.code, 'NO_OSCILLATION_UNMODELED');
  assert.deepEqual(r.coverage.unmodeled, ['U1']);
  assert.deepEqual(r.coverage.modeled, ['capacitor', 'resistor']);
  assert.equal(r.findings.some((f) => f.level === 'error'), false);
});

test('电气复核：规模超限直接拒绝而不是跑几个小时', () => {
  const netlist = { nodes: [], supplies: { VBAT: 3.7 }, devices: [] };
  let prev = 'VBAT';
  for (let i = 0; i < 200; i++) {
    const net = `N${i}`;
    netlist.nodes.push(net);
    netlist.devices.push(
      dev(`R${i}`, 'resistor', 1e3, '1kΩ', [
        { num: '1', net: prev },
        { num: '2', net },
      ]),
    );
    prev = net;
  }

  const r = analyzeCircuit(netlist);
  assert.equal(r.skipped, true);
  assert.deepEqual(r.findings.map((f) => f.code), ['CIRCUIT_TOO_LARGE']);
  assert.equal(r.findings[0].level, 'info');
  assert.equal(r.metrics.oscillators.length, 0);
});
