// v34.06 版本 bump：李蝶一号神话皮肤「水墨破阵」+ 水墨胜利结算画面
// 改动资源：local-server.js?v=179→180、game.js?v=195→196、board.css?v=111→112。
// sw 1.3.218→1.3.219、Android 3405/34.05→3406/34.06、PC&cloud 34.05.0→34.06.0。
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
  ['js/local-server.js?v=179', 'js/local-server.js?v=180'],
  ['js/game.js?v=195', 'js/game.js?v=196'],
  ['css/board.css?v=111', 'css/board.css?v=112'],
  ['v34.05 · 点击检查更新', 'v34.06 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.218', 'mc-card-battle-v1.3.219']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.05.0"', '"version": "34.06.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.05.0"', '"version": "34.06.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.05.0"', '"version": "34.06.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3405', 'versionCode 3406'],
  ['versionName "34.05"', 'versionName "34.06"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.218', 'mc-card-battle-v1.3.219'],
  ['1.3.218', '1.3.219'],
  ['js/local-server.js?v=179', 'js/local-server.js?v=180'],
  ['local-server.js?v=179', 'local-server.js?v=180'],
  ['js/game.js?v=195', 'js/game.js?v=196'],
  ['game.js?v=195', 'game.js?v=196'],
  ['css/board.css?v=111', 'css/board.css?v=112'],
  ['board.css?v=111', 'board.css?v=112'],
  ['34.05.0', '34.06.0'],
  ['v34.05 · 点击检查更新', 'v34.06 · 点击检查更新'],
  ["includes('v34.05')", "includes('v34.06')"],
  ['versionCode 3405', 'versionCode 3406'],
  ['versionName "34.05"', 'versionName "34.06"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.06 bump done');
