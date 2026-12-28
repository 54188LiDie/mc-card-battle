// v34.28 版本 bump：被湮灭之息命中角色周身少量黑色雾气特效
// game.js?v=217→218、css/board.css?v=116→117、sw 1.3.241→1.3.242
// Android 3427/34.27→3428/34.28、PC&cloud 34.27.0→34.28.0
// 注意：不扫 tools/*.js，避免误改历史测试版本断言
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
  ['js/game.js?v=217', 'js/game.js?v=218'],
  ['css/board.css?v=116', 'css/board.css?v=117'],
  ['v34.27 · 点击检查更新', 'v34.28 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.241', 'mc-card-battle-v1.3.242']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.27.0"', '"version": "34.28.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.27.0"', '"version": "34.28.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.27.0"', '"version": "34.28.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3427', 'versionCode 3428'],
  ['versionName "34.27"', 'versionName "34.28"']
], true);
console.log('v34.28 bump done');
