// v34.04 版本 bump：技能可暴击（与普攻共用暴击率）+ 夜铠改闪避后必暴
//   + PVE 饰品栏（基础属性+专属词条、装备共鸣独立、副本掉落）
// 改动资源：local-server.js?v=177→178、pve.js?v=54→55（game.js 未改，保持 v195）。
// sw 1.3.216→1.3.217、Android 3403/34.03→3404/34.04、PC&cloud 34.03.0→34.04.0。
// 不做全局 v34.03→v34.04（避免误伤历史测试源码注释里的 v34.03 说明）。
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
  ['js/local-server.js?v=177', 'js/local-server.js?v=178'],
  ['js/pve.js?v=54', 'js/pve.js?v=55'],
  ['v34.03 · 点击检查更新', 'v34.04 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.216', 'mc-card-battle-v1.3.217']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.03.0"', '"version": "34.04.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.03.0"', '"version": "34.04.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.03.0"', '"version": "34.04.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3403', 'versionCode 3404'],
  ['versionName "34.03"', 'versionName "34.04"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.216', 'mc-card-battle-v1.3.217'],
  ['1.3.216', '1.3.217'],
  ['js/local-server.js?v=177', 'js/local-server.js?v=178'],
  ['local-server.js?v=177', 'local-server.js?v=178'],
  ['js/pve.js?v=54', 'js/pve.js?v=55'],
  ['pve.js?v=54', 'pve.js?v=55'],
  ['34.03.0', '34.04.0'],
  ['v34.03 · 点击检查更新', 'v34.04 · 点击检查更新'],
  ["includes('v34.03')", "includes('v34.04')"],
  ['versionCode 3403', 'versionCode 3404'],
  ['versionName "34.03"', 'versionName "34.04"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.04 bump done');
