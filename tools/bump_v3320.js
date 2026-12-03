// v33.20 版本号 bump：MISS 0.5/1s + 大招环绕龙骨炮下回合齐射 + 视频同款特效 + 骨刺上方印记/移动特效
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=111', 'local-server.js?v=112'],
  ['game.js?v=126', 'game.js?v=127'],
  ['board.css?v=73', 'board.css?v=74'],
  ['1.3.131', '1.3.132']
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
apply('desktop-app/package.json', [['33.19.0', '33.20.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.19.0', '33.20.0']]);
  });

console.log('DONE');
