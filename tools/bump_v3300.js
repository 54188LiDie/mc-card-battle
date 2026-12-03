// v33.00 版本号 bump：只处理本轮实际改动的文件版本号 + 同步所有测试断言
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=98', 'local-server.js?v=99'],
  ['game.js?v=112', 'game.js?v=113'],
  ['board.css?v=67', 'board.css?v=68'],
  ['battle-v3.css?v=20', 'battle-v3.css?v=21'],
  ['fx-engine.js?v=1', 'fx-engine.js?v=2'],
  ['1.3.110', '1.3.111'],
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
apply('desktop-app/package.json', [['32.99.0', '33.00.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) { apply(path.join('tools', n), replacements); });

console.log('DONE');
