const $ = (sel, root = document) => root.querySelector(sel);
const main = $('#main');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Articles are plain writing, so raw HTML is shown as text and only normal links work.
marked.use({
  renderer: {
    html({ text }) { return esc(text); },
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      return /^(https?:|mailto:)/i.test(href) ? `<a href="${esc(href)}">${label}</a>` : label;
    },
    image({ href, text }) {
      return /^https?:/i.test(href) ? `<img src="${esc(href)}" alt="${esc(text)}">` : `<em>[Add image here: ${esc(text || href)}]</em>`;
    },
  },
});

async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method, headers: method === 'GET' ? {} : { 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch { throw new Error('The site is not running. Open Start.cmd again.'); }
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
}

let toastTimer;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
}
const guard = (fn) => async (...args) => { try { return await fn(...args); } catch (err) { toast(err.message); return undefined; } };

let state;
let editor = null; // the open article: { article, mode, dirty, timer }
const filter = { project: 'All', status: 'open' };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');

async function refresh() {
  state = await api('GET', 'state');
  $('#n-ideas').textContent = state.ideas.filter((i) => !i.article && i.status !== 'skipped').length;
  $('#n-articles').textContent = state.articles.filter((a) => a.status !== 'posted').length;
  if (document.activeElement !== $('#remind-time')) $('#remind-time').value = state.settings.reminderTime;
  renderToday();
}

function renderToday() {
  const ready = state.articles.filter((a) => a.status === 'ready');
  const drafts = state.articles.filter((a) => a.status === 'draft');
  let line;
  if (state.postedToday) line = `You posted today. <span>${ready.length ? `${ready.length} more ready to go.` : 'Nice work.'}</span>`;
  else if (ready.length) line = `Nothing posted yet today. <span>Ready to go:</span> <a href="#/articles/${ready.at(-1).id}">${esc(ready.at(-1).title)}</a>`;
  else if (drafts.length) line = `Nothing posted yet today. <span>Closest to done:</span> <a href="#/articles/${drafts[0].id}">${esc(drafts[0].title)}</a>`;
  else line = 'Nothing posted yet today. <span>Pick an idea and ask Claude to write it.</span>';
  const total = state.days.filter((d) => d.count).length;
  $('#today').innerHTML = `<p>${line}</p><ul class="days" role="img" aria-label="Posted on ${total} of the last 14 days">${
    state.days.map((d) => `<li class="${d.count ? 'done' : ''}" title="${new Date(`${d.day}T12:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}: ${d.count ? 'posted' : 'nothing posted'}"></li>`).join('')}</ul>`;
}

/* ---------- Ideas ---------- */
const ideaTag = (i) => {
  if (i.article) return i.article.status === 'posted' ? '<span class="tag good">Posted</span>' : '<span class="tag good">Written</span>';
  if (i.status === 'picked') return '<span class="tag good">Picked</span>';
  if (i.status === 'skipped') return '<span class="tag">Skipped</span>';
  if (i.check) return '<span class="tag warn">Ask first</span>';
  return i.top ? '<span class="tag">Strong</span>' : '';
};
const inStatus = {
  open: (i) => i.status !== 'skipped' && !i.article,
  strong: (i) => i.top && i.status !== 'skipped' && !i.article,
  picked: (i) => i.status === 'picked' && !i.article,
  written: (i) => i.article,
  skipped: (i) => i.status === 'skipped' && !i.article,
};
const STATUS_LABEL = { open: 'All open', strong: 'Strong', picked: 'Picked', written: 'Written', skipped: 'Skipped' };

function renderIdeas(n) {
  const idea = state.ideas.find((i) => i.n === n);
  const projects = ['All', ...new Set(state.ideas.map((i) => i.project))];
  const rows = state.ideas.filter((i) => inStatus[filter.status](i) && (filter.project === 'All' || i.project === filter.project));
  const scroll = scrollY;
  const add = $('#add-title')?.value ?? '';
  main.innerHTML = `
    <div class="head">
      <div><h1>Ideas</h1><p>Pick the ones you like, add what you remember, then ask Claude to write them by number.</p></div>
      <form class="add" id="add"><input id="add-title" placeholder="Add your own idea" aria-label="Your idea" value="${esc(add)}"><button class="btn">Add</button></form>
    </div>
    <div class="filters" role="group" aria-label="Show">${Object.keys(STATUS_LABEL).map((s) => `<button class="chip" data-status="${s}" aria-pressed="${filter.status === s}">${STATUS_LABEL[s]} ${state.ideas.filter(inStatus[s]).length}</button>`).join('')}</div>
    <div class="filters" role="group" aria-label="Project">${projects.map((p) => `<button class="chip" data-project="${esc(p)}" aria-pressed="${filter.project === p}">${esc(p)}</button>`).join('')}</div>
    <div class="split ${idea ? 'open' : ''}">
      <div class="list">${rows.length ? `<ul class="rows">${rows.map((i) => `<li><a class="row ${i.status}" href="#/ideas/${i.n}" ${i.n === n ? 'aria-current="true"' : ''}><span class="num">${i.n}</span><b>${esc(i.title)}</b>${ideaTag(i)}<small>${esc(i.project)} · ${esc(i.type)}</small></a></li>`).join('')}</ul>`
        : '<div class="empty"><h2>No ideas here</h2><p>Change the filters above, or ask Claude for more ideas.</p></div>'}</div>
      ${idea ? ideaPanel(idea) : '<div class="panel"><h2>Choose an idea</h2><p>You’ll see the angle, why it could work, and what Claude needs to know from you before writing it.</p></div>'}
    </div>`;
  scrollTo(0, scroll);

  $('#add').onsubmit = guard(async (e) => {
    e.preventDefault();
    const title = $('#add-title').value.trim();
    if (!title) return;
    const created = await api('POST', 'ideas', { title });
    $('#add-title').value = '';
    filter.status = 'open'; filter.project = 'All';
    await refresh();
    location.hash = `#/ideas/${created.n}`;
  });
  for (const b of main.querySelectorAll('[data-status]')) b.onclick = () => { filter.status = b.dataset.status; renderIdeas(n); };
  for (const b of main.querySelectorAll('[data-project]')) b.onclick = () => { filter.project = b.dataset.project; renderIdeas(n); };
  if (!idea) return;

  const notes = $('#notes');
  let timer;
  const saveNotes = guard(async () => {
    clearTimeout(timer);
    if (notes.value === idea.notes) return;
    idea.notes = notes.value;
    await api('PATCH', `ideas/${idea.n}`, { notes: notes.value });
    $('#notes-saved').textContent = 'Saved';
  });
  notes.oninput = () => { $('#notes-saved').textContent = ''; clearTimeout(timer); timer = setTimeout(saveNotes, 700); };
  notes.onblur = saveNotes;
  for (const b of main.querySelectorAll('[data-set]')) b.onclick = guard(async () => {
    await saveNotes();
    await api('PATCH', `ideas/${idea.n}`, { status: b.dataset.set });
    await refresh();
    renderIdeas(n);
  });
  const ask = $('#ask');
  if (ask) ask.onclick = guard(async () => {
    await saveNotes();
    await navigator.clipboard.writeText(`Write idea ${idea.n} for Medium: "${idea.title}". Use my notes, and ask me about anything you need first.`);
    toast('Copied. Paste it to Claude.');
  });
}

function ideaPanel(i) {
  let actions;
  if (i.article) actions = `<a class="btn main" href="#/articles/${i.article.id}">Open the article</a>`;
  else if (i.status === 'picked') actions = '<button class="btn main" id="ask">Copy request for Claude</button><button class="btn" data-set="new">Unpick</button>';
  else if (i.status === 'skipped') actions = '<button class="btn" data-set="new">Bring back</button>';
  else actions = '<button class="btn main" data-set="picked">Pick this</button><button class="btn" data-set="skipped">Skip</button>';
  return `<section class="panel" aria-label="Idea ${i.n}">
    <a class="back-list" href="#/ideas">All ideas</a>
    <h2>${esc(i.title)}</h2>
    ${i.check ? `<p class="note">${esc(i.check)}</p>` : ''}
    ${i.angle ? `<div><h3>The story</h3><p>${esc(i.angle)}</p></div>` : ''}
    ${i.why ? `<div><h3>Why it could work</h3><p>${esc(i.why)}</p></div>` : ''}
    ${i.ask?.length ? `<div><h3>What only you know</h3><ul>${i.ask.map((q) => `<li>${esc(q)}</li>`).join('')}</ul></div>` : ''}
    <div><label class="label" for="notes">Your notes for Claude</label><textarea class="field" id="notes" placeholder="Rough is fine: what happened, what surprised you, numbers, how it felt">${esc(i.notes)}</textarea><span class="hint" id="notes-saved" aria-live="polite"></span></div>
    <div class="actions">${actions}</div>
  </section>`;
}

/* ---------- Articles ---------- */
const GROUPS = [['ready', 'Ready to post'], ['draft', 'Drafts'], ['posted', 'Posted']];
function renderArticles() {
  main.innerHTML = `
    <div class="head"><div><h1>Articles</h1><p>Everything Claude writes for you is saved here.</p></div><button class="btn" id="blank">New blank article</button></div>
    ${state.articles.length ? GROUPS.map(([s, label]) => {
      const list = state.articles.filter((a) => a.status === s);
      return list.length ? `<section style="margin-bottom:36px"><h2 class="label">${label} <span class="n">${list.length}</span></h2><ul class="rows">${list.map((a) =>
        `<li><a class="row" style="grid-template-columns:minmax(0,1fr) auto;padding-left:12px" href="#/articles/${a.id}"><b>${esc(a.title)}</b><span class="hint">${s === 'posted' ? `Posted ${shortDate(a.postedAt)}` : `Edited ${shortDate(a.updated ?? a.created) || 'recently'}`}</span><small style="grid-column:1">${a.subtitle ? `${esc(a.subtitle)} · ` : ''}${plural(Math.max(1, Math.round(a.words / 238)), 'min')} read</small></a></li>`).join('')}</ul></section>` : '';
    }).join('') : '<div class="empty"><h2>No articles yet</h2><p>Pick an idea and ask Claude to write it. The draft will show up here on its own.</p><a class="btn main" href="#/ideas">Pick an idea</a></div>'}`;
  $('#blank').onclick = guard(async () => { const a = await api('POST', 'articles', { title: 'Untitled' }); await refresh(); location.hash = `#/articles/${a.id}`; });
}

const articleHtml = (a) => (a.disclosure && state.settings.disclosure ? `<p><em>${esc(state.settings.disclosure)}</em></p>` : '') + marked.parse(a.body);

async function openArticle(id) {
  const article = await api('GET', `articles/${id}`);
  editor = { article, mode: article.body ? 'read' : 'edit', dirty: false };
  renderEditor();
}

function renderEditor() {
  const { article: a, mode } = editor;
  const posted = a.status === 'posted';
  main.innerHTML = `
    <div class="editor">
      <div>
        <div class="bar"><div class="seg" role="group" aria-label="View"><button data-mode="read" aria-pressed="${mode === 'read'}">Read</button><button data-mode="edit" aria-pressed="${mode === 'edit'}">Edit</button></div><span class="saved" id="saved" aria-live="polite">Saved</span></div>
        <article class="page">${mode === 'read'
          ? `<h1>${esc(a.title)}</h1>${a.subtitle ? `<p class="sub">${esc(a.subtitle)}</p>` : '<p class="sub"></p>'}<div class="prose">${a.body ? articleHtml(a) : '<p>Nothing written yet.</p>'}</div>`
          : `<input class="t" id="e-title" aria-label="Title" placeholder="Title" value="${esc(a.title)}"><input class="s" id="e-sub" aria-label="Subtitle" placeholder="Subtitle" value="${esc(a.subtitle)}"><textarea id="e-body" aria-label="Article" spellcheck="true" placeholder="Write here. ## makes a heading, **bold**, *italic*, [link](https://...)">${esc(a.body)}</textarea>`}</article>
      </div>
      <aside class="steps">
        ${posted ? `<h2>Posted ${shortDate(a.postedAt)}</h2><div class="stack">${a.url ? `<a class="btn" href="${esc(a.url)}" target="_blank" rel="noopener">See it on Medium</a>` : ''}<button class="btn" data-status="draft">Move back to drafts</button></div>`
        : `<h2>Post to Medium</h2>
        <ol>
          <li><div><button class="btn" id="open">Open a new Medium story</button></div></li>
          <li><div><button class="btn" id="copy-title">Copy title</button><p class="hint">Paste it into the Title line.</p></div></li>
          <li><div><button class="btn main" id="copy-body">Copy article</button><p class="hint">Paste it below the title. Headings, links and code keep their format.</p></div></li>
          <li><div class="stack"><form class="stack" id="posted"><input class="field" id="url" aria-label="Link to your Medium post" placeholder="Paste the Medium link"><button class="btn">Mark as posted</button></form></div></li>
        </ol>`}
        <div class="more">
          <div><label class="label" for="tags">Medium topics (up to 5)</label><input class="field" id="tags" placeholder="Claude Code, Android" value="${esc(a.tags.join(', '))}"></div>
          <label class="check"><input type="checkbox" id="disc" ${a.disclosure ? 'checked' : ''}><span>Say AI helped write it<br><span class="hint">Medium limits who sees a story that hides this.</span></span></label>
          ${posted ? '' : `<label class="check"><input type="checkbox" id="ready" ${a.status === 'ready' ? 'checked' : ''}><span>Ready to post<br><span class="hint">Your reminder will suggest this one.</span></span></label>`}
          <div><button class="link bad" id="trash">Move to trash</button></div>
        </div>
      </aside>
    </div>`;

  for (const b of main.querySelectorAll('[data-mode]')) b.onclick = guard(async () => { await flush(); editor.mode = b.dataset.mode; renderEditor(); });
  const fields = [['#e-title', 'title'], ['#e-sub', 'subtitle'], ['#e-body', 'body']];
  for (const [sel, key] of fields) if ($(sel)) $(sel).oninput = (e) => change({ [key]: e.target.value });
  $('#tags').oninput = (e) => change({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 5) });
  $('#disc').onchange = guard(async (e) => { change({ disclosure: e.target.checked }); await flush(); if (editor.mode === 'read') renderEditor(); });
  if ($('#ready')) $('#ready').onchange = guard(async (e) => { change({ status: e.target.checked ? 'ready' : 'draft' }); await flush(); });
  for (const b of main.querySelectorAll('.steps [data-status]')) b.onclick = guard(async () => { change({ status: b.dataset.status }); await flush(); renderEditor(); });
  $('#trash').onclick = guard(async () => {
    if (!confirm(`Move “${a.title}” to the trash? You can still find it in content/trash.`)) return;
    clearTimeout(editor.timer);
    editor = null;
    await api('DELETE', `articles/${a.id}`);
    await refresh();
    location.hash = '#/articles';
  });
  if (posted) return;
  $('#open').onclick = () => window.open('https://medium.com/new-story', '_blank', 'noopener');
  $('#copy-title').onclick = guard(async () => { await navigator.clipboard.writeText(editor.article.title); toast('Title copied'); });
  $('#copy-body').onclick = guard(async () => {
    const art = editor.article;
    const plain = (art.disclosure && state.settings.disclosure ? `${state.settings.disclosure}\n\n` : '') + art.body;
    await navigator.clipboard.write([new ClipboardItem({
      'text/html': new Blob([articleHtml(art)], { type: 'text/html' }),
      'text/plain': new Blob([plain], { type: 'text/plain' }),
    })]);
    toast('Article copied');
  });
  $('#posted').onsubmit = guard(async (e) => {
    e.preventDefault();
    await flush();
    editor.article = await api('POST', `articles/${a.id}/posted`, { url: $('#url').value });
    await refresh();
    renderEditor();
    toast('Marked as posted');
  });
}

function change(patch) {
  Object.assign(editor.article, patch);
  editor.dirty = true;
  editor.rev = (editor.rev ?? 0) + 1;
  $('#saved').textContent = 'Saving…';
  $('#saved').classList.remove('bad');
  clearTimeout(editor.timer);
  editor.timer = setTimeout(guard(flush), 700);
}

async function flush() {
  const ed = editor;
  if (!ed) return;
  clearTimeout(ed.timer);
  if (ed.saving) await ed.saving.catch(() => {});
  if (!ed.dirty) return;
  const { rev } = ed;
  const { id, title, subtitle, tags, body, disclosure, status, version } = ed.article;
  ed.saving = api('PUT', `articles/${id}`, { title, subtitle, tags, body, disclosure, version, ...(status === 'posted' ? {} : { status }) });
  try {
    const saved = await ed.saving;
    ed.article.version = saved.version;
    ed.article.status = saved.status;
    if (ed.rev === rev) ed.dirty = false;
    if (editor === ed && !ed.dirty) $('#saved').textContent = 'Saved';
  } catch (err) {
    if (editor === ed) {
      $('#saved').classList.add('bad');
      if (err.status === 409) {
        $('#saved').innerHTML = 'Claude changed this too. <button class="link" id="theirs">Load that version</button> or <button class="link" id="mine">keep mine</button>';
        $('#theirs').onclick = guard(() => openArticle(id));
        $('#mine').onclick = guard(async () => { ed.article.version = (await api('GET', `articles/${id}`)).version; ed.dirty = true; await flush(); });
      } else $('#saved').textContent = 'Not saved';
    }
    throw err;
  } finally { ed.saving = null; }
}

/* ---------- Routing and live updates ---------- */
const route = guard(async () => {
  const [, view = 'ideas', id] = (location.hash || '#/ideas').split('/');
  if (editor && !(view === 'articles' && id === editor.article.id)) {
    const leaving = editor;
    if (leaving.dirty) await flush();
    editor = null;
  }
  await refresh();
  for (const a of document.querySelectorAll('[data-nav]')) {
    if (a.dataset.nav === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (view === 'articles' && id) await openArticle(id).catch((err) => { location.hash = '#/articles'; throw err; });
  else if (view === 'articles') renderArticles();
  else renderIdeas(Number(id) || null);
});
addEventListener('hashchange', route);
addEventListener('beforeunload', (e) => { if (editor?.dirty) e.preventDefault(); });

const onDisk = guard(async () => {
  await refresh();
  if (editor) {
    if (editor.dirty || editor.saving) return; // the save itself will notice a clash
    const fresh = await api('GET', `articles/${editor.article.id}`);
    if (editor && !editor.dirty && fresh.version !== editor.article.version) { editor.article = fresh; renderEditor(); toast('Updated with the latest version'); }
    return;
  }
  if (main.contains(document.activeElement) && document.activeElement.matches('textarea, input')) return;
  if (location.hash.startsWith('#/articles')) renderArticles();
  else renderIdeas(Number(location.hash.split('/')[2]) || null);
});
new EventSource('/api/events').onmessage = onDisk;

/* ---------- Reminder ---------- */
const sw = $('#remind-on');
function showReminder({ on, supported, notifications }) {
  sw.disabled = !supported;
  sw.setAttribute('aria-checked', String(on));
  $('#remind-note').textContent = !supported ? 'Reminders need Windows.' : `${on ? 'On. Skipped on days you’ve already posted.' : 'Off. Pick a time and switch it on.'}${notifications ? '' : ' Windows notifications are off on this PC, so it opens this site in your browser instead.'}`;
}
sw.onclick = guard(async () => {
  const on = sw.getAttribute('aria-checked') !== 'true';
  sw.disabled = true;
  try { showReminder(await api('PUT', 'reminder', { on })); } finally { sw.disabled = false; }
});
$('#remind-time').onchange = guard(async (e) => {
  if (!e.target.value) return;
  await api('PUT', 'settings', { reminderTime: e.target.value });
  toast(`Reminder time set to ${e.target.value}`);
});
$('#remind-test').onclick = guard(async () => {
  const { how } = await api('POST', 'reminder/test');
  toast(how === 'notification' ? 'Sent. Look at the corner of your screen.' : 'Opened this site in your browser.');
});

await route();
guard(async () => showReminder(await api('GET', 'reminder')))();
