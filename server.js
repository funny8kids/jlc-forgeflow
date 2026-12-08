import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { extname, join, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { loadProject } from './src/format/project.js';
import { bomComponents } from './src/semantic/schematic.js';
import { extractSchematicGeometry, buildPinNets } from './src/semantic/geometry.js';
import { extractPcbGeometry } from './src/semantic/pcb.js';
import { renderSchematicSvg } from './src/render/svg.js';
import { renderPcbSvg } from './src/render/pcbSvg.js';
import { diffSchematics } from './src/semantic/diff.js';
import { runEda } from './src/eda.js';
import { runGate } from './src/gate.js';
import { extractLive, clearLiveCache } from './src/live/extract.js';
import { adaptLiveSheet, adaptLivePcb, summarizeLiveSheet } from './src/live/adapter.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const FIXTURES = join(ROOT, 'tests', 'fixtures');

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

// 只允许访问白名单根目录下的文件
function withinRoots(target, roots) {
  const abs = resolve(target);
  return roots.some((r) => abs === r.path || abs.startsWith(r.path + sep));
}

function findProjects(root, depth = 0, acc = []) {
  if (depth > 4 || !existsSync(root)) return acc;
  let entries;
  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const e of entries) {
    const full = join(root, e.name);
    if (e.isDirectory()) findProjects(full, depth + 1, acc);
    else if (e.name.endsWith('.eprj3') || e.name.endsWith('.eprj2')) acc.push(full);
  }
  return acc;
}

// .eprj2 的文档内容是私有压缩，无法离线解析，只能走编辑器实时提取
function projectKind(file) {
  return file.toLowerCase().endsWith('.eprj2') ? 'eprj2' : 'eprj3';
}

async function discoverRoots() {
  const roots = [];
  if (existsSync(FIXTURES)) roots.push({ label: '内置参考工程', path: FIXTURES });

  // 4.1.126 的 `config query` 尚未实现，直接读客户端的 config.json
  const candidates = [
    join(homedir(), 'Documents', 'LCEDA-Pro', 'config.json'),
    join(homedir(), 'Documents', 'EasyEDA-Pro', 'config.json'),
  ];

  for (const cfg of candidates) {
    if (!existsSync(cfg)) continue;
    try {
      const conf = JSON.parse(await readFile(cfg, 'utf8'));
      for (const dir of conf.APP_PROJECT_DIR ?? []) {
        if (typeof dir === 'string' && existsSync(dir)) {
          roots.push({ label: '嘉立创 EDA 工程目录', path: resolve(dir) });
        }
      }
    } catch {
      // 配置损坏时忽略该来源
    }
  }

  return roots;
}

function summarizeSheet(sheet) {
  if (!sheet.doc) return { uuid: sheet.uuid, title: sheet.title, file: sheet.file, error: '未找到设计文档' };
  const geometry = extractSchematicGeometry(sheet.doc, sheet.documents);
  const bom = bomComponents(geometry.components);
  const nets = new Set(geometry.wires.map((w) => w.net).filter(Boolean));
  return {
    uuid: sheet.uuid,
    title: sheet.title,
    file: sheet.file,
    documentsInFile: sheet.documents.length,
    componentRecords: geometry.components.length,
    bomComponents: bom.length,
    wires: geometry.wires.length,
    segments: geometry.wires.reduce((n, w) => n + w.segments.length, 0),
    nets: nets.size,
  };
}

function summarizePcb(pcb) {
  if (!pcb.doc) return { uuid: pcb.uuid, title: pcb.title, file: pcb.file, error: '未找到设计文档' };
  const g = extractPcbGeometry(pcb.doc, pcb.documents);
  return {
    uuid: pcb.uuid,
    title: pcb.title,
    file: pcb.file,
    documentsInFile: pcb.documents.length,
    layers: g.layers.filter((l) => l.type === 'TOP' || l.type === 'BOTTOM' || l.type === 'SIGNAL').length,
    components: g.components.length,
    bomComponents: g.components.filter((c) => c.designator).length,
    tracks: g.tracks.length,
    vias: g.vias.length,
    pours: g.pours.length,
    nets: g.nets.length,
  };
}

function projectSummary(project) {
  return {
    name: project.name,
    file: project.file,
    sheets: project.sheets.map(summarizeSheet),
    pcbs: project.pcbs.map(summarizePcb),
  };
}

async function handleApi(url, roots) {
  const path = url.pathname;

  if (path === '/api/roots') {
    const list = await discoverRoots();
    return {
      roots: list.map((r) => ({
        label: r.label,
        path: r.path,
        projects: findProjects(r.path).map((p) => ({
          name: p.split(sep).pop().replace(/\.eprj[23]$/i, ''),
          path: p,
          kind: projectKind(p),
        })),
      })),
    };
  }

  if (path === '/api/eda/doctor') {
    try {
      const out = await runEda(['doctor'], 30000);
      return { available: true, ...out.value };
    } catch (err) {
      return { available: false, error: String(err.message ?? err) };
    }
  }

  const projectPath = url.searchParams.get('project');
  if (path === '/api/project' || path === '/api/geometry' || path === '/api/svg' || path === '/api/pcb' || path === '/api/pcb/svg') {
    if (!projectPath || !withinRoots(projectPath, roots)) {
      const err = new Error('project 参数缺失或不在允许的根目录内');
      err.status = 400;
      throw err;
    }
    const project = loadProject(projectPath);

    if (path === '/api/project') return projectSummary(project);

    if (path === '/api/pcb' || path === '/api/pcb/svg') {
      const pcbIndex = Number(url.searchParams.get('pcb') ?? 0);
      const pcb = project.pcbs[pcbIndex];
      if (!pcb) {
        const err = new Error('pcb 索引越界');
        err.status = 404;
        throw err;
      }
      const geometry = extractPcbGeometry(pcb.doc, pcb.documents);
      if (path === '/api/pcb/svg') {
        const net = url.searchParams.get('net');
        return { svg: renderPcbSvg(geometry, { highlightNet: net || null }) };
      }
      return {
        pcb: { uuid: pcb.uuid, title: pcb.title, file: pcb.file },
        layers: geometry.layers,
        components: geometry.components,
        tracks: geometry.tracks,
        vias: geometry.vias,
        pours: geometry.pours,
        nets: geometry.nets,
      };
    }

    const sheetIndex = Number(url.searchParams.get('sheet') ?? 0);
    const sheet = project.sheets[sheetIndex];
    if (!sheet) {
      const err = new Error('sheet 索引越界');
      err.status = 404;
      throw err;
    }

    const geometry = extractSchematicGeometry(sheet.doc, sheet.documents);
    if (path === '/api/svg') {
      const highlight = url.searchParams.get('highlight');
      return {
        svg: renderSchematicSvg(geometry, {
          highlight: highlight ? new Set(highlight.split(',').filter(Boolean)) : null,
        }),
      };
    }

    const pinNets = buildPinNets(geometry);

    // 原理图侧的器件属性可能为空（用 CLI 放置时未写入库属性），
    // 此时按位号从 PCB 侧补全，保证 BOM 与检查器有可读的值。
    const pcbDoc = project.pcbs.find((x) => x.doc)?.doc;
    const pcbByDesignator = new Map();
    if (pcbDoc) {
      for (const c of extractPcbGeometry(pcbDoc, project.pcbs.find((x) => x.doc).documents).components) {
        if (c.designator) pcbByDesignator.set(c.designator, c);
      }
    }

    const components = geometry.components.map((c) => {
      const pcb = c.designator ? pcbByDesignator.get(c.designator) : null;
      return {
        ...c,
        value: c.value ?? pcb?.value ?? null,
        footprint: c.footprint ?? pcb?.footprint ?? null,
        manufacturerPart: c.manufacturerPart ?? pcb?.manufacturerPart ?? null,
        supplierPart: c.supplierPart ?? pcb?.supplierPart ?? null,
        pins: pinNets.get(c.id) ?? [],
      };
    });

    return {
      sheet: { uuid: sheet.uuid, title: sheet.title, file: sheet.file },
      components,
      wires: geometry.wires,
      netLabels: geometry.netLabels ?? [],
    };
  }

  if (path === '/api/diff') {
    const before = url.searchParams.get('before');
    const after = url.searchParams.get('after');
    if (!before || !after) {
      const err = new Error('before 与 after 参数都必须提供');
      err.status = 400;
      throw err;
    }
    if (!withinRoots(before, roots) || !withinRoots(after, roots)) {
      const err = new Error('before / after 不在允许的根目录内');
      err.status = 400;
      throw err;
    }

    const load = (p) => {
      const project = loadProject(p);
      const sheet = project.sheets[0];
      const geometry = extractSchematicGeometry(sheet.doc, sheet.documents);
      return { geometry, pinNets: buildPinNets(geometry) };
    };

    const A = load(before);
    const B = load(after);
    return {
      before: { file: before, bomComponents: A.geometry.components.filter((c) => c.designator).length },
      after: { file: after, bomComponents: B.geometry.components.filter((c) => c.designator).length },
      ...diffSchematics(A.geometry, B.geometry, A.pinNets, B.pinNets),
    };
  }

  if (path === '/api/live/project' || path === '/api/live/geometry' || path === '/api/live/svg' || path === '/api/live/pcb' || path === '/api/live/pcb/svg') {
    const target = url.searchParams.get('project');
    if (!target || !withinRoots(target, roots)) {
      const err = new Error('project 参数缺失或不在允许的根目录内');
      err.status = 400;
      throw err;
    }
    const live = await extractLive(target);

    if (path === '/api/live/project') {
      return {
        name: live.project?.name ?? null,
        file: target,
        kind: projectKind(target),
        sheets: live.sheets.map((s) => ({
          uuid: s.uuid,
          title: s.title,
          ...(s.error ? { error: s.error } : summarizeLiveSheet(adaptLiveSheet(s))),
        })),
        pcbs: live.pcbs.map((p) => ({
          uuid: p.uuid,
          title: p.title,
          ...(p.error ? { error: p.error } : { components: p.components.length, tracks: p.tracks.length, vias: p.vias.length }),
        })),
      };
    }

    if (path === '/api/live/geometry' || path === '/api/live/svg') {
      const sheet = live.sheets[Number(url.searchParams.get('sheet') ?? 0)];
      if (!sheet) {
        const err = new Error('sheet 索引越界');
        err.status = 404;
        throw err;
      }
      const geometry = adaptLiveSheet(sheet);
      if (path === '/api/live/svg') return { svg: renderSchematicSvg(geometry) };
      return { sheet: { uuid: sheet.uuid, title: sheet.title }, ...geometry };
    }

    const pcb = live.pcbs[Number(url.searchParams.get('pcb') ?? 0)];
    if (!pcb) {
      const err = new Error('pcb 索引越界');
      err.status = 404;
      throw err;
    }
    const geometry = adaptLivePcb(pcb);
    if (path === '/api/live/pcb/svg') return { svg: renderPcbSvg(geometry) };
    return { pcb: { uuid: pcb.uuid, title: pcb.title }, ...geometry };
  }

  if (path === '/api/gate') {
    const target = url.searchParams.get('project');
    if (!target || !withinRoots(target, roots)) {
      const err = new Error('project 参数缺失或不在允许的根目录内');
      err.status = 400;
      throw err;
    }
    const result = await runGate(target);
    clearLiveCache();
    return result;
  }

  const err = new Error('未知接口');
  err.status = 404;
  throw err;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');

    if (url.pathname.startsWith('/api/')) {
      const roots = await discoverRoots();
      send(res, 200, await handleApi(url, roots));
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
