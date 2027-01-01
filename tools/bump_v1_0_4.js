// v1.0.4 版本 bump：局内卡顿/延迟优化（game.js / board.css / battle-v3.css / local-server.js）
// game.js?v=229→230、board.css?v=122→123、battle-v3.css?v=50→51、local-server.js?v=200→201
// sw 1.3.257→1.3.258、页脚 v1.0.3→v1.0.4、Android 103/1.0.3→104/1.0.4、PC&cloud 1.0.3→1.0.4
// 注意：不扫 tools/*.js，历史测试版本断言由 _sync_versions_v1_0_4.js 单独同步
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function replaceInFile(rel, pairs, required) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) { if (required) throw new Error('missing file: ' + rel); return; }
  let s = fs.readFileSync(p, 'utf8');
  pairs.forEach(([a, b]) => {
    if (required && !s.includes(a)) throw new Error(rel + ' missing: ' + a);
    s = s.split(a).join(b);
  });
  fs.writeFileSync(p, s);
}

// 1) 五端 index.html（mobile-app/www 为权威源，其余由 sync_v1_0.js 覆盖）
const htmlPairs = [
  ['js/local-server.js?v=200', 'js/local-server.js?v=201'],
  ['js/game.js?v=229', 'js/game.js?v=230'],
  ['css/board.css?v=122', 'css/board.css?v=123'],
  ['css/battle-v3.css?v=50', 'css/battle-v3.css?v=51'],
  ['v1.0.3 · 点击检查更新', 'v1.0.4 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

// 2) Service Worker 缓存名
replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.257', 'mc-card-battle-v1.3.258']], true);
['mobile-app/android/app/src/main/assets/public/sw.js', 'desktop-app/www/sw.js', 'cloud/www/sw.js', 'public/sw.js']
  .forEach(f => replaceInFile(f, [['mc-card-battle-v1.3.257', 'mc-card-battle-v1.3.258']], false));

// 3) Android 版本号（defaultConfig + player / author 两个 flavor）
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 103', 'versionCode 104'],
  ['versionName "1.0.3"', 'versionName "1.0.4"'],
  ["versionName '1.0.3'", "versionName '1.0.4'"]
], true);

// 4) PC / 云端包版本
replaceInFile('desktop-app/package.json', [['"version": "1.0.3"', '"version": "1.0.4"']], true);
replaceInFile('cloud/package.json', [['"version": "1.0.3"', '"version": "1.0.4"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "1.0.3"', '"version": "1.0.4"']], true);

// 5) 双 APK 构建脚本产物目录/文件名
replaceInFile('tools/build_dual_apk_v1_0.py', [
  ["'outputs', 'v1.0.3'", "'outputs', 'v1.0.4'"],
  ['破晓之战S7执行者-v1.0.3-玩家版.apk', '破晓之战S7执行者-v1.0.4-玩家版.apk'],
  ['破晓之战S7执行者-v1.0.3-作者工具版.apk', '破晓之战S7执行者-v1.0.4-作者工具版.apk'],
  ['outputs\\v1.0.3', 'outputs\\v1.0.4']
], true);

console.log('v1.0.4 bump done');
