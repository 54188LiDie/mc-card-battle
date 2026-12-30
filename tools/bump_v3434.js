// v34.34 版本 bump：溺尸王两形态拆分为独立角色（战士·战神之刃）
// game.js?v=222→223、local-server?v=194→195、audio?v=31→32、board.css?v=117→118、sw 1.3.247→1.3.248
// Android 3433/34.33→3434/34.34、PC&cloud 34.33.0→34.34.0
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function replaceInFile(rel, pairs, required) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) return;
  let s = fs.readFileSync(p, 'utf8');
  pairs.forEach(([a, b]) => {
    if (required && !s.includes(a)) throw new Error(rel + ' missing: ' + a);
    s = s.split(a).join(b);
  });
  fs.writeFileSync(p, s);
}

const htmlPairs = [
  ['js/game.js?v=222', 'js/game.js?v=223'],
  ['js/local-server.js?v=194', 'js/local-server.js?v=196'],
  ['js/audio.js?v=31', 'js/audio.js?v=32'],
  ['css/board.css?v=117', 'css/board.css?v=118'],
  ['v34.33 · 点击检查更新', 'v34.34 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.247', 'mc-card-battle-v1.3.248']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.33.0"', '"version": "34.34.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.33.0"', '"version": "34.34.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.33.0"', '"version": "34.34.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3433', 'versionCode 3434'],
  ['versionName "34.33"', 'versionName "34.34"']
], true);

// 同步历史测试版本字面量（铁律7）
const pairs = [
  ['mc-card-battle-v1.3.247', 'mc-card-battle-v1.3.248'],
  ['1.3.247', '1.3.248'],
  ['js/game.js?v=222', 'js/game.js?v=223'],
  ['game.js?v=222', 'game.js?v=223'],
  ['js/local-server.js?v=194', 'js/local-server.js?v=196'],
  ['local-server.js?v=194', 'local-server.js?v=196'],
  ['js/audio.js?v=31', 'js/audio.js?v=32'],
  ['audio.js?v=31', 'audio.js?v=32'],
  ['css/board.css?v=117', 'css/board.css?v=118'],
  ['board.css?v=117', 'board.css?v=118'],
  ['v34.33 · 点击检查更新', 'v34.34 · 点击检查更新'],
  ['versionCode 3433', 'versionCode 3434'],
  ['versionName "34.33"', 'versionName "34.34"'],
  ['"version": "34.33.0"', '"version": "34.34.0"'],
  ['34.33.0', '34.34.0']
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
console.log('v34.34 bump done; tools 同步 ' + touched + ' 个文件');
