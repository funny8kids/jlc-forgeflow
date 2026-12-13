const info = await eda.dmt_Project.getCurrentProjectInfo();
const mine = info.data.find((b) => b.schematic);
const pages = mine.schematic.page || [];
const pg = pages[pages.length - 1];
const tab = await eda.dmt_EditorControl.openDocument(pg.uuid);
await eda.dmt_EditorControl.waitForDocumentReady(tab, 60000);
await new Promise((r) => setTimeout(r, 1500));
const toB64 = async (file) => {
  const buf = new Uint8Array(await file.arrayBuffer());
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < buf.length; i += CH) s += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
  return { name: file.name || '', size: buf.length, b64: btoa(s) };
};
const out = { page: pg.name };
const mode = (__CLI__.args ?? {}).mode ?? 'all';
if (mode !== 'pdf') {
const png = await eda.sch_ManufactureData.getPngFile('P16_OFFICIAL', { width: 2480, height: 1748 });
out.png = png ? await toB64(png) : null;
}
if (mode !== 'png') {
const pdf = await eda.sch_ManufactureData.getExportDocumentFile('P16_OFFICIAL', 'PDF', undefined, 'Current Schematic Page');
out.pdf = pdf ? await toB64(pdf) : null;
}
return out;
