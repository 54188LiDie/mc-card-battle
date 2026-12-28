// v34.29 版本 bump：局内 UI 边缘嵌合 + BOSS 血条不遮挡结束回合
// game.js?v=218→219、battle-v3.css?v=47→48、pve.css?v=41→42、sw 1.3.242→1.3.243
// Android 3428/34.28→3429/34.29、PC&cloud 34.28.0→34.29.0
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
  ['js/game.js?v=218', 'js/game.js?v=219'],
  ['css/battle-v3.css?v=47', 'css/battle-v3.css?v=48'],
  ['css/pve.css?v=41', 'css/pve.css?v=42'],
  ['v34.28 · 点击检查更新', 'v34.29 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.242', 'mc-card-battle-v1.3.243']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.28.0"', '"version": "34.29.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.28.0"', '"version": "34.29.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.28.0"', '"version": "34.29.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3428', 'versionCode 3429'],
  ['versionName "34.28"', 'versionName "34.29"']
], true);

// 同步历史测试版本字面量（铁律7）
const pairs = [
  ['mc-card-battle-v1.3.242', 'mc-card-battle-v1.3.243'],
  ['1.3.242', '1.3.243'],
  ['js/game.js?v=218', 'js/game.js?v=219'],
  ['game.js?v=218', 'game.js?v=219'],
  ['css/battle-v3.css?v=47', 'css/battle-v3.css?v=48'],
  ['battle-v3.css?v=47', 'battle-v3.css?v=48'],
  ['css/pve.css?v=41', 'css/pve.css?v=42'],
  ['pve.css?v=41', 'pve.css?v=42'],
  ['v34.28 · 点击检查更新', 'v34.29 · 点击检查更新'],
  ['versionCode 3428', 'versionCode 3429'],
  ['versionName "34.28"', 'versionName "34.29"'],
  ['"version": "34.28.0"', '"version": "34.29.0"'],
  ['34.28.0', '34.29.0']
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
console.log('v34.29 bump done; tools 同步 ' + touched + ' 个文件');
