// v33.21 版本号 bump：贴图炮头 + 粗激光 + 大招多重动态齐射 + 地图高亮贴图
// 本轮仅改前端（game.js / board.css）+ 新贴图，服务端未变（local-server 保持 ?v=112）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['game.js?v=127', 'game.js?v=128'],
  ['board.css?v=74', 'board.css?v=75'],
  ['1.3.132', '1.3.133']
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
apply('desktop-app/package.json', [['33.20.0', '33.21.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.20.0', '33.21.0']]);
  });

console.log('DONE');
