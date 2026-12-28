// v33.97 版本 bump：李蝶一号 6★传说（PVP 60点券/6勋章购买）+ 点券 PVE 买经验/材料
// 改动资源：local-server.js?v=172→173、game.js?v=191→192、points.js?v=5→6、daily.js?v=4→5
// board.css?v=111 / pve.js?v=54 / style.css?v=18 / audio.js?v=31 / battle-v3.css?v=43 不变。
// sw 1.3.209→1.3.210、Android 3396/33.96→3397/33.97、PC&cloud 33.96.0→33.97.0。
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
  ['js/local-server.js?v=172', 'js/local-server.js?v=173'],
  ['js/game.js?v=191', 'js/game.js?v=192'],
  ['js/points.js?v=5', 'js/points.js?v=6'],
  ['js/daily.js?v=4', 'js/daily.js?v=5'],
  ['v33.96 · 点击检查更新', 'v33.97 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.209', 'mc-card-battle-v1.3.210']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.96.0"', '"version": "33.97.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.96.0"', '"version": "33.97.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.96.0"', '"version": "33.97.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3396', 'versionCode 3397'],
  ['versionName "33.96"', 'versionName "33.97"']
], true);

// 同步历史测试脚本里的版本字面量断言（含裸资源串、裸 v33.96）
const pairs = [
  ['mc-card-battle-v1.3.209', 'mc-card-battle-v1.3.210'],
  ['1.3.209', '1.3.210'],
  ['js/local-server.js?v=172', 'js/local-server.js?v=173'],
  ['local-server.js?v=172', 'local-server.js?v=173'],
  ['js/game.js?v=191', 'js/game.js?v=192'],
  ['game.js?v=191', 'game.js?v=192'],
  ['js/points.js?v=5', 'js/points.js?v=6'],
  ['points.js?v=5', 'points.js?v=6'],
  ['js/daily.js?v=4', 'js/daily.js?v=5'],
  ['daily.js?v=4', 'daily.js?v=5'],
  ['33.96.0', '33.97.0'],
  ['v33.96 · 点击检查更新', 'v33.97 · 点击检查更新'],
  // 裸 idx.includes('v33.96') 等断言（test_v3359/test_v3360）
  ["includes('v33.96')", "includes('v33.97')"],
  ['versionCode 3396', 'versionCode 3397'],
  ['versionName "33.96"', 'versionName "33.97"']
];
// 注意：不做全局 v33.96→v33.97（会误伤 test_v3320/v3334/v3341 等源码注释里的历史 v33.96 说明）
// 不动 board.css?v=111 / pve.js?v=54 / style.css?v=18 / audio.js?v=31 / battle-v3.css?v=43（未改）
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.97 bump done');
