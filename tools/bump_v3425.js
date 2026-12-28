// v34.25 版本 bump：卡牌重做 + 随机牌库
// local-server.js?v=191→192、game.js?v=214→215、board.css?v=115→116
// sw 1.3.238→1.3.239、Android 3424/34.24→3425/34.25、PC&cloud 34.24.0→34.25.0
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
  ['js/local-server.js?v=191', 'js/local-server.js?v=192'],
  ['js/game.js?v=214', 'js/game.js?v=215'],
  ['css/board.css?v=115', 'css/board.css?v=116'],
  ['v34.24 · 点击检查更新', 'v34.25 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.238', 'mc-card-battle-v1.3.239']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.24.0"', '"version": "34.25.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.24.0"', '"version": "34.25.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.24.0"', '"version": "34.25.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3424', 'versionCode 3425'],
  ['versionName "34.24"', 'versionName "34.25"']
], true);

// tools/*.js 中仅更新 v34.24 当前版本串（避免误伤历史测试版本断言，历史断言单独按需放宽）
const pairs = [
  ['mc-card-battle-v1.3.238', 'mc-card-battle-v1.3.239'],
  ['1.3.238', '1.3.239'],
  ['js/local-server.js?v=191', 'js/local-server.js?v=192'],
  ['local-server.js?v=191', 'local-server.js?v=192'],
  ['js/game.js?v=214', 'js/game.js?v=215'],
  ['game.js?v=214', 'game.js?v=215'],
  ['css/board.css?v=115', 'css/board.css?v=116'],
  ['board.css?v=115', 'board.css?v=116'],
  ['v34.24 · 点击检查更新', 'v34.25 · 点击检查更新'],
  ['versionCode 3424', 'versionCode 3425'],
  ['versionName "34.24"', 'versionName "34.25"'],
  ['"version": "34.24.0"', '"version": "34.25.0"'],
  ['34.24.0', '34.25.0']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.25 bump done');
