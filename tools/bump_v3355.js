// v33.55 版本 bump：PVE 仓库/护甲栏对齐 / 三种死亡特效重做 / 香蕉猫大招3格+开局CD /
// 芥末三技能召回 / 芥末傀儡受击跳成长+攻击9-6-12 / 三叉戟爆炸18伤+特效音效
// 注意：不做全局 v33.54 → v33.55 文本替换，避免误伤历史测试断言的源码注释字符串。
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

// 1. index.html：本版改了 board.css / pve.css / local-server / game / pve
replaceInFile('mobile-app/www/index.html', [
  ['css/board.css?v=97', 'css/board.css?v=107'],
  ['css/pve.css?v=32', 'css/pve.css?v=37'],
  ['js/local-server.js?v=143', 'js/local-server.js?v=144'],
  ['js/game.js?v=157', 'js/game.js?v=158'],
  ['js/pve.js?v=42', 'js/pve.js?v=43'],
  ['v33.54 · 点击检查更新', 'v33.57 · 点击检查更新']
]);

// 2. sw.js
replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.166', 'mc-card-battle-v1.3.169']]);

// 3. desktop-app/package.json
replaceInFile('desktop-app/package.json', [['"version": "33.54.0"', '"version": "33.55.0"']]);

// 4. cloud/package.json
replaceInFile('cloud/package.json', [['"version": "33.54.0"', '"version": "33.55.0"']]);

// 5. tools/build_cloud_bundle.py 内嵌版本
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.54.0"', '"version": "33.55.0"']]);

// 6. Android 版本
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3354', 'versionCode 3355'],
  ['versionName "33.54"', 'versionName "33.55"']
]);

// 7. tools 目录的资源版本字面量（历史测试断言必须同步）；不动 v33.54 注释文本
const pairs = [
  ['css/board.css?v=97', 'css/board.css?v=107'],
  ['board.css?v=97', 'board.css?v=107'],
  ['css/pve.css?v=32', 'css/pve.css?v=37'],
  ['pve.css?v=32', 'pve.css?v=37'],
  ['js/local-server.js?v=143', 'js/local-server.js?v=144'],
  ['local-server.js?v=143', 'local-server.js?v=144'],
  ['js/game.js?v=157', 'js/game.js?v=158'],
  ['game.js?v=157', 'game.js?v=158'],
  ['js/pve.js?v=42', 'js/pve.js?v=43'],
  ['pve.js?v=42', 'pve.js?v=43'],
  ['mc-card-battle-v1.3.166', 'mc-card-battle-v1.3.169'],
  ['1.3.166', '1.3.169'],
  ['1\\.3\\.166', '1\\.3\\.167'],
  ['"version": "33.54.0"', '"version": "33.55.0"'],
  ['33.54.0', '33.55.0'],
  ['33\\.54\\.0', '33\\.55\\.0'],
  ['versionCode 3354', 'versionCode 3355'],
  ['versionName "33.54"', 'versionName "33.55"']
];
let touched = 0;
fs.readdirSync(__dirname).forEach(f => {
  if (f === 'bump_v3355.js') return;
  if (!/\.(js|py)$/.test(f)) return;
  const fp = path.join(__dirname, f);
  let s = fs.readFileSync(fp, 'utf8');
  let n = s;
  pairs.forEach(([a, b]) => { n = n.split(a).join(b); });
  if (n !== s) { fs.writeFileSync(fp, n); touched++; }
});
console.log('bumped to v33.55, synced tool files:', touched);
