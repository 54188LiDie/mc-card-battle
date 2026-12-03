// v33.31 版本号 bump：性能审计优化（内存泄漏/对象池/广播序列化/handleEndTurn 守卫）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=120', 'local-server.js?v=121'],
  ['game.js?v=134', 'game.js?v=135'],
  ['fx-engine.js?v=4', 'fx-engine.js?v=5'],
  ['story-cg.js?v=1', 'story-cg.js?v=2'],
  ['board.css?v=80', 'board.css?v=81'],
  ['1.3.142', '1.3.143']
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
apply('desktop-app/package.json', [['33.30.0', '33.31.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.30.0', '33.31.0']]);
  });

console.log('DONE');
