// v34.17 版本 bump：地狱空间视角切换与主地图移除 + 圆形日相/月相时钟
// game.js?v=208→209、style.css?v=24→25、battle-v3.css?v=44→45、sw 1.3.229→1.3.230、
// Android 3416/34.16→3417/34.17、PC&cloud 34.16.0→34.17.0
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
  ['css/style.css?v=24', 'css/style.css?v=25'],
  ['css/battle-v3.css?v=44', 'css/battle-v3.css?v=45'],
  ['js/game.js?v=208', 'js/game.js?v=209'],
  ['v34.16 · 点击检查更新', 'v34.17 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.229', 'mc-card-battle-v1.3.230']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.16.0"', '"version": "34.17.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.16.0"', '"version": "34.17.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.16.0"', '"version": "34.17.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3416', 'versionCode 3417'],
  ['versionName "34.16"', 'versionName "34.17"']
], true);

// 只替换精确版本字面量，避免把历史测试注释中的 34.16.0 全局前移
const pairs = [
  ['mc-card-battle-v1.3.229', 'mc-card-battle-v1.3.230'],
  ['1.3.229', '1.3.230'],
  ['css/style.css?v=24', 'css/style.css?v=25'],
  ['style.css?v=24', 'style.css?v=25'],
  ['css/battle-v3.css?v=44', 'css/battle-v3.css?v=45'],
  ['battle-v3.css?v=44', 'battle-v3.css?v=45'],
  ['js/game.js?v=208', 'js/game.js?v=209'],
  ['game.js?v=208', 'game.js?v=209'],
  ['v34.16 · 点击检查更新', 'v34.17 · 点击检查更新'],
  ['versionCode 3416', 'versionCode 3417'],
  ['versionName "34.16"', 'versionName "34.17"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.17 bump done');
