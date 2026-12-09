// 演示模式：?film=<scene> 自动执行到指定场景并叠加字幕，供无头浏览器逐帧截图。
// 只做「把界面驱动到某个状态」，不伪造任何数据——所有内容都来自真实接口。
import { $, state, loadRoots, selectProject } from './app.js';

const SCENES = {
  schematic: {
    caption: '① 选择工程 → 载入官方参考工程（294 器件 / 229 导线 / 74 网络）',
    project: 'prompt-badge-4layer',
    view: 'schematic',
  },
  pcb: {
    caption: '② 切换 PCB 视图 → 295 器件 / 2475 走线 / 380 过孔',
    project: 'prompt-badge-4layer',
    view: 'pcb',
  },
  baseline: {
    caption: '③ 设为对比基准 → 准备与改版工程比对',
    project: 'prompt-badge-4layer',
    view: 'schematic',
    baseline: true,
  },
  diff: {
    caption: '④ 载入改版 → 语义比对：U1 平移 50 单位，48 个引脚全部断开',
    project: 'prompt-badge-4layer-variant',
    view: 'schematic',
    baseline: 'prompt-badge-4layer',
  },
  gate: {
    caption: '⑤ 运行质量门禁 → 通过嘉立创 EDA 执行真实 ERC / DRC',
    project: 'prompt-badge-4layer',
    view: 'schematic',
    gate: true,
  },
  board: {
    caption: '真实任务：555 呼吸灯板（锂电池供电 + Type-C 充电）原理图',
    project: '555 Breathing LED v2',
    view: 'schematic',
  },
  'board-pcb': {
    caption: '555 呼吸灯板 PCB → DRC 0 违规 / 217 走线 / 12 过孔 / 飞线 0',
    project: '555 Breathing LED v2',
    view: 'pcb',
  },
};

function findProject(name) {
  for (const root of state.roots) {
    const hit = root.projects.find((p) => p.name === name);
    if (hit) return hit;
  }
  return null;
}

function showCaption(text) {
  let el = document.getElementById('film-caption');
  if (!el) {
    el = document.createElement('div');
    el.id = 'film-caption';
    document.body.appendChild(el);
  }
  el.textContent = text;
}

async function runFilm() {
  const params = new URLSearchParams(location.search);
  const id = params.get('film');
  const scene = SCENES[id];
  if (!scene) return;

  document.body.classList.add('film');
  showCaption(scene.caption);

  await loadRoots();
  const target = findProject(scene.project);
  if (!target) {
    showCaption(`未找到工程：${scene.project}`);
    document.title = 'ready';
    return;
  }

  if (scene.baseline && scene.baseline !== true) {
    const base = findProject(scene.baseline);
    if (base) state.baseline = base.path;
  }

  const itemEl = [...document.querySelectorAll('.tree-item')].find((e) => e.dataset.path === target.path);
  await selectProject(target.path, itemEl, target.kind);

  if (scene.view === 'pcb') {
    document.querySelector('#view-tabs .tab[data-view="pcb"]').click();
    await new Promise((r) => setTimeout(r, 6000));
  }

  if (scene.baseline === true) {
    $('btn-baseline').click();
    await new Promise((r) => setTimeout(r, 1500));
  }

  if (scene.gate) {
    $('btn-gate').click();
    // 门禁要打开编辑器会话并跑真实 ERC/DRC，给足时间
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const badge = $('gate-badge').textContent;
      if (badge !== '…' && badge !== '—') break;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }

  document.title = 'ready';
}

window.addEventListener('load', () => {
  runFilm().catch((e) => {
    showCaption(`演示模式出错：${e.message}`);
    document.title = 'ready';
  });
});
