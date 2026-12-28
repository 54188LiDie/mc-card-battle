// v33.52 版本 bump：战令勋章兑换传说 + 人机排位与AI强化 + 删除旧NPC + 兑换码 + 八时段 + 香蕉猫机制改造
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

// 1. 源码 index.html 资源版本（本版改了 style/board/battle-v3/daily/local-server/game/pve）
replaceInFile('mobile-app/www/index.html', [
  ['css/style.css?v=10', 'css/style.css?v=17'],
  ['css/board.css?v=95', 'css/board.css?v=96'],
  ['css/battle-v3.css?v=32', 'css/battle-v3.css?v=34'],
  ['js/local-server.js?v=138', 'js/local-server.js?v=142'],
  ['js/daily.js?v=2', 'js/daily.js?v=4'],
  ['js/game.js?v=152', 'js/game.js?v=156'],
  ['js/pve.js?v=37', 'js/pve.js?v=41']
]);

// 2. sw.js
replaceInFile('mobile-app/www/sw.js', [
  ['mc-card-battle-v1.3.161', 'mc-card-battle-v1.3.165']
]);

// 3. desktop-app/package.json
replaceInFile('desktop-app/package.json', [
  ['"version": "33.49.0"', '"version": "33.53.0"']
]);

// 4. build_cloud_bundle.py 内嵌 cloud package 版本
replaceInFile('tools/build_cloud_bundle.py', [
  ['"version": "33.49.0"', '"version": "33.53.0"']
]);

// 5. tools 目录所有 test/verify 版本字面量同步（排除自身）
const pairs = [
  ['css/style.css?v=10', 'css/style.css?v=17'],
  ['style.css?v=10', 'style.css?v=13'],
  ['css/board.css?v=95', 'css/board.css?v=96'],
  ['board.css?v=95', 'board.css?v=96'],
  ['css/battle-v3.css?v=32', 'css/battle-v3.css?v=34'],
  ['battle-v3.css?v=32', 'battle-v3.css?v=34'],
  ['js/local-server.js?v=138', 'js/local-server.js?v=142'],
  ['local-server.js?v=138', 'local-server.js?v=142'],
  ['local-server?v=138', 'local-server?v=141'],
  ['js/daily.js?v=2', 'js/daily.js?v=4'],
  ['daily.js?v=2', 'daily.js?v=4'],
  ['js/game.js?v=152', 'js/game.js?v=156'],
  ['game.js?v=152', 'game.js?v=156'],
  ['game?v=152', 'game?v=155'],
  ['js/pve.js?v=37', 'js/pve.js?v=41'],
  ['pve.js?v=37', 'pve.js?v=41'],
  ['mc-card-battle-v1.3.161', 'mc-card-battle-v1.3.165'],
  ['1.3.161', '1.3.165'],
  ['1\\.3\\.161', '1\\.3\\.162'],
  ['"version": "33.49.0"', '"version": "33.53.0"'],
  ['33.49.0', '33.53.0'],
  ['33\\.49\\.0', '33\\.50\\.0'],
  ['v33.49', 'v33.52'],
  ['V3349', 'V3352'],
  ['v3349', 'v3352']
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
