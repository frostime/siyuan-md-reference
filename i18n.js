const MESSAGES = {
  zh: {
    loading: '正在加载…',
    fatalTitle: 'Markdown Reference 加载失败',
    errNoBlockId: '无法获取当前挂件块 ID',
    errAssetNotManaged: 'custom-data-assets 指向了非 Markdown Reference 资源',
    errAssetMissing: '挂件引用的数据文件不存在',
    dragToReorder: '{title}（拖动可调整顺序）',
    titlePlaceholder: '标题',
    markdownPlaceholder: '粘贴 Markdown…',
    addFirst: '＋ 添加 Markdown 参考资料',
    cancel: '取消',
    save: '保存',
    new: '新建',
    copyMarkdown: '复制 Markdown',
    edit: '编辑',
    outline: '大纲',
    outlineCount: '{count} 项',
    expand: '展开',
    collapse: '折叠',
    close: '关闭',
    more: '更多',
    refreshTitle: '主题或字体设置变更后，重载挂件以应用新样式',
    reloadWidget: '重载挂件',
    deleteCurrent: '删除当前资料',
    reorderFailed: '排序失败：{message}',
    orderSaved: '顺序已保存',
    confirmSwitchUnsaved: '当前编辑尚未保存，确定切换吗？',
    confirmDiscardUnsaved: '当前编辑尚未保存，确定放弃吗？',
    defaultTitle: '参考资料 {index}',
    saving: '正在保存',
    untitled: '未命名',
    currentItemMissing: '当前资料不存在',
    saved: '已保存',
    saveFailed: '保存失败：{message}',
    confirmDelete: '删除“{title}”？',
    deleted: '已删除',
    deleteFailed: '删除失败：{message}',
    markdownCopied: 'Markdown 已复制',
    copyFailed: '复制失败：{message}',
    exportDataFile: '导出数据文件 (.json)',
    exportCurrentMd: '导出当前资料 (.md)',
    exportAllMd: '导出全部资料 (.md)',
    exportDialogTitle: '导出文件',
    exportFilterJson: 'JSON 文件',
    exportFilterMarkdown: 'Markdown 文件',
    exportSaved: '已导出：{filename}',
    exportStarted: '已开始下载：{filename}',
    exportFailed: '导出失败：{message}',
    nonJsonResponse: '{path} 返回了非 JSON 响应',
    requestFailed: '{path} 失败 ({status})',
    invalidManagedAssetPath: 'custom-data-assets 不是当前挂件管理的 JSON 资源',
    readAssetFailed: '读取资源失败 ({status})',
    uploadNonJson: '/api/asset/upload 返回了非 JSON 响应',
    uploadFailed: '资源上传失败 ({status})',
    uploadFailedFiles: '资源上传失败：{files}',
    uploadBadPath: '资源上传返回了异常路径',
    invalidData: 'Markdown Reference 数据格式无效',
    unsupportedSchema: '不支持的数据版本：{version}',
    ownerMismatch: '资源 ownerBlockId 与当前挂件不一致',
    katexLoadFailed: 'KaTeX 资源加载失败，无法渲染公式',
    luteUnavailable: '无法访问思源前端 Lute；当前版本不支持此挂件',
    markdownTooLarge: '单条 Markdown 超过 2 MiB，拒绝渲染',
  },
  en: {
    loading: 'Loading…',
    fatalTitle: 'Failed to load Markdown Reference',
    errNoBlockId: 'Unable to get the current widget block ID',
    errAssetNotManaged: 'custom-data-assets points to an asset not managed by Markdown Reference',
    errAssetMissing: 'The data file referenced by the widget does not exist',
    dragToReorder: '{title} (drag to reorder)',
    titlePlaceholder: 'Title',
    markdownPlaceholder: 'Paste Markdown…',
    addFirst: '＋ Add Markdown Reference',
    cancel: 'Cancel',
    save: 'Save',
    new: 'New',
    copyMarkdown: 'Copy Markdown',
    edit: 'Edit',
    outline: 'Outline',
    outlineCount: '{count} items',
    expand: 'Expand',
    collapse: 'Collapse',
    close: 'Close',
    more: 'More',
    refreshTitle: 'Reload the widget to apply theme or font changes',
    reloadWidget: 'Reload widget',
    deleteCurrent: 'Delete current reference',
    reorderFailed: 'Failed to reorder: {message}',
    orderSaved: 'Order saved',
    confirmSwitchUnsaved: 'The current edit has not been saved. Switch anyway?',
    confirmDiscardUnsaved: 'The current edit has not been saved. Discard it?',
    defaultTitle: 'Reference {index}',
    saving: 'Saving',
    untitled: 'Untitled',
    currentItemMissing: 'The current item does not exist',
    saved: 'Saved',
    saveFailed: 'Save failed: {message}',
    confirmDelete: 'Delete “{title}”?',
    deleted: 'Deleted',
    deleteFailed: 'Delete failed: {message}',
    markdownCopied: 'Markdown copied',
    copyFailed: 'Copy failed: {message}',
    exportDataFile: 'Export data file (.json)',
    exportCurrentMd: 'Export current reference (.md)',
    exportAllMd: 'Export all references (.md)',
    exportDialogTitle: 'Export file',
    exportFilterJson: 'JSON file',
    exportFilterMarkdown: 'Markdown file',
    exportSaved: 'Exported: {filename}',
    exportStarted: 'Download started: {filename}',
    exportFailed: 'Export failed: {message}',
    nonJsonResponse: '{path} returned a non-JSON response',
    requestFailed: '{path} failed ({status})',
    invalidManagedAssetPath: 'custom-data-assets is not a JSON asset managed by this widget',
    readAssetFailed: 'Failed to read asset ({status})',
    uploadNonJson: '/api/asset/upload returned a non-JSON response',
    uploadFailed: 'Asset upload failed ({status})',
    uploadFailedFiles: 'Asset upload failed: {files}',
    uploadBadPath: 'Asset upload returned an invalid path',
    invalidData: 'Invalid Markdown Reference data format',
    unsupportedSchema: 'Unsupported data version: {version}',
    ownerMismatch: 'Asset ownerBlockId does not match the current widget',
    katexLoadFailed: 'Failed to load KaTeX resources; cannot render formulas',
    luteUnavailable: "Unable to access SiYuan's frontend Lute; this version does not support this widget",
    markdownTooLarge: 'Markdown item exceeds 2 MiB and cannot be rendered',
  },
};

let messages = MESSAGES.zh;

function detectLanguage() {
  let lang = '';
  try {
    lang = window.parent?.siyuan?.config?.lang || '';
  } catch {
    // 跨域或非思源环境时回退到浏览器语言。
  }
  if (!lang) {
    try {
      lang = navigator.language || '';
    } catch {
      // ignore
    }
  }
  if (!lang) return 'zh';
  return /^zh(?:[-_]|$)/i.test(lang) ? 'zh' : 'en';
}

export function initI18n() {
  messages = MESSAGES[detectLanguage()] || MESSAGES.zh;
}

export function t(key, vars) {
  let text = messages[key] ?? MESSAGES.en[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}
