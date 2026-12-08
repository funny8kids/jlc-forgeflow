const $ = (id) => document.getElementById(id);

const state = {
  roots: [],
  project: null,
  kind: 'eprj3',
  summary: null,
  view: 'schematic',
  sheetIndex: 0,
  pcbIndex: 0,
  geometry: null,
  baseline: null,
  selectedId: null,
  view_: { x: 0, y: 0, scale: 1 },
  svgSize: { w: 0, h: 0 },
};

const NET_PALETTE = [
  '#4ea1ff', '#7ee0c0', '#ffb454', '#ff6b6b', '#c792ea',
  '#f78c6c', '#82aaff', '#c3e88d', '#ffcb6b', '#89ddff',
];

function setStatus(msg) {
  $('status-msg').textContent = msg;
}

async function api(path) {
  const res = await fetch(path);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

function netColorMap(wires) {
  const names = [...new Set(wires.map((w) => w.net).filter(Boolean))].sort();
  return new Map(names.map((n, i) => [n, NET_PALETTE[i % NET_PALETTE.length]]));
}

/* ---------- 工程树 ---------- */

async function loadRoots() {
  setStatus('正在扫描工程目录…');
  const data = await api('/api/roots');
  state.roots = data.roots;

  const tree = $('project-tree');
  tree.innerHTML = '';
  let total = 0;

  for (const root of data.roots) {
    const head = document.createElement('div');
    head.className = 'tree-root';
    head.textContent = `${root.label} · ${root.path}`;
    tree.appendChild(head);

    if (!root.projects.length) {
      const empty = document.createElement('div');
      empty.className = 'tree-empty';
      empty.textContent = '该目录下没有 .eprj3 工程';
      tree.appendChild(empty);
      continue;
    }

    for (const p of root.projects) {
      total++;
      const item = document.createElement('div');
      item.className = 'tree-item';
      item.dataset.path = p.path;
      const isLive = p.kind === 'eprj2';
      item.innerHTML = `<span>${p.name}</span><span class="tag${isLive ? ' tag-live' : ''}">${isLive ? '实时' : 'eprj3'}</span>`;
      item.addEventListener('click', () => selectProject(p.path, item, p.kind));
      tree.appendChild(item);
    }
  }

  $('project-count').textContent = String(total);
  setStatus(`发现 ${total} 个工程`);
}

async function selectProject(path, itemEl, kind = 'eprj3') {
  document.querySelectorAll('.tree-item').forEach((e) => e.classList.remove('active'));
  itemEl?.classList.add('active');

  state.project = path;
  state.kind = kind;
  state.selectedId = null;
  setStatus(kind === 'eprj2' ? '正在通过嘉立创 EDA 实时提取（.eprj2 无法离线解析）…' : '正在解析工程…');

  const base = kind === 'eprj2' ? '/api/live/project' : '/api/project';
  const summary = await api(`${base}?project=${encodeURIComponent(path)}`);
  state.summary = summary;

  // 工程里可能有多页（含重建遗留的空页），默认选中器件最多的那一页
  let best = 0;
  let bestCount = -1;
  summary.sheets.forEach((sheet, i) => {
    const n = sheet.bomComponents ?? 0;
    if (n > bestCount) { bestCount = n; best = i; }
  });
  state.sheetIndex = best;

  renderSummary(summary);
  renderSheetTabs(summary);

  await loadView();
  await refreshDiff();
  setStatus(`已载入 ${summary.name}`);
  setStep(state.baseline && state.baseline !== path ? 4 : 2);
}

function renderSummary(s) {
  const el = $('project-summary');
  el.classList.remove('empty');

  const sheet = s.sheets[state.sheetIndex] ?? s.sheets[0] ?? {};
  const pcb = s.pcbs.find((x) => x.tracks > 0) ?? s.pcbs[0] ?? {};

  const stat = (n, l) => `<div class="stat"><div class="n">${n ?? 0}</div><div class="l">${l}</div></div>`;
  el.innerHTML = `
    <div class="stat-grid">
      ${stat(sheet.bomComponents, 'BOM 器件')}
      ${stat(sheet.wires, '导线')}
      ${stat(sheet.nets, '网络')}
      ${stat(pcb.tracks, 'PCB 走线')}
      ${stat(pcb.vias, 'PCB 过孔')}
      ${stat(pcb.bomComponents, 'PCB 器件')}
    </div>
    <dl class="kv">
      <dt>工程名</dt><dd>${s.name}</dd>
      <dt>原理图页</dt><dd>${s.sheets.map((x) => x.title).join(', ') || '—'}</dd>
      <dt>PCB</dt><dd>${s.pcbs.map((x) => x.title).join(', ') || '—'}</dd>
      <dt>原理图源文件</dt><dd class="mono">${sheet.file ?? '—'}</dd>
      <dt>文件内文档数</dt><dd>${sheet.documentsInFile ?? '—'}（库文档 + 设计页）</dd>
      <dt>PCB 源文件</dt><dd class="mono">${pcb.file ?? '—'}</dd>
      <dt>路径</dt><dd class="mono">${s.file}</dd>
    </dl>`;
}

function renderSheetTabs(s) {
  const tabs = $('sheet-tabs');
  tabs.innerHTML = '';
  if (state.view !== 'schematic') return;

  s.sheets.forEach((sheet, i) => {
    const t = document.createElement('div');
    t.className = `tab${i === state.sheetIndex ? ' active' : ''}`;
    t.textContent = `${sheet.title} · ${sheet.bomComponents ?? 0} 器件`;
    t.addEventListener('click', async () => {
      state.sheetIndex = i;
      renderSheetTabs(s);
      renderSummary(s);
      await loadView();
    });
    tabs.appendChild(t);
  });
}

/* ---------- 视图 ---------- */

async function loadView() {
  if (!state.project) return;
  if (state.view === 'pcb') await loadPcb();
  else await loadSchematic();
  fitToWindow();
}

function mountSvg(svgText) {
  const canvas = $('canvas');
  canvas.innerHTML = svgText;
  const svg = canvas.querySelector('svg');
  state.svgSize = { w: Number(svg.dataset.width), h: Number(svg.dataset.height) };
  svg.style.width = `${state.svgSize.w}px`;
  svg.style.height = `${state.svgSize.h}px`;
  bindSvgEvents(svg);
  return svg;
}

function endpoint(name) {
  return state.kind === 'eprj2' ? `/api/live/${name}` : `/api/${name}`;
}

async function loadSchematic() {
  const q = `project=${encodeURIComponent(state.project)}&sheet=${state.sheetIndex}`;
  const [geometry, svgRes] = await Promise.all([api(`${endpoint('geometry')}?${q}`), api(`${endpoint('svg')}?${q}`)]);

  state.geometry = geometry;
  state.selectedId = null;

  mountSvg(svgRes.svg);
  applyNetColors();
  renderBom();
  renderInspector(null);
}

async function loadPcb() {
  const q = `project=${encodeURIComponent(state.project)}&pcb=${state.pcbIndex}`;
  const [geometry, svgRes] = await Promise.all([api(`${endpoint('pcb')}?${q}`), api(`${endpoint('pcb/svg')}?${q}`)]);

  state.geometry = { components: geometry.components, wires: [], pcb: geometry };
  state.selectedId = null;

  mountSvg(svgRes.svg);
  renderBom();
  renderInspector(null);
}

function applyNetColors() {
  const svg = document.querySelector('#canvas svg.sch');
  if (!svg || !state.geometry?.wires) return;
  const on = $('toggle-nets').checked;
  const map = on ? netColorMap(state.geometry.wires) : null;

  svg.querySelectorAll('g.wire').forEach((g) => {
    const net = g.dataset.net;
    const color = map && net ? map.get(net) : null;
    g.querySelectorAll('line.seg').forEach((l) => {
      l.style.stroke = color ?? '';
    });
  });
}

function bindSvgEvents(svg) {
  svg.querySelectorAll('g.comp').forEach((g) => {
    g.addEventListener('click', (ev) => {
      ev.stopPropagation();
      selectComponent(g.dataset.id, false);
    });
    g.addEventListener('mouseenter', () => {
      const d = g.dataset.designator || '(无位号)';
      $('status-hover').textContent = `${d} · ${g.dataset.value || '—'} · ${g.dataset.footprint || '—'}`;
    });
  });

  svg.addEventListener('mouseleave', () => {
    $('status-hover').textContent = '—';
  });
}

function selectComponent(id, center) {
  state.selectedId = id;
  const svg = document.querySelector('#canvas svg');
  if (svg) {
    svg.querySelectorAll('g.comp.selected').forEach((g) => g.classList.remove('selected'));
    const g = svg.querySelector(`g.comp[data-id="${CSS.escape(id)}"]`);
    g?.classList.add('selected');
    if (g && center) {
      const bbox = g.getBBox();
      const rect = $('canvas').getBoundingClientRect();
      state.view_.x = rect.width / 2 - (bbox.x + bbox.width / 2) * state.view_.scale;
      state.view_.y = rect.height / 2 - (bbox.y + bbox.height / 2) * state.view_.scale;
      applyView();
    }
  }

  document.querySelectorAll('.bom-row').forEach((r) => {
    r.classList.toggle('active', r.dataset.id === id);
  });

  renderInspector(state.geometry.components.find((c) => c.id === id) ?? null);
}

function renderInspector(c) {
  const el = $('inspector');
  if (!c) {
    el.className = 'inspector empty';
    el.textContent = '点击图中的器件或下方清单';
    return;
  }
  el.className = 'inspector';

  const pins = c.pins ?? [];
  const pinRows = pins.length
    ? pins
        .map((p) => `<span class="pin-chip${p.net ? '' : ' pin-free'}">${p.pinId}${p.net ? ` · ${p.net}` : ' · 悬空'}</span>`)
        .join('')
    : '<span class="muted">当前视图无引脚数据</span>';

  el.innerHTML = `
    <dl class="kv">
      <dt>位号</dt><dd>${c.designator ?? '—'}</dd>
      <dt>值</dt><dd>${c.value ?? '—'}</dd>
      <dt>封装</dt><dd>${c.footprint ?? '—'}</dd>
      <dt>厂商料号</dt><dd class="mono">${c.manufacturerPart ?? '—'}</dd>
      <dt>立创编号</dt><dd class="mono">${c.supplierPart ?? '—'}</dd>
      <dt>坐标</dt><dd class="mono">${c.x}, ${c.y}</dd>
      <dt>旋转/镜像</dt><dd class="mono">${c.rotation ?? c.angle ?? 0}° / ${c.mirror ? '是' : '否'}</dd>
      <dt>图元 ID</dt><dd class="mono">${c.id}</dd>
    </dl>
    <div class="sub">引脚网络（${pins.filter((p) => p.net).length}/${pins.length} 已连接）</div>
    <div class="pin-list">${pinRows}</div>`;
}

/* ---------- BOM ---------- */

function renderBom() {
  const filter = $('bom-filter').value.trim().toLowerCase();
  const list = state.geometry.components
    .filter((c) => c.designator)
    .filter((c) => {
      if (!filter) return true;
      return [c.designator, c.value, c.footprint, c.supplierPart, c.manufacturerPart]
        .some((v) => String(v ?? '').toLowerCase().includes(filter));
    })
    .sort((a, b) => a.designator.localeCompare(b.designator, 'en', { numeric: true }));

  $('bom-count').textContent = String(list.length);

  const el = $('bom');
  if (!list.length) {
    el.innerHTML = '<div class="bom-empty">没有匹配的器件</div>';
    return;
  }

  el.innerHTML = list
    .map(
      (c) => `<div class="bom-row" data-id="${c.id}">
        <span class="d">${c.designator}</span>
        <span class="v">${c.value ?? '—'}</span>
        <span class="f">${c.footprint ?? '—'}</span>
      </div>`,
    )
    .join('');

  el.querySelectorAll('.bom-row').forEach((r) => {
    r.addEventListener('click', () => selectComponent(r.dataset.id, true));
  });
}

/* ---------- 语义比对 ---------- */

async function refreshDiff() {
  const el = $('diff');
  const badge = $('diff-badge');

  if (!state.baseline) {
    el.className = 'diff empty';
    el.textContent = '点击顶部「设为对比基准」，再载入另一个工程即可比对';
    badge.textContent = '—';
    return;
  }
  if (state.baseline === state.project) {
    el.className = 'diff empty';
    el.textContent = '当前工程就是基准，请载入另一个工程';
    badge.textContent = '0';
    return;
  }

  if (state.kind === 'eprj2') {
    el.className = 'diff empty';
    el.textContent = '.eprj2 工程暂不支持语义比对（文档内容为私有压缩，无法离线解析）';
    badge.textContent = '—';
    return;
  }

  const d = await api(
    `/api/diff?before=${encodeURIComponent(state.baseline)}&after=${encodeURIComponent(state.project)}`,
  );
  const s = d.summary;
  const total = s.added + s.removed + s.electrical + s.placement + s.connectivity;
  badge.textContent = String(total);

  if (!total) {
    el.className = 'diff empty';
    el.textContent = '两个工程在语义上完全一致（无器件、电气、布局或连接变化）';
    return;
  }

  el.className = 'diff';
  const section = (title, cls, rows) =>
    rows.length
      ? `<div class="diff-sec ${cls}"><div class="diff-h">${title} · ${rows.length}</div>${rows.join('')}</div>`
      : '';

  const fmtChange = (c) => `<div class="chg"><span class="lbl">${c.label}</span><span class="old">${c.before ?? '∅'}</span><span class="arrow">→</span><span class="new">${c.after ?? '∅'}</span></div>`;

  el.innerHTML = `
    ${section('新增器件', 'd-add', d.added.map((x) => `<div class="row"><b>${x.designator}</b> ${x.value ?? ''} ${x.footprint ?? ''}</div>`))}
    ${section('删除器件', 'd-del', d.removed.map((x) => `<div class="row"><b>${x.designator}</b> ${x.value ?? ''} ${x.footprint ?? ''}</div>`))}
    ${section('电气变更', 'd-elec', d.electrical.map((x) => `<div class="row"><b>${x.designator}</b>${x.changes.map(fmtChange).join('')}</div>`))}
    ${section('连接变更', 'd-conn', d.connectivity.map((x) => `<div class="row"><b>${x.designator}</b>${x.pinChanges.map((p) => `<div class="chg"><span class="lbl">${p.pinId}</span><span class="old">${p.before ?? '悬空'}</span><span class="arrow">→</span><span class="new">${p.after ?? '悬空'}</span></div>`).join('')}</div>`))}
    ${section('布局变更', 'd-place', d.placement.map((x) => `<div class="row"><b>${x.designator}</b>${x.changes.map(fmtChange).join('')}</div>`))}
    ${section('新增网络', 'd-add', d.netsAdded.map((n) => `<div class="row mono">${n}</div>`))}
    ${section('删除网络', 'd-del', d.netsRemoved.map((n) => `<div class="row mono">${n}</div>`))}
    <div class="diff-foot">线段 ${s.segmentsBefore} → ${s.segmentsAfter} · 基准 ${d.before.bomComponents} 器件 / 当前 ${d.after.bomComponents} 器件</div>`;
}

/* ---------- 视图控制 ---------- */

function applyView() {
  const svg = document.querySelector('#canvas svg');
  if (!svg) return;
  svg.style.transform = `translate(${state.view_.x}px, ${state.view_.y}px) scale(${state.view_.scale})`;
  $('zoom-label').textContent = `${Math.round(state.view_.scale * 100)}%`;
}

function fitToWindow() {
  const rect = $('canvas').getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const svg = document.querySelector('#canvas svg');
  if (!svg) return;

  // 按实际内容（走线 / 导线 / 器件）自适应，忽略占满整页的图框，
  // 否则窄视口下会被缩到看不清。
  let content = null;
  const groups = [...svg.querySelectorAll(':scope > g')].filter((g) => g.getBBox().width > 0);
  if (groups.length) {
    const boxes = groups.map((g) => g.getBBox());
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    content = {
      x,
      y,
      width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
      height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
    };
  }

  const box = content && content.width > 0 && content.height > 0
    ? content
    : { x: 0, y: 0, width: state.svgSize.w, height: state.svgSize.h };

  const pad = 32;
  const scale = Math.min(
    (rect.width - pad) / box.width,
    (rect.height - pad) / box.height,
  );
  state.view_.scale = Math.max(0.04, Math.min(scale, 8));
  state.view_.x = (rect.width - box.width * state.view_.scale) / 2 - box.x * state.view_.scale;
  state.view_.y = (rect.height - box.height * state.view_.scale) / 2 - box.y * state.view_.scale;
  applyView();
}

function setupCanvasInteractions() {
  const canvas = $('canvas');
  let dragging = false;
  let start = { x: 0, y: 0 };

  canvas.addEventListener('mousedown', (e) => {
    if (e.target.closest('g.comp')) return;
    dragging = true;
    canvas.classList.add('dragging');
    start = { x: e.clientX - state.view_.x, y: e.clientY - state.view_.y };
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    state.view_.x = e.clientX - start.x;
    state.view_.y = e.clientY - start.y;
    applyView();
  });

  window.addEventListener('mouseup', () => {
    dragging = false;
    canvas.classList.remove('dragging');
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      const next = Math.max(0.02, Math.min(state.view_.scale * factor, 60));

      state.view_.x = mx - ((mx - state.view_.x) / state.view_.scale) * next;
      state.view_.y = my - ((my - state.view_.y) / state.view_.scale) * next;
      state.view_.scale = next;
      applyView();
    },
    { passive: false },
  );

  window.addEventListener('resize', () => applyView());
}

/* ---------- EDA 状态 ---------- */

async function loadEdaStatus() {
  const el = $('eda-status');
  try {
    const d = await api('/api/eda/doctor');
    if (!d.available) {
      el.className = 'pill pill-bad';
      el.textContent = 'EDA CLI 不可用';
      return;
    }
    const ok = d.connected && d.versionMatch;
    el.className = `pill ${ok ? 'pill-ok' : 'pill-bad'}`;
    el.textContent = ok ? `EDA 已连接 · ${d.bridgeVersion}` : `EDA 未连接 · ${d.endpoint ?? ''}`;
  } catch {
    el.className = 'pill pill-bad';
    el.textContent = 'EDA CLI 不可用';
  }
}

/* ---------- 启动 ---------- */

$('btn-reload').addEventListener('click', async () => {
  await loadRoots();
  await loadEdaStatus();
});

$('btn-baseline').addEventListener('click', async () => {
  if (!state.project) {
    setStatus('请先载入一个工程');
    return;
  }
  state.baseline = state.project;
  setStep(3);
  setStatus('已设为对比基准，请载入另一个工程');
  await refreshDiff();
});

$('btn-fit').addEventListener('click', fitToWindow);
$('toggle-nets').addEventListener('change', applyNetColors);
$('bom-filter').addEventListener('input', renderBom);

document.querySelectorAll('#view-tabs .tab').forEach((tab) => {
  tab.addEventListener('click', async () => {
    document.querySelectorAll('#view-tabs .tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    state.view = tab.dataset.view;
    renderSheetTabs(state.summary ?? { sheets: [] });
    await loadView();
  });
});

setupCanvasInteractions();
loadRoots().catch((e) => setStatus(`载入失败：${e.message}`));
loadEdaStatus();

/* ---------- 质量门禁 ---------- */

$('btn-gate').addEventListener('click', async () => {
  if (!state.project) {
    setStatus('请先载入一个工程');
    return;
  }
  const el = $('gate');
  const badge = $('gate-badge');
  el.className = 'gate';
  el.textContent = '正在通过嘉立创 EDA 执行 ERC / DRC，请稍候…';
  badge.textContent = '…';
  setStatus('门禁执行中…');

  try {
    const g = await api(`/api/gate?project=${encodeURIComponent(state.project)}`);
    const erc = g.erc ?? {};
    const drc = g.drc ?? {};
    badge.textContent = g.gate.blocked ? '阻断' : '通过';

    const viol = (list) =>
      (list ?? [])
        .slice(0, 20)
        .map((v) => `<div class="gate-viol">${v.rule ?? ''} ${v.type ?? ''} · ${v.primitives ?? ''}</div>`)
        .join('');

    el.className = 'gate';
    el.innerHTML = `
      <div class="${g.gate.blocked ? 'gate-block' : 'gate-pass'}">${g.gate.blocked ? '✕ 门禁阻断' : '✓ 门禁通过'} · ${g.gate.reason}</div>
      <div class="gate-row"><span class="k">工程</span><span>${g.project?.name ?? '—'} / ${g.project?.pcb ?? '—'}</span></div>
      <div class="gate-row"><span class="k">ERC</span><span>${erc.error ? `错误：${erc.error}` : `${erc.passed ? '通过' : '未通过'} · ${erc.violations ?? 0} 项`}</span></div>
      <div class="gate-row"><span class="k">DRC</span><span>${drc.error ? `错误：${drc.error}` : `${drc.passed ? '通过' : '未通过'} · ${drc.violations ?? 0} 项`}</span></div>
      ${viol(erc.details)}${viol(drc.details)}`;
    setStatus(g.gate.blocked ? '门禁阻断：存在未清零违规' : '门禁通过');
  } catch (e) {
    el.className = 'gate';
    el.innerHTML = `<div class="gate-block">门禁执行失败</div><div class="muted">${e.message}</div>`;
    badge.textContent = '错误';
    setStatus(`门禁失败：${e.message}`);
  }
});


/* ---------- 流程引导 ---------- */

function setStep(n) {
  document.querySelectorAll('#stepper .step').forEach((el) => {
    const k = Number(el.dataset.step);
    el.classList.toggle('done', k < n);
    el.classList.toggle('current', k === n);
  });
}

/* ---------- 快捷键 ---------- */

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  const k = e.key.toLowerCase();
  if (k === '1') document.querySelector('#view-tabs .tab[data-view="schematic"]').click();
  else if (k === '2') document.querySelector('#view-tabs .tab[data-view="pcb"]').click();
  else if (k === 'f') fitToWindow();
  else if (k === 'b') $('btn-baseline').click();
  else if (k === 'g') $('btn-gate').click();
  else if (k === 'r') $('btn-reload').click();
  else if (k === '/') { e.preventDefault(); $('bom-filter').focus(); }
});

setStep(1);


/* ---------- 窄屏面板切换 ---------- */

function setPane(name) {
  document.querySelectorAll('.mnav').forEach((b) => b.classList.toggle('active', b.dataset.pane === name));
  document.querySelector('.panel-left').classList.toggle('m-active', name === 'left');
  document.querySelector('.panel-center').classList.toggle('m-active', name === 'center');
  document.querySelector('.panel-right').classList.toggle('m-active', name === 'right');
  if (name === 'center') setTimeout(fitToWindow, 60);
}

document.querySelectorAll('.mnav').forEach((b) => {
  b.addEventListener('click', () => setPane(b.dataset.pane));
});

// 载入工程后自动切到画布，符合「选工程 → 看图」的操作顺序
const _select = selectProject;
selectProject = async function (...args) {
  await _select(...args);
  if (window.innerWidth <= 560) setPane('center');
};

setPane(window.innerWidth <= 560 ? 'left' : 'center');
