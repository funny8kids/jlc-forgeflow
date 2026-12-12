// 电路工作点复核：从工程构建电路图 → 瞬态仿真 → 提取指标并给出结论。
// 补的是 ERC / DRC 查不出的那一类：网表连通、规则全过，但电路不工作。
import { loadProject } from '../format/project.js';
import { buildCircuit } from './netlist.js';
import { analyzeCircuit } from './analyze.js';

export function reviewProject(project, options = {}) {
  const netlist = buildCircuit(project, options);
  const result = analyzeCircuit(netlist, options);

  return {
    project: project.name,
    file: project.file,
    devices: netlist.devices
      .filter((d) => d.kind !== 'terminal')
      .map((d) => ({ designator: d.designator, kind: d.kind, value: d.valueText, footprint: d.footprint })),
    ...result,
  };
}

export function reviewElectrical(projectFile, options = {}) {
  return reviewProject(loadProject(projectFile), options);
}

export { buildCircuit, analyzeCircuit };
