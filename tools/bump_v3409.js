// v34.09 版本 bump：视野机制（正午6→午夜1，迷雾-1，视野外玩家不显示）
// 改动资源：game.js?v=198→199、style.css?v=18→19。其余资源串不变。
// sw 1.3.221→1.3.222、Android 3408/34.08→3409/34.09、PC&cloud 34.08.0→34.09.0。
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
  ['js/game.js?v=198', 'js/game.js?v=199'],
  ['css/style.css?v=18', 'css/style.css?v=19'],
  ['v34.08 · 点击检查更新', 'v34.09 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.221', 'mc-card-battle-v1.3.222']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.08.0"', '"version": "34.09.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.08.0"', '"version": "34.09.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.08.0"', '"version": "34.09.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3408', 'versionCode 3409'],
  ['versionName "34.08"', 'versionName "34.09"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.221', 'mc-card-battle-v1.3.222'],
  ['1.3.221', '1.3.222'],
  ['js/game.js?v=198', 'js/game.js?v=199'],
  ['game.js?v=198', 'game.js?v=199'],
  ['css/style.css?v=18', 'css/style.css?v=19'],
  ['style.css?v=18', 'style.css?v=19'],
  ['34.08.0', '34.09.0'],
  ['v34.08 · 点击检查更新', 'v34.09 · 点击检查更新'],
  ['versionCode 3408', 'versionCode 3409'],
  ['versionName "34.08"', 'versionName "34.09"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.09 bump done');
