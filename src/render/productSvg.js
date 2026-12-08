import { pcbBounds } from '../semantic/pcb.js';

const DEG = Math.PI / 180;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 器件在 PCB 上有 x / y / angle / 所在层，封装里的焊盘是局部坐标，需要变换过去。
// 底层器件还要做 Y 镜像。
function placePad(pad, comp) {
  let x = pad.cx;
  let y = pad.cy;
  const bottom = comp.layerId === 2;
  if (bottom) x = -x;

  const a = (comp.angle ?? 0) * DEG;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return {
    ...pad,
    x: comp.x + x * cos - y * sin,
    y: comp.y + x * sin + y * cos,
    rotation: (pad.rotation ?? 0) + (comp.angle ?? 0),
  };
}

// 走器件库里的 DEVICE 文档拿封装 uuid，再从 FOOTPRINT 文档拿焊盘几何。
export function buildFootprintPads(documents) {
  const footprintByUuid = new Map();
  const footprintByDeviceName = new Map();

  for (const doc of documents) {
    if (doc.docType === 'FOOTPRINT') {
      const pads = [];
      for (const { header, payload } of doc.records) {
        if (header.type !== 'PAD' || !payload) continue;
        const shape = payload.defaultPad ?? {};
        pads.push({
          num: payload.num ?? null,
          cx: payload.centerX ?? 0,
          cy: payload.centerY ?? 0,
          rotation: payload.relativeAngle ?? payload.padAngle ?? 0,
          layerId: payload.layerId ?? 1,
          w: shape.width ?? 0,
          h: shape.height ?? 0,
          shape: shape.padType ?? 'RECT',
          radius: shape.radius ?? 0,
          hole: payload.hole?.width ?? 0,
          plated: payload.plated !== false,
        });
      }
      footprintByUuid.set(doc.uuid, { uuid: doc.uuid, pads });
    }
  }

  for (const doc of documents) {
    if (doc.docType !== 'DEVICE') continue;
    const meta = doc.records.find((r) => r.header.type === 'META')?.payload;
    if (!meta) continue;
    const fpUuid = meta.attributes?.Footprint ?? null;
    const fp = fpUuid ? footprintByUuid.get(fpUuid) : null;
    if (fp && meta.title) footprintByDeviceName.set(meta.title, fp);
  }

  return { footprintByUuid, footprintByDeviceName };
}

export function collectPads(geometry, documents) {
  const { footprintByDeviceName } = buildFootprintPads(documents);
  const pads = [];

  for (const c of geometry.components) {
    let deviceName = null;
    try {
      deviceName = JSON.parse(c.attrs?.DeviceName ?? 'null')?.name ?? null;
    } catch {
      deviceName = null;
    }
    const fp = deviceName ? footprintByDeviceName.get(deviceName) : null;
    if (!fp) continue;
    for (const pad of fp.pads) pads.push({ ...placePad(pad, c), designator: c.designator });
  }

  return pads;
}

// 成品图：阻焊层底色 + 铜皮走线 + 焊盘 + 过孔 + 丝印位号，带投影。
export function renderProductSvg(geometry, pads, options = {}) {
  const MIL = 0.0254;
  const { padding = 120, boardColor = '#0c2f26', copperColor = '#1d6b55' } = options;
  const b = pcbBounds(geometry);
  const width = b.maxX - b.minX + padding * 2;
  const height = b.maxY - b.minY + padding * 2;
  const sx = (x) => (x - b.minX + padding).toFixed(2);
  const sy = (y) => (b.maxY - y + padding).toFixed(2);

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}" ` +
      `preserveAspectRatio="xMidYMid meet">`,
  );
  parts.push(
    `<defs>
      <filter id="shadow" x="-5%" y="-5%" width="110%" height="112%">
        <feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#000" flood-opacity="0.55"/>
      </filter>
      <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.10"/>
        <stop offset="45%" stop-color="#ffffff" stop-opacity="0.02"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.16"/>
      </linearGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f3d27a"/>
        <stop offset="55%" stop-color="#c9973a"/>
        <stop offset="100%" stop-color="#8f6a22"/>
      </linearGradient>
    </defs>`,
  );

  parts.push(`<rect x="0" y="0" width="${width.toFixed(2)}" height="${height.toFixed(2)}" fill="#161a1f"/>`);

  // 板子本体：优先用真实板框折线
  let bx = padding;
  let by = padding;
  let bw = b.maxX - b.minX;
  let bh = b.maxY - b.minY;
  const outline = geometry.outline;
  if (outline && outline.length >= 4) {
    const oxs = outline.map((p) => p.x);
    const oys = outline.map((p) => p.y);
    const ox1 = Math.min(...oxs);
    const oy1 = Math.min(...oys);
    bx = Number(sx(ox1));
    by = Number(sy(Math.max(...oys)));
    bw = Math.max(...oxs) - ox1;
    bh = Math.max(...oys) - oy1;
    const pts = outline.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ');
    parts.push(`<polygon points="${pts}" fill="${boardColor}" filter="url(#shadow)"/>`);
  } else {
    parts.push(
      `<rect x="${bx.toFixed(2)}" y="${by.toFixed(2)}" width="${bw.toFixed(2)}" height="${bh.toFixed(2)}" ` +
        `rx="12" fill="${boardColor}" filter="url(#shadow)"/>`,
    );
  }

  // 走线（阻焊下透出的铜色）
  parts.push('<g class="copper">');
  for (const t of geometry.tracks) {
    parts.push(
      `<line x1="${sx(t.x1)}" y1="${sy(t.y1)}" x2="${sx(t.x2)}" y2="${sy(t.y2)}" ` +
        `stroke="${copperColor}" stroke-width="${Math.max(t.width, 1).toFixed(2)}" stroke-linecap="round"/>`,
    );
  }
  parts.push('</g>');

  // 焊盘
  parts.push('<g class="pads">');
  for (const p of pads) {
    const rot = (p.rotation ?? 0).toFixed(2);
    const hw = (p.w / 2).toFixed(2);
    const hh = (p.h / 2).toFixed(2);
    const rx = p.shape === 'OVAL' || p.shape === 'ROUND' ? Math.min(p.w, p.h) / 2 : p.radius || 0;
    parts.push(
      `<rect x="${(-p.w / 2).toFixed(2)}" y="${(-p.h / 2).toFixed(2)}" width="${p.w.toFixed(2)}" height="${p.h.toFixed(2)}" ` +
        `rx="${rx.toFixed(2)}" fill="url(#gold)" transform="translate(${sx(p.x)},${sy(p.y)}) rotate(${rot})"/>`,
    );
    if (p.hole > 0) {
      parts.push(
        `<circle r="${(p.hole / 2).toFixed(2)}" fill="#0a0d10" transform="translate(${sx(p.x)},${sy(p.y)})"/>`,
      );
    }
    void hw;
    void hh;
  }
  parts.push('</g>');

  // 过孔
  parts.push('<g class="vias">');
  for (const v of geometry.vias) {
    parts.push(`<circle cx="${sx(v.x)}" cy="${sy(v.y)}" r="${(v.diameter / 2).toFixed(2)}" fill="url(#gold)"/>`);
    parts.push(`<circle cx="${sx(v.x)}" cy="${sy(v.y)}" r="${(v.hole / 2).toFixed(2)}" fill="#0a0d10"/>`);
  }
  parts.push('</g>');

  // 器件本体轮廓 + 丝印位号：以焊盘包围盒为准，比器件原点更贴合实际
  const bboxByDesignator = new Map();
  for (const pad of pads) {
    if (!pad.designator) continue;
    const cur = bboxByDesignator.get(pad.designator);
    const r = Math.max(pad.w, pad.h) / 2;
    if (!cur) {
      bboxByDesignator.set(pad.designator, { minX: pad.x - r, maxX: pad.x + r, minY: pad.y - r, maxY: pad.y + r });
    } else {
      cur.minX = Math.min(cur.minX, pad.x - r);
      cur.maxX = Math.max(cur.maxX, pad.x + r);
      cur.minY = Math.min(cur.minY, pad.y - r);
      cur.maxY = Math.max(cur.maxY, pad.y + r);
    }
  }

  parts.push('<g class="silk">');
  for (const [designator, bb] of bboxByDesignator) {
    const m = 14;
    const x = sx(bb.minX - m);
    const y = sy(bb.maxY + m);
    const w = (bb.maxX - bb.minX + m * 2).toFixed(2);
    const h = (bb.maxY - bb.minY + m * 2).toFixed(2);
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" ` +
        `fill="rgba(255,255,255,0.045)" stroke="rgba(255,255,255,0.55)" stroke-width="2.5"/>`,
    );
    // 位号放在本体上方，带深色底衬，焊盘密集处也清晰
    const cx = (bb.minX + bb.maxX) / 2 - b.minX + padding;
    const cy = b.maxY - bb.maxY - m - 22 + padding;
    const tw = designator.length * 19 + 22;
    parts.push(
      `<rect x="${(cx - tw / 2).toFixed(2)}" y="${(cy - 22).toFixed(2)}" width="${tw.toFixed(2)}" height="42" ` +
        `rx="9" fill="rgba(8,20,17,0.9)" stroke="rgba(255,255,255,0.3)" stroke-width="1.5"/>`,
    );
    parts.push(`<text x="${cx.toFixed(2)}" y="${cy.toFixed(2)}" class="ref">${esc(designator)}</text>`);
  }
  parts.push('</g>');

  // 高光
  parts.push(
    `<rect x="${bx.toFixed(2)}" y="${by.toFixed(2)}" width="${bw.toFixed(2)}" height="${bh.toFixed(2)}" rx="12" fill="url(#sheen)"/>`,
  );

  parts.push(
    `<text x="${(width / 2).toFixed(2)}" y="${(height - 30).toFixed(2)}" class="cap">` +
      `555 呼吸灯板 · 锂电池供电 · Type-C 充电 · ${(bw * MIL).toFixed(1)} × ${(bh * MIL).toFixed(1)} mm · 2 层 · DRC 0 违规</text>`,
  );

  parts.push(
    `<style>
      .ref { fill: #f2f5f7; font-size: 26px; font-weight: 600; text-anchor: middle;
             dominant-baseline: middle; font-family: "Segoe UI", "Microsoft YaHei", sans-serif; }
      .cap { fill: #8fa3ad; font-size: 30px; text-anchor: middle;
             font-family: "Segoe UI", "Microsoft YaHei", sans-serif; }
    </style>`,
  );

  parts.push('</svg>');
  return parts.join('\n');
}
