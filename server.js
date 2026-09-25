// ══════════════════════════════════════════════════════════════
//  server.js — Простой сервер для Синтез Вкуса
//  Раздаёт статику и сохраняет taps.json через POST /api/save
// ══════════════════════════════════════════════════════════════

const http = require('http');
const fs   = require('fs');
const path = require('path');

const PORT     = process.env.PORT || 80;
const ROOT     = __dirname;
const DB_FILE  = path.join(ROOT, 'taps.json');
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'sintezvkusa_secret';

// ── MIME-типы ──
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg':  'image/svg+xml',
  '.mp4':  'video/mp4',
  '.webp': 'image/webp',
  '.ico':  'image/x-icon',
  '.woff2':'font/woff2',
  '.woff': 'font/woff',
  '.ttf':  'font/ttf',
};

function serveStatic(req, res) {
  let urlPath = req.url.split('?')[0];
  if (urlPath === '/') urlPath = '/index.html';

  const filePath = path.join(ROOT, urlPath);

  // Защита от directory traversal
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.readFile(filePath, function(err, data) {
    if (err) {
      // Если файл не найден и у пути нет расширения — пробуем добавить .html
      if (path.extname(urlPath) === '') {
        const htmlPath = path.join(ROOT, urlPath + '.html');
        if (!htmlPath.startsWith(ROOT)) {
          res.writeHead(403); res.end('Forbidden'); return;
        }
        fs.readFile(htmlPath, function(err2, data2) {
          if (err2) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('Not found: ' + urlPath);
            return;
          }
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'public, max-age=3600'
          });
          res.end(data2);
        });
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found: ' + urlPath);
      return;
    }
    const ext  = path.extname(filePath).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': ext === '.json' ? 'no-cache' : 'public, max-age=3600'
    });
    res.end(data);
  });
}

function handleSave(req, res) {
  // CORS для admin.html
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Token'
    });
    res.end(); return;
  }

  // Проверяем токен
  const token = req.headers['x-admin-token'];
  if (token !== ADMIN_TOKEN) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Forbidden' })); return;
  }

  let body = '';
  req.on('data', function(chunk) {
    body += chunk;
    if (body.length > 50 * 1024 * 1024) { // 50 МБ максимум
      req.destroy();
    }
  });
  req.on('end', function() {
    try {
      const data = JSON.parse(body);
      // Базовая валидация
      if (typeof data !== 'object' || !data) throw new Error('Invalid JSON');
      const store = {
        taps:     data.taps     || {},
        photos:   data.photos   || {},
        settings: data.settings || {}
      };
      fs.writeFile(DB_FILE, JSON.stringify(store, null, 2), 'utf8', function(err) {
        if (err) {
          console.error('[server] Ошибка записи taps.json:', err);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Write error' }));
        } else {
          console.log('[server] taps.json обновлён');
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
        }
      });
    } catch(e) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Bad JSON: ' + e.message }));
    }
  });
}

const server = http.createServer(function(req, res) {
  const urlPath = req.url.split('?')[0];

  if (urlPath === '/api/save') {
    handleSave(req, res);
  } else {
    serveStatic(req, res);
  }
});

server.listen(PORT, function() {
  console.log('[server] Синтез Вкуса запущен на порту ' + PORT);
  console.log('[server] Статика из: ' + ROOT);
  console.log('[server] БД: ' + DB_FILE);
});
