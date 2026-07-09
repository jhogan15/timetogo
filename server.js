#!/usr/bin/env node
/**
 * timetogo local dev server
 * - Serves index.html on http://localhost:3000
 * - Proxies POST /api/generate → Anthropic API (key stays server-side)
 *
 * Usage:
 *   ANTHROPIC_API_KEY=sk-ant-... node server.js
 *   or set API_KEY below directly.
 */

const http  = require('http');
const https = require('https');
const fs    = require('fs');
const path  = require('path');

const PORT    = process.env.PORT || 3000;
const DIR     = __dirname;
const API_KEY = process.env.ANTHROPIC_API_KEY || '';

if (!API_KEY) {
  console.error('\n❌  No API key found. Set ANTHROPIC_API_KEY in your environment:\n');
  console.error('   ANTHROPIC_API_KEY=sk-ant-... node server.js\n');
  process.exit(1);
}

const server = http.createServer((req, res) => {

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // ── Anthropic proxy ───────────────────────────────────────────────────────
  if (req.method === 'POST' && req.url === '/api/generate') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        const postData = JSON.stringify(payload);

        const options = {
          hostname: 'api.anthropic.com',
          path: '/v1/messages',
          method: 'POST',
          headers: {
            'x-api-key':           API_KEY,
            'anthropic-version':   '2023-06-01',
            'content-type':        'application/json',
            'content-length':      Buffer.byteLength(postData),
          }
        };

        const proxyReq = https.request(options, proxyRes => {
          let data = '';
          proxyRes.on('data', chunk => data += chunk);
          proxyRes.on('end', () => {
            res.writeHead(proxyRes.statusCode, { 'Content-Type': 'application/json' });
            res.end(data);
          });
        });

        proxyReq.on('error', err => {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: err.message } }));
        });

        proxyReq.write(postData);
        proxyReq.end();

      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: e.message } }));
      }
    });
    return;
  }

  // ── Static files ──────────────────────────────────────────────────────────
  let filePath = req.url === '/' ? '/index.html' : req.url;
  filePath = path.join(DIR, filePath);

  const ext  = path.extname(filePath);
  const mime = { '.html':'text/html', '.css':'text/css', '.js':'application/javascript' }[ext] || 'text/plain';

  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`\n🌍 timetogo is running at http://localhost:${PORT}\n`);
});
