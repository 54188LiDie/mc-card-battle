// v34.23 版本 bump：特效层视角对齐 / 时间界面嵌合 / 角色3D特效 / 左侧黑色地块修复
// board.css?v=114→115、battle-v3.css?v=46→47、fx-engine.js?v=8→9、game.js?v=213→214
// sw 1.3.236→1.3.237、Android 3422/34.22→3423/34.23、PC&cloud 34.22.0→34.23.0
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
  ['css/board.css?v=114', 'css/board.css?v=115'],
  ['css/battle-v3.css?v=46', 'css/battle-v3.css?v=47'],
  ['js/fx-engine.js?v=8', 'js/fx-engine.js?v=9'],
  ['js/game.js?v=213', 'js/game.js?v=214'],
  ['v34.22 · 点击检查更新', 'v34.23 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.236', 'mc-card-battle-v1.3.237']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.22.0"', '"version": "34.23.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.22.0"', '"version": "34.23.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.22.0"', '"version": "34.23.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3422', 'versionCode 3423'],
  ['versionName "34.22"', 'versionName "34.23"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.236', 'mc-card-battle-v1.3.237'],
  ['1.3.236', '1.3.237'],
  ['css/board.css?v=114', 'css/board.css?v=115'],
  ['board.css?v=114', 'board.css?v=115'],
  ['css/battle-v3.css?v=46', 'css/battle-v3.css?v=47'],
  ['battle-v3.css?v=46', 'battle-v3.css?v=47'],
  ['js/fx-engine.js?v=8', 'js/fx-engine.js?v=9'],
  ['fx-engine.js?v=8', 'fx-engine.js?v=9'],
  ['js/game.js?v=213', 'js/game.js?v=214'],
  ['game.js?v=213', 'js/game.js?v=214'],
  ['v34.22 · 点击检查更新', 'v34.23 · 点击检查更新'],
  ['versionCode 3422', 'versionCode 3423'],
  ['versionName "34.22"', 'versionName "34.23"'],
  ['"version": "34.22.0"', '"version": "34.23.0"'],
  ['34.22.0', '34.23.0']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.23 bump done');
