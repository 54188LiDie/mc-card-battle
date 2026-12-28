// v33.96 版本 bump：李蝶一号分身（武道→烈炎/紫电 三形态永久变身）
// 改动资源：local-server.js?v=171→172、game.js?v=190→191
// board.css?v=111 / fx-engine.js?v=6 不变。
// sw 1.3.208→1.3.209、Android 3395/33.95→3396/33.96、PC&cloud 33.95.0→33.96.0。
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
  ['js/local-server.js?v=171', 'js/local-server.js?v=172'],
  ['js/game.js?v=190', 'js/game.js?v=191'],
  ['v33.95 · 点击检查更新', 'v33.96 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.208', 'mc-card-battle-v1.3.209']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.95.0"', '"version": "33.96.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.95.0"', '"version": "33.96.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.95.0"', '"version": "33.96.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3395', 'versionCode 3396'],
  ['versionName "33.95"', 'versionName "33.96"']
], true);

// 同步历史测试脚本里的版本字面量断言（含裸资源串）
const pairs = [
  ['mc-card-battle-v1.3.208', 'mc-card-battle-v1.3.209'],
  ['1.3.208', '1.3.209'],
  ['js/local-server.js?v=171', 'js/local-server.js?v=172'],
  ['local-server.js?v=171', 'local-server.js?v=172'],
  ['js/game.js?v=190', 'js/game.js?v=191'],
  ['game.js?v=190', 'game.js?v=191'],
  ['33.95.0', '33.96.0'],
  ['v33.95 · 点击检查更新', 'v33.96 · 点击检查更新'],
  // 注意：不做全局 v33.95→v33.96（会误伤 test_v3392/test_v3395 对源码注释的版本断言）
  ['versionCode 3395', 'versionCode 3396'],
  ['versionName "33.95"', 'versionName "33.96"']
];
// 注意：不动 board.css?v=111 / fx-engine.js?v=6（未改）
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.96 bump done');
