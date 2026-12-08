import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { splitDocuments } from './document.js';

function readDesignDocument(root, relPath, uuid) {
  const abs = join(root, relPath);
  if (!existsSync(abs)) return { file: relPath, missing: true, doc: null, documents: [] };

  const documents = splitDocuments(readFileSync(abs, 'utf8'));
  const doc = documents.find((d) => d.uuid === uuid) ?? null;
  return { file: relPath, missing: false, doc, documents };
}

// .eprj3 是工程清单：它给出每个原理图页 / PCB 的 uuid 与标题，
// 源文件里的 DOCHEAD 用同一个 uuid 互相印证。
export function loadProject(projectFile) {
  const manifest = JSON.parse(readFileSync(projectFile, 'utf8'));
  const root = dirname(projectFile);
  const profile = manifest.profile ?? {};

  const schematicByUuid = new Map(
    Object.values(profile.schematics ?? {}).map((s) => [s.uuid, s]),
  );

  const sheets = Object.values(profile.sheets ?? {}).map((sheet) => {
    const schematic = schematicByUuid.get(sheet.schematic_uuid);
    const rel = schematic ? `sch/${schematic.name}/${sheet.title}.esch2` : null;
    return {
      uuid: sheet.uuid,
      title: sheet.title,
      schematic: schematic?.name ?? null,
      ...(rel ? readDesignDocument(root, rel, sheet.uuid) : { file: null, missing: true, doc: null, documents: [] }),
    };
  });

  const pcbs = Object.values(profile.pcbs ?? {}).map((pcb) => {
    const rel = `pcb/${pcb.title}.epcb2`;
    return { uuid: pcb.uuid, title: pcb.title, ...readDesignDocument(root, rel, pcb.uuid) };
  });

  return { name: manifest.name, file: projectFile, manifest, sheets, pcbs };
}
