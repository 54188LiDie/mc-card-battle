// v34.27 版本 bump：健康/安全风险提示延后到启动画面完全结束 + 饰品双槽位显示修复
// game.js?v=216→217、pve.js?v=59→60、sw 1.3.240→1.3.241
// Android 3426/34.26→3427/34.27、PC&cloud 34.26.0→34.27.0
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
  ['js/game.js?v=216', 'js/game.js?v=217'],
  ['js/pve.js?v=59', 'js/pve.js?v=60'],
  ['v34.26 · 点击检查更新', 'v34.27 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.240', 'mc-card-battle-v1.3.241']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.26.0"', '"version": "34.27.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.26.0"', '"version": "34.27.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.26.0"', '"version": "34.27.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3426', 'versionCode 3427'],
  ['versionName "34.26"', 'versionName "34.27"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.240', 'mc-card-battle-v1.3.241'],
  ['1.3.240', '1.3.241'],
  ['js/game.js?v=216', 'js/game.js?v=217'],
  ['game.js?v=216', 'game.js?v=217'],
  ['js/pve.js?v=59', 'js/pve.js?v=60'],
  ['pve.js?v=59', 'pve.js?v=60'],
  ['v34.26 · 点击检查更新', 'v34.27 · 点击检查更新'],
  ['versionCode 3426', 'versionCode 3427'],
  ['versionName "34.26"', 'versionName "34.27"'],
  ['"version": "34.26.0"', '"version": "34.27.0"'],
  ['34.26.0', '34.27.0']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.27 bump done');
