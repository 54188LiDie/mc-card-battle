// v33.04 版本号 bump：pve.css / local-server.js / pve.js / sw / PC package.json + 同步测试断言
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

// index.html / sw.js / package.json 也在主流程手动更新，这里幂等重复替换
const replacements = [
  ['pve.css?v=22', 'pve.css?v=23'],
  ['local-server.js?v=99', 'local-server.js?v=100'],
  ['pve.js?v=24', 'pve.js?v=25'],
  ['1.3.114', '1.3.115'],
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
apply('desktop-app/package.json', [['33.03.0', '33.04.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) { apply(path.join('tools', n), replacements); });

console.log('DONE');
