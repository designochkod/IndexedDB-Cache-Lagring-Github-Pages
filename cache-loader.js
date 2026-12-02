(() => {
  'use strict';

  const C = window.SITE_CACHE_CONFIG;
  const LOG = '[cache-loader]';
  const TOAST_ID = 'site-cache-toast';
  const TOAST_KEY = 'siteFileCacheToastClosed';
  const MAX_AGE_MS = C.maxAgeDays * 24 * 60 * 60 * 1000;
  const paths = C.files.map((f) => C.siteRoot + f);
  const listed = new Set(paths);
  let dbPromise = null;

  function openDB() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) return reject(new Error('IndexedDB stöds inte'));
        const req = indexedDB.open(C.dbName, C.dbVersion);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(C.storeName)) {
            db.createObjectStore(C.storeName, { keyPath: 'path' });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => db.close();
          resolve(db);
        };
        req.onerror = () => reject(req.error);
        req.onblocked = () => console.warn(LOG, 'Databasen blockerad av en annan flik');
      });
    }
    return dbPromise;
  }

  async function getRecord(path) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const req = db.transaction(C.storeName, 'readonly').objectStore(C.storeName).get(path);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  const isFresh = (rec) =>
    Boolean(rec) &&
    rec.version === C.cacheVersion &&
    rec.blob instanceof Blob &&
    typeof rec.storedAt === 'number' &&
    Date.now() - rec.storedAt < MAX_AGE_MS;

  async function getStaleToken() {
    const recs = await Promise.all(paths.map(getRecord));
    if (recs.every(isFresh)) return null;
    const oldest = Math.min(...recs.map((r) => (r && typeof r.storedAt === 'number' ? r.storedAt : 0)));
    return `${C.cacheVersion}:${oldest}`;
  }

  function storageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {}
  }

  function showToast(token) {
    if (document.getElementById(TOAST_ID)) return;

    const wrap = document.createElement('div');
    wrap.id = TOAST_ID;
    wrap.setAttribute('role', 'status');
    Object.assign(wrap.style, {
      position: 'fixed',
      top: '16px',
      right: '16px',
      zIndex: '2147483647',
      background: '#1f2937',
      color: '#ffffff',
      padding: '12px 40px 12px 16px',
      borderRadius: '8px',
      maxWidth: '320px',
      font: '14px/1.4 system-ui, sans-serif',
      boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
    });

    const text = document.createElement('p');
    text.style.margin = '0 0 8px 0';
    text.textContent =
      'Du tittar på en gammal version av den här sidan, eftersom den lokala cachen är äldre än 7 dagar. Besök startsidan för att uppdatera cachen.';

    const link = document.createElement('a');
    link.href = C.homePath;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Gå till startsidan';
    link.style.color = '#93c5fd';

    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Stäng');
    Object.assign(close.style, {
      position: 'absolute',
      top: '6px',
      right: '8px',
      background: 'transparent',
      border: '0',
      color: '#ffffff',
      fontSize: '18px',
      cursor: 'pointer'
    });
    close.addEventListener('click', () => {
      storageSet(TOAST_KEY, token);
      wrap.remove();
    });

    wrap.append(text, link, close);
    document.body.appendChild(wrap);
  }

  function showBlob(blob) {
    const url = URL.createObjectURL(blob);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    window.location.assign(url);
  }

  async function openResource(path, href) {
    try {
      const rec = await getRecord(path);
      if (isFresh(rec)) {
        console.log(LOG, `Från cache: ${path}`);
        return showBlob(rec.blob);
      }
    } catch (err) {
      console.warn(LOG, 'Cache-läsning misslyckades, använder server', err);
    }

    try {
      const res = await fetch(path, { credentials: 'same-origin', cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status} för ${path}`);
      showBlob(await res.blob());
    } catch (err) {
      console.error(LOG, 'Serverhämtning misslyckades, följer länken normalt', err);
      window.location.assign(href);
    }
  }

  function onClick(event) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) return;

    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;

    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !listed.has(url.pathname)) return;

    event.preventDefault();
    openResource(url.pathname, url.href);
  }

  async function init() {
    if (!('indexedDB' in window)) {
      console.warn(LOG, 'IndexedDB saknas, cache inaktiv');
      return;
    }

    document.addEventListener('click', onClick);
    console.log(LOG, 'Initierad');

    try {
      const token = await getStaleToken();
      if (token && storageGet(TOAST_KEY) !== token) showToast(token);
    } catch (err) {
      console.warn(LOG, 'Kunde inte kontrollera cachens ålder', err);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
