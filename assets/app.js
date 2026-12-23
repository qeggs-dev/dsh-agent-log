// Daily DSH activity log: calendar navigation, tag filters, and a detail page.
// Every entry comes from the public memory whitelist; the page never touches the DB.
const INDEX_URL = 'index.json';
const THEME_KEY = 'dsh-log-theme';
const $ = (id) => document.getElementById(id);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ENTRY_LIMIT = 5;

const state = {
  index: null,
  day: null,
  date: null,
  detailId: null,
  calMonth: null,
  tags: new Set(),
  expanded: false,
};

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

// ---------------------------------------------------------------- calendar

function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return y + ' 年 ' + m + ' 月';
}

function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}

function renderCalendar() {
  if (!state.index || !state.date) return;
  const avail = new Set(state.index.days.map((d) => d.date));
  const month = state.calMonth || state.date.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const start = (first.getUTCDay() + 6) % 7;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const parts = [
    '<div class="cal-head">',
    '<button type="button" class="cal-arrow" data-cal="-1" aria-label="上个月">‹</button>',
    '<b>' + monthLabel(month) + '</b>',
    '<button type="button" class="cal-arrow" data-cal="1" aria-label="下个月">›</button>',
    '</div>',
    '<div class="cal-week">' + ['一', '二', '三', '四', '五', '六', '日'].map((d) => '<span>' + d + '</span>').join('') + '</div>',
    '<div class="cal-grid">',
  ];
  for (let i = 0; i < start; i += 1) parts.push('<span class="cal-empty"></span>');
  for (let d = 1; d <= dim; d += 1) {
    const date = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    if (!avail.has(date)) {
      parts.push('<span class="cal-day disabled" aria-disabled="true">' + d + '</span>');
      continue;
    }
    const selected = date === state.date;
    parts.push(
      '<button type="button" class="cal-day available' + (selected ? ' selected' : '') + '" ' +
      'data-date="' + date + '"' + (selected ? ' aria-current="date"' : '') + '>' + d + '</button>'
    );
  }
  parts.push('</div>');
  $('calendar').innerHTML = parts.join('');

  for (const btn of $('calendar').querySelectorAll('[data-cal]')) {
    btn.addEventListener('click', () => {
      state.calMonth = shiftMonth(state.calMonth || state.date.slice(0, 7), Number(btn.dataset.cal));
      renderCalendar();
    });
  }
  for (const btn of $('calendar').querySelectorAll('.cal-day.available')) {
    btn.addEventListener('click', () => { location.hash = '#/' + btn.dataset.date; });
  }
}

// ---------------------------------------------------------------- tags + rendering

function addTag(tag) {
  state.tags.add(tag);
  state.detailId = null;
  if (location.hash === '#/' + state.date) renderDay();
  else location.hash = '#/' + state.date;
}

function removeTag(tag) {
  state.tags.delete(tag);
  renderDay();
}

function filteredEntries() {
  const tags = [...state.tags];
  if (!tags.length) return state.day.entries;
  return state.day.entries.filter((e) => tags.every((t) => (e.tags || []).includes(t)));
}

function renderTagFilter() {
  const bar = $('tagFilter');
  const tags = [...state.tags];
  bar.hidden = tags.length === 0;
  $('tagChips').innerHTML = tags.map((t) =>
    '<button type="button" class="tag-chip" data-tag="' + escapeHtml(t) + '">' + escapeHtml(t) + ' <span>×</span></button>'
  ).join('');
  for (const btn of $('tagChips').querySelectorAll('.tag-chip')) {
    btn.addEventListener('click', () => removeTag(btn.dataset.tag));
  }
}

function renderChrome() {
  const { day, date, detailId } = state;
  const meta = state.index.days.find((d) => d.date === date);
  const weekday = day.weekday || meta?.weekday || '';
  const projects = new Set(day.entries.map((e) => e.project)).size;

  $('metaDate').textContent = date + ' ' + weekday;
  $('metaEntries').textContent = String(day.entries.length);
  $('metaProjects').textContent = String(projects);
  $('dayDate').textContent = date.slice(5).replace('-', '.');
  $('daySub').textContent = detailId
    ? weekday + ' · 单条记录'
    : weekday + ' · ' + day.entries.length + ' 条记录 · ' + projects + ' 个项目';
  $('updated').textContent = '更新于 ' + fmtStamp(state.index.updated);
  renderCalendar();
  renderNavigation();
  renderTagFilter();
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

function tagButtons(tags) {
  return (tags || []).map((t) =>
    '<button type="button" class="tag" data-tag="' + escapeHtml(t) + '">' + escapeHtml(t) + '</button>'
  ).join('');
}

function bindTags(root) {
  for (const btn of root.querySelectorAll('.tag')) {
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      addTag(btn.dataset.tag);
    });
  }
}

function openDetail(id) {
  location.hash = '#/' + state.date + '/' + id;
}

function renderTimeline() {
  const timeline = $('timeline');
  timeline.replaceChildren();
  const entries = filteredEntries();
  $('empty').hidden = entries.length > 0;
  $('empty').textContent = entries.length ? '' : (state.tags.size ? '没有同时命中这些标签的记录。' : '这一天还没有可公开的记录。');

  const visible = state.expanded ? entries : entries.slice(0, ENTRY_LIMIT);
  let index = 0;
  for (const group of groupEntries(visible)) {
    for (const entry of group.entries) {
      const card = document.createElement('article');
      card.className = 'entry';
      card.tabIndex = 0;
      card.setAttribute('role', 'link');
      card.style.setProperty('--i', String(index));
      index += 1;
      card.innerHTML = [
        '<p class="entry-project">' + escapeHtml(group.project) + '</p>',
        '<h2 class="entry-title">' + escapeHtml(entry.title) + '</h2>',
        '<p class="entry-summary">' + escapeHtml(entry.summary || '') + '</p>',
        entry.tags && entry.tags.length ? '<div class="entry-tags">' + tagButtons(entry.tags) + '</div>' : '',
        '<p class="entry-id">' + escapeHtml(entry.id) + '</p>',
        '<span class="entry-go" aria-hidden="true">→</span>',
      ].join('');
      card.addEventListener('click', () => openDetail(entry.id));
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openDetail(entry.id);
        }
      });
      bindTags(card);
      timeline.append(card);
    }
  }

  if (!state.expanded && entries.length > ENTRY_LIMIT) {
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'more-btn';
    more.textContent = '查看全部 ' + entries.length + ' 条';
    more.addEventListener('click', () => {
      state.expanded = true;
      renderTimeline();
    });
    timeline.append(more);
  }
  requestAnimationFrame(() => timeline.classList.add('in'));
}

function renderDetail() {
  const entry = state.day.entries.find((e) => e.id === state.detailId);
  const timeline = $('timeline');
  timeline.replaceChildren();
  $('empty').hidden = true;
  if (!entry) {
    timeline.innerHTML = '<p class="empty">没有找到这条记录。</p>';
    return;
  }

  const card = document.createElement('article');
  card.className = 'entry detail';
  card.innerHTML = [
    '<a class="detail-back" href="#/' + state.date + '">← 返回 ' + state.date.slice(5).replace('-', '.') + '</a>',
    '<p class="entry-project">' + escapeHtml(entry.project) + '</p>',
    '<h2 class="entry-title">' + escapeHtml(entry.title) + '</h2>',
    '<div class="entry-body">' + renderBody(entry.body) + '</div>',
    entry.tags && entry.tags.length ? '<div class="entry-tags">' + tagButtons(entry.tags) + '</div>' : '',
    '<p class="entry-id">' + escapeHtml(entry.id) + '</p>',
  ].join('');
  bindTags(card);
  timeline.append(card);
  document.title = entry.title + ' · ' + state.date + ' · 个人 DSH 使用记录';
  requestAnimationFrame(() => timeline.classList.add('in'));
}

function renderDay() {
  state.detailId = null;
  $('timeline').classList.remove('in');
  renderChrome();
  renderTimeline();
  document.title = state.date + ' · 个人 DSH 使用记录';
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
    const parts = raw.split('/').filter(Boolean);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(parts[0] || '') ? parts[0] : index.latest.date;
    const detailId = parts[1] || null;
    const meta = index.days.find((d) => d.date === date);
    if (!meta) throw new Error('索引里没有 ' + date);

    const changed = state.date !== date;
    if (!state.day || changed) {
      state.day = await loadJson(meta.file);
      state.date = date;
      state.expanded = false;
      state.tags.clear();
      state.calMonth = date.slice(0, 7);
    }
    state.detailId = detailId;
    $('timeline').classList.remove('in');
    renderChrome();
    if (detailId) renderDetail();
    else {
      renderTimeline();
      document.title = date + ' · 个人 DSH 使用记录';
    }
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  } catch (error) {
    const box = $('error');
    box.hidden = false;
    box.textContent = '加载失败：' + (error?.message || String(error));
  }
}

$('clearTags').addEventListener('click', () => {
  state.tags.clear();
  renderDay();
});

function revealAll() {
  document.querySelectorAll('.reveal').forEach((node) => node.classList.add('in'));
}

window.addEventListener('hashchange', route);
setupTheme();
route();
requestAnimationFrame(revealAll);
