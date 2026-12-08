import { runEda } from '../eda.js';

// 在编辑器里执行的提取脚本。.eprj2 的文档内容是私有压缩，无法离线解码，
// 只能通过运行中的编辑器读出图元数据。
const EXTRACT_SCRIPT = `
const out = { sheets: [], pcbs: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let info = null;
for (let i = 0; i < 60; i++) {
  try { info = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) { info = null; }
  if (info && info.data && info.data[0]) break;
  await sleep(500);
}
if (!info || !info.data || !info.data[0]) return { error: 'project not current' };

const d = info.data[0];
out.project = { name: d.name, schematic: d.schematic ? d.schematic.name : null, pcb: d.pcb ? d.pcb.name : null };

// ---- PCB ----
if (d.pcb && d.pcb.uuid) {
  const pcb = { uuid: d.pcb.uuid, title: d.pcb.name, components: [], tracks: [], vias: [], pours: [] };
  try {
    const pTab = await eda.dmt_EditorControl.openDocument(d.pcb.uuid);
    await eda.dmt_EditorControl.waitForDocumentReady(pTab, 60000);
    // PCB 必须是活动文档才能读到器件；刚切换时可能返回空，需要重试
    await sleep(1500);

    // 器件读取：.eprj2 上 getAll 可能整体抛错，退回「从焊盘反推」
    let compsRead = false;
    try {
      let comps = await eda.pcb_PrimitiveComponent.getAll();
      for (let i = 0; i < 5 && (!comps || comps.length === 0); i++) {
        await sleep(1200);
        comps = await eda.pcb_PrimitiveComponent.getAll();
      }
      for (const c of comps || []) {
        const op = c.getState_OtherProperty ? c.getState_OtherProperty() : null;
        pcb.components.push({
          id: c.getState_PrimitiveId(),
          designator: c.getState_Designator() || null,
          x: c.getState_X(),
          y: c.getState_Y(),
          angle: c.getState_Rotation() || 0,
          layerId: c.getState_Layer ? c.getState_Layer() : null,
          value: (op && (op.Value ?? op.Name)) ?? null,
          footprint: (op && op['Supplier Footprint']) ?? null,
          manufacturerPart: (op && op['Manufacturer Part']) ?? null,
          supplierPart: (op && op['Supplier Part']) ?? null,
        });
      }
      compsRead = pcb.components.length > 0;
    } catch (e) {
      pcb.compErr = String(e.message || e);
    }

    // 兜底：焊盘 PrimitiveId 形如 <器件ID 16位><引脚ID>，可据此聚合出器件位置
    if (!compsRead) {
      try {
        const pads = await eda.pcb_PrimitivePad.getAll();
        const groups = new Map();
        for (const p of pads || []) {
          const id = p.getState_PrimitiveId();
          if (typeof id !== 'string' || id.length <= 16) continue;
          const compId = id.slice(0, 16);
          if (!groups.has(compId)) groups.set(compId, []);
          groups.get(compId).push({ x: p.getState_X(), y: p.getState_Y() });
        }
        for (const [compId, pts] of groups) {
          const xs = pts.map((q) => q.x);
          const ys = pts.map((q) => q.y);
          pcb.components.push({
            id: compId,
            designator: null,
            x: (Math.min(...xs) + Math.max(...xs)) / 2,
            y: (Math.min(...ys) + Math.max(...ys)) / 2,
            angle: 0,
            layerId: null,
            value: null,
            footprint: null,
            manufacturerPart: null,
            supplierPart: null,
            derived: true,
            padCount: pts.length,
          });
        }
        pcb.componentsDerivedFromPads = true;
      } catch (e) {
        pcb.padDeriveErr = String(e.message || e);
      }
    }

    try {
      const lines = await eda.pcb_PrimitiveLine.getAll();
      for (const l of lines) {
        pcb.tracks.push({
          id: l.getState_PrimitiveId(),
          net: l.getState_Net() || null,
          layerId: l.getState_Layer ? l.getState_Layer() : null,
          x1: l.getState_StartX(),
          y1: l.getState_StartY(),
          x2: l.getState_EndX(),
          y2: l.getState_EndY(),
          width: l.getState_LineWidth ? l.getState_LineWidth() : 0,
        });
      }
    } catch (e) { pcb.trackErr = String(e.message || e); }

    try {
      const vias = await eda.pcb_PrimitiveVia.getAll();
      for (const v of vias) {
        pcb.vias.push({
          id: v.getState_PrimitiveId(),
          net: v.getState_Net() || null,
          x: v.getState_X(),
          y: v.getState_Y(),
          diameter: v.getState_Diameter ? v.getState_Diameter() : 0,
          hole: v.getState_HoleDiameter ? v.getState_HoleDiameter() : 0,
        });
      }
    } catch (e) { pcb.viaErr = String(e.message || e); }
  } catch (e) {
    pcb.error = String(e.message || e);
  }
  out.pcbs.push(pcb);
}

// ---- 原理图 ----
let pages = [];
try { pages = await eda.dmt_Schematic.getAllSchematicPagesInfo(); } catch (e) { out.pageErr = String(e.message || e); }

for (const page of pages || []) {
  const pageName = page.name ?? page.title;
  const sheet = { uuid: page.uuid, title: pageName, components: [], wires: [], netLabels: [] };

  try {
    const tabId = await eda.dmt_EditorControl.openDocument(page.uuid);
    await eda.dmt_EditorControl.waitForDocumentReady(tabId, 60000);
    await sleep(800);

    const ctx = { projectId: info.uuid, schematicName: d.schematic.name, pageName };

    const comps = await eda.sch_PrimitiveComponent.getAll();
    for (const c of comps) {
      const op = c.getState_OtherProperty ? c.getState_OtherProperty() : null;
      const item = {
        id: c.getState_PrimitiveId(),
        designator: c.getState_Designator() || null,
        x: c.getState_X(),
        y: c.getState_Y(),
        rotation: c.getState_Rotation() || 0,
        mirror: !!c.getState_Mirror(),
        value: (op && (op.Value ?? op.Name)) ?? (c.getState_Name ? c.getState_Name() : null) ?? null,
        footprint: (op && op['Supplier Footprint']) ?? null,
        manufacturerPart: (op && op['Manufacturer Part']) ?? null,
        supplierPart: (op && op['Supplier Part']) ?? null,
        inBom: (op && op['Add into BOM']) ?? null,
        lcscPartName: (op && op['LCSC Part Name']) ?? null,
        pins: [],
        bodyBBox: null,
      };

      try {
        const g = await eda.sch_SourcePin.getGeometry({ ...ctx, primitiveId: item.id });
        if (g.ok && Array.isArray(g.value)) {
          item.pins = g.value.map((p) => ({
            id: p.pinId,
            number: p.pinNumber ?? null,
            name: p.pinName ?? null,
            x: p.x,
            y: p.y,
            length: p.length ?? 0,
            side: p.side ?? null,
          }));
          const bb = g.value.find((p) => p.bodyBBox);
          if (bb) item.bodyBBox = bb.bodyBBox;
        }
      } catch (e) {}

      sheet.components.push(item);
    }

    const wires = await eda.sch_PrimitiveWire.getAll();
    for (const w of wires) {
      const line = w.getState_Line ? w.getState_Line() : null;
      if (!Array.isArray(line)) continue;
      const segs = [];
      for (let i = 0; i + 3 < line.length; i += 2) {
        segs.push({ x1: line[i], y1: line[i + 1], x2: line[i + 2], y2: line[i + 3] });
      }
      sheet.wires.push({ id: w.getState_PrimitiveId(), net: w.getState_Net() || null, segments: segs });
    }

    const attrs = await eda.sch_PrimitiveAttribute.getAll();
    for (const a of attrs) {
      let key = null;
      try { key = a.getState_Key(); } catch (e) {}
      if (key !== 'NET') continue;
      sheet.netLabels.push({ net: a.getState_Value() || null, x: a.getState_X(), y: a.getState_Y() });
    }
  } catch (e) {
    sheet.error = String(e.message || e);
  }

  out.sheets.push(sheet);
}

return out;
`;

async function listAliveSessions() {
  const out = await runEda(['session', 'list'], 30000);
  return (out?.value ?? []).filter((s) => s.status === 'alive');
}

function samePath(a, b) {
  return a && b && a.replace(/\\/g, '/').toLowerCase() === b.replace(/\\/g, '/').toLowerCase();
}

// 界面一次载入会并发请求 geometry 与 svg，两次都做完整提取太慢。
// 提取结果在短时间内复用，避免重复打开编辑器会话。
const CACHE_TTL_MS = 60_000;
const cache = new Map();

export function clearLiveCache() {
  cache.clear();
}

// 提取 .eprj2（以及任何工程）的图元数据。优先复用已打开的会话，否则自己开一个。
export async function extractLive(projectPath, { timeoutMs = 300000, noCache = false } = {}) {
  const hit = cache.get(projectPath);
  if (!noCache && hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const value = await extractLiveUncached(projectPath, timeoutMs);
  cache.set(projectPath, { at: Date.now(), value });
  return value;
}

async function extractLiveUncached(projectPath, timeoutMs) {
  const sessions = await listAliveSessions();
  const existing = sessions.find((s) => samePath(s.path, projectPath));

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

  const { writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { randomUUID } = await import('node:crypto');
  const scriptFile = join(tmpdir(), `forgeflow-live-${randomUUID()}.js`);
  writeFileSync(scriptFile, EXTRACT_SCRIPT, 'utf8');

  try {
    const result = await runEda(
      ['invoke', '--session', sessionId, '--code-file', scriptFile, '--timeout', String(timeoutMs)],
      timeoutMs + 30000,
    );
    if (!result.ok) throw new Error(`提取失败：${result.error?.message ?? 'unknown'}`);
    if (result.value?.error) throw new Error(`提取失败：${result.value.error}`);
    return { session: { id: sessionId, openedByUs }, ...result.value };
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
        // 关闭失败不影响已取到的数据
      }
    }
  }
}
