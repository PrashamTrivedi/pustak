// The signed-in dashboard: lists / views / uploads / deletes the user's own pages
// (scoped to their slug) using the browser session — no API token.
//
// The index is drawn as a string-bound pothi: a string runs down the left edge and
// each page's string-hole shows its visibility.
import { THEME_BODY_CSS, THEME_FONTS, THEME_ROOT_CSS, esc } from './theme'

export function dashboardHtml(username: string, email: string): string {
  const user = esc(username)
  return /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>पुस्तक · Pustak</title>
${THEME_FONTS}
<style>
${THEME_ROOT_CSS}
${THEME_BODY_CSS}
  :root { --leaf: #f8efd8; }
  body { background-image: none; }
  [hidden] { display: none !important; }
  .wrap { max-width: 1120px; margin: 0 auto; padding: 0 clamp(.9rem, 3vw, 2rem) 5rem; }
  .quiet { color: var(--ink-muted-aa); }

  button, input, select, textarea { font: inherit; color: inherit; }
  button { cursor: pointer; }
  .btn { background: var(--sindoor); color: #fdf2d8; border: 1.5px solid var(--sindoor-deep); border-radius: 3px; padding: .5rem 1.2rem; font-weight: 600; white-space: nowrap; }
  .btn:hover { background: var(--sindoor-deep); }
  .btn:disabled { opacity: .6; cursor: default; }
  .btn.plain { background: none; color: var(--ink); border-color: var(--border-control); }
  .btn.plain:hover { border-color: var(--sindoor); color: var(--sindoor-deep); }

  .top { display: flex; align-items: center; gap: .4rem 1.5rem; flex-wrap: wrap; padding: .8rem 0; border-bottom: 1.5px solid var(--sindoor); }
  .top .mark { font-family: var(--display); font-weight: 400; font-size: 1.9rem; line-height: 1.3; color: var(--sindoor); border: 0; margin-right: auto; }
  .top nav { display: flex; align-items: center; gap: .3rem 1.4rem; flex-wrap: wrap; }
  .top nav a, .top nav button { background: none; border: 0; padding: .3rem 0; font-weight: 500; color: var(--ink); }
  .top nav a:hover, .top nav button:hover { color: var(--link-text); text-decoration: underline; text-underline-offset: .25em; }

  .title { display: flex; align-items: end; justify-content: space-between; gap: 1rem; flex-wrap: wrap; margin: clamp(1.6rem, 4vw, 2.8rem) 0 1.4rem; }
  h1 { font-family: var(--display); font-weight: 400; font-size: clamp(2.3rem, 6vw, 3.4rem); line-height: 1.1; margin: 0; }
  .title p { margin: .2rem 0 0; }

  .tools { display: flex; align-items: center; gap: .8rem 1.4rem; flex-wrap: wrap; margin-bottom: .9rem; }
  .tools input { flex: 1 1 16rem; min-width: 0; background: var(--leaf); border: 1.5px solid var(--border-control); border-radius: 3px; padding: .5rem .8rem; }
  .tools input::placeholder, textarea::placeholder { color: var(--ink-muted-aa); opacity: 1; }
  .filters { display: flex; flex-wrap: wrap; gap: .2rem; }
  .filters button { display: inline-flex; align-items: center; gap: .45rem; background: none; border: 0; border-bottom: 2.5px solid transparent; padding: .4rem .6rem; color: var(--ink-muted-aa); }
  .filters button:hover { color: var(--ink); }
  .filters button[aria-pressed=true] { color: var(--ink); font-weight: 600; border-color: var(--sindoor); }
  .filters b { font-weight: 400; font-variant-numeric: tabular-nums; }
  .sort-field { display: none; }

  /* string-holes: open to all, open to link-holders, sealed */
  .hole { display: inline-block; width: 13px; height: 13px; border-radius: 50%; border: 2px solid var(--sindoor); background: var(--leaf); flex: none; }
  .hole.public { background: var(--sindoor); }
  .hole.private { border-color: var(--ink); background: var(--ink); border-radius: 2px; }

  table { width: 100%; border-collapse: collapse; background: var(--leaf); }
  thead { background: var(--paper); }
  th { text-align: left; font-weight: 500; color: var(--ink-muted-aa); padding: 0 .8rem; font-size: .92rem; }
  th button { background: none; border: 0; padding: .5rem 0; font-weight: 500; color: inherit; white-space: nowrap; }
  th button:hover { color: var(--sindoor-deep); }
  th button::after { content: "↓"; margin-left: .35rem; visibility: hidden; }
  th.num button { display: inline-flex; flex-direction: row-reverse; }
  th.num button::after { margin: 0 .35rem 0 0; }
  th[aria-sort] button { color: var(--ink); font-weight: 600; }
  th[aria-sort] button::after { visibility: visible; }
  th[aria-sort=ascending] button::after { content: "↑"; }
  th.num, td.num { text-align: right; }
  tbody tr { border-bottom: 1px solid var(--rule); }
  tbody tr:hover { background: #fdf7e6; }
  td { padding: .6rem .8rem; }
  td.string { width: 3rem; padding: 0; text-align: center; line-height: 0; background: linear-gradient(var(--sindoor), var(--sindoor)) center / 1.5px 100% no-repeat; }
  td.key { overflow-wrap: anywhere; }
  td.key a { display: block; color: var(--ink); border: 0; padding: .15rem 0; font-size: 1.06rem; line-height: 1.4; }
  td.key a:hover .name { color: var(--sindoor-deep); text-decoration: underline; text-decoration-color: var(--haldi); text-underline-offset: .2em; }
  td.key .dir { color: var(--ink-muted-aa); font-weight: 400; }
  td.meta { color: var(--ink-muted-aa); white-space: nowrap; font-variant-numeric: tabular-nums; }
  td select { background: none; border: 1.5px solid transparent; border-radius: 3px; padding: .25rem .2rem; margin-left: -.5rem; cursor: pointer; }
  td select:hover { border-color: var(--border-control); }
  td.act { text-align: right; white-space: nowrap; }
  td.act button { background: none; border: 0; padding: .3rem .5rem; color: var(--ink-muted-aa); }
  td.act button:hover { color: var(--sindoor-deep); text-decoration: underline; text-underline-offset: .2em; }
  .note { padding: 3rem 1.5rem; text-align: center; background: var(--leaf); }
  .note p { margin: 0 0 1rem; }
  .legend { font-size: .92rem; margin: .9rem 0 0; }
  .error { color: var(--sindoor-deep); font-weight: 600; }

  dialog { color: var(--ink); background: var(--leaf); border: 0; padding: 0; }
  dialog::backdrop { background: #1a1203a0; }
  .sheet { width: min(44rem, calc(100vw - 1.6rem)); max-height: calc(100dvh - 1.6rem); border-radius: 4px; border-top: 5px double var(--sindoor); }
  .sheet .inner { padding: clamp(1.1rem, 4vw, 2rem); display: grid; gap: 1.1rem; }
  .sheet header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
  .sheet h2 { font-family: var(--display); font-weight: 400; font-size: 1.8rem; line-height: 1.2; margin: 0; }
  .sheet p { margin: 0; }
  .field { display: grid; gap: .3rem; min-width: 0; align-content: start; }
  .field > label, .field > .label { font-weight: 600; }
  .field input[type=text], .field textarea, .field select { width: 100%; background: #fff9ea; border: 1.5px solid var(--border-control); border-radius: 3px; padding: .5rem .7rem; }
  .field textarea { min-height: 13rem; resize: vertical; font: .9rem/1.55 ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
  .field small { color: var(--ink-muted-aa); font-size: .9rem; overflow-wrap: anywhere; }
  .pair { display: grid; grid-template-columns: 1fr 11rem; gap: 1.1rem; }
  .drop { display: block; border: 1.5px dashed var(--border-control); border-radius: 3px; padding: .9rem; text-align: center; cursor: pointer; }
  .drop:hover, .drop.over, .drop:focus-within { border-color: var(--sindoor); background: #fff9ea; }
  .drop input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .actions { display: flex; justify-content: flex-end; align-items: center; gap: .8rem; flex-wrap: wrap; }
  .actions .error { margin-right: auto; }
  .code { display: flex; align-items: flex-start; gap: .8rem; background: var(--ink); color: #f5e6c4; border-radius: 3px; padding: .7rem .7rem .7rem 1rem; }
  .code pre { flex: 1; min-width: 0; margin: 0; overflow-x: auto; font: .88rem/1.55 ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
  .code button { background: none; border: 0; color: #f0c877; padding: 0 .3rem; font-size: .92rem; }
  .code button:hover { text-decoration: underline; }
  .code button:focus-visible { outline-color: var(--haldi); }

  .viewer { position: fixed; inset: 0 0 0 auto; width: min(960px, 96vw); height: 100dvh; max-width: none; max-height: none; margin: 0; border-left: 5px double var(--sindoor); }
  .viewer[open] { display: flex; flex-direction: column; animation: slide .22s ease-out; }
  .viewer header { display: flex; align-items: center; gap: .7rem; padding: .7rem 1rem; border-bottom: 1px solid var(--rule); }
  .viewer header span { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .viewer iframe { flex: 1; width: 100%; border: 0; background: #fff; }
  a.btn { font-size: 1rem; }
  @keyframes slide { from { transform: translateX(3rem); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }

  /* a popover, so it shows above an open dialog */
  .toast { position: fixed; inset: auto auto 1.5rem 50%; margin: 0; border: 0; translate: -50% 0; background: var(--ink); color: #fdf2d8; padding: .55rem 1.1rem; border-radius: 3px; max-width: 90vw; pointer-events: none; }

  @media (max-width: 760px) {
    .sort-field { display: flex; align-items: center; gap: .5rem; }
    .sort-field select { background: var(--leaf); border: 1.5px solid var(--border-control); border-radius: 3px; padding: .4rem .5rem; }
    .filters { gap: 0; }
    .filters button { padding-inline: .35rem; gap: .35rem; }
    thead { display: none; }
    table, tbody { display: block; }
    tbody tr { display: grid; grid-template-columns: 2.4rem auto auto 1fr; align-items: center; column-gap: .9rem; }
    td { padding: 0; }
    td.string { grid-row: 1 / 4; width: auto; height: 100%; display: grid; place-items: center; }
    td.key { grid-column: 2 / -1; padding: .6rem .8rem 0 0; }
    td.meta { font-size: .92rem; }
    td.num { text-align: left; }
    td.vis { grid-column: 2 / 4; padding-bottom: .4rem; }
    td.act { padding: 0 .4rem .4rem 0; }
    .pair { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <a class="mark" href="/" lang="hi" aria-label="Pustak home">पुस्तक</a>
    <nav aria-label="Account">
      <a href="/${user}" title="${esc(email)}">@${user}</a>
      <button type="button" data-open="connect">Connect an agent</button>
      <a href="/_docs">API</a>
      <form method="POST" action="/logout"><button type="submit">Sign out</button></form>
    </nav>
  </header>

  <main>
    <div class="title">
      <div>
        <h1>Your pages</h1>
        <p class="quiet" id="status" role="status">Loading…</p>
      </div>
      <button type="button" class="btn" data-open="compose">New page</button>
    </div>

    <div id="index" hidden>
      <div class="tools">
        <input id="q" type="search" placeholder="Find by path" aria-label="Find by path" autocomplete="off" />
        <div class="filters" id="filters" role="group" aria-label="Show">
          <button type="button" data-filter="" aria-pressed="true">All <b></b></button>
          <button type="button" data-filter="public" aria-pressed="false"><i class="hole public"></i>Public <b></b></button>
          <button type="button" data-filter="unlisted" aria-pressed="false"><i class="hole"></i>Unlisted <b></b></button>
          <button type="button" data-filter="private" aria-pressed="false"><i class="hole private"></i>Private <b></b></button>
        </div>
        <label class="sort-field">Sort
          <select id="sort">
            <option value="name">Path, A to Z</option>
            <option value="-name">Path, Z to A</option>
            <option value="-date">Newest first</option>
            <option value="date">Oldest first</option>
            <option value="-size">Largest first</option>
            <option value="size">Smallest first</option>
          </select>
        </label>
      </div>
      <table id="tbl">
        <thead><tr>
          <th><span hidden>Visibility mark</span></th>
          <th data-sort="name"><button type="button">Path</button></th>
          <th>Type</th>
          <th class="num" data-sort="size"><button type="button">Size</button></th>
          <th data-sort="date"><button type="button">Updated</button></th>
          <th>Visibility</th>
          <th></th>
        </tr></thead>
        <tbody id="rows"></tbody>
      </table>
      <div class="note" id="nomatch" hidden><p>No pages match.</p><button type="button" class="btn plain" id="clear">Show all pages</button></div>
      <p class="legend quiet">Public pages appear on <a href="/${user}">your profile</a>. Unlisted pages are not protected: anyone with the link can open them. Private pages open only for you.</p>
    </div>
    <div class="note" id="empty" hidden><p>No pages yet. Add an HTML or Markdown file, or connect an agent and let it publish for you.</p><button type="button" class="btn" data-open="compose">New page</button></div>
  </main>
</div>

<dialog class="sheet" id="compose" aria-labelledby="compose-h">
  <form class="inner" id="compose-form">
    <header><h2 id="compose-h">New page</h2><button type="button" class="btn plain" data-close>Close</button></header>
    <label class="drop" id="drop"><input id="up-file" type="file" accept=".html,.htm,.md,.markdown,text/html,text/markdown" /><span id="drop-name"></span></label>
    <div class="field" id="body-field">
      <label for="up-body">Or paste the content</label>
      <textarea id="up-body" spellcheck="false"></textarea>
    </div>
    <div class="pair">
      <div class="field">
        <label for="up-path">Path</label>
        <input id="up-path" type="text" placeholder="notes/reading-list.md" autocomplete="off" autocapitalize="off" spellcheck="false" required />
        <small id="up-url"></small>
      </div>
      <div class="field">
        <label for="up-type">Format</label>
        <select id="up-type"><option value="html">HTML</option><option value="markdown">Markdown</option></select>
      </div>
    </div>
    <div class="actions"><span class="error" id="up-error" role="alert"></span><button type="submit" class="btn" id="up-go">Save page</button></div>
  </form>
</dialog>

<dialog class="sheet" id="connect" aria-labelledby="connect-h">
  <div class="inner">
    <header><h2 id="connect-h">Connect an agent</h2><button type="button" class="btn plain" data-close>Close</button></header>
    <p>Pustak is an MCP server. Once connected, your agent can list, read, write and delete your pages, set their visibility, and use the <strong>explainer</strong> and <strong>learn</strong> prompts. It will send you here to approve access as @${user}.</p>
    <div class="field"><span class="label">Endpoint</span><div class="code"><pre id="mcp-url"></pre><button type="button" data-copy="mcp-url">Copy</button></div></div>
    <div class="field"><span class="label">Claude Code</span><div class="code"><pre id="mcp-cli"></pre><button type="button" data-copy="mcp-cli">Copy</button></div></div>
    <div class="field"><span class="label">Claude Desktop or Cursor config</span><div class="code"><pre id="mcp-json"></pre><button type="button" data-copy="mcp-json">Copy</button></div></div>
    <p>Or give your agent the <a href="/install">install prompt</a> and let it set itself up.</p>
  </div>
</dialog>

<dialog class="viewer" id="viewer" aria-labelledby="v-key">
  <header><span id="v-key"></span><a class="btn plain" id="v-open" target="_blank" rel="noopener">Open in new tab</a><button type="button" class="btn plain" data-close>Close</button></header>
  <iframe id="v-frame" title="Page preview"></iframe>
</dialog>
<div class="toast" id="toast" popover="manual" role="status"></div>

<script>
const USERNAME = ${JSON.stringify(username)};
const SORT_KEY = 'pustak:sort';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const hrefFor = (key) => '/' + key.split('/').map(encodeURIComponent).join('/');
const isMd = (path) => /[.](md|markdown)$/i.test(path);
const fmtSize = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const fmtDate = (s) => new Date(s).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
function fmtType(p) {
  const t = (p.contentType || '').split(';')[0];
  if (isMd(p.path) || t === 'text/markdown') return 'Markdown';
  return t === 'text/html' ? 'HTML' : (t.split('/')[1] || 'File').slice(0, 14).toUpperCase();
}
function setStatus(msg, err) { const el = $('#status'); el.textContent = msg; el.classList.toggle('error', !!err); }

let pages = [], filter = '';

// The chosen order outlives the visit. Storage can be blocked, and any page on this
// origin can write to it, so only a value the menu offers is accepted.
const sortSel = $('#sort');
try {
  const saved = localStorage.getItem(SORT_KEY);
  if ([...sortSel.options].some((o) => o.value === saved)) sortSel.value = saved;
} catch {}
function setSort(value) {
  sortSel.value = value;
  try { localStorage.setItem(SORT_KEY, value); } catch {}
  applyView();
}
sortSel.addEventListener('change', () => setSort(sortSel.value));
document.querySelectorAll('th[data-sort]').forEach((th) => th.firstElementChild.addEventListener('click', () => {
  const key = th.dataset.sort, now = sortSel.value;
  if (now === key) setSort('-' + key);
  else if (now === '-' + key) setSort(key);
  else setSort(key === 'name' ? key : '-' + key); // newest and largest first
}));

async function load() {
  try {
    const res = await fetch('/_list', { credentials: 'same-origin' });
    if (res.status === 401) { location.href = '/_login'; return; }
    if (!res.ok) return setStatus('Could not load your pages (error ' + res.status + '). Reload to try again.', true);
    pages = (await res.json()).pages || [];
  } catch { return setStatus('Could not reach Pustak. Check your connection and reload.', true); }
  $('#empty').hidden = pages.length > 0;
  $('#index').hidden = pages.length === 0;
  const total = pages.reduce((sum, p) => sum + (p.size || 0), 0);
  setStatus(pages.length ? pages.length + (pages.length === 1 ? ' page, ' : ' pages, ') + fmtSize(total) : '');
  document.querySelectorAll('#filters button').forEach((b) => {
    const f = b.dataset.filter;
    b.querySelector('b').textContent = f ? pages.filter((p) => p.visibility === f).length : pages.length;
  });
  applyView();
}

function applyView() {
  const q = $('#q').value.trim().toLowerCase();
  const sort = sortSel.value, dir = sort[0] === '-' ? -1 : 1, key = sort.replace('-', '');
  document.querySelectorAll('th[data-sort]').forEach((th) => {
    if (th.dataset.sort === key) th.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending');
    else th.removeAttribute('aria-sort');
  });
  document.querySelectorAll('#filters button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === filter)));
  const byPath = (a, b) => a.path.localeCompare(b.path);
  const view = pages.filter((p) => (!filter || p.visibility === filter) && (!q || p.path.toLowerCase().includes(q)));
  view.sort((a, b) => {
    if (key === 'size') return (a.size - b.size) * dir || byPath(a, b);
    if (key === 'date') return (new Date(a.uploaded) - new Date(b.uploaded)) * dir || byPath(a, b);
    return byPath(a, b) * dir;
  });
  $('#tbl').hidden = !view.length;
  $('#nomatch').hidden = !!view.length;
  $('#rows').innerHTML = view.map((p) => {
    const cut = p.path.lastIndexOf('/') + 1, k = esc(p.key), path = esc(p.path);
    const option = (v, label) => '<option value="' + v + '"' + (p.visibility === v ? ' selected' : '') + '>' + label + '</option>';
    return '<tr data-key="' + k + '">' +
      '<td class="string"><i class="hole ' + p.visibility + '"></i></td>' +
      '<td class="key"><a href="' + esc(hrefFor(p.key)) + '"><span class="dir">' + esc(p.path.slice(0, cut)) + '</span><span class="name">' + esc(p.path.slice(cut)) + '</span></a></td>' +
      '<td class="meta" title="' + esc(p.contentType || '') + '">' + esc(fmtType(p)) + '</td>' +
      '<td class="meta num">' + fmtSize(p.size) + '</td>' +
      '<td class="meta">' + esc(fmtDate(p.uploaded)) + '</td>' +
      '<td class="vis"><select aria-label="Visibility of ' + path + '">' + option('public', 'Public') + option('unlisted', 'Unlisted') + option('private', 'Private') + '</select></td>' +
      '<td class="act"><button type="button" data-do="copy" aria-label="Copy link to ' + path + '">Copy link</button><button type="button" data-do="delete" aria-label="Delete ' + path + '">Delete</button></td></tr>';
  }).join('');
}

$('#rows').addEventListener('click', (e) => {
  const key = e.target.closest('tr').dataset.key;
  const link = e.target.closest('a'), action = e.target.closest('button');
  if (link && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) { e.preventDefault(); openViewer(key); }
  else if (action) action.dataset.do === 'copy' ? copyText(location.origin + hrefFor(key), 'Link copied') : del(key);
});
$('#rows').addEventListener('change', (e) => setVis(e.target, e.target.closest('tr').dataset.key));
$('#filters').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) { filter = b.dataset.filter; applyView(); }
});
$('#q').addEventListener('input', applyView);
$('#clear').addEventListener('click', () => { filter = ''; $('#q').value = ''; applyView(); });

// Dialogs: Escape and focus return come with <dialog>; a backdrop click closes too.
document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => document.getElementById(b.dataset.open).showModal()));
document.querySelectorAll('dialog').forEach((d) => {
  d.addEventListener('mousedown', (e) => { if (e.target === d) d.close(); });
  d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => d.close()));
});
function openViewer(key) {
  const page = pages.find((p) => p.key === key), href = hrefFor(key);
  $('#v-key').textContent = page.path;
  $('#v-open').href = href;
  $('#v-frame').src = href + (fmtType(page) === 'Markdown' ? '?pustak-embed=1' : '');
  $('#viewer').showModal();
}
$('#viewer').addEventListener('close', () => { $('#v-frame').src = 'about:blank'; });

let toastTimer;
function toast(text) {
  const t = $('#toast'); t.hidePopover(); t.textContent = text; t.showPopover();
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidePopover(), 2400);
}
const copyText = (text, done) => navigator.clipboard.writeText(text).then(() => toast(done), () => toast('Copy failed'));

async function del(key) {
  if (!confirm('Delete "' + key + '"? This cannot be undone.')) return;
  const res = await fetch(hrefFor(key), { method: 'DELETE', credentials: 'same-origin' }).catch(() => null);
  if (res && res.ok) { toast('Page deleted'); load(); } else toast('Could not delete the page. Try again.');
}

async function setVis(sel, key) {
  const next = sel.value, prev = pages.find((p) => p.key === key).visibility;
  if (next === 'public' && !confirm('Make this page public? Anyone can open it, it will appear on your profile, and search engines may index it.')) { sel.value = prev; return; }
  const res = await fetch(hrefFor(key), {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ visibility: next }),
  }).catch(() => null);
  if (res && res.ok) { toast('Page is now ' + next); load(); }
  else { sel.value = prev; toast('Could not change visibility. Try again.'); }
}

// New page
const fileInput = $('#up-file'), pathInput = $('#up-path'), typeSel = $('#up-type'), drop = $('#drop');
const relPath = () => { const p = pathInput.value.trim().replace(/^[/]+/, ''); return p.startsWith(USERNAME + '/') ? p.slice(USERNAME.length + 1) : p; };
function syncCompose() {
  const file = fileInput.files[0];
  $('#drop-name').textContent = file ? file.name + ' — choose another' : 'Drop an HTML or Markdown file, or click to choose';
  $('#body-field').hidden = !!file;
  $('#up-url').textContent = location.host + '/' + USERNAME + '/' + relPath();
}
function guessType(name) { if (/[.][a-z]+$/i.test(name)) typeSel.value = isMd(name) ? 'markdown' : 'html'; }
function fileChosen() {
  const file = fileInput.files[0];
  if (file) { if (!pathInput.value.trim()) pathInput.value = file.name; guessType(file.name); }
  syncCompose();
}
fileInput.addEventListener('change', fileChosen);
pathInput.addEventListener('input', () => { if (!fileInput.files[0]) guessType(relPath()); syncCompose(); });
['dragenter', 'dragover', 'dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.toggle('over', ev === 'dragenter' || ev === 'dragover'); }));
drop.addEventListener('drop', (e) => { if (e.dataTransfer.files.length) { fileInput.files = e.dataTransfer.files; fileChosen(); } });
syncCompose();

$('#compose-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fail = (msg) => { $('#up-error').textContent = msg; };
  const rel = relPath(), body = fileInput.files[0] || $('#up-body').value;
  fail('');
  if (!rel) return fail('Give the page a path.');
  if (typeof body === 'string' ? !body.trim() : !body.size) return fail('Choose a file with content, or paste some.');
  const key = USERNAME + '/' + rel;
  if (pages.some((p) => p.key === key) && !confirm('"' + key + '" already exists. Replace it?')) return;
  $('#up-go').disabled = true;
  const type = typeSel.value === 'markdown' ? 'text/markdown; charset=utf-8' : 'text/html; charset=utf-8';
  const res = await fetch(hrefFor(key), { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': type }, body }).catch(() => null);
  $('#up-go').disabled = false;
  if (!res || !res.ok) return fail('Could not save the page' + (res ? ' (error ' + res.status + ')' : '') + '. Try again.');
  e.target.reset(); syncCompose(); $('#compose').close(); toast('Page saved'); load();
});

// MCP connection details for this host.
const mcpUrl = location.origin + '/mcp';
$('#mcp-url').textContent = mcpUrl;
$('#mcp-cli').textContent = 'claude mcp add --transport http pustak ' + mcpUrl;
$('#mcp-json').textContent = JSON.stringify({ mcpServers: { pustak: { type: 'http', url: mcpUrl } } }, null, 2);
document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copyText(document.getElementById(b.dataset.copy).textContent, 'Copied')));

load();
</script>
</body>
</html>`
}
