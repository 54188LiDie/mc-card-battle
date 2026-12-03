// v33.52 版本 bump：真刀二段无视障碍 / 武器卖出确认 / 护甲潜能 / 香蕉猫区间增伤语义强化
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function replaceInFile(rel, pairs) {
  const p = path.join(ROOT, rel);
  let s = fs.readFileSync(p, 'utf8');
  pairs.forEach(([a, b]) => {
    if (!s.includes(a)) throw new Error(rel + ' missing: ' + a);
    s = s.split(a).join(b);
  });
  fs.writeFileSync(p, s);
}

// 1. index.html 资源版本（本版改了 local-server/game/pve；CSS 未改）
replaceInFile('mobile-app/www/index.html', [
  ['js/local-server.js?v=140', 'js/local-server.js?v=142'],
  ['js/game.js?v=154', 'js/game.js?v=156'],
  ['js/pve.js?v=39', 'js/pve.js?v=41']
]);

// 2. sw.js
replaceInFile('mobile-app/www/sw.js', [
  ['mc-card-battle-v1.3.163', 'mc-card-battle-v1.3.165']
]);

// 3. desktop-app/package.json
replaceInFile('desktop-app/package.json', [
  ['"version": "33.51.0"', '"version": "33.53.0"']
]);

// 4. build_cloud_bundle.py 内嵌版本
replaceInFile('tools/build_cloud_bundle.py', [
  ['"version": "33.51.0"', '"version": "33.53.0"']
]);

// 5. Android 版本
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3351', 'versionCode 3353'],
  ['versionName "33.51"', 'versionName "33.53"']
]);

// 6. tools 目录所有 test/verify 版本字面量同步
const pairs = [
  ['js/local-server.js?v=140', 'js/local-server.js?v=142'],
  ['local-server.js?v=140', 'local-server.js?v=142'],
  ['local-server?v=140', 'local-server?v=141'],
  ['js/game.js?v=154', 'js/game.js?v=156'],
  ['game.js?v=154', 'game.js?v=156'],
  ['game?v=154', 'game?v=155'],
  ['js/pve.js?v=39', 'js/pve.js?v=41'],
  ['pve.js?v=39', 'pve.js?v=41'],
  ['mc-card-battle-v1.3.163', 'mc-card-battle-v1.3.165'],
  ['1.3.163', '1.3.165'],
  ['1\\.3\\.163', '1\\.3\\.164'],
  ['"version": "33.51.0"', '"version": "33.53.0"'],
  ['33.51.0', '33.53.0'],
  ['33\\.51\\.0', '33\\.52\\.0'],
  ['v33.51', 'v33.52'],
  ['V3351', 'V3352'],
  ['v3351', 'v3352'],
  ['versionCode 3351', 'versionCode 3353'],
  ['versionName "33.51"', 'versionName "33.53"']
];
let touched = 0;
fs.readdirSync(__dirname).forEach(f => {
  if (f === 'bump_v3352.js') return;
  if (!/\.(js|py)$/.test(f)) return;
  const fp = path.join(__dirname, f);
  let s = fs.readFileSync(fp, 'utf8');
  let n = s;
  pairs.forEach(([a, b]) => { n = n.split(a).join(b); });
  if (n !== s) { fs.writeFileSync(fp, n); touched++; }
});
console.log('bumped to v33.52, synced tool files:', touched);
