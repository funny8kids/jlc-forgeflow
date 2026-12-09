import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractSchematicGeometry, buildPinNets } from './src/semantic/geometry.js';
import { extractPcbGeometry } from './src/semantic/pcb.js';
import { summarizeSheetGeometry, summarizePcbGeometry } from './src/semantic/summary.js';
import { buildPcbAttributeIndex, enrichFromPcb, buildSchematicAttributeIndex, enrichPcbFromSchematic } from './src/semantic/enrich.js';
import { diffSchematics } from './src/semantic/diff.js';
import { renderSchematicSvg } from './src/render/svg.js';
import { renderPcbSvg } from './src/render/pcbSvg.js';
import { runEda } from './src/eda.js';
import { runGate } from './src/gate.js';
import { extractLive, clearLiveCache } from './src/live/extract.js';
import { adaptLiveSheet, adaptLivePcb } from './src/live/adapter.js';
import { projectKind, withinRoots, findProjects, discoverRoots, loadProjectCached } from './src/workspace.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

function send(res, status, body, type = 'application/json; charset=utf-8') {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(payload);
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// 取一个必须落在白名单根目录内的工程路径
function requireProjectPath(url, roots, param = 'project') {
  const target = url.searchParams.get(param);
  if (!target || !withinRoots(target, roots)) {
    throw httpError(400, `${param} 参数缺失或不在允许的根目录内`);
  }
  return target;
}

function pickByIndex(list, url, param, label) {
  const item = list[Number(url.searchParams.get(param) ?? 0)];
  if (!item) throw httpError(404, `${label} 索引越界`);
  return item;
}

function projectSummary(project) {
  return {
    name: project.name,
    file: project.file,
    sheets: project.sheets.map((sheet) => ({
      uuid: sheet.uuid,
      title: sheet.title,
      file: sheet.file,
      ...(sheet.doc
        ? {
            documentsInFile: sheet.documents.length,
            ...summarizeSheetGeometry(extractSchematicGeometry(sheet.doc, sheet.documents)),
          }
        : { error: '未找到设计文档' }),
    })),
    pcbs: project.pcbs.map((pcb) => ({
      uuid: pcb.uuid,
      title: pcb.title,
      file: pcb.file,
      ...(pcb.doc
        ? {
            documentsInFile: pcb.documents.length,
            ...summarizePcbGeometry(extractPcbGeometry(pcb.doc, pcb.documents)),
          }
        : { error: '未找到设计文档' }),
    })),
  };
}

// 语义比对只需要「几何 + 引脚网表」，离线与实时通道都收敛到这一步
function loadDiffSide(project) {
  const sheet = project.sheets[0];
  const geometry = extractSchematicGeometry(sheet.doc, sheet.documents);
  return { geometry, pinNets: buildPinNets(geometry) };
}

const ROUTES = {
  '/api/roots': async ({ roots }) => ({
    roots: roots.map((r) => ({
      label: r.label,
      path: r.path,
      projects: findProjects(r.path).map((p) => ({
        name: p.split(sep).pop().replace(/\.eprj[23]$/i, ''),
        path: p,
        kind: projectKind(p),
      })),
    })),
  }),

  '/api/eda/doctor': async () => {
    try {
      const out = await runEda(['doctor'], 30000);
      return { available: true, ...out.value };
    } catch (err) {
      return { available: false, error: String(err.message ?? err) };
    }
  },

  '/api/project': async (ctx) => projectSummary(await ctx.loadProject()),

  '/api/geometry': async (ctx) => {
    const project = await ctx.loadProject();
    const sheet = pickByIndex(project.sheets, ctx.url, 'sheet', 'sheet');
    const geometry = extractSchematicGeometry(sheet.doc, sheet.documents);
    const pinNets = buildPinNets(geometry);
    const components = enrichFromPcb(geometry.components, buildPcbAttributeIndex(project)).map((c) => ({
      ...c,
      pins: pinNets.get(c.id) ?? [],
    }));

    return {
      sheet: { uuid: sheet.uuid, title: sheet.title, file: sheet.file },
      components,
      wires: geometry.wires,
      netLabels: geometry.netLabels ?? [],
    };
  },

  '/api/svg': async (ctx) => {
    const project = await ctx.loadProject();
    const sheet = pickByIndex(project.sheets, ctx.url, 'sheet', 'sheet');
    const highlight = ctx.url.searchParams.get('highlight');
    return {
      svg: renderSchematicSvg(extractSchematicGeometry(sheet.doc, sheet.documents), {
        highlight: highlight ? new Set(highlight.split(',').filter(Boolean)) : null,
      }),
    };
  },

  '/api/pcb': async (ctx) => {
    const project = await ctx.loadProject();
    const pcb = pickByIndex(project.pcbs, ctx.url, 'pcb', 'pcb');
    const geometry = extractPcbGeometry(pcb.doc, pcb.documents);
    return {
      pcb: { uuid: pcb.uuid, title: pcb.title, file: pcb.file },
      layers: geometry.layers,
      components: enrichPcbFromSchematic(geometry.components, buildSchematicAttributeIndex(project)),
      tracks: geometry.tracks,
      vias: geometry.vias,
      pours: geometry.pours,
      nets: geometry.nets,
    };
  },

  '/api/pcb/svg': async (ctx) => {
    const project = await ctx.loadProject();
    const pcb = pickByIndex(project.pcbs, ctx.url, 'pcb', 'pcb');
    const geometry = extractPcbGeometry(pcb.doc, pcb.documents);
    return { svg: renderPcbSvg(geometry, { highlightNet: ctx.url.searchParams.get('net') || null }) };
  },

  '/api/diff': async ({ url, roots }) => {
    const before = requireProjectPath(url, roots, 'before');
    const after = requireProjectPath(url, roots, 'after');

    const A = loadDiffSide(await loadProjectCached(before));
    const B = loadDiffSide(await loadProjectCached(after));
    return {
      before: { file: before, bomComponents: A.geometry.components.filter((c) => c.designator).length },
      after: { file: after, bomComponents: B.geometry.components.filter((c) => c.designator).length },
      ...diffSchematics(A.geometry, B.geometry, A.pinNets, B.pinNets),
    };
  },

  '/api/live/project': async (ctx) => {
    const live = await ctx.live();
    return {
      name: live.project?.name ?? null,
      file: ctx.projectPath(),
      kind: projectKind(ctx.projectPath()),
      sheets: live.sheets.map((s) => ({
        uuid: s.uuid,
        title: s.title,
        ...(s.error ? { error: s.error } : summarizeSheetGeometry(adaptLiveSheet(s))),
      })),
      pcbs: live.pcbs.map((p) => ({
        uuid: p.uuid,
        title: p.title,
        ...(p.error
          ? { error: p.error }
          : { components: p.components.length, tracks: p.tracks.length, vias: p.vias.length }),
      })),
    };
  },

  '/api/live/geometry': async (ctx) => {
    const sheet = pickByIndex((await ctx.live()).sheets, ctx.url, 'sheet', 'sheet');
    return { sheet: { uuid: sheet.uuid, title: sheet.title }, ...adaptLiveSheet(sheet) };
  },

  '/api/live/svg': async (ctx) => {
    const sheet = pickByIndex((await ctx.live()).sheets, ctx.url, 'sheet', 'sheet');
    return { svg: renderSchematicSvg(adaptLiveSheet(sheet)) };
  },

  '/api/live/pcb': async (ctx) => {
    const pcb = pickByIndex((await ctx.live()).pcbs, ctx.url, 'pcb', 'pcb');
    return { pcb: { uuid: pcb.uuid, title: pcb.title }, ...adaptLivePcb(pcb) };
  },

  '/api/live/pcb/svg': async (ctx) => {
    const pcb = pickByIndex((await ctx.live()).pcbs, ctx.url, 'pcb', 'pcb');
    return { svg: renderPcbSvg(adaptLivePcb(pcb)) };
  },

  '/api/gate': async (ctx) => {
    const result = await runGate(ctx.projectPath());
    clearLiveCache();
    return result;
  },
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');

    if (url.pathname.startsWith('/api/')) {
      const handler = ROUTES[url.pathname];
      if (!handler) throw httpError(404, '未知接口');

      const roots = await discoverRoots();
      const ctx = {
        url,
        roots,
        projectPath: () => requireProjectPath(url, roots),
        loadProject: () => loadProjectCached(requireProjectPath(url, roots)),
        live: () => extractLive(requireProjectPath(url, roots)),
      };
      send(res, 200, await handler(ctx));
      return;
    }

    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const file = resolve(PUBLIC, rel);
    if (!file.startsWith(PUBLIC + sep)) {
      send(res, 403, { error: 'forbidden' });
      return;
    }
    const body = await readFile(file);
    send(res, 200, body.toString('utf8'), MIME[extname(file)] ?? 'application/octet-stream');
  } catch (err) {
    const status = err.status ?? (err.code === 'ENOENT' ? 404 : 500);
    send(res, status, { error: String(err.message ?? err) });
  }
});

const port = Number(process.env.PORT ?? 4173);
server.listen(port, '127.0.0.1', () => {
  process.stdout.write(`ForgeFlow Studio: http://127.0.0.1:${port}\n`);
});
