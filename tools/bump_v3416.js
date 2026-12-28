// v34.16 版本 bump：修复特效错误指向左上角
// game.js?v=207→208、sw 1.3.228→1.3.229、Android 3415/34.15→3416/34.16、PC&cloud 34.15.0→34.16.0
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
  ['js/game.js?v=207', 'js/game.js?v=208'],
  ['v34.15 · 点击检查更新', 'v34.16 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.228', 'mc-card-battle-v1.3.229']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.15.0"', '"version": "34.16.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.15.0"', '"version": "34.16.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.15.0"', '"version": "34.16.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3415', 'versionCode 3416'],
  ['versionName "34.15"', 'versionName "34.16"']
], true);

// 只替换精确版本字面量，避免把历史测试注释中的 34.15.0 全局前移
const pairs = [
  ['mc-card-battle-v1.3.228', 'mc-card-battle-v1.3.229'],
  ['1.3.228', '1.3.229'],
  ['js/game.js?v=207', 'js/game.js?v=208'],
  ['game.js?v=207', 'game.js?v=208'],
  ['v34.15 · 点击检查更新', 'v34.16 · 点击检查更新'],
  ['versionCode 3415', 'versionCode 3416'],
  ['versionName "34.15"', 'versionName "34.16"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.16 bump done');
