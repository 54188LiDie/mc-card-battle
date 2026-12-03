// v33.30 版本号 bump：Chara 标记头顶特效 + 大招演出修复（特效偏移）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=119', 'local-server.js?v=120'],
  ['game.js?v=133', 'game.js?v=134'],
  ['board.css?v=79', 'board.css?v=80'],
  ['battle-v3.css?v=29', 'battle-v3.css?v=33'],
  ['1.3.141', '1.3.142']
];

function apply(file, pairs) {
  const p = path.join(ROOT, file);
  if (!fs.existsSync(p)) return;
  let src = fs.readFileSync(p, 'utf8');
  const before = src;
  pairs.forEach(function (pair) { src = src.split(pair[0]).join(pair[1]); });
  if (src !== before) {
    fs.writeFileSync(p, src, 'utf8');
    console.log('BUMP', file);
  }
}

apply('mobile-app/www/index.html', replacements);
apply('mobile-app/www/sw.js', replacements);
apply('desktop-app/package.json', [['33.29.0', '33.30.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.29.0', '33.30.0']]);
  });

console.log('DONE');
