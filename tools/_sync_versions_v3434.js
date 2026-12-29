// v34.34 版本字面量补同步：纯文本替换覆盖不到的正则转义写法与范围写法
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const pairs = [
  ['1\\.3\\.247', '1\\.3\\.248'],
  ['game\\.js\\?v=222', 'game\\.js\\?v=223'],
  ['game\\.js\\?v=(221|222)', 'game\\.js\\?v=(221|222|223)'],
  ['game\\.js\\?v=22[0-2]', 'game\\.js\\?v=22[0-3]'],
  ['local-server\\.js\\?v=194', 'local-server\\.js\\?v=195'],
  ['local-server\\.js\\?v=19[234]', 'local-server\\.js\\?v=19[2345]'],
  ['audio\\.js\\?v=31', 'audio\\.js\\?v=32'],
  ['board\\.css\\?v=117', 'board\\.css\\?v=118'],
  ['board\\.css\\?v=11[6-9]', 'board\\.css\\?v=(11[6-9]|12[0-9])'],
  ['board\\.css\\?v=11[5-9]', 'board\\.css\\?v=(11[5-9]|12[0-9])'],
  ['board\\.css\\?v=11[4-9]', 'board\\.css\\?v=(11[4-9]|12[0-9])'],
  ['v34\\.(32|33) · 点击检查更新', 'v34\\.(32|33|34) · 点击检查更新'],
  ['v34\\.(30|31|32|33) · 点击检查更新', 'v34\\.(30|31|32|33|34) · 点击检查更新'],
  ['34\\.33\\.0', '34\\.34\\.0']
];
let touched = 0;
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_') || f.indexOf('v3434') >= 0) return;
  const p = path.join(ROOT, 'tools', f);
  let s = fs.readFileSync(p, 'utf8');
  let ns = s;
  pairs.forEach(([a, b]) => { ns = ns.split(a).join(b); });
  if (ns !== s) { fs.writeFileSync(p, ns); touched++; }
});
console.log('tools/*.js 正则转义版本字面量补同步：' + touched + ' 个文件');
