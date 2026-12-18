import { t } from './i18n.js';

const ATTR_KEY = 'custom-data-assets';
/* 首次加载时把块高度抬到舒适阅读的下限。
   用 custom- 属性记住已修过，之后用户手动缩小不再回弹。 */
const MIN_HEIGHT_ATTR = 'custom-mdr-min-height';
const MIN_HEIGHT_PX = 420;
const ASSET_DIR = '/assets/md-references/';
const ASSET_PREFIX = 'assets/md-references/';
const SCHEMA_VERSION = 1;

async function apiJson(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(t('nonJsonResponse', { path }));
  }
  if (!response.ok || !json || json.code !== 0) {
    throw new Error(json?.msg || t('requestFailed', { path, status: response.status }));
  }
  return json.data;
}

export async function getBlockAttrs(blockId) {
  return apiJson('/api/attr/getBlockAttrs', { id: blockId });
}

export async function ensureMinBlockHeight(blockId, attrs) {
  if (String(attrs?.[MIN_HEIGHT_ATTR] || '') === '1') return false;
  const style = String(attrs?.style || '');
  const heightMatch = style.match(/(^|;)\s*height\s*:\s*([\d.]+)(px)?\s*(;|$)/i);
  if (heightMatch && parseFloat(heightMatch[2]) >= MIN_HEIGHT_PX) return false;
  const newStyle = heightMatch
    ? style.replace(heightMatch[0], `${heightMatch[1]}height:${MIN_HEIGHT_PX}px;`)
    : `${style ? `${style.replace(/;\s*$/, '')}; ` : ''}height:${MIN_HEIGHT_PX}px;`;
  await apiJson('/api/attr/setBlockAttrs', {
    id: blockId,
    attrs: {
      style: newStyle,
      [MIN_HEIGHT_ATTR]: '1',
    },
  });
  return true;
}

export function getAssetPathFromAttrs(attrs) {
  return String(attrs?.[ATTR_KEY] || '').trim();
}

export function isManagedAssetPath(path) {
  return typeof path === 'string'
    && path.startsWith(ASSET_PREFIX)
    && path.endsWith('.json')
    && !path.includes('..');
}

export async function readAsset(assetPath) {
  if (!isManagedAssetPath(assetPath)) {
    throw new Error(t('invalidManagedAssetPath'));
  }
  const response = await fetch('/api/file/getFile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: `/data/${assetPath}` }),
  });

  if (response.ok) return response.text();

  const text = await response.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  if (json?.code === 404) return null;
  throw new Error(json?.msg || t('readAssetFailed', { status: response.status }));
}

async function uploadDataAsset(blockId, data) {
  const filename = `${blockId}.json`;
  const form = new FormData();
  form.append('assetsDirPath', ASSET_DIR);
  form.append(
    'file[]',
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }),
    filename,
  );

  const response = await fetch('/api/asset/upload', { method: 'POST', body: form });
  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(t('uploadNonJson'));
  }
  if (!response.ok || !json || json.code !== 0) {
    throw new Error(json?.msg || t('uploadFailed', { status: response.status }));
  }

  const errFiles = json.data?.errFiles || [];
  if (errFiles.length) throw new Error(t('uploadFailedFiles', { files: errFiles.join(', ') }));
  const succMap = json.data?.succMap || {};
  const assetPath = String(succMap[filename] || Object.values(succMap)[0] || '');
  if (!isManagedAssetPath(assetPath)) throw new Error(t('uploadBadPath'));
  return assetPath;
}

async function bindAsset(blockId, assetPath) {
  await apiJson('/api/attr/setBlockAttrs', {
    id: blockId,
    attrs: { [ATTR_KEY]: assetPath },
  });
}

export async function saveData(blockId, data) {
  // 先确认块存在，再上传。避免刚插入的 Widget 尚未进入块树时产生孤儿写入。
  await getBlockAttrs(blockId);

  // 上传新版本；不覆盖、不主动删除旧 asset。
  const assetPath = await uploadDataAsset(blockId, data);

  // 自定义块属性必须使用 custom- 前缀。
  await bindAsset(blockId, assetPath);
  return assetPath;
}

export function createEmptyData(blockId) {
  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    ownerBlockId: blockId,
    createdAt: now,
    updatedAt: now,
    items: [],
  };
}

export function normalizeData(value, blockId) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.items)) {
    throw new Error(t('invalidData'));
  }
  if (Number(value.schemaVersion) !== SCHEMA_VERSION) {
    throw new Error(t('unsupportedSchema', { version: value.schemaVersion }));
  }
  if (String(value.ownerBlockId || '') !== blockId) {
    throw new Error(t('ownerMismatch'));
  }

  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    ownerBlockId: blockId,
    createdAt: String(value.createdAt || now),
    updatedAt: String(value.updatedAt || value.createdAt || now),
    items: value.items.map(item => ({
      id: String(item?.id || newItemId()),
      title: String(item?.title || t('untitled')),
      markdown: String(item?.markdown || ''),
      createdAt: String(item?.createdAt || now),
      updatedAt: String(item?.updatedAt || item?.createdAt || now),
    })),
  };
}

export function newItemId() {
  return crypto.randomUUID?.() || `item-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
