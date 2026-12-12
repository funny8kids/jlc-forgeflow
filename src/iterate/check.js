// 一条命令跑完检查：快照 → 与上一版比对 → 按影响面决定重跑项 → 落盘成一条迭代记录 → 出报告。
import { loadProject } from '../format/project.js';
import { diffSchematics, diffPcb } from '../semantic/diff.js';
import { runGate } from '../gate.js';
import { reviewProject } from '../electrical/index.js';
import { buildSnapshot, pinNetsOf } from './snapshot.js';
import { planChecks } from './impact.js';
import { appendIteration, lastIteration } from './store.js';

function judge(checks) {
  const reasons = [];

  if (checks.gate?.error) {
    return { status: 'error', reasons: [`门禁没跑成：${checks.gate.error}`] };
  }
  if (checks.gate && !checks.gate.skipped) {
    const erc = checks.gate.erc ?? {};
    const drc = checks.gate.drc ?? {};
    if (erc.passed !== true) reasons.push(`ERC 未通过（${erc.violations ?? '未知'} 项）`);
    if (drc.passed !== true) reasons.push(`DRC 未通过（${drc.violations ?? '未知'} 项）`);
  }
  if (checks.elec?.error) {
    return { status: 'error', reasons: [`电气复核没跑成：${checks.elec.error}`] };
  }
  if (checks.elec && !checks.elec.skipped) {
    for (const f of checks.elec.findings ?? []) {
      if (f.level === 'error') reasons.push(f.message);
    }
  }

  return { status: reasons.length ? 'blocked' : 'pass', reasons };
}

export async function runCheck(projectFile, { base = null, note = null, useEda = true } = {}) {
  const project = loadProject(projectFile);
  const snapshot = buildSnapshot(project);

  const prevRecord = base ? null : lastIteration(projectFile);
  const prev = base ? buildSnapshot(loadProject(base)) : (prevRecord?.snapshot ?? null);

  const diff = prev
    ? {
        schematic:
          snapshot.schematic && prev.schematic
            ? diffSchematics(prev.schematic, snapshot.schematic, pinNetsOf(prev), pinNetsOf(snapshot))
            : null,
        pcb: snapshot.board && prev.board ? diffPcb(prev.board, snapshot.board) : null,
      }
    : null;

  const plan = planChecks(diff);
  const checks = {};

  if (plan.erc.run || plan.drc.run) {
    if (!useEda) {
      checks.gate = { skipped: true, reason: '已指定不调用编辑器' };
    } else {
      try {
        checks.gate = await runGate(projectFile);
      } catch (err) {
        checks.gate = { error: String(err.message ?? err) };
      }
    }
  } else {
    checks.gate = { skipped: true, reason: 'ERC 与 DRC 都不需要重跑' };
  }

  if (plan.elec.run) {
    try {
      checks.elec = reviewProject(project);
    } catch (err) {
      checks.elec = { error: String(err.message ?? err) };
    }
  } else {
    checks.elec = { skipped: true, reason: plan.elec.reason };
  }

  const verdict = judge(checks);

  return appendIteration(projectFile, {
    at: new Date().toISOString(),
    note,
    base: base ? { kind: 'file', file: base } : prevRecord ? { kind: 'iteration', index: prevRecord.index } : null,
    snapshot,
    diff,
    plan,
    checks,
    verdict,
  });
}

function row(label, value) {
  return `| ${label} | ${value} |`;
}

export function renderReport(record) {
  const { snapshot, diff, plan, checks, verdict } = record;
  const lines = [];

  lines.push(`# ForgeFlow 迭代检查 · ${snapshot.project} · 第 ${record.index} 次`);
  lines.push('');
  lines.push(`- 时间：${record.at}`);
  lines.push(`- 文件：${snapshot.file}`);
  if (record.note) lines.push(`- 备注：${record.note}`);
  lines.push(
    `- 对比基准：${
      record.base?.kind === 'file' ? record.base.file : record.base ? `第 ${record.base.index} 次迭代` : '无（首次记录）'
    }`,
  );
  lines.push('');

  if (diff) {
    const s = diff.schematic?.summary;
    const p = diff.pcb?.summary;
    lines.push('## 变更');
    lines.push('');
    lines.push('| 类别 | 数量 |');
    lines.push('| --- | --- |');
    if (s) {
      lines.push(row('原理图 器件新增 / 删除', `${s.added} / ${s.removed}`));
      lines.push(row('原理图 电气属性变更', s.electrical));
      lines.push(row('原理图 引脚连接变更', s.connectivity));
      lines.push(row('原理图 布局变更', s.placement));
      lines.push(row('原理图 网络新增 / 删除', `${s.netsAdded} / ${s.netsRemoved}`));
    }
    if (p) {
      lines.push(row('PCB 器件新增 / 删除', `${p.added} / ${p.removed}`));
      lines.push(row('PCB 位置变更', p.placement));
      lines.push(row('PCB 重新布线的网络', p.netsRerouted));
      lines.push(row('PCB 网络新增 / 删除', `${p.netsAdded} / ${p.netsRemoved}`));
      lines.push(row('PCB 过孔', `${p.viasBefore} → ${p.viasAfter}`));
      lines.push(row('板框 / 层', `${p.outlineChanged ? '已变' : '未变'} / ${p.layersChanged ? '已变' : '未变'}`));
    }
    lines.push('');
    lines.push(`受影响器件：${plan.affected.devices.length ? plan.affected.devices.join('、') : '无'}`);
    lines.push('');
    lines.push(`受影响网络：${plan.affected.nets.length ? plan.affected.nets.join('、') : '无'}`);
    lines.push('');
  }

  lines.push('## 检查计划');
  lines.push('');
  lines.push('| 检查 | 执行 | 依据 |');
  lines.push('| --- | --- | --- |');
  lines.push(`| ERC | ${plan.erc.run ? '是' : '否'} | ${plan.erc.reason} |`);
  lines.push(`| DRC | ${plan.drc.run ? '是' : '否'} | ${plan.drc.reason} |`);
  lines.push(`| 电气复核 | ${plan.elec.run ? '是' : '否'} | ${plan.elec.reason} |`);
  lines.push('');

  lines.push('## 门禁（嘉立创 EDA 真实 ERC / DRC）');
  lines.push('');
  const gate = checks.gate;
  if (!gate || gate.skipped) {
    lines.push(`跳过：${gate?.reason ?? '未执行'}`);
  } else if (gate.error) {
    lines.push(`执行失败：${gate.error}`);
  } else {
    lines.push(`- ERC：${gate.erc?.passed === true ? '通过' : `未通过，${gate.erc?.violations ?? '未知'} 项`}`);
    lines.push(`- DRC：${gate.drc?.passed === true ? '通过' : `未通过，${gate.drc?.violations ?? '未知'} 项`}`);
  }
  lines.push('');

  lines.push('## 电气复核');
  lines.push('');
  const elec = checks.elec;
  if (!elec || elec.skipped) {
    lines.push(`跳过：${elec?.reason ?? '未执行'}`);
  } else if (elec.error) {
    lines.push(`执行失败：${elec.error}`);
  } else {
    const cov = elec.coverage;
    if (cov) {
      lines.push(
        `建模覆盖：已建模 ${cov.modeled.length ? cov.modeled.join(' / ') : '无'}；` +
          `未建模 ${cov.unmodeled.length ? `${cov.unmodeled.length} 个（${cov.unmodeled.slice(0, 12).join('、')}${cov.unmodeled.length > 12 ? ' …' : ''}）` : '无'}。`,
      );
      lines.push('');
    }
    lines.push('| 级别 | 结论 |');
    lines.push('| --- | --- |');
    for (const f of elec.findings ?? []) lines.push(row(f.level, f.message.replace(/\|/g, '\\|')));
  }
  lines.push('');

  lines.push('## 结论');
  lines.push('');
  if (verdict.status === 'pass') {
    lines.push('通过：没有阻断项。');
  } else {
    lines.push(`${verdict.status === 'blocked' ? '阻断' : '异常'}：`);
    for (const r of verdict.reasons) lines.push(`- ${r}`);
  }
  lines.push('');

  return lines.join('\n');
}
