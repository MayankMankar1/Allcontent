import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, readFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore, parseArticle, formatArticle, slugify } from '../lib/store.mjs';
import { reminderText } from '../lib/reminder.mjs';

async function setup(ideas = [{ n: 1, title: 'One', project: 'P', type: 'T' }]) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'content-'));
  await mkdir(path.join(dir, 'articles'));
  await writeFile(path.join(dir, 'ideas.json'), JSON.stringify(ideas));
  return { dir, store: createStore(dir) };
}

test('an article survives a save and load, including awkward characters', () => {
  const a = { title: 'It said: "no" — ok?', subtitle: 'a: b', tags: ['Claude Code', 'AI'], status: 'draft', idea: 3, disclosure: false, body: 'Hi\n\n---\n\ntitle: not meta\n' };
  const back = parseArticle('x', formatArticle(a));
  for (const k of ['title', 'subtitle', 'tags', 'status', 'idea', 'disclosure', 'body']) assert.deepEqual(back[k], a[k]);
});

test('hand-written files with Windows line endings and no quotes still load', () => {
  const a = parseArticle('x', '\uFEFF---\r\ntitle: Plain title\r\ntags: One, Two\r\n---\r\n\r\nBody\r\n');
  assert.equal(a.title, 'Plain title');
  assert.deepEqual(a.tags, ['One', 'Two']);
  assert.equal(a.body, 'Body\n');
  assert.equal(parseArticle('my-file', 'Just text').title, 'my file');
});

test('saving over a newer version is refused, so nobody loses edits', async () => {
  const { store } = await setup();
  const a = await store.createArticle({ title: 'Hello', idea: 1 });
  await store.saveArticle(a.id, { body: 'Claude wrote this', version: a.version });
  await assert.rejects(store.saveArticle(a.id, { body: 'old tab', version: a.version }), { status: 409 });
  assert.equal((await store.getArticle(a.id)).body, 'Claude wrote this\n');
});

test('posting marks today, and moving back to drafts clears it', async () => {
  const { store } = await setup();
  const a = await store.createArticle({ title: 'Hello', idea: 1 });
  await assert.rejects(store.markPosted(a.id, 'javascript:alert(1)'), { status: 400 });
  assert.equal((await store.getState()).postedToday, 0);
  await store.markPosted(a.id, 'https://medium.com/p/1');
  const state = await store.getState();
  assert.equal(state.postedToday, 1);
  assert.equal(state.days.length, 14);
  assert.deepEqual(state.ideas[0].article, { id: a.id, status: 'posted' });
  await store.saveArticle(a.id, { status: 'draft' });
  assert.equal((await store.getState()).postedToday, 0);
});

test('two articles with the same title get different files', async () => {
  const { store } = await setup();
  const ids = await Promise.all([1, 2, 3].map(() => store.createArticle({ title: 'Same' })));
  assert.deepEqual(ids.map((a) => a.id), ['same', 'same-2', 'same-3']);
  assert.equal(slugify('I Didn’t — 100%!'), 'i-didnt-100');
});

test('quick saves at the same time all land', async () => {
  const { store } = await setup([1, 2, 3, 4, 5].map((n) => ({ n, title: `${n}` })));
  await Promise.all([1, 2, 3, 4, 5].map((n) => store.patchIdea(n, { notes: `note ${n}` })));
  assert.deepEqual((await store.listIdeas()).map((i) => i.notes), [1, 2, 3, 4, 5].map((n) => `note ${n}`));
});

test('file names from the outside cannot leave the folder', async () => {
  const { store } = await setup();
  for (const id of ['../ideas', '..\\ideas', 'a/b', '', 'CON:']) await assert.rejects(store.getArticle(id), { status: 400 });
});

test('trash keeps the file', async () => {
  const { dir, store } = await setup();
  const a = await store.createArticle({ title: 'Bye' });
  await store.trashArticle(a.id);
  assert.equal((await store.getState()).articles.length, 0);
  assert.equal((await readdir(path.join(dir, 'trash'))).length, 1);
});

test('a broken ideas file gives a clear message and is left alone', async () => {
  const { dir, store } = await setup();
  await writeFile(path.join(dir, 'ideas.json'), '[{ oops');
  await assert.rejects(store.getState(), /ideas\.json is not valid JSON/);
  await assert.rejects(store.addIdea({ title: 'x' }), /not valid JSON/);
  assert.equal(await readFile(path.join(dir, 'ideas.json'), 'utf8'), '[{ oops');
});

test('the reminder suggests the most finished thing', () => {
  const ideas = [{ n: 4, title: 'Idea', status: 'picked', article: null }];
  const draft = { status: 'draft', title: 'D' };
  const ready = { status: 'ready', title: 'R' };
  assert.match(reminderText({ ideas, articles: [draft, ready] }).body, /Ready to go: R/);
  assert.match(reminderText({ ideas, articles: [draft] }).body, /draft: D/);
  assert.match(reminderText({ ideas, articles: [] }).body, /idea 4/);
  assert.match(reminderText({ ideas: [], articles: [] }).body, /Pick an idea/);
});
