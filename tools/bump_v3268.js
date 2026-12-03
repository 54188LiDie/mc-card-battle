// v32.68 版本断言批量更新：套件内固定版本 → 最新版本（全名限定，避免误伤）
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const files = fs.readdirSync(dir).filter(f => /^test_.*\.js$/.test(f) || /^verify_pc_asar.*\.js$/.test(f));
const pairs = [
  ['js/local-server.js?v=74', 'js/local-server.js?v=75'],
  ['js/local-server.js?v=73', 'js/local-server.js?v=75'],
  ['js/local-server.js?v=71', 'js/local-server.js?v=75'],
  ['js/local-server.js?v=70', 'js/local-server.js?v=75'],
  ['js/local-server.js?v=68', 'js/local-server.js?v=75'],
  ['js/local-server.js?v=66', 'js/local-server.js?v=75'],
  ['js/local-server.js?v=64', 'js/local-server.js?v=75'],
  ['js/game.js?v=85', 'js/game.js?v=86'],
  ['js/game.js?v=84', 'js/game.js?v=86'],
  ['js/game.js?v=72', 'js/game.js?v=86'],
  ['js/game.js?v=70', 'js/game.js?v=86'],
  ['js/pve.js?v=10', 'js/pve.js?v=11'],
  ['css/pve.css?v=10', 'css/pve.css?v=11'],
  ['css/style.css?v=4', 'css/style.css?v=6'],
  ['css/battle-v3.css?v=11', 'css/battle-v3.css?v=12'],
  ['1\\.3\\.77', '1\\.3\\.78'],
  ['1.3.77', '1.3.78'],
];
let totalChanges = 0;
files.forEach(f => {
  const p = path.join(dir, f);
  let s = fs.readFileSync(p, 'utf8');
  let n = 0;
  pairs.forEach(([a, b]) => {
    while (s.includes(a)) { s = s.split(a).join(b); n++; }
  });
  if (n > 0) { fs.writeFileSync(p, s); console.log('updated', f, n); totalChanges += n; }
});
console.log('TOTAL changes:', totalChanges);
