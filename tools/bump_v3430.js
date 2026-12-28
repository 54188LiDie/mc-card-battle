// v34.30 版本 bump：水墨破阵视野显示 + 上方 UI 边缘渐变过渡 + 卡牌信息/大招贴最右
// battle-v3.css?v=48→49、pve.css?v=42→43、board.css?v=117 不变（仅内容更新）
// sw 1.3.243→1.3.244、Android 3429/34.29→3430/34.30、PC&cloud 34.29.0→34.30.0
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
  ['css/battle-v3.css?v=48', 'css/battle-v3.css?v=49'],
  ['css/pve.css?v=42', 'css/pve.css?v=43'],
  ['v34.29 · 点击检查更新', 'v34.30 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.243', 'mc-card-battle-v1.3.244']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.29.0"', '"version": "34.30.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.29.0"', '"version": "34.30.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.29.0"', '"version": "34.30.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3429', 'versionCode 3430'],
  ['versionName "34.29"', 'versionName "34.30"']
], true);

// 同步历史测试版本字面量（铁律7）
const pairs = [
  ['mc-card-battle-v1.3.243', 'mc-card-battle-v1.3.244'],
  ['1.3.243', '1.3.244'],
  ['css/battle-v3.css?v=48', 'css/battle-v3.css?v=49'],
  ['battle-v3.css?v=48', 'battle-v3.css?v=49'],
  ['css/pve.css?v=42', 'css/pve.css?v=43'],
  ['pve.css?v=42', 'pve.css?v=43'],
  ['v34.29 · 点击检查更新', 'v34.30 · 点击检查更新'],
  ['versionCode 3429', 'versionCode 3430'],
  ['versionName "34.29"', 'versionName "34.30"'],
  ['"version": "34.29.0"', '"version": "34.30.0"'],
  ['34.29.0', '34.30.0']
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
console.log('v34.30 bump done; tools 同步 ' + touched + ' 个文件');
