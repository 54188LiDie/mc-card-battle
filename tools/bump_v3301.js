// v33.01 版本号 bump：game.js / audio.js / board.css / sw / PC package.json + 同步测试断言
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['game.js?v=113', 'game.js?v=114'],
  ['audio.js?v=21', 'audio.js?v=22'],
  ['board.css?v=68', 'board.css?v=69'],
  ['1.3.111', '1.3.112'],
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
apply('desktop-app/package.json', [['33.00.0', '33.01.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) { apply(path.join('tools', n), replacements); });

console.log('DONE');
