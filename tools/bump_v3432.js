// v34.32 版本 bump：5v5 固定三图 + 群山之间 + 射手/坦克数值平衡 + A营心流强化
// game.js?v=220→221、sw 1.3.245→1.3.246
// Android 3431/34.31→3432/34.32、PC&cloud 34.31.0→34.32.0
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
  ['js/game.js?v=220', 'js/game.js?v=221'],
  ['v34.31 · 点击检查更新', 'v34.32 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.245', 'mc-card-battle-v1.3.246']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.31.0"', '"version": "34.32.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.31.0"', '"version": "34.32.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.31.0"', '"version": "34.32.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3431', 'versionCode 3432'],
  ['versionName "34.31"', 'versionName "34.32"']
], true);

// 同步历史测试版本字面量（铁律7）
const pairs = [
  ['mc-card-battle-v1.3.245', 'mc-card-battle-v1.3.246'],
  ['1.3.245', '1.3.246'],
  ['js/game.js?v=220', 'js/game.js?v=221'],
  ['game.js?v=220', 'game.js?v=221'],
  ['v34.31 · 点击检查更新', 'v34.32 · 点击检查更新'],
  ['versionCode 3431', 'versionCode 3432'],
  ['versionName "34.31"', 'versionName "34.32"'],
  ['"version": "34.31.0"', '"version": "34.32.0"'],
  ['34.31.0', '34.32.0']
];
let touched = 0;
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  const p = path.join(ROOT, 'tools', f);
  let s = fs.readFileSync(p, 'utf8');
  let ns = s;
  pairs.forEach(([a, b]) => { ns = ns.split(a).join(b); });
  if (ns !== s) { fs.writeFileSync(p, ns); touched++; }
});
console.log('v34.32 bump done; tools 同步 ' + touched + ' 个文件');
