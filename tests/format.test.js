import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { parseLine, formatLine } from '../src/format/record.js';
import { splitDocuments } from '../src/format/document.js';
import { loadProject } from '../src/format/project.js';
import { extractComponents, bomComponents } from '../src/semantic/schematic.js';

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(here, 'fixtures', 'prompt-badge-4layer', 'prompt-badge-4layer.eprj3');

test('行格式：header||payload| 与空 payload', () => {
  const r = parseLine('{"type":"ATTR","ticket":3,"id":"e1"}||{"key":"Symbol"}|');
  assert.equal(r.header.type, 'ATTR');
  assert.deepEqual(r.payload, { key: 'Symbol' });

  const empty = parseLine('{"type":"COMPONENT","ticket":360,"id":"a5f3"}|||');
  assert.equal(empty.header.type, 'COMPONENT');
  assert.equal(empty.payload, null);

  assert.equal(parseLine('not a record'), null);
});

test('行格式：往返一致', () => {
  const line = formatLine({ type: 'ATTR', ticket: 3, id: 'e1' }, { key: 'Symbol' });
  assert.equal(line, '{"type":"ATTR","ticket":3,"id":"e1"}||{"key":"Symbol"}|');
  assert.equal(formatLine({ type: 'X' }, null), '{"type":"X"}|||');
});

test('文档切分：库文档与设计文档分离', () => {
  const project = loadProject(FIXTURE);
  const sheet = project.sheets[0];

  assert.equal(sheet.title, 'P1');
  assert.equal(sheet.file, 'sch/Schematic1/P1.esch2');

  // 文件里混着 57 个库文档 + 1 个设计页
  assert.equal(sheet.documents.length, 58);
  assert.equal(sheet.doc.uuid, sheet.uuid, '设计页 uuid 必须与 .eprj3 清单一致');
  assert.equal(sheet.doc.docType, 'SCH_PAGE');

  const libraryDocs = sheet.documents.filter((d) => d !== sheet.doc);
  assert.equal(libraryDocs.length, 57);
  assert.ok(libraryDocs.every((d) => d.docType !== 'SCH_PAGE'));
});

test('语义提取：294 个 BOM 器件，与官方参考工程一致', () => {
  const project = loadProject(FIXTURE);
  const components = extractComponents(project.sheets[0].doc);
  const bom = bomComponents(components);

  assert.equal(bom.length, 294);

  const designators = bom.map((c) => c.designator);
  assert.equal(new Set(designators).size, 294, '位号必须唯一');

  const r1 = bom.find((c) => c.designator === 'R1');
  assert.ok(r1, '应能找到 R1');
  assert.equal(r1.footprint, '0402');
  assert.equal(r1.value, '5.1kΩ', 'Name 是模板表达式时应回落到 Value');
  assert.equal(r1.supplierPart, 'C25905', 'R1 应有立创编号');

  // 官方验收清单：256 颗 LED + 2 颗 HT16K33A + CH32V203C8T6 + 12 MHz 晶振
  // + USB-C + 保险丝 + ME6211 + LSM6DS3TR-C + 三个按键 + 1×4 SWD 排针
  const prefixCount = {};
  for (const c of bom) {
    const m = /^([A-Za-z]+)/.exec(c.designator);
    prefixCount[m[1]] = (prefixCount[m[1]] || 0) + 1;
  }
  assert.equal(prefixCount.LED, 256, '32×8 点阵 = 256 颗 LED');
  assert.equal(prefixCount.U, 5, 'HT16K33A×2 + CH32V203C8T6 + ME6211 + LSM6DS3TR-C');
  assert.equal(prefixCount.Y, 1, '12 MHz 晶振');
  assert.equal(prefixCount.SW, 3, 'RESET / BOOT / MODE 三个按键');
  assert.equal(prefixCount.F, 1, '0.75 A 自恢复保险丝');
  assert.equal(prefixCount.J, 2, 'USB-C 与 1×4 SWD 排针');
});
