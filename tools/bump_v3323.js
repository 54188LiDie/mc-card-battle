// v33.23 版本号 bump：Sans 骨刺地图动画/距离4/CD2、审判旋转圆状、激光先大后小、分段伤害字幕、审判淡蓝包裹
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=112', 'local-server.js?v=113'],
  ['game.js?v=129', 'game.js?v=130'],
  ['board.css?v=75', 'board.css?v=76'],
  ['1.3.134', '1.3.135']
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
apply('desktop-app/package.json', [['33.22.0', '33.23.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.22.0', '33.23.0']]);
  });

console.log('DONE');
