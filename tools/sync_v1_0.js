// v1.0 五端同步（含双 APK / 账号登录模式 / 更新强制行为 / 版本 bump 改动）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'mobile-app', 'www');

const FILES = [
  'index.html', 'sw.js',
  'js/game.js', 'js/points.js', 'js/daily.js', 'js/newyear.js', 'js/account.js', 'js/pve.js',
  'js/local-server.js', 'js/audio.js', 'css/board.css', 'css/pve.css', 'css/ui-comfort.css',
  'css/battle-v3.css', 'css/mobile-v2.css',
  'images/necro_knight.webp', 'images/him_anim.webp',
  'images/herobrine_blood.webp', 'images/pillager_king.webp',
  'images/vivian.jpg', 'images/vv_tree.jpg'
];
const MIRRORS = [
  'mobile-app/android/app/src/main/assets/public',
  'desktop-app/www',
  'cloud/www',
  'public'
];

let copied = 0;
FILES.forEach(rel => {
  const src = path.join(SRC, rel);
  if (!fs.existsSync(src)) { console.error('MISSING SRC: ' + rel); process.exitCode = 1; return; }
  MIRRORS.forEach(m => {
    const dst = path.join(ROOT, m, rel);
    if (!fs.existsSync(path.dirname(dst))) fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    copied++;
  });
});

let bad = 0;
FILES.forEach(rel => {
  const src = fs.readFileSync(path.join(SRC, rel));
  MIRRORS.forEach(m => {
    const dstPath = path.join(ROOT, m, rel);
    if (!fs.existsSync(dstPath) || !fs.readFileSync(dstPath).equals(src)) {
      console.error('DIFF/MISSING: ' + m + '/' + rel);
      bad++;
    }
  });
});
console.log('v1.0 五端同步：' + copied + ' 个文件复制，校验 ' + (bad === 0 ? '全部一致' : (bad + ' 个不一致')));
process.exit(bad === 0 ? 0 : 1);
