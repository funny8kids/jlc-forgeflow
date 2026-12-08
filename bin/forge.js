#!/usr/bin/env node
import { loadProject } from '../src/format/project.js';
import { extractComponents, bomComponents } from '../src/semantic/schematic.js';

const USAGE = `forge <command> <project.eprj3>

Commands:
  snapshot   输出工程的硬件语义快照（器件、位号、料号、文档结构）
  stats      只输出统计数字
`;

const [cmd, target] = process.argv.slice(2);

if (!cmd || !target) {
  process.stderr.write(USAGE);
  process.exit(2);
}

const project = loadProject(target);

if (cmd === 'snapshot' || cmd === 'stats') {
  const out = { project: project.name, sheets: [], pcbs: [] };

  for (const sheet of project.sheets) {
    if (!sheet.doc) {
      out.sheets.push({ uuid: sheet.uuid, title: sheet.title, file: sheet.file, error: 'design document not found' });
      continue;
    }
    const all = extractComponents(sheet.doc);
    const bom = bomComponents(all);
    const entry = {
      uuid: sheet.uuid,
      title: sheet.title,
      file: sheet.file,
      documentsInFile: sheet.documents.length,
      componentRecords: all.length,
      bomComponents: bom.length,
    };
    if (cmd === 'snapshot') entry.components = bom;
    out.sheets.push(entry);
  }

  for (const pcb of project.pcbs) {
    out.pcbs.push({
      uuid: pcb.uuid,
      title: pcb.title,
      file: pcb.file,
      documentsInFile: pcb.documents.length,
      designDocumentFound: Boolean(pcb.doc),
    });
  }

  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
} else {
  process.stderr.write(USAGE);
  process.exit(2);
}
