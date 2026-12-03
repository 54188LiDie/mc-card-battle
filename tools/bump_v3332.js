// v33.32 版本号 bump：死亡结算补齐 + Chara 真刀月牙剑气 + 大招斩击锁中心 + 头顶剑型标记
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=121', 'local-server.js?v=122'],
  ['game.js?v=135', 'game.js?v=136'],
  ['board.css?v=81', 'board.css?v=82'],
  ['1.3.143', '1.3.144']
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
apply('desktop-app/package.json', [['33.31.0', '33.32.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.31.0', '33.32.0']]);
  });

console.log('DONE');
