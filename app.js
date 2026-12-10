'use strict';

const API = 'https://api.modrinth.com/v2';
const DEFAULT_MODS = [
  'sodium',
  'fabric-api',
  'fabric-language-kotlin',
  'iris',
  'yacl',
  'zoomify',
  'cloth-config',
  'malilib',
  'minihud',
  'advancements-reloaded',
];
const LS_MODS = 'minemodhub.mods';
const LS_SET = 'minemodhub.settings';

const $ = (id) => document.getElementById(id);
const els = {
  version: $('gameVersion'),
  loader: $('loader'),
  check: $('checkBtn'),
  summary: $('summary'),
  grid: $('modGrid'),
  addForm: $('addForm'),
  addInput: $('addInput'),
  searchResults: $('searchResults'),
  message: $('message'),
};

let mods = load(LS_MODS, DEFAULT_MODS.slice());
let settings = load(LS_SET, { version: '', loader: 'fabric' });
let projects = {}; // slug -> Modrinth project object
let projectById = {}; // project_id -> project object (cache for dependency resolution)
let results = {}; // slug -> { supported, versionNumber, versionType, deps: [{id, name}] }

function load(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
}
function save() {
  localStorage.setItem(LS_MODS, JSON.stringify(mods));
  localStorage.setItem(LS_SET, JSON.stringify(settings));
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
async function api(path) {
  const res = await fetch(API + path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('Modrinth API ' + res.status + ': ' + path);
  return res.json();
}
function setMessage(text) { els.message.textContent = text || ''; }

/* ---------- 初期化 ---------- */

async function init() {
  els.loader.value = settings.loader || 'fabric';
  els.loader.addEventListener('change', () => { settings.loader = els.loader.value; save(); });
  els.version.addEventListener('change', () => { settings.version = els.version.value; save(); });
  els.check.addEventListener('click', checkAll);
  els.addForm.addEventListener('submit', onAdd);
  els.grid.addEventListener('click', onGridClick);

  await populateVersions();
  await fetchProjects();
  render();
  if (els.version.value) checkAll();
}

async function populateVersions() {
  try {
    const data = await api('/tag/game_version');
    const releases = data.filter((v) => v.version_type === 'release').map((v) => v.version);
    // Modrinth APIは新しい順に返すので、そのまま使う
    els.version.innerHTML = releases.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    els.version.value = releases.includes(settings.version) ? settings.version : (releases[0] || '');
    settings.version = els.version.value;
    save();
  } catch (e) {
    els.version.innerHTML = '<option value="">取得失敗</option>';
    setMessage('Minecraftバージョン一覧の取得に失敗しました: ' + e.message);
  }
}

async function fetchProjects() {
  await Promise.all(mods.map(async (slug) => {
    try {
      const p = await api('/project/' + encodeURIComponent(slug));
      projects[slug] = p;
      if (p.id) projectById[p.id] = p;
    } catch {
      projects[slug] = null; // 見つからない場合はスラッグのまま表示
    }
  }));
}

/* ---------- チェック ---------- */

async function checkOne(slug) {
  const q = 'loaders=' + encodeURIComponent(JSON.stringify([settings.loader]))
    + '&game_versions=' + encodeURIComponent(JSON.stringify([settings.version]));
  const matched = await api(`/project/${encodeURIComponent(slug)}/version?${q}`);
  let versionForDeps = matched[0] || null;
  if (!versionForDeps) {
    const all = await api(`/project/${encodeURIComponent(slug)}/version`);
    versionForDeps = all[0] || null;
  }
  const deps = [];
  if (versionForDeps && Array.isArray(versionForDeps.dependencies)) {
    for (const d of versionForDeps.dependencies) {
      if (d.dependency_type !== 'required' || !d.project_id) continue;
      let name = d.project_id;
      try {
        if (!projectById[d.project_id]) projectById[d.project_id] = await api('/project/' + d.project_id);
        name = projectById[d.project_id].title || name;
      } catch { /* 名前が取れなくてもIDで表示する */ }
      deps.push({ id: d.project_id, name });
    }
  }
  return {
    supported: matched.length > 0,
    versionNumber: matched[0] ? matched[0].version_number : null,
    versionType: matched[0] ? matched[0].version_type : null,
    deps,
  };
}

async function checkAll() {
  if (!settings.version) { setMessage('バージョンが選択されていません'); return; }
  els.check.disabled = true;
  els.check.textContent = 'チェック中…';
  setMessage('');
  results = {};
  render();
  try {
    await Promise.all(mods.map(async (slug) => {
      try {
        results[slug] = await checkOne(slug);
      } catch {
        results[slug] = { supported: false, versionNumber: null, versionType: null, deps: [], error: true };
      }
    }));
  } finally {
    els.check.disabled = false;
    els.check.textContent = 'チェック';
    render();
  }
}

/* ---------- 描画 ---------- */

function depWarnings(slug) {
  const r = results[slug];
  if (!r || !r.deps.length) return { missing: [], blocked: [] };
  const inListIds = new Set(mods.map((s) => projects[s] && projects[s].id).filter(Boolean));
  const missing = [];
  const blocked = [];
  for (const d of r.deps) {
    if (!inListIds.has(d.id)) {
      missing.push(d.name);
    } else {
      const depSlug = mods.find((s) => projects[s] && projects[s].id === d.id);
      if (depSlug && results[depSlug] && !results[depSlug].supported) blocked.push(d.name);
    }
  }
  return { missing, blocked };
}

function render() {
  const supportedCount = mods.filter((s) => results[s] && results[s].supported).length;
  const checkedCount = Object.keys(results).length;
  els.summary.textContent = checkedCount ? `${supportedCount} / ${mods.length} 対応` : '';

  els.grid.innerHTML = mods.map((slug) => {
    const p = projects[slug];
    const r = results[slug];
    const name = p ? p.title : slug;
    const icon = p && p.icon_url ? `<img src="${esc(p.icon_url)}" alt="">` : '<img alt="">';
    let badge;
    if (!r) badge = '<span class="badge unknown">未チェック</span>';
    else if (r.error) badge = '<span class="badge unknown">取得エラー</span>';
    else if (r.supported) badge = '<span class="badge ok">対応済み</span>';
    else badge = '<span class="badge ng">未対応</span>';
    const detail = r && r.supported
      ? `<div class="detail">最新: ${esc(r.versionNumber)}（${esc(r.versionType)}）</div>`
      : '';
    let depsHtml = '';
    if (r && r.deps.length) {
      depsHtml = `<div class="deps">前提: ${r.deps.map((d) => esc(d.name)).join('、')}</div>`;
      const w = depWarnings(slug);
      if (w.missing.length) depsHtml += `<div class="warn">⚠ 前提MOD不足: ${w.missing.map(esc).join('、')}</div>`;
      if (w.blocked.length) depsHtml += `<div class="warn blocked">⚠ 前提MOD（${w.blocked.map(esc).join('、')}）が未対応のため、このMODはまだ使えません</div>`;
    }
    return `<article class="card">
      <div class="card-head">${icon}
        <div><div class="name">${esc(name)}</div><div class="slug">${esc(slug)}</div></div>
        <button class="btn btn-small remove-btn" data-remove="${esc(slug)}">削除</button>
      </div>
      ${badge}${detail}${depsHtml}
    </article>`;
  }).join('');
}

/* ---------- 追加・削除 ---------- */

function onGridClick(e) {
  const btn = e.target.closest('[data-remove]');
  if (!btn) return;
  const slug = btn.getAttribute('data-remove');
  mods = mods.filter((s) => s !== slug);
  delete projects[slug];
  delete results[slug];
  save();
  render();
}

async function addMod(slug) {
  slug = String(slug || '').trim().toLowerCase();
  if (!slug) return;
  if (mods.includes(slug)) { setMessage('すでに追加されています: ' + slug); return; }
  try {
    const p = await api('/project/' + encodeURIComponent(slug));
    projects[slug] = p;
    if (p.id) projectById[p.id] = p;
  } catch {
    setMessage('Modrinthで見つかりませんでした: ' + slug);
    return;
  }
  mods.push(slug);
  save();
  els.searchResults.innerHTML = '';
  setMessage('');
  render();
  if (settings.version) checkAll();
}

async function onAdd(e) {
  e.preventDefault();
  const q = els.addInput.value.trim();
  if (!q) return;
  setMessage('');
  els.searchResults.innerHTML = '';
  // まずスラッグとして直接試す
  try {
    await api('/project/' + encodeURIComponent(q.toLowerCase()));
    await addMod(q.toLowerCase());
    els.addInput.value = '';
    return;
  } catch { /* スラッグでなければ検索へ */ }
  // 名前で検索（MODのみ）
  try {
    const facets = encodeURIComponent('[["project_type:mod"]]');
    const data = await api(`/search?query=${encodeURIComponent(q)}&facets=${facets}&limit=8`);
    if (!data.hits.length) { setMessage('検索結果がありませんでした'); return; }
    els.searchResults.innerHTML = data.hits.map((h) =>
      `<button type="button" class="btn search-hit" data-add="${esc(h.slug)}">＋ ${esc(h.title)}（${esc(h.slug)}）</button>`
    ).join('');
    els.searchResults.querySelectorAll('[data-add]').forEach((b) => {
      b.addEventListener('click', async () => { await addMod(b.getAttribute('data-add')); els.addInput.value = ''; });
    });
  } catch (err) {
    setMessage('検索に失敗しました: ' + err.message);
  }
}

init();
