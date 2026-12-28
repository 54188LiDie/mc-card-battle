// v34.20 版本 bump：地狱空间视角修复 + 点券购买全部突破材料 + PVE 武器护甲卡片/全屏详情
// pve.css?v=40→41、pve.js?v=57→58、sw 1.3.232→1.3.233、
// Android 3419/34.19→3420/34.20、PC&cloud 34.19.0→34.20.0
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
  ['css/pve.css?v=40', 'css/pve.css?v=41'],
  ['js/pve.js?v=57', 'js/pve.js?v=58'],
  ['v34.19 · 点击检查更新', 'v34.20 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.232', 'mc-card-battle-v1.3.233']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.19.0"', '"version": "34.20.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.19.0"', '"version": "34.20.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.19.0"', '"version": "34.20.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3419', 'versionCode 3420'],
  ['versionName "34.19"', 'versionName "34.20"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.232', 'mc-card-battle-v1.3.233'],
  ['1.3.232', '1.3.233'],
  ['css/pve.css?v=40', 'css/pve.css?v=41'],
  ['pve.css?v=40', 'pve.css?v=41'],
  ['js/pve.js?v=57', 'js/pve.js?v=58'],
  ['pve.js?v=57', 'pve.js?v=58'],
  ['v34.19 · 点击检查更新', 'v34.20 · 点击检查更新'],
  ['versionCode 3419', 'versionCode 3420'],
  ['versionName "34.19"', 'versionName "34.20"'],
  ['"version": "34.19.0"', '"version": "34.20.0"'],
  ['34.19.0', '34.20.0']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.20 bump done');
