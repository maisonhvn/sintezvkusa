// ══════════════════════════════════════════════════════════════
//  db.js — Слой данных для Синтез Вкуса
//  Читает данные из /taps.json (статический файл на сервере).
//  Сохраняет через API /api/save (Node.js сервер).
//  Если /api/save недоступен — откатывается на localStorage.
// ══════════════════════════════════════════════════════════════

(function(global) {
  'use strict';

  // ── Ключи localStorage (fallback / кеш) ──
  const LS_TAPS   = 'sv_taps';
  const LS_PHOTOS = 'sv_photos';
  const LS_BG     = 'sv_bg';

  // ── В памяти: полный объект из taps.json ──
  let _store = null;
  let _loadPromise = null;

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
    _loadPromise = fetchWithTimeout('/taps.json?_=' + Date.now(), 10000)
      .then(function(r) {
        if (!r.ok) throw new Error('taps.json fetch error ' + r.status);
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
        console.warn('[db] taps.json недоступен, используем localStorage:', e);
        _loadPromise = null; // сброс — следующий вызов попробует снова
        // Fallback на localStorage
        _store = {
          taps:     {},
          photos:   {},
          settings: {}
        };
        try { _store.taps     = JSON.parse(localStorage.getItem(LS_TAPS))   || {}; } catch {}
        try { _store.photos   = JSON.parse(localStorage.getItem(LS_PHOTOS)) || {}; } catch {}
        try { _store.settings = JSON.parse(localStorage.getItem(LS_BG))     || {}; } catch {}
        return _store;
      });
    return _loadPromise;
  }

  // ── Токен для /api/save (задаётся в admin.html через window.SV_ADMIN_TOKEN) ──
  function getAdminToken() {
    return (typeof window !== 'undefined' && window.SV_ADMIN_TOKEN) || 'sintezvkusa_secret';
  }

  // ── Сохранить весь store на сервер через API ──
  async function persistStore() {
    // Всегда обновляем localStorage
    try { localStorage.setItem(LS_TAPS,   JSON.stringify(_store.taps)); }   catch {}
    try { localStorage.setItem(LS_PHOTOS, JSON.stringify(_store.photos)); } catch {}
    try { localStorage.setItem(LS_BG,     JSON.stringify(_store.settings)); } catch {}

    // Пробуем сохранить на сервер (таймаут 30 с)
    try {
      var ctrl = new AbortController();
      var saveTimer = setTimeout(function() { ctrl.abort(); }, 30000);
      const resp = await fetch('/api/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Token': getAdminToken()
        },
        body: JSON.stringify(_store),
        signal: ctrl.signal
      });
      clearTimeout(saveTimer);
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
    } catch(e) {
      console.warn('[db] /api/save недоступен, данные сохранены только в localStorage:', e);
      // Не бросаем — пусть сайт работает offline
    }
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
    deleteAllData
  };

})(window);
