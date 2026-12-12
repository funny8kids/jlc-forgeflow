// 迭代历史落盘：每次检查写一条记录，链上任何两次都能重新比对。
// 放在仓库的 .forge/ 下（已 gitignore），不污染工程目录，也不进版本库。
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.forge', 'iterations');

export function storeDir(projectFile) {
  const key = createHash('sha1').update(String(projectFile).replace(/\\/g, '/').toLowerCase()).digest('hex').slice(0, 16);
  return join(ROOT, key);
}

function indexPath(dir) {
  return join(dir, 'index.json');
}

function recordPath(dir, n) {
  return join(dir, `${String(n).padStart(4, '0')}.json`);
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
}

// index.json 丢了也能从记录文件重建，历史本身才是事实来源
function rebuildIndex(dir) {
  const entries = [];
  for (const name of readdirSync(dir)) {
    if (!/^\d+\.json$/.test(name)) continue;
    try {
      const r = readJson(join(dir, name));
      entries.push(metaOf(r));
    } catch {
      // 损坏的记录不参与列表，但它仍然留在磁盘上由人工处理
    }
  }
  entries.sort((a, b) => a.index - b.index);
  return entries;
}

function metaOf(record) {
  return {
    index: record.index,
    at: record.at,
    note: record.note ?? null,
    verdict: record.verdict ?? null,
    project: record.snapshot?.project ?? null,
    bomComponents: record.snapshot?.summary?.sheet?.bomComponents ?? null,
  };
}

export function listIterations(projectFile) {
  const dir = storeDir(projectFile);
  if (!existsSync(dir)) return [];
  const file = indexPath(dir);
  if (existsSync(file)) {
    try {
      return readJson(file);
    } catch {
      return rebuildIndex(dir);
    }
  }
  return rebuildIndex(dir);
}

export function readIteration(projectFile, index) {
  const file = recordPath(storeDir(projectFile), index);
  if (!existsSync(file)) return null;
  return readJson(file);
}

export function lastIteration(projectFile) {
  const list = listIterations(projectFile);
  if (!list.length) return null;
  return readIteration(projectFile, list[list.length - 1].index);
}

export function appendIteration(projectFile, record) {
  const dir = storeDir(projectFile);
  mkdirSync(dir, { recursive: true });
  const list = listIterations(projectFile);
  const index = (list[list.length - 1]?.index ?? 0) + 1;
  const full = { ...record, index };
  writeJson(recordPath(dir, index), full);
  writeJson(indexPath(dir), [...list, metaOf(full)]);
  return full;
}
