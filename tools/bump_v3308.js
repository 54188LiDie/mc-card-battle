// v33.08 版本号 bump：本轮改动 game/local-server/pve/pve.css/board.css/style.css/audio/daily + sw + PC
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['game.js?v=119', 'game.js?v=120'],
  ['local-server.js?v=102', 'local-server.js?v=103'],
  ['pve.js?v=27', 'pve.js?v=28'],
  ['pve.css?v=24', 'pve.css?v=25'],
  ['board.css?v=70', 'board.css?v=71'],
  ['style.css?v=8', 'style.css?v=9'],
  ['audio.js?v=22', 'audio.js?v=23'],
  ['daily.js?v=1', 'daily.js?v=4'],
  ['1.3.118', '1.3.119'],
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
apply('desktop-app/package.json', [['33.07.0', '33.08.0']]);

// 同步所有测试脚本中的版本断言字面量
const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) { apply(path.join('tools', n), replacements); });

console.log('DONE');
