#!/usr/bin/env node
import { loadProject } from '../src/format/project.js';
import { extractSchematicGeometry, buildPinNets } from '../src/semantic/geometry.js';
import { extractPcbGeometry } from '../src/semantic/pcb.js';
import { summarizeSheetGeometry, summarizePcbGeometry } from '../src/semantic/summary.js';
import { buildPcbAttributeIndex, enrichFromPcb } from '../src/semantic/enrich.js';
import { diffSchematics } from '../src/semantic/diff.js';
import { runGate } from '../src/gate.js';
import { reviewElectrical } from '../src/electrical/index.js';
import { runCheck, renderReport } from '../src/iterate/check.js';
import { listIterations } from '../src/iterate/store.js';
import { rehearse } from '../src/iterate/rehearse.js';

const USAGE = `forge <command> [args]

Commands:
  stats <project>              工程统计（原理图页与 PCB 的器件 / 导线 / 网络数字）
  snapshot <project>           硬件语义快照（BOM 器件、位号、料号、引脚网表）
  pcb <project>                PCB 几何统计（层、器件、走线、过孔、网络）
  diff <before> <after>        语义比对：器件增删、电气变更、布局变更、引脚级连接变更
  gate <project>               质量门禁：通过嘉立创 EDA 执行真实 ERC / DRC，有违规时退出码为 1
  elec <project>               电路工作点复核：瞬态仿真后检查振荡、调制网络、LED 电流、三极管工作区
  check <project>              一次迭代检查：快照 → 与上一版比对 → 按影响面重跑 → 落盘 → 出报告
      --base <project>         指定比对基准文件，不指定则与上一条迭代记录比
      --note <text>            给这次迭代写一句备注
      --no-eda                 不调用编辑器（只做语义比对与电气复核）
      --json                   输出 JSON 记录而不是 Markdown 报告
  history <project>            迭代版本链：列出每次记录的时间、备注与结论
  rehearse <project>           改动前预演：不动工程文件，先算改动会不会让电路失效
      --set <位号>=<值>        改阻容值，可重复
      --remove <位号>          拿掉一个器件，可重复
`;

const [cmd, ...rest] = process.argv.slice(2);

function parseArgs(list) {
  const positional = [];
  const flags = { set: [], remove: [] };
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a === '--no-eda') flags.noEda = true;
    else if (a === '--json') flags.json = true;
    else if (a === '--base') flags.base = list[++i];
    else if (a === '--note') flags.note = list[++i];
    else if (a === '--set') flags.set.push(list[++i]);
    else if (a === '--remove') flags.remove.push(list[++i]);
    else positional.push(a);
  }
  return { positional, flags };
}

const { positional: args, flags } = parseArgs(rest);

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

  case 'check': {
    if (!args[0]) fail(USAGE);
    const record = await runCheck(args[0], { base: flags.base ?? null, note: flags.note ?? null, useEda: !flags.noEda });
    if (flags.json) {
      const { snapshot, ...rest2 } = record;
      print({ ...rest2, bomComponents: snapshot.summary.sheet?.bomComponents ?? null });
    } else {
      process.stdout.write(renderReport(record));
    }
    process.exit(record.verdict.status === 'pass' ? 0 : record.verdict.status === 'blocked' ? 1 : 2);
    break;
  }

  case 'history': {
    if (!args[0]) fail(USAGE);
    const list = listIterations(args[0]);
    if (!list.length) {
      process.stdout.write('还没有迭代记录，先跑一次 forge check <工程>\n');
      break;
    }
    for (const it of list) {
      const mark = it.verdict?.status === 'pass' ? '通过' : it.verdict?.status === 'blocked' ? '阻断' : '异常';
      process.stdout.write(
        `#${it.index}  ${it.at}  ${mark}  BOM ${it.bomComponents ?? '—'} 颗  ${it.note ?? ''}\n`,
      );
    }
    break;
  }

  case 'rehearse': {
    if (!args[0]) fail(USAGE);
    const set = {};
    for (const item of flags.set) {
      const i = item.indexOf('=');
      if (i < 0) fail(`--set 需要写成 位号=值，收到：${item}`);
      set[item.slice(0, i).trim()] = item.slice(i + 1).trim();
    }
    const r = rehearse(args[0], { set, remove: flags.remove });

    if (flags.json) {
      print(r);
    } else if (!r.ok) {
      for (const e of r.errors) process.stderr.write(`✗ ${e}\n`);
    } else {
      process.stdout.write(`预演：${r.project}\n`);
      for (const a of r.applied) {
        process.stdout.write(a.removed ? `  拿掉 ${a.designator}（原值 ${a.value ?? '—'}）\n` : `  ${a.designator}：${a.from ?? '—'} → ${a.to}\n`);
      }
      const o = r.oscillator;
      if (o.before && o.after) {
        process.stdout.write(`主振荡：${o.before.frequency.toFixed(3)} Hz → ${o.after.frequency.toFixed(3)} Hz（×${o.frequencyRatio.toFixed(2)}）\n`);
      } else if (o.before && !o.after) {
        process.stdout.write(`主振荡：${o.before.frequency.toFixed(3)} Hz → 不再振荡\n`);
      } else if (!o.before && o.after) {
        process.stdout.write(`主振荡：原先不振荡 → ${o.after.frequency.toFixed(3)} Hz\n`);
      }
      for (const led of r.leds) {
        if (led.dutyBefore === null || led.dutyAfter === null) continue;
        process.stdout.write(`LED ${led.designator} 导通占比：${(led.dutyBefore * 100).toFixed(1)}% → ${(led.dutyAfter * 100).toFixed(1)}%\n`);
      }
      for (const t of r.transistors) {
        if (t.vceMinBefore === null || t.vceMinAfter === null) continue;
        process.stdout.write(`三极管 ${t.designator} V_CE 最小：${t.vceMinBefore.toFixed(3)} V → ${t.vceMinAfter.toFixed(3)} V\n`);
      }
      for (const f of r.newFindings) process.stdout.write(`新增结论 [${f.level}] ${f.message}\n`);
      for (const f of r.resolvedFindings) process.stdout.write(`消失结论 [${f.level}] ${f.message}\n`);
      process.stdout.write(`结论：${r.verdict}${r.blocked ? '（会引入新的缺陷，别动板）' : ''}\n`);
    }
    process.exit(!r.ok ? 2 : r.blocked ? 1 : 0);
    break;
  }

  default:
    fail(USAGE);
}
