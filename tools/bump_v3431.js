// v34.31 版本 bump：发牌特效（开局/抽卡） + 普攻特效左上角偏移修复
// game.js?v=219→220、battle-v3.css?v=49→50、sw 1.3.244→1.3.245
// Android 3430/34.30→3431/34.31、PC&cloud 34.30.0→34.31.0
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
  ['js/game.js?v=219', 'js/game.js?v=220'],
  ['css/battle-v3.css?v=49', 'css/battle-v3.css?v=50'],
  ['v34.30 · 点击检查更新', 'v34.31 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.244', 'mc-card-battle-v1.3.245']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.30.0"', '"version": "34.31.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.30.0"', '"version": "34.31.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.30.0"', '"version": "34.31.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3430', 'versionCode 3431'],
  ['versionName "34.30"', 'versionName "34.31"']
], true);

// 同步历史测试版本字面量（铁律7）
const pairs = [
  ['mc-card-battle-v1.3.244', 'mc-card-battle-v1.3.245'],
  ['1.3.244', '1.3.245'],
  ['js/game.js?v=219', 'js/game.js?v=220'],
  ['game.js?v=219', 'game.js?v=220'],
  ['css/battle-v3.css?v=49', 'css/battle-v3.css?v=50'],
  ['battle-v3.css?v=49', 'battle-v3.css?v=50'],
  ['v34.30 · 点击检查更新', 'v34.31 · 点击检查更新'],
  ['versionCode 3430', 'versionCode 3431'],
  ['versionName "34.30"', 'versionName "34.31"'],
  ['"version": "34.30.0"', '"version": "34.31.0"'],
  ['34.30.0', '34.31.0']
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
console.log('v34.31 bump done; tools 同步 ' + touched + ' 个文件');
