// v1.0 版本 bump：双安装包（玩家版强制更新 / 作者工具版不强制更新）+ 账号登录模式
// game.js?v=223→224、account.js?v=2→3、points.js?v=8→9、sw 1.3.248→1.3.250
// 页脚 v34.34→v1.0；PC&cloud 34.34.0→1.0.0；Android 由 productFlavors 固定 versionCode 100 / versionName 1.0
// 同时同步历史测试中的版本字面量与转义正则断言（铁律7）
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
  ['js/game.js?v=223', 'js/game.js?v=224'],
  ['js/account.js?v=2', 'js/account.js?v=3'],
  ['js/points.js?v=8', 'js/points.js?v=10'],
  ['v34.34 · 点击检查更新', 'v1.0 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.248', 'mc-card-battle-v1.3.250']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.34.0"', '"version": "1.0.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.34.0"', '"version": "1.0.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.34.0"', '"version": "1.0.0"']], true);

// 历史测试纯文本字面量同步
const pairs = [
  ['mc-card-battle-v1.3.248', 'mc-card-battle-v1.3.250'],
  ['1\\.3\\.248', '1\\.3\\.249'],
  ['js/game.js?v=223', 'js/game.js?v=224'],
  ['game.js?v=223', 'game.js?v=224'],
  ['game\\.js\\?v=223', 'game\\.js\\?v=224'],
  ['js/account.js?v=2', 'js/account.js?v=3'],
  ['account.js?v=2', 'account.js?v=3'],
  ['js/points.js?v=8', 'js/points.js?v=10'],
  ['points.js?v=8', 'points.js?v=10'],
  ['points\\.js\\?v=8', 'points\\.js\\?v=9'],
  ['v34.34 · 点击检查更新', 'v1.0 · 点击检查更新'],
  ['versionCode 3434', 'versionCode 100'],
  ['versionName "34.34"', 'versionName "1.0"'],
  ['"version": "34.34.0"', '"version": "1.0.0"'],
  ['34.34.0', '1.0.0'],
  ['34\\.34\\.0', '1\\.0\\.0']
];

let touched = 0;
fs.readdirSync(path.join(ROOT, 'tools')).forEach(f => {
  if (!/^(test_|_probe_)/.test(f) || !f.endsWith('.js')) return;
  const p = path.join(ROOT, 'tools', f);
  let s = fs.readFileSync(p, 'utf8');
  let ns = s;
  pairs.forEach(([a, b]) => { ns = ns.split(a).join(b); });
  // 页脚正则断言：凡只匹配 v34.x 的正则，追加 v1.0 分支
  ns = ns.replace(/\/([^/\n]*点击检查更新[^/\n]*)\//g, function (m, body) {
    if (/1\\\.0/.test(body)) return m;
    return '/' + body + '|v1\\.0 · 点击检查更新/';
  });
  // sw 缓存正则仅覆盖 v1.3.2x（<200）时补 1.3.250
  ns = ns.replace(/\/(mc-card-battle-v1\\\.3\\\.[^/\n]*)\//g, function (m, body) {
    if (/2\[0-9\]\[0-9\]|249|24\[0-9\]|2\[5-9\]|3\[0-9\]|\[3-9\]\[0-9\]/.test(body)) return m;
    return '/' + body + '|mc-card-battle-v1\\.3\\.249/';
  });
  // versionCode 正则只匹配 34xx 时补 100
  ns = ns.replace(/\(343\[0-9\]\|344\[0-9\]\|3\[5-9\]\[0-9\]\{2\}\)/g, '(343[0-9]|344[0-9]|3[5-9][0-9]{2}|100)');
  if (ns !== s) { fs.writeFileSync(p, ns); touched++; }
});
console.log('v1.0 bump done; historical tests 同步 ' + touched + ' 个文件');
