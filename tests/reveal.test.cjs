// Regression: .reveal sections start at opacity:0 in style.css; app.js must add .in after boot.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const app = readFileSync(join(ROOT, 'assets', 'app.js'), 'utf8');
const css = readFileSync(join(ROOT, 'assets', 'style.css'), 'utf8');

test('页面主区带 .reveal 且初始 opacity: 0', () => {
  assert.match(html, /class="hero reveal"/);
  assert.match(html, /class="panel log-panel reveal"/);
  assert.match(css, /\.reveal\s*\{[^}]*opacity:\s*0/);
});

test('启动后用 .in 揭开 .reveal 区块，防止整页空白', () => {
  const fn = app.match(/function revealAll\(\) \{[\s\S]*?\n\}/);
  assert.ok(fn, '缺少 revealAll 函数');
  const seen = new Set();
  const nodes = [
    { classList: { add: (c) => seen.add(c) } },
    { classList: { add: (c) => seen.add(c) } },
  ];
  let selector = '';
  Function('document', fn[0] + '\nrevealAll();')({
    querySelectorAll: (s) => { selector = s; return nodes; },
  });
  assert.equal(selector, '.reveal');
  assert.deepEqual([...seen], ['in']);
  assert.match(app, /requestAnimationFrame\(revealAll\)/);
});
