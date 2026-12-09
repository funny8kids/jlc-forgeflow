#!/usr/bin/env node
import { loadProject } from '../src/format/project.js';
import { extractSchematicGeometry, buildPinNets } from '../src/semantic/geometry.js';
import { extractPcbGeometry } from '../src/semantic/pcb.js';
import { summarizeSheetGeometry, summarizePcbGeometry } from '../src/semantic/summary.js';
import { buildPcbAttributeIndex, enrichFromPcb } from '../src/semantic/enrich.js';
import { diffSchematics } from '../src/semantic/diff.js';
import { runGate } from '../src/gate.js';
import { reviewElectrical } from '../src/electrical/index.js';

const USAGE = `forge <command> [args]

Commands:
  stats <project>              工程统计（原理图页与 PCB 的器件 / 导线 / 网络数字）
  snapshot <project>           硬件语义快照（BOM 器件、位号、料号、引脚网表）
  pcb <project>                PCB 几何统计（层、器件、走线、过孔、网络）
  diff <before> <after>        语义比对：器件增删、电气变更、布局变更、引脚级连接变更
  gate <project>               质量门禁：通过嘉立创 EDA 执行真实 ERC / DRC，有违规时退出码为 1
  elec <project>               电路工作点复核：瞬态仿真后检查振荡、调制网络、LED 电流、三极管工作区
`;

const [cmd, ...args] = process.argv.slice(2);

function fail(message, code = 2) {
  process.stderr.write(message + '\n');
  process.exit(code);
}

if (!cmd) fail(USAGE);

function load(target) {
  if (!target) fail(USAGE);
  try {
    return loadProject(target);
  } catch (err) {
    fail(`无法载入工程：${err.message}`);
  }
}

function sideOf(project) {
  const sheet = project.sheets[0];
  if (!sheet?.doc) fail('工程里没有可解析的原理图设计页');
  const geometry = extractSchematicGeometry(sheet.doc, sheet.documents);
  return { geometry, pinNets: buildPinNets(geometry) };
}

function print(value) {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
}

switch (cmd) {
  case 'stats': {
    const project = load(args[0]);
    print({
      project: project.name,
      file: project.file,
      sheets: project.sheets.map((sheet) => ({
        uuid: sheet.uuid,
        title: sheet.title,
        file: sheet.file,
        ...(sheet.doc
          ? { documentsInFile: sheet.documents.length, ...summarizeSheetGeometry(extractSchematicGeometry(sheet.doc, sheet.documents)) }
          : { error: '未找到设计文档' }),
      })),
      pcbs: project.pcbs.map((pcb) => ({
        uuid: pcb.uuid,
        title: pcb.title,
        file: pcb.file,
        ...(pcb.doc
          ? { documentsInFile: pcb.documents.length, ...summarizePcbGeometry(extractPcbGeometry(pcb.doc, pcb.documents)) }
          : { error: '未找到设计文档' }),
      })),
    });
    break;
  }

  case 'snapshot': {
    const project = load(args[0]);
    const sheet = project.sheets[0];
    if (!sheet?.doc) fail('工程里没有可解析的原理图设计页');

    const geometry = extractSchematicGeometry(sheet.doc, sheet.documents);
    const pinNets = buildPinNets(geometry);
    const components = enrichFromPcb(geometry.components, buildPcbAttributeIndex(project))
      .filter((c) => c.designator)
      .map((c) => ({
        designator: c.designator,
        value: c.value,
        footprint: c.footprint,
        manufacturerPart: c.manufacturerPart,
        supplierPart: c.supplierPart,
        x: c.x,
        y: c.y,
        rotation: c.rotation,
        pins: (pinNets.get(c.id) ?? []).filter((p) => p.net),
      }));

    print({
      project: project.name,
      file: project.file,
      sheet: { uuid: sheet.uuid, title: sheet.title, file: sheet.file },
      ...summarizeSheetGeometry(geometry),
      components,
    });
    break;
  }

  case 'pcb': {
    const project = load(args[0]);
    const pcb = project.pcbs.find((x) => x.doc);
    if (!pcb) fail('工程里没有可解析的 PCB 设计文档');
    print({
      project: project.name,
      pcb: { uuid: pcb.uuid, title: pcb.title, file: pcb.file },
      ...summarizePcbGeometry(extractPcbGeometry(pcb.doc, pcb.documents)),
    });
    break;
  }

  case 'diff': {
    if (!args[0] || !args[1]) fail(USAGE);
    const A = sideOf(load(args[0]));
    const B = sideOf(load(args[1]));
    print({
      before: { file: args[0], bomComponents: A.geometry.components.filter((c) => c.designator).length },
      after: { file: args[1], bomComponents: B.geometry.components.filter((c) => c.designator).length },
      ...diffSchematics(A.geometry, B.geometry, A.pinNets, B.pinNets),
    });
    break;
  }

  case 'elec': {
    const r = reviewElectrical(load(args[0]).file);
    print(r);
    // 有 error 级结论就让它拦住流程，和门禁同一个约定
    process.exit(r.findings.some((f) => f.level === 'error') ? 1 : 0);
    break;
  }

  case 'gate': {
    const target = args[0];
    if (!target) fail(USAGE);
    const result = await runGate(target);
    print(result);
    // 门禁的意义就是阻断：违规时必须让 CI 失败
    process.exit(result.gate.blocked ? 1 : 0);
    break;
  }

  default:
    fail(USAGE);
}
