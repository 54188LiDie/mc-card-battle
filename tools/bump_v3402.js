// v34.02 版本 bump：PVE 李蝶一号转换形态继承初始形态养成增伤（普攻/技能/大招/血量）
// 改动资源：local-server.js?v=175→176（仅此资源代码变）
// sw 1.3.214→1.3.215、Android 3401/34.01→3402/34.02、PC&cloud 34.02.0。
// 不做全局 v34.01→v34.02（避免误伤历史测试源码注释里的 v34.01 说明）。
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
  ['js/local-server.js?v=175', 'js/local-server.js?v=176'],
  ['v34.01 · 点击检查更新', 'v34.02 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.214', 'mc-card-battle-v1.3.215']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.01.0"', '"version": "34.02.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.01.0"', '"version": "34.02.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.01.0"', '"version": "34.02.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3401', 'versionCode 3402'],
  ['versionName "34.01"', 'versionName "34.02"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.214', 'mc-card-battle-v1.3.215'],
  ['1.3.214', '1.3.215'],
  ['js/local-server.js?v=175', 'js/local-server.js?v=176'],
  ['local-server.js?v=175', 'local-server.js?v=176'],
  ['34.01.0', '34.02.0'],
  ['v34.01 · 点击检查更新', 'v34.02 · 点击检查更新'],
  ["includes('v34.01')", "includes('v34.02')"],
  ['versionCode 3401', 'versionCode 3402'],
  ['versionName "34.01"', 'versionName "34.02"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.02 bump done');
