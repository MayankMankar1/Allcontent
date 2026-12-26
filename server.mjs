import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { watch } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, StoreError } from './lib/store.mjs';
import { reminderStatus, setReminder, sendReminder } from './lib/reminder.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4417;
const CONTENT = process.env.CONTENT_DIR ? path.resolve(process.env.CONTENT_DIR) : path.join(ROOT, 'content');
const PUBLIC = path.join(ROOT, 'public');
const SITE = `http://localhost:${PORT}`;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

await mkdir(path.join(CONTENT, 'articles'), { recursive: true });
const store = createStore(CONTENT);

// Tell open pages when a file changes, so work Claude saves shows up on its own.
const listeners = new Set();
let pending;
watch(CONTENT, { recursive: true }, (_event, name) => {
  if (name && String(name).endsWith('.tmp')) return;
  clearTimeout(pending);
  pending = setTimeout(() => { for (const res of listeners) res.write('data: change\n\n'); }, 150);
});

async function readBody(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2_000_000) throw new StoreError(413, 'That is too large to save.');
  }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw new StoreError(400, 'The request was not valid.'); }
}

async function api(req, res, parts) {
  const { method } = req;
  const [what, id, action] = parts;
  if (method !== 'GET' && !(req.headers['content-type'] ?? '').startsWith('application/json')) {
    throw new StoreError(415, 'Send JSON.');
  }
  const body = method === 'GET' ? null : await readBody(req);

  if (what === 'ping') return { app: 'content-automation' };
  if (what === 'state' && method === 'GET') return store.getState();
  if (what === 'events' && method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    res.write(': hello\n\n');
    listeners.add(res);
    req.on('close', () => listeners.delete(res));
    return undefined;
  }
  if (what === 'ideas' && method === 'POST' && !id) return store.addIdea(body);
  if (what === 'ideas' && method === 'PATCH' && id) return store.patchIdea(Number(id), body);
  if (what === 'articles' && method === 'POST' && !id) return store.createArticle(body);
  if (what === 'articles' && method === 'GET' && id) return store.getArticle(id);
  if (what === 'articles' && method === 'PUT' && id) return store.saveArticle(id, body);
  if (what === 'articles' && method === 'POST' && action === 'posted') return store.markPosted(id, body.url);
  if (what === 'articles' && method === 'DELETE' && id) { await store.trashArticle(id); return { ok: true }; }
  if (what === 'settings' && method === 'PUT') {
    const saved = await store.saveSettings(body);
    // Moving the time has to move the Windows task too.
    if (body.reminderTime !== undefined && (await reminderStatus()).on) await setReminder(true, saved.reminderTime);
    return saved;
  }
  if (what === 'reminder' && method === 'GET') return reminderStatus();
  if (what === 'reminder' && method === 'PUT') {
    return setReminder(body.on === true, (await store.getSettings()).reminderTime);
  }
  if (what === 'reminder' && method === 'POST' && id === 'test') {
    return { how: await sendReminder(await store.getState(), SITE, { force: true }) };
  }
  throw new StoreError(404, 'Not found.');
}

const server = http.createServer(async (req, res) => {
  const send = (status, value) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(value));
  };
  try {
    // Only answer to this computer's own address, so other websites can't reach in.
    if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) return send(403, { error: 'Forbidden' });
    const { pathname } = new URL(req.url, SITE);
    if (pathname.startsWith('/api/')) {
      const result = await api(req, res, pathname.slice(5).split('/').map(decodeURIComponent));
      if (result !== undefined) send(200, result);
      return;
    }
    const file = path.join(PUBLIC, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!file.startsWith(PUBLIC + path.sep)) return send(404, { error: 'Not found' });
    const data = await readFile(file).catch(() => null);
    if (!data) return send(404, { error: 'Not found' });
    res.writeHead(200, { 'content-type': `${TYPES[path.extname(file)] ?? 'application/octet-stream'}; charset=utf-8`, 'cache-control': 'no-cache' });
    res.end(data);
  } catch (err) {
    if (!(err instanceof StoreError)) console.error(err);
    if (!res.headersSent) send(err.status ?? 500, { error: err.message });
  }
});

const openBrowser = () => {
  if (process.argv.includes('--open')) spawn('cmd', ['/c', 'start', '', SITE], { detached: true, stdio: 'ignore' }).unref();
};

server.on('error', async (err) => {
  if (err.code === 'EADDRINUSE') {
    const ours = await fetch(`${SITE}/api/ping`).then((r) => r.json()).then((j) => j.app === 'content-automation').catch(() => false);
    if (ours) { console.log(`Already running at ${SITE}`); openBrowser(); process.exit(0); }
    console.error(`Port ${PORT} is used by another program. Close it, or set PORT to another number.`);
  } else console.error(err);
  process.exit(1); // the file watcher would otherwise keep this window open
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Content Automation is running at ${SITE}`);
  openBrowser();
});
