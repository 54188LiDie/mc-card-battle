// v33.93 版本 bump：PVP 机制与数值微调
// 改动资源：local-server.js?v=169→170、game.js?v=187→188、board.css?v=109→110
// sw 1.3.205→1.3.206、Android 3392/33.92→3393/33.93、PC&cloud 33.92.0→33.93.0。
// 其余资源串（style/pve.css/battle-v3.css/pve/points）不变。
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
  ['js/local-server.js?v=169', 'js/local-server.js?v=170'],
  ['js/game.js?v=187', 'js/game.js?v=188'],
  ['css/board.css?v=109', 'css/board.css?v=110'],
  ['v33.92 · 点击检查更新', 'v33.93 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.205', 'mc-card-battle-v1.3.206']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.92.0"', '"version": "33.93.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.92.0"', '"version": "33.93.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.92.0"', '"version": "33.93.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3392', 'versionCode 3393'],
  ['versionName "33.92"', 'versionName "33.93"']
], true);

// 同步历史测试脚本里的版本字面量断言（含裸资源串）
const pairs = [
  ['mc-card-battle-v1.3.205', 'mc-card-battle-v1.3.206'],
  ['1.3.205', '1.3.206'],
  ['js/local-server.js?v=169', 'js/local-server.js?v=170'],
  ['local-server.js?v=169', 'local-server.js?v=170'],
  ['js/game.js?v=187', 'js/game.js?v=188'],
  ['game.js?v=187', 'game.js?v=188'],
  ['css/board.css?v=109', 'css/board.css?v=110'],
  ['board.css?v=109', 'board.css?v=110'],
  ['33.92.0', '33.93.0'],
  ['v33.92 · 点击检查更新', 'v33.93 · 点击检查更新'],
  ['v33.92', 'v33.93'],
  ["idx.includes('v33.92')", "idx.includes('v33.93')"],
  ['versionCode 3392', 'versionCode 3393'],
  ['versionName "33.92"', 'versionName "33.93"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.93 bump done');
