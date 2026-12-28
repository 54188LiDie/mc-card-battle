// v34.21 版本 bump：左上角圆形时间标志放大（比血条更大）
// battle-v3.css?v=45→46、sw 1.3.233→1.3.234、Android 3420/34.20→3421/34.21、PC&cloud 34.20.0→34.21.0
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
  ['css/battle-v3.css?v=45', 'css/battle-v3.css?v=46'],
  ['v34.20 · 点击检查更新', 'v34.21 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.233', 'mc-card-battle-v1.3.234']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.20.0"', '"version": "34.21.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.20.0"', '"version": "34.21.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.20.0"', '"version": "34.21.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3420', 'versionCode 3421'],
  ['versionName "34.20"', 'versionName "34.21"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.233', 'mc-card-battle-v1.3.234'],
  ['1.3.233', '1.3.234'],
  ['css/battle-v3.css?v=45', 'css/battle-v3.css?v=46'],
  ['battle-v3.css?v=45', 'battle-v3.css?v=46'],
  ['v34.20 · 点击检查更新', 'v34.21 · 点击检查更新'],
  ['versionCode 3420', 'versionCode 3421'],
  ['versionName "34.20"', 'versionName "34.21"'],
  ['"version": "34.20.0"', '"version": "34.21.0"'],
  ['34.20.0', '34.21.0']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.21 bump done');
