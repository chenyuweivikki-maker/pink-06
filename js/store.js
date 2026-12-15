/* 我的老六 · 本地存储、截图附件与备份 */

import {
  APP_NAME,
  APP_VERSION,
  STORAGE_KEY,
  defaultState,
  normalizeState,
  todayYMD,
} from './data.js';

const AI_CONFIG_KEY = 'pink06.ai.v1';
const DEFAULT_AI_CONFIG = { key: '', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' };
const DB_NAME = 'pink06-media';
const DB_STORE = 'files';
const DB_VERSION = 1;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_BACKUP_BYTES = 150 * 1024 * 1024;

let dbPromise = null;

/* ---------- localStorage ---------- */

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: defaultState(), fresh: true, warning: '' };
    const parsed = JSON.parse(raw);
    return { state: normalizeState(parsed), fresh: false, warning: '' };
  } catch (error) {
    console.warn('读取本地数据失败', error);
    return {
      state: defaultState(),
      fresh: true,
      warning: '本地数据读取失败，已从空白账本开始。旧数据仍保留在浏览器里。',
    };
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error('保存本地数据失败', error);
    return false;
  }
}

/* AI 配置单独存放，避免进入账本备份。 */
export function loadAIConfig() {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      ...DEFAULT_AI_CONFIG,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
      key: String(parsed?.key || '').trim(),
      baseUrl: String(parsed?.baseUrl || DEFAULT_AI_CONFIG.baseUrl).replace(/\/+$/, ''),
      model: String(parsed?.model || DEFAULT_AI_CONFIG.model),
    };
  } catch (error) {
    console.warn('读取 AI 配置失败', error);
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function saveAIConfig(config) {
  try {
    const current = loadAIConfig();
    const next = {
      ...current,
      key: String(config?.key || '').trim(),
      baseUrl: String(config?.baseUrl || current.baseUrl).replace(/\/+$/, ''),
      model: String(config?.model || current.model),
    };
    localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(next));
    return next;
  } catch (error) {
    console.error('保存 AI 配置失败', error);
    return null;
  }
}

export function clearAIConfig() {
  try {
    localStorage.removeItem(AI_CONFIG_KEY);
  } catch (error) {
    console.warn('移除 AI 配置失败', error);
  }
}

export function stateSizeText(state) {
  try {
    const bytes = new Blob([JSON.stringify(state)]).size;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  } catch {
    return '—';
  }
}

/* ---------- IndexedDB 截图附件 ---------- */

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('当前浏览器不支持本地图片存储'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('图片仓库打开失败'));
    request.onblocked = () => reject(new Error('图片仓库被其他页面占用'));
  }).catch((error) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

async function withStore(mode, operation) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, mode);
    const store = tx.objectStore(DB_STORE);
    let request;
    try {
      request = operation(store);
    } catch (error) {
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error || new Error('图片仓库操作失败'));
    tx.onabort = () => reject(tx.error || new Error('图片仓库操作已取消'));
    if (request) {
      request.onerror = () => {
        // transaction.onerror 会给出最终错误；这里只是防止未处理异常。
      };
    }
  });
}

export async function putFile(file) {
  await withStore('readwrite', (store) => store.put(file));
  return file;
}

export async function getFile(id) {
  if (!id) return null;
  return withStore('readonly', (store) => store.get(id));
}

export async function deleteFile(id) {
  if (!id) return;
  await withStore('readwrite', (store) => store.delete(id));
}

export async function clearFiles() {
  try {
    await withStore('readwrite', (store) => store.clear());
  } catch (error) {
    console.warn('清空图片失败', error);
  }
}

/* ---------- 图片压缩 ---------- */


/**
 * 将手机截图 / 照片压成适合本地保存的 JPEG，长边最多 1400px。
 * 图片只会保存在本机 IndexedDB，不上传。
 */
export async function compressImage(file, maxSide = 1400, quality = 0.8) {
  if (!file) throw new Error('没有选择图片');
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('单张图片不能超过 25MB');

  const objectURL = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('这张图片无法读取，换一张试试'));
      el.src = objectURL;
    });
    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    if (!sourceWidth || !sourceHeight) throw new Error('图片尺寸无效');
    const ratio = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
    const targetWidth = Math.max(1, Math.round(sourceWidth * ratio));
    const targetHeight = Math.max(1, Math.round(sourceHeight * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('当前设备无法处理图片');
    context.fillStyle = '#FFF7FA';
    context.fillRect(0, 0, targetWidth, targetHeight);
    context.drawImage(image, 0, 0, targetWidth, targetHeight);
    const blob = await new Promise((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality);
    });
    if (!blob) throw new Error('图片压缩失败');
    return {
      blob,
      width: targetWidth,
      height: targetHeight,
      name: String(file.name || '领克 App 截图').replace(/\.[^.]+$/, '') + '.jpg',
    };
  } finally {
    URL.revokeObjectURL(objectURL);
  }
}

/* ---------- 备份 / 恢复 ---------- */

export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('截图读取失败'));
    reader.readAsDataURL(blob);
  });
}

export function dataURLToBlob(dataURL) {
  const [head, body] = String(dataURL || '').split(',');
  if (!head || !body) throw new Error('截图数据无效');
  const mimeMatch = head.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function buildBackup(state) {
  const files = [];
  const seen = new Set();
  for (const expense of state.expenses) {
    for (const meta of expense.attachments || []) {
      if (seen.has(meta.id)) continue;
      seen.add(meta.id);
      try {
        const stored = await getFile(meta.id);
        if (stored?.blob) {
          files.push({
            id: meta.id,
            name: meta.name,
            type: stored.type || meta.type,
            size: stored.size || meta.size,
            createdAt: stored.createdAt || '',
            data: await blobToDataURL(stored.blob),
          });
        }
      } catch (error) {
        console.warn('备份时漏掉了一张截图', error);
      }
    }
  }
  return {
    app: 'pink06',
    format: 1,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    state,
    files,
  };
}

export async function backupToBlob(state) {
  const backup = await buildBackup(state);
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  return { blob, backup };
}

export function backupFileName() {
  return `${APP_NAME}-备份-${todayYMD()}.json`;
}

export async function parseBackupText(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('这个文件不是有效的备份文件');
  }
  if (!raw || typeof raw !== 'object') throw new Error('备份内容为空');
  if (raw.app === 'pink06' && raw.state) {
    return {
      state: normalizeState(raw.state),
      files: Array.isArray(raw.files) ? raw.files : [],
      exportedAt: raw.exportedAt || '',
    };
  }
  // 兼容直接导出的 state JSON。
  if (raw.loan || raw.expenses || raw.vehicle) {
    return {
      state: normalizeState(raw),
      files: [],
      exportedAt: '',
    };
  }
  throw new Error('认不出这份备份，可能是别的 App 的文件');
}

export async function restoreFiles(files) {
  let restored = 0;
  let failed = 0;
  for (const item of files || []) {
    if (!item || !item.id || !item.data) {
      failed += 1;
      continue;
    }
    try {
      const blob = dataURLToBlob(item.data);
      await putFile({
        id: String(item.id),
        name: String(item.name || '领克 App 截图'),
        type: item.type || blob.type || 'image/jpeg',
        size: blob.size,
        blob,
        createdAt: item.createdAt || new Date().toISOString(),
      });
      restored += 1;
    } catch (error) {
      console.warn('恢复截图失败', error);
      failed += 1;
    }
  }
  return { restored, failed };
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function readPickedFile(file) {
  if (!file) throw new Error('没有选择文件');
  if (file.size > MAX_BACKUP_BYTES) throw new Error('备份文件超过 150MB，无法导入');
  return file.text();
}

export async function clearEverything() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(AI_CONFIG_KEY);
  } catch (error) {
    console.warn('清空本地记录失败', error);
  }
  await clearFiles();
}

