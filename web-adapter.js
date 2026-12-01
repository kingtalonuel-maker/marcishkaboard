// Browser polyfill for window.sboardAPI when running outside Electron (standalone HTML / hosted web)
(function initWebAdapter() {
  if (typeof window === 'undefined' || window.sboardAPI) return;

  const DB_NAME = 'marcishka-board-db';
  const DB_VERSION = 1;
  const STORE_NAME = 'autosave';
  const AUTOSAVE_KEY = 'boards-data';
  const LS_AUTOSAVE_KEY = 'marcishka_board_autosave_v1';

  let dbPromise = null;

  function openDatabase() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            try { db.close(); } catch {}
            dbPromise = null;
          };
          db.onclose = () => {
            dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => {
          dbPromise = null;
          resolve(null);
        };
        req.onblocked = () => {
          resolve(null);
        };
      } catch {
        dbPromise = null;
        resolve(null);
      }
    });

    return dbPromise;
  }

  async function idbGet(key) {
    const db = await openDatabase();
    if (!db) return undefined;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
  }

  async function idbPut(key, value) {
    const db = await openDatabase();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  function sanitizeFilename(name) {
    return String(name || 'MarcishkaBoard')
      .replace(/[\\/:*?"<>|]+/g, '_')
      .trim() || 'MarcishkaBoard';
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1500);
  }

  function dataUrlToBlob(dataUrl) {
    const str = String(dataUrl || '');
    const commaIdx = str.indexOf(',');
    if (!str.startsWith('data:') || commaIdx === -1) return null;
    const header = str.slice(5, commaIdx);
    const body = str.slice(commaIdx + 1);
    const mimeMatch = /^([^;]+)/.exec(header);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const isBase64 = /;base64$/i.test(header) || header.includes(';base64;');
    try {
      if (isBase64) {
        const bin = atob(body);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
          bytes[i] = bin.charCodeAt(i);
        }
        return new Blob([bytes], { type: mime });
      }
      return new Blob([decodeURIComponent(body)], { type: mime });
    } catch {
      return null;
    }
  }

  function pickFile(accept) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept || '';
      input.style.position = 'fixed';
      input.style.left = '-9999px';
      input.style.top = '-9999px';
      input.style.opacity = '0';

      let settled = false;
      let focusTimer = null;
      let hadBlur = false;

      const finish = (file) => {
        if (settled) return;
        settled = true;
        clearTimeout(focusTimer);
        window.removeEventListener('blur', onBlur);
        window.removeEventListener('focus', onFocus);
        input.removeEventListener('change', onChange);
        input.removeEventListener('cancel', onCancel);
        input.remove();
        resolve(file || null);
      };

      const onChange = () => {
        const file = input.files && input.files[0] ? input.files[0] : null;
        finish(file);
      };

      const onCancel = () => finish(null);
      const onBlur = () => { hadBlur = true; };
      const onFocus = () => {
        if (!hadBlur) return;
        clearTimeout(focusTimer);
        // Wait briefly because Chromium sometimes emits window.focus just before input.change
        focusTimer = setTimeout(() => {
          if (!settled) {
            const file = input.files && input.files[0] ? input.files[0] : null;
            finish(file);
          }
        }, 600);
      };

      input.addEventListener('change', onChange);
      input.addEventListener('cancel', onCancel);
      window.addEventListener('blur', onBlur);
      window.addEventListener('focus', onFocus);

      document.body.appendChild(input);
      input.click();
    });
  }

  function readFileAsText(file) {
    if (typeof file.text === 'function') return file.text();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('File read error'));
      reader.readAsText(file);
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('File read error'));
      reader.readAsDataURL(file);
    });
  }

  window.sboardAPI = {
    async loadAutosave() {
      const fromIdb = await idbGet(AUTOSAVE_KEY);
      if (fromIdb && typeof fromIdb === 'object') {
        return fromIdb;
      }
      try {
        const raw = localStorage.getItem(LS_AUTOSAVE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      } catch {}
      return null;
    },

    async saveAutosave(data) {
      const idbOk = await idbPut(AUTOSAVE_KEY, data);
      if (idbOk) {
        try { localStorage.removeItem(LS_AUTOSAVE_KEY); } catch {}
        return true;
      }
      try {
        localStorage.setItem(LS_AUTOSAVE_KEY, JSON.stringify(data));
        return true;
      } catch {
        return false;
      }
    },

    async saveBoardFile(payload) {
      const boardName = payload && payload.boardName;
      const data = payload ? payload.data : null;
      const filename = `${sanitizeFilename(boardName)}.mboard`;
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      triggerBlobDownload(blob, filename);
      return { canceled: false };
    },

    async openBoardFile() {
      const file = await pickFile('.mboard,.sboard,.json,application/json');
      if (!file) return { canceled: true };
      try {
        const text = await readFileAsText(file);
        const data = JSON.parse(text);
        if (!data || typeof data !== 'object') return { canceled: true };
        return { canceled: false, data };
      } catch {
        return { canceled: true };
      }
    },

    async exportPng(payload) {
      const boardName = payload && payload.boardName;
      const dataUrl = payload && payload.dataUrl;
      if (!dataUrl) return { canceled: true };
      const filename = `${sanitizeFilename(boardName)}.png`;
      const blob = dataUrlToBlob(dataUrl);
      if (blob) {
        triggerBlobDownload(blob, filename);
      } else {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => a.remove(), 500);
      }
      return { canceled: false };
    },

    async openImageFile() {
      const file = await pickFile('image/*');
      if (!file) return { canceled: true };
      try {
        const dataUrl = await readFileAsDataUrl(file);
        if (!dataUrl) return { canceled: true };
        return { canceled: false, dataUrl };
      } catch {
        return { canceled: true };
      }
    }
  };
})();
