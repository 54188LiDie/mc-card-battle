// v33.95 版本 bump：特效轻量化（粒子引擎极简档 + 动态色阶 + 不盖角色 + 减卡顿）
// 改动资源：fx-engine.js?v=5→6、board.css?v=110→111、game.js?v=189→190
// local-server.js?v=171 未改逻辑，保持不变。
// sw 1.3.207→1.3.208、Android 3394/33.94→3395/33.95、PC&cloud 33.94.0→33.95.0。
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
  ['css/board.css?v=110', 'css/board.css?v=111'],
  ['js/fx-engine.js?v=5', 'js/fx-engine.js?v=6'],
  ['js/game.js?v=189', 'js/game.js?v=190'],
  ['v33.94 · 点击检查更新', 'v33.95 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.207', 'mc-card-battle-v1.3.208']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.94.0"', '"version": "33.95.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.94.0"', '"version": "33.95.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.94.0"', '"version": "33.95.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3394', 'versionCode 3395'],
  ['versionName "33.94"', 'versionName "33.95"']
], true);

// 同步历史测试脚本里的版本字面量断言（含裸资源串）
const pairs = [
  ['mc-card-battle-v1.3.207', 'mc-card-battle-v1.3.208'],
  ['1.3.207', '1.3.208'],
  ['css/board.css?v=110', 'css/board.css?v=111'],
  ['board.css?v=110', 'board.css?v=111'],
  ['js/fx-engine.js?v=5', 'js/fx-engine.js?v=6'],
  ['fx-engine.js?v=5', 'fx-engine.js?v=6'],
  ['js/game.js?v=189', 'js/game.js?v=190'],
  ['game.js?v=189', 'game.js?v=190'],
  ['33.94.0', '33.95.0'],
  ['v33.94 · 点击检查更新', 'v33.95 · 点击检查更新'],
  ['v33.94', 'v33.95'],
  ['versionCode 3394', 'versionCode 3395'],
  ['versionName "33.94"', 'versionName "33.95"']
];
// 注意：不要全局替换 local-server.js?v=171（未改），也不要动 PARTICLE_CAP=260 等引擎断言
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.95 bump done');
