import { applyHostThemeOnce, getWidgetBlockId, syncHostStyles } from './host.js';
import { initI18n, t } from './i18n.js';
import {
  createEmptyData,
  getAssetPathFromAttrs,
  getBlockAttrs,
  ensureMinBlockHeight,
  isManagedAssetPath,
  newItemId,
  normalizeData,
  readAsset,
  saveData,
} from './storage.js';
import { buildAllMarkdown, safeFilename, saveExportFile } from './exporter.js';
import { renderMarkdown } from './renderer.js';

initI18n();
const app = document.getElementById('app');
app.textContent = t('loading');
const state = {
  blockId: '',
  assetPath: '',
  data: null,
  activeId: '',
  editing: false,
  editMode: '',
  draftTitle: '',
  draftMarkdown: '',
  dirty: false,
  saving: false,
  exporting: false,
  toastTimer: 0,
  tabsScroll: 0,
  menuOpen: false,
  outlineOpen: false,
  outline: [],
  outlineTotal: 0,
  activeHeadingId: '',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const ICONS = {
  add: '<path d="M12 5v14M5 12h14"/>',
  refresh: '<path d="M20 5v6h-6"/><path d="M20.5 11a8.5 8.5 0 1 0-1.2 5.4"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  outline: '<path d="M4 6h.01M4 12h.01M4 18h.01M9 6h11M9 12h11M9 18h11"/>',
  edit: '<path d="M4 20h4L20 8a2.83 2.83 0 0 0-4-4L4 16v4Z"/><path d="M13.5 5.5l5 5"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  json: '<path d="M9 4c-2 0-2.5 1-2.5 2.5v2C6.5 10 6 11 4 11c2 0 2.5 1 2.5 2.5v2C6.5 17 7 18 9 18"/><path d="M15 4c2 0 2.5 1 2.5 2.5v2c0 1.5.5 2.5 2.5 2.5-2 0-2.5 1-2.5 2.5v2c0 1.5-.5 2.5-2.5 2.5"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/><path d="M10 12h4M10 16h4"/>',
  files: '<path d="M8 3h9l3 3v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M4 7v12a2 2 0 0 0 2 2h10"/><path d="M15 3v4h4"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
}

function iconButton(action, label) {
  return `<button class="icon-btn" data-action="${action}" title="${label}" aria-label="${label}">${icon(action)}</button>`;
}

function currentItem() {
  return state.data.items.find(item => item.id === state.activeId) || state.data.items[0] || null;
}

function toast(message, error = false) {
  clearTimeout(state.toastTimer);
  app.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = `toast${error ? ' error' : ''}`;
  el.textContent = message;
  app.appendChild(el);
  state.toastTimer = setTimeout(() => el.remove(), error ? 5000 : 1800);
}

async function load() {
  // 先注入宿主样式（含主题变量与编辑器字号规则），再走变量桥接兕底。
  syncHostStyles();
  applyHostThemeOnce();
  state.blockId = getWidgetBlockId();
  if (!state.blockId) throw new Error(t('errNoBlockId'));

  const attrs = await getBlockAttrs(state.blockId);
  const assetPath = getAssetPathFromAttrs(attrs);
  state.assetPath = assetPath;
  // 抬高度失败不影响数据加载。
  await ensureMinBlockHeight(state.blockId, attrs).catch(() => {});

  if (!assetPath) {
    state.data = createEmptyData(state.blockId);
  } else {
    if (!isManagedAssetPath(assetPath)) {
      throw new Error(t('errAssetNotManaged'));
    }
    const raw = await readAsset(assetPath);
    if (raw === null) throw new Error(t('errAssetMissing'));
    state.data = normalizeData(JSON.parse(raw), state.blockId);
  }

  state.activeId = state.data.items[0]?.id || '';
  await render();
}

async function render() {
  const item = currentItem();
  if (item && !state.activeId) state.activeId = item.id;
  state.menuOpen = false;
  // 重建 DOM 会丢滚动位置；tab 多到溢出时切一下资料就会莫名跳回开头。
  const prevTabs = app.querySelector('.tabs');
  if (prevTabs) state.tabsScroll = prevTabs.scrollLeft;

  const tabs = state.data.items.map(entry => `
    <button class="tab${entry.id === state.activeId ? ' active' : ''}"
      draggable="true" data-action="select" data-id="${escapeHtml(entry.id)}"
      title="${escapeHtml(t('dragToReorder', { title: entry.title }))}">
      ${escapeHtml(entry.title)}
    </button>`).join('');

  let body;
  let outlinePanel = '';
  state.outline = [];
  state.outlineTotal = 0;
  state.activeHeadingId = '';
  if (state.editing) {
    body = `
      <div class="editor">
        <input id="titleInput" class="title-input" value="${escapeHtml(state.draftTitle)}" placeholder="${t('titlePlaceholder')}">
        <textarea id="markdownInput" class="markdown-input" spellcheck="false" placeholder="${t('markdownPlaceholder')}">${escapeHtml(state.draftMarkdown)}</textarea>
      </div>`;
  } else if (item) {
    let html;
    try {
      const rendered = await renderMarkdown(item.markdown);
      html = rendered.html;
      state.outline = buildOutlineTree(rendered.outline);
      state.outlineTotal = rendered.outline.length;
      state.activeHeadingId = rendered.outline[0]?.id || '';
    } catch (error) {
      html = `<div class="render-error">${escapeHtml(error.message)}</div>`;
    }
    body = `<article id="preview" class="preview b3-typography">${html || '<p></p>'}</article>`;
    if (state.outline.length) outlinePanel = outlinePanelHtml();
  } else {
    body = `<div class="empty"><button class="btn primary" data-action="add">${t('addFirst')}</button></div>`;
  }

  const outlineButton = state.outline.length
    ? `<button class="icon-btn${state.outlineOpen ? ' active' : ''}" data-action="outline" title="${t('outline')}" aria-label="${t('outline')}" aria-expanded="${state.outlineOpen}">${icon('outline')}</button>`
    : '';

  const actions = state.editing
    ? `<button class="btn" data-action="cancel">${t('cancel')}</button><button class="btn primary" data-action="save">${t('save')}</button>`
    : item
      ? `${iconButton('add', t('new'))}${iconButton('edit', t('edit'))}<span class="sep"></span>${iconButton('copy', t('copyMarkdown'))}${outlineButton}${moreMenu()}`
      : iconButton('add', t('new'));

  app.innerHTML = `
    <header class="topbar">
      <div class="tabs">${tabs}</div>
      ${actions}
    </header>
    <div class="content-wrap">
      <main class="content">${body}</main>
      ${outlinePanel}
    </div>`;
  app.setAttribute('aria-busy', 'false');
  const tabsEl = app.querySelector('.tabs');
  if (tabsEl) tabsEl.scrollLeft = state.tabsScroll;
  bindEvents();
}

/* ---------- 大纲：标题 → 层级树 → 折叠列表 / 跳转 / 滚动高亮 ---------- */

function buildOutlineTree(entries) {
  const root = { level: 0, depth: -1, children: [] };
  const stack = [root];
  for (const entry of entries) {
    const node = { ...entry, depth: 0, collapsed: false, children: [] };
    while (stack.length > 1 && stack[stack.length - 1].level >= node.level) stack.pop();
    const parent = stack[stack.length - 1];
    parent.children.push(node);
    node.depth = parent.depth + 1;
    stack.push(node);
  }
  /* 默认展开到 h3：h3 及更深的有子项节点默认折叠，h4 起初始隐藏。 */
  const applyDefaultCollapsed = nodes => {
    for (const node of nodes) {
      node.collapsed = node.children.length > 0 && node.level >= 3;
      applyDefaultCollapsed(node.children);
    }
  };
  applyDefaultCollapsed(root.children);
  return root.children;
}

function findOutlineNode(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findOutlineNode(node.children, id);
    if (found) return found;
  }
  return null;
}

function outlineListHtml(nodes) {
  return nodes.map(node => {
    const active = node.id === state.activeHeadingId;
    const foldLabel = t(node.collapsed ? 'expand' : 'collapse');
    const fold = node.children.length
      ? `<button class="outline-fold${node.collapsed ? ' collapsed' : ''}" data-outline-fold="${node.id}" title="${foldLabel}" aria-label="${foldLabel}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
      : '<span class="outline-fold-spacer"></span>';
    const row = `
      <div class="outline-row${active ? ' active' : ''}" role="treeitem" aria-level="${node.depth + 1}"
        data-outline-id="${node.id}" data-level="${node.level}" tabindex="0"
        title="${escapeHtml(node.text)}" style="padding-left:${6 + node.depth * 12}px">
        ${fold}<span class="outline-text">${escapeHtml(node.text)}</span>
      </div>`;
    return row + (node.collapsed ? '' : outlineListHtml(node.children));
  }).join('');
}

function outlinePanelHtml() {
  return `
    <aside id="outlinePanel" class="outline-panel" aria-label="${t('outline')}"${state.outlineOpen ? '' : ' hidden'}>
      <div class="outline-head">
        <span class="outline-title">${t('outline')}</span>
        <span class="outline-count">${t('outlineCount', { count: state.outlineTotal })}</span>
        <button class="outline-close" data-action="outlineClose" title="${t('close')}" aria-label="${t('close')}">×</button>
      </div>
      <div class="outline-body" id="outlineList">${outlineListHtml(state.outline)}</div>
    </aside>`;
}

function syncOutlinePanel() {
  const panel = document.getElementById('outlinePanel');
  if (panel) panel.hidden = !state.outlineOpen;
  const btn = app.querySelector('[data-action="outline"]');
  btn?.classList.toggle('active', state.outlineOpen);
  btn?.setAttribute('aria-expanded', String(state.outlineOpen));
  if (!state.outlineOpen) return;
  const activeRow = app.querySelector('.outline-row.active');
  if (activeRow) requestAnimationFrame(() => scrollOutlineRowIntoView(activeRow));
}

function scrollOutlineRowIntoView(row) {
  const body = document.getElementById('outlineList');
  if (!body) return;
  const rowRect = row.getBoundingClientRect();
  if (!rowRect.height) return;
  const bodyRect = body.getBoundingClientRect();
  if (rowRect.top < bodyRect.top) body.scrollTop -= (bodyRect.top - rowRect.top) + 6;
  else if (rowRect.bottom > bodyRect.bottom) body.scrollTop += (rowRect.bottom - bodyRect.bottom) + 6;
}

function jumpToHeading(id) {
  const contentEl = app.querySelector('.content');
  const target = document.getElementById(id);
  if (!contentEl || !target) return;
  const delta = target.getBoundingClientRect().top - contentEl.getBoundingClientRect().top;
  contentEl.scrollTo({ top: contentEl.scrollTop + delta - 12, behavior: 'smooth' });
}

function updateActiveHeading() {
  const contentEl = app.querySelector('.content');
  if (!contentEl) return;
  const headings = [...contentEl.querySelectorAll('.preview h1, .preview h2, .preview h3, .preview h4, .preview h5, .preview h6')];
  if (!headings.length) return;
  const threshold = contentEl.getBoundingClientRect().top + 24;
  let activeId = headings[0].id;
  for (const heading of headings) {
    if (heading.getBoundingClientRect().top <= threshold) activeId = heading.id;
    else break;
  }
  if (activeId === state.activeHeadingId) return;
  state.activeHeadingId = activeId;
  app.querySelectorAll('.outline-row').forEach(row => {
    row.classList.toggle('active', row.dataset.outlineId === activeId);
  });
  const activeRow = app.querySelector('.outline-row.active');
  if (activeRow) scrollOutlineRowIntoView(activeRow);
}

function onOutlineClick(event) {
  const fold = event.target.closest?.('[data-outline-fold]');
  if (fold) {
    const node = findOutlineNode(state.outline, fold.dataset.outlineFold);
    if (!node) return;
    node.collapsed = !node.collapsed;
    const list = document.getElementById('outlineList');
    if (list) list.innerHTML = outlineListHtml(state.outline);
    return;
  }
  const row = event.target.closest?.('[data-outline-id]');
  if (row) jumpToHeading(row.dataset.outlineId);
}

function onOutlineKeydown(event) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const row = event.target.closest?.('[data-outline-id]');
  if (!row || event.target.closest('[data-outline-fold]')) return;
  event.preventDefault();
  jumpToHeading(row.dataset.outlineId);
}

function moreMenu() {
  return `
    <div class="menu-wrap">
      <button class="icon-btn more" data-action="menu" title="${t('more')}" aria-label="${t('more')}"
        aria-haspopup="menu" aria-expanded="${state.menuOpen}">${icon('more')}</button>
      <div class="menu${state.menuOpen ? ' open' : ''}" role="menu">
        <button role="menuitem" data-action="exportJson">${icon('json')}${t('exportDataFile')}</button>
        <button role="menuitem" data-action="exportCurrentMd">${icon('file')}${t('exportCurrentMd')}</button>
        <button role="menuitem" data-action="exportAllMd">${icon('files')}${t('exportAllMd')}</button>
        <div class="menu-sep"></div>
        <button role="menuitem" data-action="refresh" title="${t('refreshTitle')}">${icon('refresh')}${t('reloadWidget')}</button>
        <button role="menuitem" class="danger" data-action="delete">${icon('trash')}${t('deleteCurrent')}</button>
      </div>
    </div>`;
}

function syncMenu() {
  app.querySelector('.menu')?.classList.toggle('open', state.menuOpen);
  app.querySelector('[data-action="menu"]')?.setAttribute('aria-expanded', String(state.menuOpen));
}

function closeMenu() {
  if (!state.menuOpen) return;
  state.menuOpen = false;
  syncMenu();
}

function bindEvents() {
  app.querySelectorAll('[data-action]').forEach(el => el.addEventListener('click', onAction));
  const tabsEl = app.querySelector('.tabs');
  tabsEl?.addEventListener('dragstart', onTabDragStart);
  tabsEl?.addEventListener('dragover', onTabDragOver);
  tabsEl?.addEventListener('dragend', onTabDragEnd);
  const contentEl = app.querySelector('.content');
  if (contentEl) {
    let scheduled = false;
    contentEl.addEventListener('scroll', () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        updateActiveHeading();
      });
    });
  }
  const outlineEl = document.getElementById('outlinePanel');
  outlineEl?.addEventListener('click', onOutlineClick);
  outlineEl?.addEventListener('keydown', onOutlineKeydown);
  document.getElementById('titleInput')?.addEventListener('input', event => {
    state.draftTitle = event.target.value;
    state.dirty = true;
  });
  const textarea = document.getElementById('markdownInput');
  textarea?.addEventListener('input', event => {
    state.draftMarkdown = event.target.value;
    state.dirty = true;
  });
  textarea?.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void saveEdit();
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      textarea.setRangeText('  ', start, end, 'end');
      state.draftMarkdown = textarea.value;
      state.dirty = true;
    }
  });
}

/* 拖动 tab 调整顺序：拖动过程中直接搬 DOM 节点（其他 tab 实时让位），
   松手时才把最终顺序写回数据并保存一次——每次保存都会上传一个新的 asset 文件。 */
let draggingTabId = '';

function tabElements() {
  return [...app.querySelectorAll('.tabs .tab')];
}

function onTabDragStart(event) {
  const tab = event.target.closest?.('.tab');
  if (!tab || state.saving) {
    event.preventDefault();
    return;
  }
  draggingTabId = tab.dataset.id;
  // Firefox 不 setData 就不启动拖拽；Chromium 无此行也照常，两行成本换跨浏览器一致。
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', draggingTabId);
  tab.classList.add('dragging');
}

function onTabDragOver(event) {
  if (!draggingTabId) return;
  // 不 preventDefault 则不允许 drop，光标会显示禁止图标。
  event.preventDefault();
  const dragged = tabElements().find(el => el.dataset.id === draggingTabId);
  const over = event.target.closest?.('.tab');
  if (!dragged || !over || over === dragged) return;
  const rect = over.getBoundingClientRect();
  // 越过中线才让位，避免指针停在缝隙处来回抖。
  if (event.clientX > rect.left + rect.width / 2) over.after(dragged);
  else over.before(dragged);
}

function onTabDragEnd() {
  tabElements().find(el => el.dataset.id === draggingTabId)?.classList.remove('dragging');
  const domIds = tabElements().map(el => el.dataset.id);
  draggingTabId = '';
  void applyTabOrder(domIds);
}

async function applyTabOrder(domIds) {
  const currentIds = state.data.items.map(item => item.id);
  if (domIds.length !== currentIds.length) return;
  if (domIds.every((id, index) => id === currentIds[index])) return;
  const byId = new Map(state.data.items.map(item => [item.id, item]));
  if (domIds.some(id => !byId.has(id))) return;

  const snapshot = structuredClone(state.data);
  state.data.items = domIds.map(id => byId.get(id));
  try {
    await persist();
  } catch (error) {
    state.data = snapshot;
    await render();
    toast(t('reorderFailed', { message: error.message }), true);
    return;
  }
  await render();
  toast(t('orderSaved'));
}

async function onAction(event) {
  const { action, id } = event.currentTarget.dataset;
  if (action === 'menu') {
    state.menuOpen = !state.menuOpen;
    syncMenu();
    return;
  }
  closeMenu();
  if (action === 'select') {
    if (state.editing && state.dirty && !confirm(t('confirmSwitchUnsaved'))) return;
    state.editing = false;
    state.editMode = '';
    state.dirty = false;
    state.activeId = id;
    render();
    return;
  }
  if (action === 'refresh') {
    window.location.reload();
    return;
  }
  if (action === 'outline') {
    state.outlineOpen = !state.outlineOpen;
    syncOutlinePanel();
    return;
  }
  if (action === 'outlineClose') {
    state.outlineOpen = false;
    syncOutlinePanel();
    return;
  }
  if (action === 'add') return add();
  if (action === 'edit') return edit();
  if (action === 'cancel') {
    state.editing = false;
    state.editMode = '';
    state.dirty = false;
    render();
    return;
  }
  if (action === 'save') return saveEdit();
  if (action === 'delete') return deleteItem();
  if (action === 'copy') return copyMarkdown();
  if (action === 'exportJson') return exportDataFile();
  if (action === 'exportCurrentMd') return exportCurrentItem();
  if (action === 'exportAllMd') return exportAllItems();
}

function add() {
  if (state.editing && state.dirty && !confirm(t('confirmDiscardUnsaved'))) return;
  state.draftTitle = t('defaultTitle', { index: state.data.items.length + 1 });
  state.draftMarkdown = '';
  state.editMode = 'new';
  state.editing = true;
  state.dirty = true;
  render();
  queueMicrotask(() => document.getElementById('markdownInput')?.focus());
}

function edit() {
  const item = currentItem();
  if (!item) return;
  state.draftTitle = item.title;
  state.draftMarkdown = item.markdown;
  state.editMode = 'existing';
  state.editing = true;
  state.dirty = false;
  render();
}

async function persist() {
  if (state.saving) throw new Error(t('saving'));
  state.saving = true;
  try {
    state.data.updatedAt = new Date().toISOString();
    state.assetPath = await saveData(state.blockId, state.data);
  } finally {
    state.saving = false;
  }
}

async function saveEdit() {
  if (state.saving) return;
  const snapshot = structuredClone(state.data);
  const oldActive = state.activeId;
  const now = new Date().toISOString();
  try {
    if (state.editMode === 'new') {
      const id = newItemId();
      state.data.items.push({
        id,
        title: state.draftTitle.trim() || t('untitled'),
        markdown: state.draftMarkdown,
        createdAt: now,
        updatedAt: now,
      });
      state.activeId = id;
    } else {
      const item = currentItem();
      if (!item) throw new Error(t('currentItemMissing'));
      item.title = state.draftTitle.trim() || t('untitled');
      item.markdown = state.draftMarkdown;
      item.updatedAt = now;
    }

    await persist();
    state.editing = false;
    state.editMode = '';
    state.dirty = false;
    await render();
    toast(t('saved'));
  } catch (error) {
    state.data = snapshot;
    state.activeId = oldActive;
    state.dirty = true;
    await render();
    toast(t('saveFailed', { message: error.message }), true);
  }
}

async function deleteItem() {
  const item = currentItem();
  if (!item || state.saving || !confirm(t('confirmDelete', { title: item.title }))) return;
  const snapshot = structuredClone(state.data);
  const oldActive = state.activeId;
  const index = state.data.items.findIndex(entry => entry.id === item.id);
  state.data.items.splice(index, 1);
  state.activeId = state.data.items[Math.min(index, state.data.items.length - 1)]?.id || '';
  try {
    await persist();
    await render();
    toast(t('deleted'));
  } catch (error) {
    state.data = snapshot;
    state.activeId = oldActive;
    await render();
    toast(t('deleteFailed', { message: error.message }), true);
  }
}

async function runExport(createFile) {
  if (state.exporting) return;
  state.exporting = true;
  try {
    const file = await createFile();
    const result = await saveExportFile(file);
    if (result.status === 'canceled') return;
    toast(t(result.status === 'saved' ? 'exportSaved' : 'exportStarted', { filename: file.filename }));
  } catch (error) {
    toast(t('exportFailed', { message: error.message }), true);
  } finally {
    state.exporting = false;
  }
}

function exportDataFile() {
  return runExport(async () => {
    if (!state.assetPath) throw new Error(t('errAssetMissing'));
    const raw = await readAsset(state.assetPath);
    if (raw === null) throw new Error(t('errAssetMissing'));
    return {
      filename: `md-reference-${state.blockId}.json`,
      content: raw,
      type: 'json',
    };
  });
}

function exportCurrentItem() {
  return runExport(() => {
    const item = currentItem();
    if (!item) throw new Error(t('currentItemMissing'));
    return {
      filename: `${safeFilename(item.title)}.md`,
      content: item.markdown,
      type: 'md',
    };
  });
}

function exportAllItems() {
  return runExport(() => {
    if (!state.data.items.length) throw new Error(t('currentItemMissing'));
    return {
      filename: `md-reference-${state.blockId}.md`,
      content: buildAllMarkdown(state.data.items),
      type: 'md',
    };
  });
}

async function copyMarkdown() {
  const item = currentItem();
  if (!item) return;
  try {
    await navigator.clipboard.writeText(item.markdown);
    toast(t('markdownCopied'));
  } catch (error) {
    toast(t('copyFailed', { message: error.message }), true);
  }
}

document.addEventListener('click', event => {
  if (state.menuOpen && !event.target.closest?.('.menu-wrap')) closeMenu();
  if (!state.outlineOpen) return;
  if (event.target.closest?.('#outlinePanel, [data-action="outline"]')) return;
  state.outlineOpen = false;
  syncOutlinePanel();
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  closeMenu();
  if (!state.outlineOpen) return;
  state.outlineOpen = false;
  syncOutlinePanel();
});

// 点击挂件外部时 iframe 内的 document 收不到 click，只能靠失焦收起菜单。
window.addEventListener('blur', closeMenu);

load().catch(error => {
  app.setAttribute('aria-busy', 'false');
  app.innerHTML = `<div class="fatal"><strong>${t('fatalTitle')}</strong><div>${escapeHtml(error.message)}</div></div>`;
});
