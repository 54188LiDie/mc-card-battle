// v33.52 版本 bump：溺尸王大招重做 / 香蕉猫PVE增伤 / 4把6星武器 / 2件6星护甲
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
  ['js/local-server.js?v=139', 'js/local-server.js?v=142'],
  ['js/game.js?v=153', 'js/game.js?v=156'],
  ['js/pve.js?v=38', 'js/pve.js?v=41']
]);

// 2. sw.js
replaceInFile('mobile-app/www/sw.js', [
  ['mc-card-battle-v1.3.162', 'mc-card-battle-v1.3.165']
]);

// 3. desktop-app/package.json
replaceInFile('desktop-app/package.json', [
  ['"version": "33.50.0"', '"version": "33.53.0"']
]);

// 4. build_cloud_bundle.py 内嵌版本
replaceInFile('tools/build_cloud_bundle.py', [
  ['"version": "33.50.0"', '"version": "33.53.0"']
]);

// 5. tools 目录所有 test/verify 版本字面量同步
const pairs = [
  ['js/local-server.js?v=139', 'js/local-server.js?v=142'],
  ['local-server.js?v=139', 'local-server.js?v=142'],
  ['local-server?v=139', 'local-server?v=141'],
  ['js/game.js?v=153', 'js/game.js?v=156'],
  ['game.js?v=153', 'game.js?v=156'],
  ['game?v=153', 'game?v=155'],
  ['js/pve.js?v=38', 'js/pve.js?v=41'],
  ['pve.js?v=38', 'pve.js?v=41'],
  ['mc-card-battle-v1.3.162', 'mc-card-battle-v1.3.165'],
  ['1.3.162', '1.3.165'],
  ['1\\.3\\.162', '1\\.3\\.163'],
  ['"version": "33.50.0"', '"version": "33.53.0"'],
  ['33.50.0', '33.53.0'],
  ['33\\.50\\.0', '33\\.51\\.0'],
  ['v33.50', 'v33.52'],
  ['V3350', 'V3352'],
  ['v3350', 'v3352']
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
