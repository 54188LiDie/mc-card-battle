// v33.91 版本 bump：角色专属普攻特效 + 重击强化 + 特效贴合场景柔化 + Sans 大招图层修复
// 改动资源：board.css?v=108→109、battle-v3.css?v=42→43、game.js?v=186→187；index.html 版本号 v33.90→v33.91
// sw 1.3.203→1.3.204、Android 3390/33.90→3391/33.91、PC&cloud 33.90.0→33.91.0。
// 其余资源串（style/pve.css/local-server/pve/points）不变。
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
  ['css/board.css?v=108', 'css/board.css?v=109'],
  ['css/battle-v3.css?v=42', 'css/battle-v3.css?v=43'],
  ['js/game.js?v=186', 'js/game.js?v=187'],
  ['v33.90 · 点击检查更新', 'v33.91 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.203', 'mc-card-battle-v1.3.204']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.90.0"', '"version": "33.91.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.90.0"', '"version": "33.91.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.90.0"', '"version": "33.91.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3390', 'versionCode 3391'],
  ['versionName "33.90"', 'versionName "33.91"']
], true);

// 同步历史测试脚本里的版本字面量断言（与既有 bump 脚本一致的全局替换）
const pairs = [
  ['mc-card-battle-v1.3.203', 'mc-card-battle-v1.3.204'],
  ['1.3.203', '1.3.204'],
  ['css/board.css?v=108', 'css/board.css?v=109'],
  ['board.css?v=108', 'board.css?v=109'],
  ['css/battle-v3.css?v=42', 'css/battle-v3.css?v=43'],
  ['battle-v3.css?v=42', 'battle-v3.css?v=43'],
  ['js/game.js?v=186', 'js/game.js?v=187'],
  ['game.js?v=186', 'game.js?v=187'],
  ['33.90.0', '33.91.0'],
  ['v33.90 · 点击检查更新', 'v33.91 · 点击检查更新'],
  ['v33.90', 'v33.91'],
  ["idx.includes('v33.90')", "idx.includes('v33.91')"],
  ['versionCode 3390', 'versionCode 3391'],
  ['versionName "33.90"', 'versionName "33.91"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.91 bump done');
