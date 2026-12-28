// v34.12 版本 bump：局内字幕半透明纯文字 / 天气右上角 / 时间左上角
// game.js?v=201→202、style.css?v=21→22、battle-v3.css?v=43→44
// sw 1.3.224→1.3.225、Android 3411/34.11→3412/34.12、PC&cloud 34.11.0→34.12.0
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
  ['css/style.css?v=21', 'css/style.css?v=22'],
  ['css/battle-v3.css?v=43', 'css/battle-v3.css?v=44'],
  ['js/game.js?v=201', 'js/game.js?v=202'],
  ['v34.11 · 点击检查更新', 'v34.12 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.224', 'mc-card-battle-v1.3.225']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.11.0"', '"version": "34.12.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.11.0"', '"version": "34.12.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.11.0"', '"version": "34.12.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3411', 'versionCode 3412'],
  ['versionName "34.11"', 'versionName "34.12"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.224', 'mc-card-battle-v1.3.225'],
  ['1.3.224', '1.3.225'],
  ['js/game.js?v=201', 'js/game.js?v=202'],
  ['game.js?v=201', 'game.js?v=202'],
  ['css/style.css?v=21', 'css/style.css?v=22'],
  ['style.css?v=21', 'style.css?v=22'],
  ['css/battle-v3.css?v=43', 'css/battle-v3.css?v=44'],
  ['battle-v3.css?v=43', 'battle-v3.css?v=44'],
  ['34.11.0', '34.12.0'],
  ['v34.11 · 点击检查更新', 'v34.12 · 点击检查更新'],
  ['versionCode 3411', 'versionCode 3412'],
  ['versionName "34.11"', 'versionName "34.12"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.12 bump done');
