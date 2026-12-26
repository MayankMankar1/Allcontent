// Everything lives in plain files under content/, so Claude can write ideas and
// articles directly and the site picks them up.
import { readFile, writeFile, rename, readdir, mkdir, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ARTICLE_STATUS = ['draft', 'ready', 'posted'];
const IDEA_STATUS = ['new', 'picked', 'skipped'];
const FIELDS = ['title', 'subtitle', 'tags', 'status', 'idea', 'disclosure', 'created', 'updated', 'postedAt', 'url'];

export const DEFAULT_SETTINGS = {
  reminderTime: '19:00',
  disclosure: 'I wrote this story with help from AI, based on my own projects and notes.',
};

export class StoreError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function parseArticle(id, raw) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const meta = {};
  let body = text;
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (m) {
    body = text.slice(m[0].length);
    for (const line of m[1].split('\n')) {
      const i = line.indexOf(':');
      if (i < 1) continue;
      const key = line.slice(0, i).trim();
      const value = line.slice(i + 1).trim();
      if (!FIELDS.includes(key) || value === '') continue;
      try { meta[key] = JSON.parse(value); } catch { meta[key] = value; }
    }
  }
  return {
    id,
    title: String(meta.title ?? id.replace(/-/g, ' ')),
    subtitle: String(meta.subtitle ?? ''),
    tags: Array.isArray(meta.tags) ? meta.tags.map(String)
      : meta.tags ? String(meta.tags).split(',').map((t) => t.trim()).filter(Boolean) : [],
    status: ARTICLE_STATUS.includes(meta.status) ? meta.status : 'draft',
    idea: Number.isInteger(meta.idea) ? meta.idea : null,
    disclosure: meta.disclosure !== false,
    created: meta.created ?? null,
    updated: meta.updated ?? null,
    postedAt: meta.postedAt ?? null,
    url: meta.url ?? null,
    body: body.replace(/^\n+/, ''),
    version: createHash('sha1').update(raw).digest('hex').slice(0, 12),
  };
}

export function formatArticle(a) {
  const lines = FIELDS.filter((k) => a[k] !== null && a[k] !== undefined && a[k] !== '')
    .map((k) => `${k}: ${JSON.stringify(a[k])}`);
  return `---\n${lines.join('\n')}\n---\n\n${a.body.trimEnd()}\n`;
}

export function slugify(title) {
  const s = title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');
  return s || 'untitled';
}

export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const wordCount = (body) => (body.replace(/```[\s\S]*?```/g, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;

export function createStore(dir) {
  const articlesDir = path.join(dir, 'articles');
  const trashDir = path.join(dir, 'trash');
  const ideasFile = path.join(dir, 'ideas.json');
  const settingsFile = path.join(dir, 'settings.json');

  // One write at a time, so two quick saves can't interleave.
  let queue = Promise.resolve();
  const locked = (fn) => {
    const run = queue.then(fn);
    queue = run.catch(() => {});
    return run;
  };

  async function writeSafely(file, text) {
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, text, 'utf8');
    for (let attempt = 0; ; attempt++) {
      try { await rename(tmp, file); return; } catch (err) {
        // Windows briefly locks files that a virus scanner or editor is reading.
        if (attempt >= 5) { await unlink(tmp).catch(() => {}); throw err; }
        await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
      }
    }
  }

  async function readJson(file, fallback) {
    let raw;
    try { raw = await readFile(file, 'utf8'); } catch (err) {
      if (err.code === 'ENOENT') return fallback;
      throw err;
    }
    try { return JSON.parse(raw.replace(/^\uFEFF/, '')); } catch (err) {
      throw new StoreError(500, `${path.basename(file)} is not valid JSON: ${err.message}`);
    }
  }

  const articleFile = (id) => {
    if (typeof id !== 'string' || !ID.test(id)) throw new StoreError(400, 'That article name is not valid.');
    return path.join(articlesDir, `${id}.md`);
  };

  async function getArticle(id) {
    let raw;
    try { raw = await readFile(articleFile(id), 'utf8'); } catch (err) {
      if (err.code === 'ENOENT') throw new StoreError(404, 'That article no longer exists.');
      throw err;
    }
    return parseArticle(id, raw);
  }

  async function listArticles() {
    let names;
    try { names = await readdir(articlesDir); } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
    const all = await Promise.all(names.filter((n) => n.endsWith('.md') && ID.test(n.slice(0, -3)))
      .map((n) => getArticle(n.slice(0, -3))));
    return all.map(({ body, ...a }) => ({ ...a, words: wordCount(body) }))
      .sort((a, b) => String(b.postedAt ?? b.updated ?? b.created ?? '').localeCompare(String(a.postedAt ?? a.updated ?? a.created ?? '')));
  }

  const listIdeas = () => readJson(ideasFile, []);
  const getSettings = async () => ({ ...DEFAULT_SETTINGS, ...(await readJson(settingsFile, {})) });

  async function getState(now = new Date()) {
    const [ideas, articles, settings] = await Promise.all([listIdeas(), listArticles(), getSettings()]);
    const byIdea = new Map(articles.filter((a) => a.idea).map((a) => [a.idea, a]));
    const counts = {};
    for (const a of articles) {
      if (a.status !== 'posted' || !a.postedAt) continue;
      const day = localDay(new Date(a.postedAt));
      counts[day] = (counts[day] ?? 0) + 1;
    }
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const day = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
      days.push({ day, count: counts[day] ?? 0 });
    }
    return {
      ideas: ideas.map((i) => {
        const a = byIdea.get(i.n);
        return { status: 'new', notes: '', ...i, article: a ? { id: a.id, status: a.status } : null };
      }),
      articles, settings, days, postedToday: days.at(-1).count,
    };
  }

  const patchIdea = (n, patch) => locked(async () => {
    const ideas = await listIdeas();
    const idea = ideas.find((i) => i.n === n);
    if (!idea) throw new StoreError(404, 'That idea no longer exists.');
    if (patch.status !== undefined) {
      if (!IDEA_STATUS.includes(patch.status)) throw new StoreError(400, 'Unknown idea status.');
      idea.status = patch.status;
    }
    for (const k of ['title', 'angle', 'notes']) if (typeof patch[k] === 'string') idea[k] = patch[k];
    await writeSafely(ideasFile, `${JSON.stringify(ideas, null, 2)}\n`);
    return idea;
  });

  const addIdea = ({ title, notes = '' }) => locked(async () => {
    if (typeof title !== 'string' || !title.trim()) throw new StoreError(400, 'Give the idea a title.');
    const ideas = await listIdeas();
    const idea = {
      n: ideas.reduce((max, i) => Math.max(max, i.n), 0) + 1,
      title: title.trim(), project: 'My ideas', type: 'Idea', notes: String(notes), status: 'picked',
    };
    ideas.push(idea);
    await writeSafely(ideasFile, `${JSON.stringify(ideas, null, 2)}\n`);
    return idea;
  });

  const createArticle = ({ title = 'Untitled', idea = null }) => locked(async () => {
    const base = slugify(String(title));
    const taken = new Set((await listArticles()).map((a) => a.id));
    let id = base;
    for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
    const now = new Date().toISOString();
    await writeSafely(articleFile(id), formatArticle({
      title: String(title).trim() || 'Untitled', subtitle: '', tags: [], status: 'draft', idea,
      disclosure: true, created: now, updated: now, body: '',
    }));
    return getArticle(id);
  });

  const saveArticle = (id, patch) => locked(async () => {
    const current = await getArticle(id);
    if (patch.version && patch.version !== current.version) {
      throw new StoreError(409, 'This article was changed somewhere else since you opened it.');
    }
    const next = { ...current, updated: new Date().toISOString() };
    for (const k of ['title', 'subtitle', 'body']) if (typeof patch[k] === 'string') next[k] = patch[k];
    if (Array.isArray(patch.tags)) next.tags = patch.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 5);
    if (typeof patch.disclosure === 'boolean') next.disclosure = patch.disclosure;
    if (patch.status !== undefined) {
      if (!['draft', 'ready'].includes(patch.status)) throw new StoreError(400, 'Unknown article status.');
      next.status = patch.status;
      next.postedAt = null;
      next.url = null;
    }
    await writeSafely(articleFile(id), formatArticle(next));
    return getArticle(id);
  });

  const markPosted = (id, url, now = new Date()) => locked(async () => {
    const link = String(url ?? '').trim();
    if (link && !/^https?:\/\/\S+$/i.test(link)) throw new StoreError(400, 'Paste the full link, starting with https://');
    const current = await getArticle(id);
    await writeSafely(articleFile(id), formatArticle({
      ...current, status: 'posted', postedAt: current.postedAt ?? now.toISOString(), url: link || null, updated: now.toISOString(),
    }));
    return getArticle(id);
  });

  const trashArticle = (id) => locked(async () => {
    const from = articleFile(id);
    await mkdir(trashDir, { recursive: true });
    const to = path.join(trashDir, `${id}.${Date.now()}.md`);
    try { await rename(from, to); } catch (err) {
      if (err.code === 'ENOENT') throw new StoreError(404, 'That article no longer exists.');
      throw err;
    }
  });

  const saveSettings = (patch) => locked(async () => {
    const next = await getSettings();
    if (patch.reminderTime !== undefined) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(patch.reminderTime)) throw new StoreError(400, 'Pick a valid time.');
      next.reminderTime = patch.reminderTime;
    }
    if (typeof patch.disclosure === 'string') next.disclosure = patch.disclosure.trim();
    await writeSafely(settingsFile, `${JSON.stringify(next, null, 2)}\n`);
    return next;
  });

  return { getState, getArticle, listIdeas, getSettings, patchIdea, addIdea, createArticle, saveArticle, markPosted, trashArticle, saveSettings };
}
