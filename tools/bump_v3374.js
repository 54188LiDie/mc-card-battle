// v33.74 版本 bump：鼻涕弹吃普攻/技能增益并触发天堂陨落法球；地狱模式怪物每回合回血 + BOSS 专属技能。
// 改动资源：local-server.js(156→157)、sw(1.3.200→1.3.200)、Android 3373→3374、
// PC&cloud 33.87.0→33.87.0。game.js / pve.js / 各 css / audio 未改，保持原查询串。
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
  ['js/game.js?v=184', 'js/game.js?v=184'],
  ['js/local-server.js?v=168', 'js/local-server.js?v=168'],
  ['v33.73 · 点击检查更新', 'v33.87 · 点击检查更新']
];
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html');
});

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.200', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.87.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.87.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.87.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3373', 'versionCode 3387'],
  ['versionName "33.73"', 'versionName "33.87"']
], true);

// 同步测试文件里的版本断言（从新到旧替换）
const pairs = [
  ['mc-card-battle-v1.3.200', 'mc-card-battle-v1.3.200'],
  ['js/local-server.js?v=168', 'js/local-server.js?v=168'],
  ['v33.73 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ['"version": "33.87.0"', '"version": "33.87.0"'],
  ['versionCode 3373', 'versionCode 3387'],
  ['versionName "33.73"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3374.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.74 bump done');
