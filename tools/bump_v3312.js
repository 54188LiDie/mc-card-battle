// v33.12 版本号 bump：燃烧击杀归属 + 攻击力加成（仅 local-server 改动）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=105', 'local-server.js?v=106'],
  ['1.3.123', '1.3.124']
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

// 主源码入口
apply('mobile-app/www/index.html', replacements);
apply('mobile-app/www/sw.js', replacements);
// PC 版本
apply('desktop-app/package.json', [['33.11.0', '33.12.0']]);

// 所有测试的 S1 版本断言
const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) { apply(path.join('tools', n), replacements); });

console.log('DONE');
