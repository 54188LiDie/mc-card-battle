// v34.15 版本 bump：无极限经验对齐 PVE / 视野外特效过滤与位置优化
// game.js?v=206→207、local-server.js?v=186→187、sw 1.3.227→1.3.228
// Android 3414/34.14→3415/34.15、PC&cloud 34.14.0→34.15.0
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
  ['js/game.js?v=206', 'js/game.js?v=207'],
  ['js/local-server.js?v=186', 'js/local-server.js?v=187'],
  ['v34.14 · 点击检查更新', 'v34.15 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.227', 'mc-card-battle-v1.3.228']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.14.0"', '"version": "34.15.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.14.0"', '"version": "34.15.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.14.0"', '"version": "34.15.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3414', 'versionCode 3415'],
  ['versionName "34.14"', 'versionName "34.15"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.227', 'mc-card-battle-v1.3.228'],
  ['1.3.227', '1.3.228'],
  ['js/game.js?v=206', 'js/game.js?v=207'],
  ['game.js?v=206', 'game.js?v=207'],
  ['js/local-server.js?v=186', 'js/local-server.js?v=187'],
  ['local-server.js?v=186', 'local-server.js?v=187'],
  ['34.14.0', '34.15.0'],
  ['v34.14 · 点击检查更新', 'v34.15 · 点击检查更新'],
  ['versionCode 3414', 'versionCode 3415'],
  ['versionName "34.14"', 'versionName "34.15"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.15 bump done');
