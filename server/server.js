#!/usr/bin/env node
// A small server with no dependencies. It does two jobs:
//   1. Serves the tool (index.html, css, js, data, assets).
//   2. Keeps the shared share counter at /api/counter.
//
// Start it with:  npm start      (then open http://localhost:8080)
//
// Settings (environment variables, all optional):
//   PORT            port to listen on (default 8080)
//   COUNTS_FILE     where counts are saved (default server/data/counts.json)
//   ALLOWED_ORIGIN  if the page is hosted on a different address than this
//                   server, that address (for example https://example.org)
//
// Counter API
//   GET  /api/counter            -> { counts: { postId: n }, total: n }
//   GET  /api/counter?detail=1   -> same, plus byPlatform: { postId: { x: n, ... } }
//   POST /api/counter            body { "postId": "...", "platform": "x" }
//                                -> same shape as GET, after adding one

import { createServer } from 'node:http';
import { readFile, writeFile, rename, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8080;
const COUNTS_FILE = process.env.COUNTS_FILE || path.join(ROOT, 'server', 'data', 'counts.json');
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '';

const PLATFORMS = ['x', 'facebook', 'linkedin', 'instagram', 'bluesky'];
const PUBLIC_DIRS = ['css', 'js', 'data', 'assets'];
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

// Each visitor address may add at most this many shares in the time window.
const LIMIT = 30;
const WINDOW_MS = 10 * 60 * 1000;
const recent = new Map();

let counts = {}; // { postId: { x: n, facebook: n, ... } }
let saving = Promise.resolve();

async function loadCountsFile() {
  try {
    const parsed = JSON.parse(await readFile(COUNTS_FILE, 'utf8'));
    if (parsed && typeof parsed === 'object') counts = parsed;
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(`Could not read ${COUNTS_FILE}: ${err.message}`);
  }
}

function saveCountsFile() {
  // Writes are queued one after another, and each goes to a temporary file
  // first, so a crash can never leave a half-written counter behind.
  saving = saving
    .then(async () => {
      await mkdir(path.dirname(COUNTS_FILE), { recursive: true });
      const tmp = `${COUNTS_FILE}.tmp`;
      await writeFile(tmp, JSON.stringify(counts, null, 2));
      await rename(tmp, COUNTS_FILE);
    })
    .catch((err) => console.error(`Could not save counts: ${err.message}`));
  return saving;
}

let postIds = new Set();
let postsStamp = 0;
async function knownPostIds() {
  const file = path.join(ROOT, 'data', 'posts.json');
  try {
    const info = await stat(file);
    if (info.mtimeMs !== postsStamp) {
      const parsed = JSON.parse(await readFile(file, 'utf8'));
      postIds = new Set((parsed.posts || []).map((p) => p.id));
      postsStamp = info.mtimeMs;
    }
  } catch (err) {
    console.error(`Could not read posts.json: ${err.message}`);
  }
  return postIds;
}

function summary(detail) {
  const totals = {};
  let total = 0;
  for (const [id, byPlatform] of Object.entries(counts)) {
    const n = Object.values(byPlatform).reduce((a, b) => a + b, 0);
    totals[id] = n;
    total += n;
  }
  return detail ? { counts: totals, total, byPlatform: counts } : { counts: totals, total };
}

function allowed(ip) {
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= LIMIT) {
    recent.set(ip, hits);
    return false;
  }
  hits.push(now);
  recent.set(ip, hits);
  return true;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, hits] of recent) {
    if (!hits.some((t) => now - t < WINDOW_MS)) recent.delete(ip);
  }
}, WINDOW_MS).unref();

function send(res, status, body, headers = {}) {
  const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(payload);
}

function readBody(req, limit = 2048) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleCounter(req, res, url) {
  const cors = ALLOWED_ORIGIN
    ? { 'Access-Control-Allow-Origin': ALLOWED_ORIGIN, Vary: 'Origin' }
    : {};
  const headers = { ...cors, 'Cache-Control': 'no-store' };

  if (req.method === 'OPTIONS') {
    return send(res, 204, '', { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' });
  }
  if (req.method === 'GET') {
    return send(res, 200, summary(url.searchParams.has('detail')), headers);
  }
  if (req.method !== 'POST') {
    return send(res, 405, { error: 'Use GET or POST.' }, { ...headers, Allow: 'GET, POST' });
  }

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
  if (!allowed(ip)) return send(res, 429, { error: 'Too many shares from this address. Please try again later.' }, headers);

  let data;
  try {
    data = JSON.parse(await readBody(req));
  } catch {
    return send(res, 400, { error: 'Send { "postId": "...", "platform": "..." }.' }, headers);
  }
  const postId = typeof data.postId === 'string' ? data.postId : '';
  const platform = typeof data.platform === 'string' ? data.platform : '';
  if (!PLATFORMS.includes(platform)) return send(res, 400, { error: 'Unknown platform.' }, headers);
  if (!(await knownPostIds()).has(postId)) return send(res, 400, { error: 'Unknown post.' }, headers);

  counts[postId] ||= {};
  counts[postId][platform] = (counts[postId][platform] || 0) + 1;
  await saveCountsFile();
  return send(res, 200, summary(false), headers);
}

async function handleStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Not allowed.' });
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return send(res, 400, { error: 'Bad address.' });
  }
  if (pathname === '/') pathname = '/index.html';
  const relative = path.normalize(pathname).replace(/^[/\\]+/, '');
  const top = relative.split(path.sep)[0];
  const isPublic = relative === 'index.html' || PUBLIC_DIRS.includes(top);
  const file = path.join(ROOT, relative);
  if (!isPublic || !file.startsWith(ROOT + path.sep)) return send(res, 404, { error: 'Not found.' });

  try {
    const body = await readFile(file);
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': relative.startsWith('assets') ? 'public, max-age=86400' : 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    send(res, 404, { error: 'Not found.' });
  }
}

await loadCountsFile();

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const handler = url.pathname === '/api/counter' ? handleCounter : handleStatic;
  handler(req, res, url).catch((err) => {
    console.error(err);
    if (!res.headersSent) send(res, 500, { error: 'Something went wrong.' });
  });
}).listen(PORT, () => {
  console.log(`AIM Social Post Library running at http://localhost:${PORT}`);
  console.log(`Share counts are saved in ${COUNTS_FILE}`);
});
