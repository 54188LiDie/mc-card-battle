// v34.24 版本 bump：本地模拟网络延迟归零
// local-server.js?v=190→191、sw 1.3.237→1.3.238、Android 3423/34.23→3424/34.24、PC&cloud 34.23.0→34.24.0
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
  ['js/local-server.js?v=190', 'js/local-server.js?v=191'],
  ['v34.23 · 点击检查更新', 'v34.24 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.237', 'mc-card-battle-v1.3.238']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.23.0"', '"version": "34.24.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.23.0"', '"version": "34.24.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.23.0"', '"version": "34.24.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3423', 'versionCode 3424'],
  ['versionName "34.23"', 'versionName "34.24"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.237', 'mc-card-battle-v1.3.238'],
  ['1.3.237', '1.3.238'],
  ['js/local-server.js?v=190', 'js/local-server.js?v=191'],
  ['local-server.js?v=190', 'local-server.js?v=191'],
  ['v34.23 · 点击检查更新', 'v34.24 · 点击检查更新'],
  ['versionCode 3423', 'versionCode 3424'],
  ['versionName "34.23"', 'versionName "34.24"'],
  ['"version": "34.23.0"', '"version": "34.24.0"'],
  ['34.23.0', '34.24.0']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.24 bump done');
