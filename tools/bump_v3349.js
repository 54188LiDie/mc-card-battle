// v33.52 版本 bump：香蕉猫 + 昼夜系统 + Chara 定身 + PVE 百分比豁免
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

// 1. 源码 index.html 的 JS/CSS 缓存版本（本版改了四个文件）
replaceInFile('mobile-app/www/index.html', [
  ['js/local-server.js?v=137', 'js/local-server.js?v=142'],
  ['js/game.js?v=151', 'js/game.js?v=156'],
  ['css/board.css?v=94', 'css/board.css?v=96'],
  ['css/battle-v3.css?v=31', 'css/battle-v3.css?v=33']
]);

// 2. sw.js
replaceInFile('mobile-app/www/sw.js', [
  ['mc-card-battle-v1.3.160', 'mc-card-battle-v1.3.165']
]);

// 3. desktop-app/package.json
replaceInFile('desktop-app/package.json', [
  ['"version": "33.48.0"', '"version": "33.53.0"']
]);

// 4. build_cloud_bundle.py 内嵌 cloud package 版本
replaceInFile('tools/build_cloud_bundle.py', [
  ['"version": "33.48.0"', '"version": "33.53.0"']
]);

// 5. tools 目录所有 test/verify 版本字面量同步（排除自身，避免自我改写）
const pairs = [
  ['local-server.js?v=137', 'local-server.js?v=142'],
  ['local-server?v=137', 'local-server?v=141'],
  ['game.js?v=151', 'game.js?v=156'],
  ['game?v=151', 'game?v=155'],
  ['board.css?v=94', 'board.css?v=96'],
  ['battle-v3.css?v=31', 'battle-v3.css?v=33'],
  ['mc-card-battle-v1.3.160', 'mc-card-battle-v1.3.165'],
  ['1.3.160', '1.3.165'],
  ['1\\.3\\.160', '1\\.3\\.161'],
  ['"version": "33.48.0"', '"version": "33.53.0"'],
  ['33.48.0', '33.53.0'],
  ['33\\.48\\.0', '33\\.49\\.0']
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
