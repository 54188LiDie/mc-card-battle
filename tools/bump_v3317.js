// v33.17 版本号 bump：传说之下联动角色 Sans + 直线技能几何重叠判定
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=109', 'local-server.js?v=110'],
  ['game.js?v=124', 'game.js?v=125'],
  ['board.css?v=71', 'board.css?v=72'],
  ['battle-v3.css?v=26', 'battle-v3.css?v=27'],
  ['1.3.128', '1.3.129']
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
apply('desktop-app/package.json', [['33.16.0', '33.17.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.16.0', '33.17.0']]);
  });

console.log('DONE');
