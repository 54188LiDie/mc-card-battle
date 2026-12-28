// v33.87 版本 bump：点券充值系统 + 点券购买角色/兑换抽卡货币 + 未成年人禁充告示
// 改动资源：style.css(14→15)、account.js(1→2)、新增 points.js?v=3、
// sw(1.3.197→1.3.200)、Android 3385→3386 / 33.85→33.86、PC&cloud 33.85.0→33.87.0。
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
  ['css/style.css?v=14', 'css/style.css?v=17'],
  ['js/account.js?v=1', 'js/account.js?v=2'],
  ['v33.85 · 点击检查更新', 'v33.87 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.197', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.85.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.85.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.85.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3385', 'versionCode 3387'],
  ['versionName "33.85"', 'versionName "33.87"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.197', 'mc-card-battle-v1.3.200'],
  ['css/style.css?v=14', 'css/style.css?v=17'],
  ['style.css?v=14', 'style.css?v=17'],
  ['js/account.js?v=1', 'js/account.js?v=2'],
  ['account.js?v=1', 'account.js?v=2'],
  ['1\\.3\\.197', '1\\.3\\.198'],
  ['1.3.197', '1.3.200'],
  ['33.85.0', '33.87.0'],
  ['v33.85 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ["idx.includes('v33.85')", "idx.includes('v33.87')"],
  ['versionCode 3385', 'versionCode 3387'],
  ['versionName "33.85"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3386.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.87 bump done');
