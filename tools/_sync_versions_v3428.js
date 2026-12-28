// v34.28 历史测试版本字面量同步（遵循项目惯例：bump 后同步 tools/*.js）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const pairs = [
  ['mc-card-battle-v1.3.241', 'mc-card-battle-v1.3.242'],
  ['1.3.241', '1.3.242'],
  ['js/game.js?v=217', 'js/game.js?v=218'],
  ['game.js?v=217', 'game.js?v=218'],
  ['css/board.css?v=116', 'css/board.css?v=117'],
  ['board.css?v=116', 'board.css?v=117'],
  ['v34.27 · 点击检查更新', 'v34.28 · 点击检查更新'],
  ['versionCode 3427', 'versionCode 3428'],
  ['versionName "34.27"', 'versionName "34.28"'],
  ['"version": "34.27.0"', '"version": "34.28.0"'],
  ['34.27.0', '34.28.0']
];
let touched = 0;
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  const p = path.join(ROOT, 'tools', f);
  let s = fs.readFileSync(p, 'utf8');
  let ns = s;
  pairs.forEach(([a, b]) => { ns = ns.split(a).join(b); });
  if (ns !== s) { fs.writeFileSync(p, ns); touched++; }
});
console.log('v34.28 tools 版本字面量同步：' + touched + ' 个文件');
