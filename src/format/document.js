import { parseLine } from './record.js';

// 一个 .esch2 / .epcb2 文件里串着多个文档：库符号、封装、器件，以及唯一的设计文档。
// 必须先按 DOCHEAD 切开，否则库数据会和设计数据混在一起。
export function splitDocuments(text) {
  const docs = [];
  let current = null;

  const lines = text.split(/\r?\n/);
  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n];
    if (raw === '') continue;

    let rec;
    try {
      rec = parseLine(raw);
    } catch {
      continue;
    }
    if (!rec) continue;

    if (rec.header.type === 'DOCHEAD') {
      current = {
        uuid: rec.payload?.uuid ?? null,
        docType: rec.payload?.docType ?? null,
        line: n + 1,
        records: [],
      };
      docs.push(current);
    }
    if (current) current.records.push(rec);
  }

  return docs;
}

export function countByType(doc) {
  const counts = {};
  for (const { header } of doc.records) {
    counts[header.type] = (counts[header.type] || 0) + 1;
  }
  return counts;
}
