// v34.22 版本 bump：修复地狱空间无法行动 / 回合制玩法不变
// style.css?v=25→26、local-server.js?v=189→190、game.js?v=212→213、sw 1.3.235→1.3.236
// Android 3421/34.21→3422/34.22、PC&cloud 34.21.0→34.22.0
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
  ['css/style.css?v=25', 'css/style.css?v=26'],
  ['js/local-server.js?v=189', 'js/local-server.js?v=190'],
  ['js/game.js?v=212', 'js/game.js?v=213'],
  ['v34.21 · 点击检查更新', 'v34.22 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.235', 'mc-card-battle-v1.3.236']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.21.0"', '"version": "34.22.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.21.0"', '"version": "34.22.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.21.0"', '"version": "34.22.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3421', 'versionCode 3422'],
  ['versionName "34.21"', 'versionName "34.22"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.235', 'mc-card-battle-v1.3.236'],
  ['1.3.235', '1.3.236'],
  ['css/style.css?v=25', 'css/style.css?v=26'],
  ['style.css?v=25', 'style.css?v=26'],
  ['js/local-server.js?v=189', 'js/local-server.js?v=190'],
  ['local-server.js?v=189', 'local-server.js?v=190'],
  ['js/game.js?v=212', 'js/game.js?v=213'],
  ['game.js?v=212', 'game.js?v=213'],
  ['v34.21 · 点击检查更新', 'v34.22 · 点击检查更新'],
  ['versionCode 3421', 'versionCode 3422'],
  ['versionName "34.21"', 'versionName "34.22"'],
  ['"version": "34.21.0"', '"version": "34.22.0"'],
  ['34.21.0', '34.22.0']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.22 bump done');
