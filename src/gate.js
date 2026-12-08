import { writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { runEda } from './eda.js';

// 在编辑器里执行的检查脚本：打开原理图页与 PCB，分别跑 ERC / DRC。
const CHECK_SCRIPT = `
const out = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// open --path 之后工程不会立刻成为「当前工程」，需要轮询等待
let info = null;
for (let i = 0; i < 60; i++) {
  try { info = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) { info = null; }
  if (info && info.data && info.data[0]) break;
  await sleep(500);
}
if (!info || !info.data || !info.data[0]) return { error: 'no current project' };

const d = info.data[0];
out.project = { name: d.name, schematic: d.schematic ? d.schematic.name : null, pcb: d.pcb ? d.pcb.name : null };

const pageUuid = d.schematic && d.schematic.page && d.schematic.page[0] ? d.schematic.page[0].uuid : null;
if (pageUuid) {
  try {
    const tabId = await eda.dmt_EditorControl.openDocument(pageUuid);
    await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);
    await eda.sch_Document.waitForAllDocsConsistent();
    const verbose = await eda.sch_Drc.check(true, false, true);
    const passed = await eda.sch_Drc.check(true, false, false);
    out.erc = {
      passed,
      violations: Array.isArray(verbose) ? verbose.length : null,
      details: Array.isArray(verbose)
        ? verbose.slice(0, 50).map((v) => ({
            rule: v.rule,
            type: v.type,
            primitives: (v.primitives || []).map((p) => p.name).join('|'),
          }))
        : [],
    };
  } catch (e) {
    out.erc = { error: String(e.message || e) };
  }
}

const pcbUuid = d.pcb ? d.pcb.uuid : null;
if (pcbUuid) {
  try {
    const tabId = await eda.dmt_EditorControl.openDocument(pcbUuid);
    await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);
    const details = await eda.pcb_Drc.check(true, false, true);
    const passed = await eda.pcb_Drc.check(true, false, false);
    out.drc = {
      passed,
      violations: Array.isArray(details) ? details.length : null,
      details: Array.isArray(details)
        ? details.slice(0, 50).map((v) => ({
            rule: v.rule,
            type: v.type,
            primitives: (v.primitives || []).map((p) => p.name).join('|'),
          }))
        : [],
    };
  } catch (e) {
    out.drc = { error: String(e.message || e) };
  }
}

return out;
`;

async function listSessions() {
  const out = await runEda(['session', 'list'], 30000);
  return (out?.value ?? []).filter((s) => s.status === 'alive');
}

// 只在 CLI 自己打开的会话上做 close --destroy；用户自己开的窗口不动。
export async function runGate(projectPath, { timeoutMs = 240000 } = {}) {
  const sessions = await listSessions();
  const existing = sessions.find((s) => s.path && s.path.replace(/\\/g, '/') === projectPath.replace(/\\/g, '/'));

  let sessionId;
  let openedByUs = false;

  if (existing) {
    sessionId = existing.sessionId;
  } else {
    const opened = await runEda(['open', '--path', projectPath], 120000);
    if (!opened.ok) throw new Error(`打开工程失败：${opened.error?.message ?? 'unknown'}`);
    sessionId = opened.value.sessionId;
    openedByUs = true;
  }

  // 用 --code-file 传脚本，避免 Windows 命令行长度上限
  const scriptFile = join(tmpdir(), `forgeflow-gate-${randomUUID()}.js`);
  writeFileSync(scriptFile, CHECK_SCRIPT, 'utf8');

  try {
    const result = await runEda(
      ['invoke', '--session', sessionId, '--code-file', scriptFile, '--timeout', String(timeoutMs)],
      timeoutMs + 30000,
    );
    if (!result.ok) throw new Error(`检查执行失败：${result.error?.message ?? 'unknown'}`);

    const v = result.value ?? {};
    const erc = v.erc ?? {};
    const drc = v.drc ?? {};
    const blocked = erc.passed !== true || drc.passed !== true;

    return {
      project: v.project ?? null,
      session: { id: sessionId, openedByUs },
      erc,
      drc,
      gate: {
        blocked,
        reason: blocked ? '存在未清零的 ERC / DRC 违规' : 'ERC 与 DRC 均通过',
      },
    };
  } finally {
    try {
      rmSync(scriptFile, { force: true });
    } catch {
      // 临时文件清理失败无影响
    }
    if (openedByUs) {
      try {
        await runEda(['session', 'close', '--session', sessionId, '--destroy'], 60000);
      } catch {
        // 关闭失败不影响检查结论
      }
    }
  }
}
