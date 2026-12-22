import { t } from './i18n.js';

const MIME = {
  json: 'application/json;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
};

const EXTENSION = {
  json: 'json',
  md: 'md',
};

/* 桌面端思源主窗口启用了 Node；挂件同源，可以通过 parent 弹出原生保存对话框并写入文件。
   浏览器/移动端拿不到这条通道，退回 Blob 下载。 */
function getElectronBridge() {
  try {
    if (window.parent === window) return null;
    const require = window.parent.require;
    if (typeof require !== 'function') return null;
    const ipcRenderer = require('electron')?.ipcRenderer;
    const fs = require('fs');
    if (!ipcRenderer?.invoke || !fs?.promises?.writeFile) return null;
    return { ipcRenderer, fs };
  } catch {
    return null;
  }
}

function saveDialogFilters(type) {
  if (type === 'json') return [{ name: t('exportFilterJson'), extensions: ['json'] }];
  return [{ name: t('exportFilterMarkdown'), extensions: ['md', 'markdown'] }];
}

async function pickElectronSavePath(bridge, filename, type) {
  const chosen = await bridge.ipcRenderer.invoke('siyuan-get', {
    cmd: 'showSaveDialog',
    title: t('exportDialogTitle'),
    defaultPath: filename,
    filters: saveDialogFilters(type),
    properties: ['showOverwriteConfirmation'],
  });
  if (!chosen) throw new Error('showSaveDialog unavailable');
  if (chosen.canceled || !chosen.filePath) return '';

  const ext = EXTENSION[type];
  return /\.[a-z0-9]+$/i.test(chosen.filePath)
    ? chosen.filePath
    : `${chosen.filePath}.${ext}`;
}

function downloadInBrowser(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type: MIME[type] }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveExportFile({ filename, content, type }) {
  const bridge = getElectronBridge();
  if (bridge) {
    let filePath;
    try {
      filePath = await pickElectronSavePath(bridge, filename, type);
    } catch {
      // 调用不到原生对话框时退回浏览器下载。
    }
    if (filePath === '') return { status: 'canceled' };
    if (filePath) {
      await bridge.fs.promises.writeFile(filePath, content, 'utf8');
      return { status: 'saved' };
    }
  }
  downloadInBrowser(filename, content, type);
  return { status: 'downloaded' };
}

export function safeFilename(value) {
  const cleaned = String(value ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
  const limited = [...cleaned].slice(0, 100).join('').trim().replace(/[. ]+$/g, '');
  return limited || t('untitled');
}

export function buildAllMarkdown(items) {
  const sections = items.map(item => {
    const title = String(item?.title ?? '').replace(/\s+/g, ' ').trim() || t('untitled');
    const body = String(item?.markdown ?? '').replace(/\s+$/, '');
    return `# ${title}\n\n${body}`.trimEnd();
  });
  return `${sections.join('\n\n---\n\n')}\n`;
}
