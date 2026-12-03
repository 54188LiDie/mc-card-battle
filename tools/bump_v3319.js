// v33.19 版本号 bump：Sans 龙骨炮选点高亮/直接释放 + MISS 蓝光 + 骨刺方形边框
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['game.js?v=125', 'game.js?v=126'],
  ['board.css?v=72', 'board.css?v=73'],
  ['battle-v3.css?v=27', 'battle-v3.css?v=28'],
  ['1.3.130', '1.3.131']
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
apply('desktop-app/package.json', [['33.18.0', '33.19.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.18.0', '33.19.0']]);
  });

console.log('DONE');
