// v33.47 版本 bump：竖屏也能玩 + APK 云端联机
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function editExact(rel, pairs) {
  const p = path.join(ROOT, rel);
  let s = fs.readFileSync(p, 'utf8');
  pairs.forEach(([a, b]) => {
    if (!s.includes(a)) throw new Error(rel + ' missing: ' + a);
    s = s.split(a).join(b);
  });
  fs.writeFileSync(p, s);
}

// 源码：精确替换（带 ?v= 的完整串，避免误伤代码里的数字）
editExact('mobile-app/www/index.html', [
  ['js/game.js?v=156', 'js/game.js?v=156'],
  ['css/battle-v3.css?v=34', 'css/battle-v3.css?v=34']
]);
editExact('mobile-app/www/sw.js', [['mc-card-battle-v1.3.159', 'mc-card-battle-v1.3.159']]);
editExact('desktop-app/package.json', [['"version": "33.47.0"', '"version": "33.47.0"']]);

// 测试/工具目录：全局同步新版本串 → 更新后的版本串
const replacements = [
  ['game.js?v=156', 'game.js?v=156'],
  ['battle-v3.css?v=34', 'battle-v3.css?v=34'],
  ['1.3.159', '1.3.159'],
  ['33.47.0', '33.47.0']
];
let changed = 0;
function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    let st;
    try { st = fs.statSync(p); } catch (e) { continue; }
    if (st.isDirectory()) walk(p);
    else if (/\.(js|py|json)$/.test(f)) {
      let s = fs.readFileSync(p, 'utf8');
      let n = s;
      replacements.forEach(([a, b]) => { n = n.split(a).join(b); });
      if (n !== s) { fs.writeFileSync(p, n); changed++; }
    }
  }
}
walk(path.join(ROOT, 'tools'));
console.log('bumped to v33.47, synced files:', changed);
