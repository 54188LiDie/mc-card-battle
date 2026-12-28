// v34.10 版本 bump：新角色 NULL零值（黑暗君主）
// 改动资源：local-server.js?v=182→183、game.js?v=199→200、style.css?v=19→20。
// sw 1.3.222→1.3.223、Android 3409/34.09→3410/34.10、PC&cloud 34.09.0→34.10.0。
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
  ['js/local-server.js?v=182', 'js/local-server.js?v=183'],
  ['js/game.js?v=199', 'js/game.js?v=200'],
  ['css/style.css?v=19', 'css/style.css?v=20'],
  ['v34.09 · 点击检查更新', 'v34.10 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.222', 'mc-card-battle-v1.3.223']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.09.0"', '"version": "34.10.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.09.0"', '"version": "34.10.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.09.0"', '"version": "34.10.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3409', 'versionCode 3410'],
  ['versionName "34.09"', 'versionName "34.10"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.222', 'mc-card-battle-v1.3.223'],
  ['1.3.222', '1.3.223'],
  ['js/local-server.js?v=182', 'js/local-server.js?v=183'],
  ['local-server.js?v=182', 'local-server.js?v=183'],
  ['js/game.js?v=199', 'js/game.js?v=200'],
  ['game.js?v=199', 'game.js?v=200'],
  ['css/style.css?v=19', 'css/style.css?v=20'],
  ['style.css?v=19', 'style.css?v=20'],
  ['34.09.0', '34.10.0'],
  ['v34.09 · 点击检查更新', 'v34.10 · 点击检查更新'],
  ['versionCode 3409', 'versionCode 3410'],
  ['versionName "34.09"', 'versionName "34.10"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.10 bump done');
