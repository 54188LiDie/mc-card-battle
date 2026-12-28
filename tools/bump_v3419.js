// v34.19 版本 bump：修复恐惧魔王大招进入地狱空间时玩家视角未切换
// game.js?v=210→211、sw 1.3.231→1.3.232、Android 3418/34.18→3419/34.19、PC&cloud 34.18.0→34.19.0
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
  ['js/game.js?v=210', 'js/game.js?v=211'],
  ['js/points.js?v=7', 'js/points.js?v=8'],
  ['v34.18 · 点击检查更新', 'v34.19 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.231', 'mc-card-battle-v1.3.232']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.18.0"', '"version": "34.19.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.18.0"', '"version": "34.19.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.18.0"', '"version": "34.19.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3418', 'versionCode 3419'],
  ['versionName "34.18"', 'versionName "34.19"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.231', 'mc-card-battle-v1.3.232'],
  ['1.3.231', '1.3.232'],
  ['js/game.js?v=210', 'js/game.js?v=211'],
  ['game.js?v=210', 'game.js?v=211'],
  ['v34.18 · 点击检查更新', 'v34.19 · 点击检查更新'],
  ['versionCode 3418', 'versionCode 3419'],
  ['versionName "34.18"', 'versionName "34.19"'],
  ['"version": "34.18.0"', '"version": "34.19.0"'],
  ['34.18.0', '34.19.0']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.19 bump done');
