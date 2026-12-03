// v33.26 版本号 bump：新增 Chara（传说之下联动·刺客）全套技能/被动/特效/视频同款圆形技能UI
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=115', 'local-server.js?v=116'],
  ['game.js?v=131', 'game.js?v=132'],
  ['board.css?v=76', 'board.css?v=77'],
  ['battle-v3.css?v=28', 'battle-v3.css?v=29'],
  ['1.3.137', '1.3.138']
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
apply('desktop-app/package.json', [['33.25.0', '33.26.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.25.0', '33.26.0']]);
  });

console.log('DONE');
