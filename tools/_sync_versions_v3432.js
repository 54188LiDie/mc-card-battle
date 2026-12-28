// v34.32 版本字面量补同步：local-server.js 本轮有改动，缓存串 v=193 → 194；
// 同时补齐 bump 脚本纯文本替换覆盖不到的正则转义写法（game\.js\?v=220 → 221）。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const HTMLS = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
HTMLS.forEach(function (rel) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) return;
  let s = fs.readFileSync(p, 'utf8');
  const before = s;
  s = s.split('js/local-server.js?v=193').join('js/local-server.js?v=194');
  if (s !== before) fs.writeFileSync(p, s);
  console.log((s !== before ? 'bumped ' : 'skip   ') + rel);
});

const pairs = [
  ['local-server.js?v=193', 'local-server.js?v=194'],
  ['local-server\\.js\\?v=193', 'local-server\\.js\\?v=194'],
  ['local-server\\.js\\?v=19[23]', 'local-server\\.js\\?v=19[234]'],
  ['game\\.js\\?v=220', 'game\\.js\\?v=221']
];
let touched = 0;
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(function (f) {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_') || f === 'test_v3432.js') return;
  const p = path.join(ROOT, 'tools', f);
  let s = fs.readFileSync(p, 'utf8');
  const ns0 = s;
  let ns = s;
  pairs.forEach(function (pr) { ns = ns.split(pr[0]).join(pr[1]); });
  if (ns !== ns0) { fs.writeFileSync(p, ns); touched++; }
});
console.log('tools/*.js 字面量同步文件数：' + touched);
