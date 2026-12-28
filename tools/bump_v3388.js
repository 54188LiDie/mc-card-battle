// v33.88 版本 bump：PVP / PVE 模式拆分与独立界面
// 资源串：style 17→18、pve.css 37→38、game 184→185、pve 52→53、points 3→4、
// sw 1.3.200→1.3.201、Android 3387/33.87→3388/33.88、PC&cloud 33.87.0→33.88.0。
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
  ['css/style.css?v=17', 'css/style.css?v=18'],
  ['css/pve.css?v=37', 'css/pve.css?v=38'],
  ['js/game.js?v=184', 'js/game.js?v=185'],
  ['js/pve.js?v=52', 'js/pve.js?v=53'],
  ['js/points.js?v=3', 'js/points.js?v=4'],
  ['v33.87 · 点击检查更新', 'v33.88 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.200', 'mc-card-battle-v1.3.201']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.87.0"', '"version": "33.88.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.87.0"', '"version": "33.88.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.87.0"', '"version": "33.88.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3387', 'versionCode 3388'],
  ['versionName "33.87"', 'versionName "33.88"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.200', 'mc-card-battle-v1.3.201'],
  ['1.3.200', '1.3.201'],
  ['css/style.css?v=17', 'css/style.css?v=18'],
  ['style.css?v=17', 'style.css?v=18'],
  ['css/pve.css?v=37', 'css/pve.css?v=38'],
  ['pve.css?v=37', 'pve.css?v=38'],
  ['js/game.js?v=184', 'js/game.js?v=185'],
  ['game.js?v=184', 'game.js?v=185'],
  ['js/pve.js?v=52', 'js/pve.js?v=53'],
  ['pve.js?v=52', 'pve.js?v=53'],
  ['js/points.js?v=3', 'js/points.js?v=4'],
  ['points.js?v=3', 'points.js?v=4'],
  ['33.87.0', '33.88.0'],
  ['v33.87 · 点击检查更新', 'v33.88 · 点击检查更新'],
  ['v33.87', 'v33.88'],
  ["idx.includes('v33.87')", "idx.includes('v33.88')"],
  ['versionCode 3387', 'versionCode 3388'],
  ['versionName "33.87"', 'versionName "33.88"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.88 bump done');
