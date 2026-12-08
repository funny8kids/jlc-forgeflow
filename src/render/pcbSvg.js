import { pcbBounds } from '../semantic/pcb.js';

const LAYER_COLORS = {
  TOP: '#ff5d5d',
  BOTTOM: '#4ea1ff',
  INNER1: '#7ee0c0',
  INNER2: '#ffb454',
  MULTILAYER: '#c792ea',
};

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function layerColor(layerId, layers) {
  const layer = layers.find((l) => l.id === layerId);
  const type = layer?.type ?? '';
  if (LAYER_COLORS[type]) return LAYER_COLORS[type];
  if (layer?.color) return layer.color;
  return '#8fa9c2';
}

export function renderPcbSvg(geometry, options = {}) {
  const { padding = 60, visibleLayers = null, highlightNet = null } = options;
  const b = pcbBounds(geometry);
  const width = b.maxX - b.minX + padding * 2;
  const height = b.maxY - b.minY + padding * 2;
  const sx = (x) => (x - b.minX + padding).toFixed(2);
  const sy = (y) => (b.maxY - y + padding).toFixed(2);

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}" ` +
      `class="pcb" data-width="${width.toFixed(2)}" data-height="${height.toFixed(2)}">`,
  );
  parts.push('<rect x="0" y="0" width="100%" height="100%" class="bg"/>');

  const show = (layerId) => !visibleLayers || visibleLayers.has(layerId);

  parts.push('<g class="tracks">');
  for (const t of geometry.tracks) {
    if (!show(t.layerId)) continue;
    const dim = highlightNet && t.net !== highlightNet;
    parts.push(
      `<line x1="${sx(t.x1)}" y1="${sy(t.y1)}" x2="${sx(t.x2)}" y2="${sy(t.y2)}" ` +
        `stroke="${layerColor(t.layerId, geometry.layers)}" stroke-width="${Math.max(t.width, 1).toFixed(2)}" ` +
        `class="track${dim ? ' dim' : ''}" data-net="${esc(t.net)}" data-layer="${t.layerId}"/>`,
    );
  }
  parts.push('</g>');

  parts.push('<g class="vias">');
  for (const v of geometry.vias) {
    const dim = highlightNet && v.net !== highlightNet;
    parts.push(
      `<circle cx="${sx(v.x)}" cy="${sy(v.y)}" r="${Math.max(v.diameter / 2, 2).toFixed(2)}" ` +
        `class="via${dim ? ' dim' : ''}" data-net="${esc(v.net)}"/>`,
    );
  }
  parts.push('</g>');

  parts.push('<g class="components">');
  for (const c of geometry.components) {
    if (c.x === null) continue;
    parts.push(
      `<g class="comp" data-id="${esc(c.id)}" data-designator="${esc(c.designator)}" ` +
        `data-value="${esc(c.value)}" data-footprint="${esc(c.footprint)}" data-lcsc="${esc(c.supplierPart)}">`,
    );
    parts.push(`<circle cx="${sx(c.x)}" cy="${sy(c.y)}" r="10" class="marker"/>`);
    if (c.designator) {
      parts.push(`<text x="${sx(c.x)}" y="${sy(c.y)}" class="ref" dy="-14">${esc(c.designator)}</text>`);
    }
    parts.push('</g>');
  }
  parts.push('</g>');

  parts.push('</svg>');
  return parts.join('\n');
}
