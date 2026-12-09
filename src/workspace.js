import { readFile, stat } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { loadProject } from './format/project.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(ROOT, 'tests', 'fixtures');

// .eprj2 的文档内容是私有压缩，无法离线解析，只能走编辑器实时提取
export function projectKind(file) {
  return file.toLowerCase().endsWith('.eprj2') ? 'eprj2' : 'eprj3';
}

// 只允许访问白名单根目录下的文件
export function withinRoots(target, roots) {
  const abs = resolve(target);
  return roots.some((r) => abs === r.path || abs.startsWith(r.path + sep));
}

export function findProjects(root, depth = 0, acc = []) {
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

export async function discoverRoots() {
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

// loadProject 要读并切分整个工程文件（官方参考工程 5 万行，约 70ms），
// 而界面每次切换视图都会重新请求。按 mtime 缓存：编辑器写盘后自动失效。
const projectCache = new Map();

export async function loadProjectCached(file) {
  const { mtimeMs } = await stat(file);
  const hit = projectCache.get(file);
  if (hit && hit.mtimeMs === mtimeMs) return hit.project;

  const project = loadProject(file);
  projectCache.set(file, { mtimeMs, project });
  return project;
}
