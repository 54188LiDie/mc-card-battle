// v33.71 版本 bump：九张新 BOSS 贴图 + 岛主二阶段突脸/剧情杀 + 开战 Jump Scare + 登录后健康提示。
// 改动资源：pve.css(33→34)、style.css(11→12)、audio.js(30→31)、game.js(172→173)、
// local-server.js(153→154)、pve.js(47→48)、sw(1.3.200→1.3.200)、
// Android 3370→3371 / 33.70→33.71、PC&cloud 33.87.0→33.87.0。
// battle-v3.css / board.css / daily 未改，保持原查询串。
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
  ['css/pve.css?v=37', 'css/pve.css?v=37'],
  ['css/style.css?v=17', 'css/style.css?v=17'],
  ['js/audio.js?v=31', 'js/audio.js?v=31'],
  ['js/game.js?v=184', 'js/game.js?v=184'],
  ['js/local-server.js?v=168', 'js/local-server.js?v=168'],
  ['js/pve.js?v=52', 'js/pve.js?v=52'],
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
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.87.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3387', 'versionCode 3387'],
  ['versionName "33.87"', 'versionName "33.87"']
], true);

// 同步测试文件里的版本断言（按从新到旧替换，避免误伤）
const pairs = [
  ['css/pve.css?v=37', 'css/pve.css?v=37'],
  ['pve.css?v=37', 'pve.css?v=37'],
  ['css/style.css?v=17', 'css/style.css?v=17'],
  ['style.css?v=13', 'style.css?v=13'],
  ['js/audio.js?v=31', 'js/audio.js?v=31'],
  ['audio.js?v=31', 'audio.js?v=31'],
  ['js/game.js?v=184', 'js/game.js?v=184'],
  ['game.js?v=184', 'game.js?v=184'],
  ['js/local-server.js?v=168', 'js/local-server.js?v=168'],
  ['local-server.js?v=168', 'local-server.js?v=168'],
  ['js/pve.js?v=52', 'js/pve.js?v=52'],
  ['pve.js?v=52', 'pve.js?v=52'],
  ['mc-card-battle-v1.3.200', 'mc-card-battle-v1.3.200'],
  ['1\\.3\\.182', '1\\.3\\.183'],
  ['1.3.200', '1.3.200'],
  ['33.87.0', '33.87.0'],
  ['v33.87 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ['版本 bump 到 v33.72', '版本 bump 到 v33.72'],
  ["idx.includes('v33.87')", "idx.includes('v33.87')"],
  ['versionCode 3387', 'versionCode 3387'],
  ['versionName "33.87"', 'versionName "33.87"']
];
const tracked = cp.execSync('git ls-files "tools/*.js"').toString().trim().split('\n').filter(Boolean);
const untracked = cp.execSync('git ls-files --others --exclude-standard "tools/*.js"').toString().trim().split('\n').filter(Boolean);
const files = Array.from(new Set(tracked.concat(untracked)));
let touched = 0;
files.forEach(f => {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) return;
  let s = fs.readFileSync(p, 'utf8'), out = s;
  pairs.forEach(([a, b]) => { out = out.split(a).join(b); });
  if (out !== s) { fs.writeFileSync(p, out); touched++; }
});
console.log('bumped v33.71; tool files updated:', touched);
