// v33.92 版本 bump：修复作者兑换码跨存档无法核销（AUTHOR 摘要双通道 + claimedCodes 防重放）
// 改动资源：js/points.js?v=4→5；index.html 版本号 v33.91→v33.92
// sw 1.3.204→1.3.205、Android 3391/33.91→3392/33.92、PC&cloud 33.91.0→33.92.0。
// 其余资源串（style/pve.css/board.css/battle-v3.css/local-server/game/pve）不变。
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
  ['js/points.js?v=4', 'js/points.js?v=5'],
  ['v33.91 · 点击检查更新', 'v33.92 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.204', 'mc-card-battle-v1.3.205']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.91.0"', '"version": "33.92.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.91.0"', '"version": "33.92.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.91.0"', '"version": "33.92.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3391', 'versionCode 3392'],
  ['versionName "33.91"', 'versionName "33.92"']
], true);

// 同步历史测试脚本里的版本字面量断言
const pairs = [
  ['mc-card-battle-v1.3.204', 'mc-card-battle-v1.3.205'],
  ['1.3.204', '1.3.205'],
  ['js/points.js?v=4', 'js/points.js?v=5'],
  ['points.js?v=4', 'points.js?v=5'],
  ['33.91.0', '33.92.0'],
  ['v33.91 · 点击检查更新', 'v33.92 · 点击检查更新'],
  ['v33.91', 'v33.92'],
  ["idx.includes('v33.91')", "idx.includes('v33.92')"],
  ['versionCode 3391', 'versionCode 3392'],
  ['versionName "33.91"', 'versionName "33.92"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.92 bump done');
