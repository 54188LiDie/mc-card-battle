// v33.02 版本号 bump：game.js / fx-engine.js / battle-v3.css / sw / PC package.json + 同步测试断言
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['game.js?v=114', 'game.js?v=115'],
  ['fx-engine.js?v=2', 'fx-engine.js?v=3'],
  ['battle-v3.css?v=21', 'battle-v3.css?v=22'],
  ['1.3.112', '1.3.113'],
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
apply('desktop-app/package.json', [['33.01.0', '33.02.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) { apply(path.join('tools', n), replacements); });

console.log('DONE');
