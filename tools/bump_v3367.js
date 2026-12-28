// v33.67 版本 bump：格灵岛舰队入侵五关（海陆地图/避水咒/新怪物/双阶段旗舰BOSS）。
// 改动资源：game.js(168→169)、pve.js(45→46)、local-server.js(149→150)、
// sw(1.3.200→1.3.200)、Android 3366→3367 / 33.66→33.67、PC&cloud 33.87.0→33.87.0。
// battle-v3.css / audio.js 未改，保持原查询串。
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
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
  ['js/pve.js?v=52', 'js/pve.js?v=52'],
  ['js/local-server.js?v=168', 'js/local-server.js?v=168'],
  ['v33.87 · 点击检查更新', 'v33.87 · 点击检查更新']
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
replaceInFile('tools/build_cloud_bundle.py', [['33.87.0', '33.87.0']], false);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3387', 'versionCode 3387'],
  ['versionName "33.87"', 'versionName "33.87"']
], true);

// 测试文件版本断言同步（含 git 未跟踪的新测试）
const pairs = [
  ['js/game.js?v=184', 'js/game.js?v=184'],
  ['game.js?v=184', 'game.js?v=184'],
  ['js/pve.js?v=52', 'js/pve.js?v=52'],
  ['pve.js?v=52', 'pve.js?v=52'],
  ['js/local-server.js?v=168', 'js/local-server.js?v=168'],
  ['local-server.js?v=168', 'local-server.js?v=168'],
  ['mc-card-battle-v1.3.200', 'mc-card-battle-v1.3.200'],
  ['1\\.3\\.178', '1\\.3\\.179'],
  ['1.3.200', '1.3.200'],
  ['33.87.0', '33.87.0'],
  ['v33.87 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ['versionCode 3387', 'versionCode 3387'],
  ['versionName "33.87"', 'versionName "33.87"']
];
const tracked = cp.execSync('git ls-files "tools/*.js"').toString().trim().split('\n').filter(Boolean);
const untracked = cp.execSync('git ls-files --others --exclude-standard "tools/*.js"').toString().trim().split('\n').filter(Boolean);
const files = tracked.concat(untracked);
let touched = 0;
files.forEach(f => {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) return;
  let s = fs.readFileSync(p, 'utf8'), out = s;
  pairs.forEach(([a, b]) => { out = out.split(a).join(b); });
  if (out !== s) { fs.writeFileSync(p, out); touched++; }
});
console.log('bumped v33.67; tool files updated:', touched);
