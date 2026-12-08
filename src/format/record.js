// 嘉立创 EDA .eprj3 源文件的行格式：{header}||{payload}|
// payload 为空时整行以 `|||` 结尾。

const SEP = '||';

export function parseLine(line) {
  const i = line.indexOf(SEP);
  if (i < 0) return null;

  const header = JSON.parse(line.slice(0, i));
  const rest = line.slice(i + SEP.length);
  const body = rest.endsWith('|') ? rest.slice(0, -1) : rest;

  return { header, payload: body === '' ? null : JSON.parse(body) };
}

export function formatLine(header, payload) {
  const body = payload === null || payload === undefined ? '' : JSON.stringify(payload);
  return `${JSON.stringify(header)}${SEP}${body}|`;
}
