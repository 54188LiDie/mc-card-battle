// v1.0.2 版本 bump：死灵骑士亡灵之刃 MISS 误消耗普攻修复（local-server.js）
// local-server.js?v=198→199、sw 1.3.254→1.3.255、版本标签 v1.0.1→v1.0.2
// Android 101/1.0.1→102/1.0.2、PC&cloud 1.0.1→1.0.2
// 注意：不扫 tools/*.js，避免误改历史测试版本断言（历史断言单独放宽）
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
  ['js/local-server.js?v=198', 'js/local-server.js?v=199'],
  ['v1.0.1 · 点击检查更新', 'v1.0.2 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.254', 'mc-card-battle-v1.3.255']], true);

replaceInFile('desktop-app/package.json', [['"version": "1.0.1"', '"version": "1.0.2"']], true);
replaceInFile('cloud/package.json', [['"version": "1.0.1"', '"version": "1.0.2"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "1.0.0"', '"version": "1.0.2"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 101', 'versionCode 102'],
  ['versionName "1.0.1"', 'versionName "1.0.2"']
], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ["versionCode 101", "versionCode 102"],
  ["versionName '1.0.1'", "versionName '1.0.2'"]
], false);
console.log('v1.0.2 bump done');
