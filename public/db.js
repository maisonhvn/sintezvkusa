// ══════════════════════════════════════════════════════════════
//  db.js — Слой данных для Синтез Вкуса
//  Читает и сохраняет общий store через Netlify Function /api/store.
//  localStorage используется только как кеш/резерв для чтения.
// ══════════════════════════════════════════════════════════════

(function(global) {
  'use strict';

  // ── Ключи localStorage (fallback / кеш) ──
  const LS_TAPS   = 'sv_taps';
  const LS_PHOTOS = 'sv_photos';
  const LS_BG     = 'sv_bg';

  // ── В памяти: полный объект из Netlify Blobs ──
  let _store = null;
  let _loadPromise = null;
  let _legacyLocalStore = null;

  function readLocalStore() {
    var rawTaps = localStorage.getItem(LS_TAPS);
    var rawPhotos = localStorage.getItem(LS_PHOTOS);
    var rawSettings = localStorage.getItem(LS_BG);
    if (rawTaps === null && rawPhotos === null && rawSettings === null) return null;

    function parse(raw) {
      try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
    }

    return {
      taps: parse(rawTaps),
      photos: parse(rawPhotos),
      settings: parse(rawSettings)
    };
  }

  function fetchWithTimeout(url, timeoutMs) {
    return new Promise(function(resolve, reject) {
      var timer = setTimeout(function() {
        reject(new Error('fetch timeout: ' + url));
      }, timeoutMs);
      fetch(url).then(function(r) {
        clearTimeout(timer);
        resolve(r);
      }, function(e) {
        clearTimeout(timer);
        reject(e);
      });
    });
  }

  function loadStore() {
    if (_loadPromise) return _loadPromise;
    // Keep a copy of the old browser-only data before refreshing the cache
    // from Netlify. The admin can explicitly import it after signing in.
    if (_legacyLocalStore === null) {
      try { _legacyLocalStore = readLocalStore(); } catch { _legacyLocalStore = null; }
    }
    _loadPromise = fetchWithTimeout('/api/store?_=' + Date.now(), 15000)
      .then(function(r) {
        if (!r.ok) throw new Error('store fetch error ' + r.status);
        return r.json();
      })
      .then(function(data) {
        _store = {
          taps:     data.taps     || {},
          photos:   data.photos   || {},
          settings: data.settings || {}
        };
        // Обновить localStorage-кеш
        try { localStorage.setItem(LS_TAPS,   JSON.stringify(_store.taps)); }   catch {}
        try { localStorage.setItem(LS_PHOTOS, JSON.stringify(_store.photos)); } catch {}
        try { localStorage.setItem(LS_BG,     JSON.stringify(_store.settings)); } catch {}
        return _store;
      })
      .catch(function(e) {
        console.warn('[db] Netlify store недоступен, пробуем исходный taps.json:', e);
        _loadPromise = null; // сброс — следующий вызов попробует снова
        return fetchWithTimeout('/taps.json?_=' + Date.now(), 10000)
          .then(function(r) {
            if (!r.ok) throw new Error('taps.json fetch error ' + r.status);
            return r.json();
          })
          .catch(function(fileError) {
            console.warn('[db] taps.json недоступен, используем кеш localStorage:', fileError);
            var cached = {};
            try { cached = readLocalStore() || {}; } catch {}
            return {
              taps: cached.taps || {},
              photos: cached.photos || {},
              settings: cached.settings || {}
            };
          })
          .then(function(data) {
            _store = {
              taps: data.taps || {},
              photos: data.photos || {},
              settings: data.settings || {}
            };
            return _store;
          });
      });
    return _loadPromise;
  }

  // ── Сохранить весь store через Netlify Function ──
  async function persistStore() {
    // Всегда обновляем localStorage
    try { localStorage.setItem(LS_TAPS,   JSON.stringify(_store.taps)); }   catch {}
    try { localStorage.setItem(LS_PHOTOS, JSON.stringify(_store.photos)); } catch {}
    try { localStorage.setItem(LS_BG,     JSON.stringify(_store.settings)); } catch {}

    // Пробуем сохранить на сервер (таймаут 30 с)
    try {
      var ctrl = new AbortController();
      var saveTimer = setTimeout(function() { ctrl.abort(); }, 30000);
      try {
        const resp = await fetch('/api/store', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(_store),
          signal: ctrl.signal
        });
        if (!resp.ok) {
          const detail = await resp.json().catch(function() { return {}; });
          throw new Error(detail.error || 'HTTP ' + resp.status);
        }
      } finally {
        clearTimeout(saveTimer);
      }
    } catch(e) {
      console.error('[db] Не удалось сохранить данные на сервер:', e);
      throw e;
    }
  }

  async function hasLegacyLocalStore() {
    await loadStore();
    return !!_legacyLocalStore && JSON.stringify(_legacyLocalStore) !== JSON.stringify(_store);
  }

  async function importLegacyLocalStore() {
    await loadStore();
    if (!(await hasLegacyLocalStore())) return false;
    _store = {
      taps: _legacyLocalStore.taps || {},
      photos: _legacyLocalStore.photos || {},
      settings: _legacyLocalStore.settings || {}
    };
    await persistStore();
    _legacyLocalStore = null;
    return true;
  }

  // ── isFirebaseReady — оставлено для совместимости с admin.html ──
  function isFirebaseReady() { return false; }

  // ════════════════════════════════════════════
  //  КРАНЫ — текстовые данные
  // ════════════════════════════════════════════

  async function loadTaps() {
    const store = await loadStore();
    return store.taps || {};
  }

  async function loadTap(n) {
    const store = await loadStore();
    return (store.taps && store.taps[n]) ? store.taps[n] : {};
  }

  async function saveTap(n, data) {
    await loadStore();
    if (!_store.taps) _store.taps = {};
    _store.taps[n] = data;
    await persistStore();
  }

  async function deleteTap(n) {
    await loadStore();
    if (_store.taps) delete _store.taps[n];
    await persistStore();
  }

  // ════════════════════════════════════════════
  //  ФОТО кранов
  // ════════════════════════════════════════════

  async function loadPhotos() {
    const store = await loadStore();
    return store.photos || {};
  }

  async function loadPhoto(n) {
    const store = await loadStore();
    return (store.photos && store.photos[n]) ? store.photos[n] : null;
  }

  async function savePhoto(n, dataUrl) {
    await loadStore();
    if (!_store.photos) _store.photos = {};
    _store.photos[n] = dataUrl;
    await persistStore();
  }

  async function deletePhoto(n) {
    await loadStore();
    if (_store.photos) delete _store.photos[n];
    await persistStore();
  }

  // ════════════════════════════════════════════
  //  ФОНЫ страниц
  // ════════════════════════════════════════════

  async function loadBgAll() {
    const store = await loadStore();
    return store.settings || {};
  }

  async function saveBgAll(obj) {
    await loadStore();
    _store.settings = obj;
    await persistStore();
  }

  // ════════════════════════════════════════════
  //  Удалить ВСЕ данные
  // ════════════════════════════════════════════

  async function deleteAllData() {
    await loadStore();
    _store.taps     = {};
    _store.photos   = {};
    _store.settings = {};
    await persistStore();
  }

  // ════════════════════════════════════════════
  //  Публичный API
  // ════════════════════════════════════════════
  global.SV_DB = {
    isFirebaseReady,
    loadTaps,
    loadTap,
    saveTap,
    deleteTap,
    loadPhotos,
    loadPhoto,
    savePhoto,
    deletePhoto,
    loadBgAll,
    saveBgAll,
    deleteAllData,
    hasLegacyLocalStore,
    importLegacyLocalStore
  };

})(window);
