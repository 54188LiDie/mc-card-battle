// v33.87 版本 bump：点券经济调整（100绿宝石/点券、传说英雄50点券、累充赠送、首单5折）
// 改动资源：style.css(15→16)、points.js(1→2)、sw(1.3.198→1.3.200)、
// Android 3386→3387 / 33.86→33.87、PC&cloud 33.86.0→33.87.0。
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
  ['css/style.css?v=15', 'css/style.css?v=17'],
  ['js/points.js?v=1', 'js/points.js?v=3'],
  ['v33.86 · 点击检查更新', 'v33.87 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.198', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.86.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.86.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.86.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3386', 'versionCode 3387'],
  ['versionName "33.86"', 'versionName "33.87"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.198', 'mc-card-battle-v1.3.200'],
  ['css/style.css?v=15', 'css/style.css?v=17'],
  ['style.css?v=15', 'style.css?v=17'],
  ['js/points.js?v=1', 'js/points.js?v=3'],
  ['points.js?v=1', 'points.js?v=3'],
  ['1\\.3\\.198', '1\\.3\\.199'],
  ['1.3.198', '1.3.200'],
  ['33.86.0', '33.87.0'],
  ['v33.86 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ['v33.86', 'v33.87'],
  ["idx.includes('v33.86')", "idx.includes('v33.87')"],
  ['versionCode 3386', 'versionCode 3387'],
  ['versionName "33.86"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3387.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.87 bump done');
