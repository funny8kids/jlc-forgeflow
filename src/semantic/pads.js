// 封装焊盘提取：从器件库的 DEVICE / FOOTPRINT 文档拿到焊盘几何，
// 再按 PCB 上器件的坐标、角度与所在层变换到板级坐标。
// 这是数据层，渲染（成品图）与电气复核（引脚-网络关联）都用它。

const DEG = Math.PI / 180;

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
