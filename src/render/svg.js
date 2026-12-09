import { geometryBounds, transformPoint } from '../semantic/geometry.js';

const DEG = Math.PI / 180;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 图纸坐标 y 轴向上，SVG y 轴向下，统一在这里翻转。
export function renderSchematicSvg(geometry, options = {}) {
  const { highlight = null, netColors = null, padding = 40 } = options;
  const b = geometryBounds(geometry);
  const width = b.maxX - b.minX + padding * 2;
  const height = b.maxY - b.minY + padding * 2;
  const sx = (x) => (x - b.minX + padding).toFixed(2);
  const sy = (y) => (b.maxY - y + padding).toFixed(2);

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}" ` +
      `class="sch" data-width="${width.toFixed(2)}" data-height="${height.toFixed(2)}">`,
  );
  parts.push('<rect x="0" y="0" width="100%" height="100%" class="bg"/>');

  parts.push('<g class="wires">');
  for (const w of geometry.wires) {
    const color = netColors?.get(w.net) ?? null;
    const cls = w.net ? 'wire' : 'wire wire-unnamed';
    parts.push(`<g class="${cls}" data-wire="${esc(w.id)}" data-net="${esc(w.net)}">`);
    for (const s of w.segments) {
      parts.push(
        `<line x1="${sx(s.x1)}" y1="${sy(s.y1)}" x2="${sx(s.x2)}" y2="${sy(s.y2)}"` +
          (color ? ` stroke="${color}"` : '') +
          ' class="seg"/>',
      );
    }
    parts.push('</g>');
  }
  parts.push('</g>');

  parts.push('<g class="components">');
  for (const c of geometry.components) {
    const isHit = highlight?.has(c.designator) ?? false;
    const cls = ['comp', isHit ? 'comp-hit' : '', c.designator ? '' : 'comp-nobom'].filter(Boolean).join(' ');
    parts.push(
      `<g class="${cls}" data-id="${esc(c.id)}" data-designator="${esc(c.designator)}" ` +
        `data-value="${esc(c.value)}" data-footprint="${esc(c.footprint)}" ` +
        `data-part="${esc(c.manufacturerPart)}" data-lcsc="${esc(c.supplierPart)}">`,
    );

    const bbox = c.symbol?.bbox;
    if (bbox && c.x !== null) {
      const corners = [
        transformPoint(bbox[0], bbox[1], c),
        transformPoint(bbox[2], bbox[1], c),
        transformPoint(bbox[2], bbox[3], c),
        transformPoint(bbox[0], bbox[3], c),
      ];
      const pts = corners.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ');
      parts.push(`<polygon points="${pts}" class="body"/>`);
    }

    for (const pin of c.symbol?.pins ?? []) {
      if (c.x === null) continue;
      const tail = transformPoint(pin.x, pin.y, c);
      const pr = (pin.rotation ?? 0) * DEG;
      const head = transformPoint(pin.x - pin.length * Math.cos(pr), pin.y - pin.length * Math.sin(pr), c);
      parts.push(`<line x1="${sx(head.x)}" y1="${sy(head.y)}" x2="${sx(tail.x)}" y2="${sy(tail.y)}" class="pin"/>`);
    }

    if (c.x !== null && c.designator && !c.unnumbered) {
      parts.push(`<text x="${sx(c.x)}" y="${sy(c.y)}" class="ref" dy="-6">${esc(c.designator)}</text>`);
    }
    parts.push('</g>');
  }
  parts.push('</g>');

  // 网络标签：没有它就看不出连接关系
  parts.push('<g class="netlabels">');
  for (const l of geometry.netLabels ?? []) {
    parts.push(`<text x="${sx(l.x)}" y="${sy(l.y)}" class="netlabel" dy="3">${esc(l.net)}</text>`);
  }
  parts.push('</g>');

  parts.push('</svg>');
  return parts.join('\n');
}
