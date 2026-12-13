// Daily DSH activity log: every entry comes from the public memory whitelist.
// The page only renders data produced by build_log.mjs; it never touches the DB.
const INDEX_URL = 'index.json';
const THEME_KEY = 'dsh-log-theme';
const $ = (id) => document.getElementById(id);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = { index: null, day: null, date: null, expanded: false };

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function fmtStamp(iso) {
  return String(iso || '').slice(5, 16).replace('T', ' ');
}

// ---------------------------------------------------------------- theme

function resolvedTheme(mode) {
  if (mode === 'light' || mode === 'dark') return mode;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(mode, persist = true) {
  const resolved = resolvedTheme(mode);
  document.documentElement.dataset.theme = resolved;
  if (persist) localStorage.setItem(THEME_KEY, mode);
  const button = $('themeToggle');
  if (button) button.setAttribute('aria-label', resolved === 'dark' ? '切换到浅色' : '切换到深色');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#080a10' : '#f5f6fa');
}

function setupTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  applyTheme(saved === 'light' || saved === 'dark' ? saved : 'system', false);
  $('themeToggle')?.addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!localStorage.getItem(THEME_KEY)) applyTheme('system', false);
  });
}

// ---------------------------------------------------------------- data

async function loadJson(url) {
  if (window.__LOG_FS__ && Object.prototype.hasOwnProperty.call(window.__LOG_FS__, url)) {
    return JSON.parse(window.__LOG_FS__[url]);
  }
  const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
  if (!res.ok) throw new Error(url + ' 读取失败：HTTP ' + res.status);
  return res.json();
}

function validateIndex(index) {
  if (!index || !Array.isArray(index.days) || !index.days.length) throw new Error('index.json 里没有日期');
  return index;
}

// ---------------------------------------------------------------- markdown-lite

function inline(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener noreferrer" target="_blank">$1</a>');
}

function renderBody(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let para = [];
  let list = [];

  const flushPara = () => {
    if (!para.length) return;
    out.push('<p>' + para.map(inline).join('<br>') + '</p>');
    para = [];
  };
  const flushList = () => {
    if (!list.length) return;
    out.push('<ul>' + list.map((x) => '<li>' + inline(x) + '</li>').join('') + '</ul>');
    list = [];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if (/^###\s+/.test(line)) {
      flushPara(); flushList();
      out.push('<h4>' + inline(line.replace(/^###\s+/, '')) + '</h4>');
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      flushPara();
      list.push(line.replace(/^[-*]\s+/, ''));
      continue;
    }
    flushList();
    para.push(line);
  }
  flushPara();
  flushList();
  return out.join('');
}

// ---------------------------------------------------------------- render

function renderDays() {
  const nav = $('days');
  nav.replaceChildren();
  for (const d of state.index.days) {
    const a = document.createElement('a');
    a.href = '#/' + d.date;
    a.className = 'day-chip';
    a.textContent = d.date.slice(5).replace('-', '.');
    a.title = d.date + ' · ' + d.entries + ' 条';
    if (d.date === state.date) a.setAttribute('aria-current', 'true');
    nav.append(a);
  }
}

function renderNavigation() {
  const days = state.index.days;
  const i = days.findIndex((d) => d.date === state.date);
  const prev = i >= 0 ? days[i + 1] : null;
  const next = i > 0 ? days[i - 1] : null;
  const prevEl = $('prevDay');
  const nextEl = $('nextDay');
  if (prev) { prevEl.hidden = false; prevEl.href = '#/' + prev.date; } else { prevEl.hidden = true; }
  if (next) { nextEl.hidden = false; nextEl.href = '#/' + next.date; } else { nextEl.hidden = true; }
}

function groupEntries(entries) {
  const groups = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && last.project === entry.project) last.entries.push(entry);
    else groups.push({ project: entry.project, entries: [entry] });
  }
  return groups;
}

const ENTRY_LIMIT = 5;

function renderTimeline() {
  const { day } = state;
  const timeline = $('timeline');
  timeline.replaceChildren();
  $('empty').hidden = day.entries.length > 0;
  const all = day.entries;
  const visible = state.expanded ? all : all.slice(0, ENTRY_LIMIT);
  let index = 0;

  for (const group of groupEntries(visible)) {
    for (const entry of group.entries) {
      const card = document.createElement('article');
      card.className = 'entry';
      card.style.setProperty('--i', String(index));
      index += 1;
      card.innerHTML = [
        '<p class="entry-project">' + escapeHtml(group.project) + '</p>',
        '<h2 class="entry-title">' + escapeHtml(entry.title) + '</h2>',
        '<p class="entry-summary">' + escapeHtml(entry.summary || '') + '</p>',
        '<div class="entry-body" hidden>' + renderBody(entry.body) + '</div>',
        entry.tags && entry.tags.length
          ? '<div class="entry-tags">' + entry.tags.map((t) => '<span>' + escapeHtml(t) + '</span>').join('') + '</div>'
          : '',
        '<p class="entry-id">' + escapeHtml(entry.id) + '</p>',
      ].join('');

      const summary = card.querySelector('.entry-summary');
      const full = card.querySelector('.entry-body');
      if (full && entry.body && entry.body.length > (entry.summary || '').length + 20) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'entry-toggle';
        button.textContent = '展开全文';
        button.setAttribute('aria-expanded', 'false');
        button.addEventListener('click', () => {
          const open = full.hidden;
          full.hidden = !open;
          summary.hidden = open;
          button.textContent = open ? '收起' : '展开全文';
          button.setAttribute('aria-expanded', String(open));
        });
        full.after(button);
      }
      timeline.append(card);
    }
  }

  if (!state.expanded && all.length > ENTRY_LIMIT) {
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'more-btn';
    more.textContent = '查看全部 ' + all.length + ' 条';
    more.addEventListener('click', () => {
      state.expanded = true;
      renderTimeline();
    });
    timeline.append(more);
  }

  requestAnimationFrame(() => timeline.classList.add('in'));
}

function renderDay() {
  const { day, date } = state;
  const meta = state.index.days.find((d) => d.date === date);
  const weekday = day.weekday || meta?.weekday || '';
  const projects = new Set(day.entries.map((e) => e.project)).size;

  $('metaDate').textContent = date + ' ' + weekday;
  $('metaEntries').textContent = String(day.entries.length);
  $('metaProjects').textContent = String(projects);
  $('dayDate').textContent = date.slice(5).replace('-', '.');
  $('daySub').textContent = weekday + ' · ' + day.entries.length + ' 条记录 · ' + projects + ' 个项目';
  document.title = date + ' · 个人 DSH 使用记录';
  renderDays();
  renderNavigation();
  renderTimeline();
  $('updated').textContent = '更新于 ' + fmtStamp(state.index.updated);
}

// ---------------------------------------------------------------- route

async function loadIndex() {
  if (!state.index) state.index = validateIndex(await loadJson(INDEX_URL));
  return state.index;
}

async function route() {
  try {
    const index = await loadIndex();
    const raw = decodeURIComponent(location.hash.replace(/^#\/?/, '')).trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : index.latest.date;
    const meta = index.days.find((d) => d.date === date);
    if (!meta) throw new Error('索引里没有 ' + date);
    if (!state.day || state.date !== date) {
      state.day = await loadJson(meta.file);
      state.date = date;
      state.expanded = false;
    }
    renderDay();
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  } catch (error) {
    const box = $('error');
    box.hidden = false;
    box.textContent = '加载失败：' + (error?.message || String(error));
  }
}

window.addEventListener('hashchange', route);
setupTheme();
route();
