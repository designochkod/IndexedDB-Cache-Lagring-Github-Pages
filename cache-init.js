(() => {
  'use strict';

  const C = window.SITE_CACHE_CONFIG;
  const LOG = '[cache-init]';
  const MAX_AGE_MS = C.maxAgeDays * 24 * 60 * 60 * 1000;
  const paths = C.files.map((f) => C.siteRoot + f);

  const isSafePath = (p) =>
    typeof p === 'string' &&
    p.startsWith('/') &&
    !p.startsWith('//') &&
    !p.includes('://') &&
    !p.includes('\\');

  function openDB() {
    return new Promise((resolve, reject) => {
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

  const txDone = (tx) =>
    new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

  const getAll = (db) =>
    new Promise((resolve, reject) => {
      const req = db.transaction(C.storeName, 'readonly').objectStore(C.storeName).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

  const isFresh = (rec) =>
    Boolean(rec) &&
    rec.version === C.cacheVersion &&
    rec.blob instanceof Blob &&
    typeof rec.storedAt === 'number' &&
    Date.now() - rec.storedAt < MAX_AGE_MS;

  async function fetchAndStore(db, path) {
    const res = await fetch(path, { credentials: 'same-origin', cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status} för ${path}`);
    const blob = await res.blob();
    const now = Date.now();
    const tx = db.transaction(C.storeName, 'readwrite');
    tx.objectStore(C.storeName).put({
      path,
      version: C.cacheVersion,
      type: blob.type,
      size: blob.size,
      blob,
      storedAt: now,
      storedAtText: new Date(now).toISOString()
    });
    await txDone(tx);
    console.log(LOG, `Cachad: ${path} (${blob.size} byte)`);
  }

  async function init() {
    const db = await openDB();

    if (navigator.storage?.persist) {
      const persisted = await navigator.storage.persist();
      console.log(LOG, 'Persistent lagring:', persisted);
    }

    const existing = await getAll(db);
    const obsolete = existing.filter(
      (r) => r.version !== C.cacheVersion || !paths.includes(r.path)
    );
    if (obsolete.length) {
      const tx = db.transaction(C.storeName, 'readwrite');
      obsolete.forEach((r) => tx.objectStore(C.storeName).delete(r.path));
      await txDone(tx);
      console.log(LOG, `Rensade ${obsolete.length} ogiltiga poster`);
    }

    const freshPaths = new Set(existing.filter(isFresh).map((r) => r.path));
    const toFetch = paths.filter((p) => isSafePath(p) && !freshPaths.has(p));

    const results = await Promise.allSettled(toFetch.map((p) => fetchAndStore(db, p)));
    results.forEach((r, i) => {
      if (r.status === 'rejected') console.error(LOG, `Misslyckades: ${toFetch[i]}`, r.reason);
    });

    console.log(LOG, 'Klart', { totalt: paths.length, hämtade: toFetch.length });
    db.close();
  }

  const start = () =>
    init().catch((err) => console.error(LOG, 'Cache kunde inte initieras', err));

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
