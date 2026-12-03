// v33.53 版本 bump：危机合约：重启测试（独立 PVE 模式 / 3 波 / 9 敌方标签 + 7 我方限制）
// 注意：不做全局 v33.52 → v33.53 文本替换，避免误伤历史测试里断言的源码注释字符串。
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

// 1. index.html：本版改了 local-server / game / pve / pve.css
replaceInFile('mobile-app/www/index.html', [
  ['css/pve.css?v=30', 'css/pve.css?v=31'],
  ['js/local-server.js?v=141', 'js/local-server.js?v=142'],
  ['js/game.js?v=155', 'js/game.js?v=156'],
  ['js/pve.js?v=40', 'js/pve.js?v=41'],
  ['v33.52 · 点击检查更新', 'v33.53 · 点击检查更新']
]);

// 2. sw.js
replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.164', 'mc-card-battle-v1.3.165']]);

// 3. desktop-app/package.json
replaceInFile('desktop-app/package.json', [['"version": "33.52.0"', '"version": "33.53.0"']]);

// 4. tools/build_cloud_bundle.py 内嵌版本
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.52.0"', '"version": "33.53.0"']]);

// 5. Android 版本
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3352', 'versionCode 3353'],
  ['versionName "33.52"', 'versionName "33.53"']
]);

// 6. tools 目录的资源版本字面量（历史测试断言必须同步）；不动 v33.52 注释文本
const pairs = [
  ['css/pve.css?v=30', 'css/pve.css?v=31'],
  ['pve.css?v=30', 'pve.css?v=31'],
  ['js/local-server.js?v=141', 'js/local-server.js?v=142'],
  ['local-server.js?v=141', 'local-server.js?v=142'],
  ['js/game.js?v=155', 'js/game.js?v=156'],
  ['game.js?v=155', 'game.js?v=156'],
  ['js/pve.js?v=40', 'js/pve.js?v=41'],
  ['pve.js?v=40', 'pve.js?v=41'],
  ['mc-card-battle-v1.3.164', 'mc-card-battle-v1.3.165'],
  ['1.3.164', '1.3.165'],
  ['1\\.3\\.164', '1\\.3\\.165'],
  ['"version": "33.52.0"', '"version": "33.53.0"'],
  ['33.52.0', '33.53.0'],
  ['33\\.52\\.0', '33\\.53\\.0'],
  ['versionCode 3352', 'versionCode 3353'],
  ['versionName "33.52"', 'versionName "33.53"']
];
let touched = 0;
fs.readdirSync(__dirname).forEach(f => {
  if (f === 'bump_v3353.js') return;
  if (!/\.(js|py)$/.test(f)) return;
  const fp = path.join(__dirname, f);
  let s = fs.readFileSync(fp, 'utf8');
  let n = s;
  pairs.forEach(([a, b]) => { n = n.split(a).join(b); });
  if (n !== s) { fs.writeFileSync(fp, n); touched++; }
});
console.log('bumped to v33.53, synced tool files:', touched);
