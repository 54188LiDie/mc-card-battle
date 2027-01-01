// v1.0.6 版本 bump：删除画圈 UI + 左侧手绘状态图标 + 规则页图鉴
// game.js?v=230→231、board.css?v=123→124、battle-v3.css?v=51→52、mobile-v2.css?v=21→22
// sw 1.3.259→1.3.260、页脚 v1.0.5→v1.0.6、Android 105/1.0.5→106/1.0.6、PC&cloud 1.0.5→1.0.6
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function replaceInFile(rel, pairs, required) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) { if (required) throw new Error('missing file: ' + rel); return; }
  let s = fs.readFileSync(p, 'utf8');
  const nl = s.includes('\r\n') ? '\r\n' : '\n';
  pairs.forEach(([a, b]) => {
    const aa = nl === '\r\n' ? a.split('\n').join('\r\n') : a;
    const bb = nl === '\r\n' ? b.split('\n').join('\r\n') : b;
    if (required && !s.includes(aa)) throw new Error(rel + ' missing: ' + a);
    s = s.split(aa).join(bb);
  });
  fs.writeFileSync(p, s);
}

const htmlPairs = [
  ['js/game.js?v=230', 'js/game.js?v=231'],
  ['css/board.css?v=123', 'css/board.css?v=124'],
  ['css/battle-v3.css?v=51', 'css/battle-v3.css?v=52'],
  ['css/mobile-v2.css?v=21', 'css/mobile-v2.css?v=22'],
  ['v1.0.5 · 点击检查更新', 'v1.0.6 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

const swPair = [['mc-card-battle-v1.3.259', 'mc-card-battle-v1.3.260']];
replaceInFile('mobile-app/www/sw.js', swPair, true);
['mobile-app/android/app/src/main/assets/public/sw.js', 'desktop-app/www/sw.js', 'cloud/www/sw.js', 'public/sw.js']
  .forEach(f => replaceInFile(f, swPair, false));

replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 105', 'versionCode 106'],
  ['versionName "1.0.5"', 'versionName "1.0.6"'],
  ["versionName '1.0.5'", "versionName '1.0.6'"]
], true);

replaceInFile('desktop-app/package.json', [['"version": "1.0.5"', '"version": "1.0.6"']], true);
replaceInFile('cloud/package.json', [['"version": "1.0.5"', '"version": "1.0.6"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "1.0.5"', '"version": "1.0.6"']], true);
replaceInFile('tools/build_dual_apk_v1_0.py', [
  ["'outputs', 'v1.0.5'", "'outputs', 'v1.0.6'"],
  ['破晓之战S7执行者-v1.0.5-玩家版.apk', '破晓之战S7执行者-v1.0.6-玩家版.apk'],
  ['破晓之战S7执行者-v1.0.5-作者工具版.apk', '破晓之战S7执行者-v1.0.6-作者工具版.apk'],
  ['outputs\\v1.0.5', 'outputs\\v1.0.6']
], true);

console.log('v1.0.6 bump done');
