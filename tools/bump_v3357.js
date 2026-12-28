// v33.57 版本 bump：全角色技能特效精致化（符文阵/光柱/专属符号/命中十字 + 补齐4角色主题）
// 本版改 game.js(v159→160) 与 battle-v3.css(v33→34)，其余资源版本不动。
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');

function replaceInFile(rel, pairs) {
  const p = path.join(ROOT, rel);
  let s = fs.readFileSync(p, 'utf8');
  pairs.forEach(([a, b]) => {
    if (!s.includes(a)) throw new Error(rel + ' missing: ' + a);
    s = s.split(a).join(b);
  });
  fs.writeFileSync(p, s);
}

// 1. 各镜像 index.html：资源版本 + 页脚版本
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, [
    ['game.js?v=159', 'game.js?v=160'],
    ['battle-v3.css?v=33', 'battle-v3.css?v=34'],
    ['v33.56 · 点击检查更新', 'v33.57 · 点击检查更新']
  ]);
});

// 2. sw.js 缓存版本 + 镜像同步
replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.168', 'mc-card-battle-v1.3.169']]);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  fs.copyFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), path.join(ROOT, d, 'sw.js'));
});

// 3. 主版本号
replaceInFile('desktop-app/package.json', [['"version": "33.56.0"', '"version": "33.57.0"']]);
replaceInFile('cloud/package.json', [['"version": "33.56.0"', '"version": "33.57.0"']]);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.56.0"', '"version": "33.57.0"']]);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3356', 'versionCode 3357'],
  ['versionName "33.56"', 'versionName "33.57"']
]);

// 4. tools 测试断言全形式同步（历史坑：必须覆盖 === / includes / 注释 / 断言名）
const pairs = [
  ['game.js?v=159', 'game.js?v=160'],
  ['battle-v3.css?v=33', 'battle-v3.css?v=34'],
  ['mc-card-battle-v1.3.168', 'mc-card-battle-v1.3.169'],
  ['1.3.168', '1.3.169'],
  ['1\\.3\\.168', '1\\.3\\.169'],
  ['33.56.0', '33.57.0'],
  ['v33.56 · 点击检查更新', 'v33.57 · 点击检查更新'],
  ['versionCode 3356', 'versionCode 3357'],
  ['versionName "33.56"', 'versionName "33.57"'],
  ['VER v33.56 bump', 'VER v33.57 bump']
];
const files = cp.execSync('git ls-files "tools/*.js"').toString().trim().split('\n').filter(Boolean);
['tools/test_v3357_vfx.js', 'tools/test_vfx_refine_e2e.js'].forEach(f => { if (!files.includes(f)) files.push(f); });
let touched = 0;
files.forEach(f => {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) return;
  let s = fs.readFileSync(p, 'utf8'), out = s;
  pairs.forEach(([a, b]) => { out = out.split(a).join(b); });
  if (out !== s) { fs.writeFileSync(p, out); touched++; }
});
console.log('bumped v33.57; tool files updated:', touched);
