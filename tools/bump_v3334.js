// v33.34 版本号 bump：电脑端按键修复 + Chara特效节奏 + Sans AI技能/闪避 + MISS窗口0.3s
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=123', 'local-server.js?v=124'],
  ['game.js?v=137', 'game.js?v=138'],
  ['board.css?v=83', 'board.css?v=84'],
  ['1.3.145', '1.3.146']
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
apply('desktop-app/package.json', [['33.33.0', '33.34.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.33.0', '33.34.0']]);
  });

console.log('DONE');
