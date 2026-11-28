'use strict';

/**
 * Zero-dependency local dev server: serves ./public and mounts ./api/optimize.js at /api/optimize,
 * mirroring what Vercel does in production. Reads ORS_API_KEY from .env.local (git-ignored).
 *
 *   cp .env.example .env.local   # then put your key in .env.local
 *   npm run dev                  # → http://localhost:3000
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

// Minimal .env loader (real environment variables win over file values)
for (const file of ['.env.local', '.env']) {
  let text;
  try { text = fs.readFileSync(path.join(__dirname, file), 'utf8'); } catch (_) { continue; }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const handler = require('./api/optimize.js');
const PUBLIC_DIR = path.join(__dirname, 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon',
};

function createServer() {
  return http.createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === '/api/optimize') return handler(req, res);

    const file = path.normalize(path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : decodeURIComponent(pathname)));
    if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.statusCode = 403; return res.end('Forbidden'); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.statusCode = 404; return res.end('Not found'); }
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
      res.end(buf);
    });
  });
}

module.exports = { createServer };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => {
    console.log(`PathFlow dev server → http://localhost:${port}`);
    if (!process.env.ORS_API_KEY) console.warn('⚠  ORS_API_KEY is not set — route planning will fail. Copy .env.example to .env.local and add your key.');
  });
}
