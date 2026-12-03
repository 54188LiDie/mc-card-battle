// v33.03 版本号 bump：board.css / battle-v3.css / game.js / sw / PC package.json + 同步测试断言
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

// 注意：index.html / sw.js / package.json 已在主流程手动更新，这里重复替换幂等（旧值已不存在）
const replacements = [
  ['game.js?v=115', 'game.js?v=116'],
  ['board.css?v=69', 'board.css?v=70'],
  ['battle-v3.css?v=22', 'battle-v3.css?v=23'],
  ['1.3.113', '1.3.114'],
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
apply('desktop-app/package.json', [['33.02.0', '33.03.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) { apply(path.join('tools', n), replacements); });

console.log('DONE');
