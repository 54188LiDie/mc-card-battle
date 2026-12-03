// v33.48 资源轻量化版本 bump：仅 SW 缓存版本 + 版本号（JS/CSS 代码未改，?v= 保持不变）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

// 1. sw.js CACHE_NAME
const swPath = path.join(ROOT, 'mobile-app/www/sw.js');
let sw = fs.readFileSync(swPath, 'utf8');
sw = sw.replace('mc-card-battle-v1.3.159', 'mc-card-battle-v1.3.165');
fs.writeFileSync(swPath, sw);
console.log('sw.js -> 1.3.165');

// 2. desktop-app/package.json
const pkgPath = path.join(ROOT, 'desktop-app/package.json');
let pkg = fs.readFileSync(pkgPath, 'utf8');
pkg = pkg.replace('"version": "33.47.0"', '"version": "33.53.0"');
fs.writeFileSync(pkgPath, pkg);
console.log('desktop-app/package.json -> 33.53.0');

// 3. 所有测试套件里版本字面量同步（sw 两种写法 + PC 版本号）
const pairs = [
  ['1.3.159', '1.3.165'],
  ['1\\.3\\.159', '1\\.3\\.160'],
  ['33.47.0', '33.53.0'],
  ['33\\.47\\.0', '33\\.48\\.0']
];
let touched = 0;
fs.readdirSync(__dirname).filter(f => /^(test_|verify_).*\.(js|py)$/.test(f)).forEach(f => {
  const fp = path.join(__dirname, f);
  let c = fs.readFileSync(fp, 'utf8');
  const orig = c;
  pairs.forEach(([a, b]) => { c = c.split(a).join(b); });
  if (c !== orig) { fs.writeFileSync(fp, c); touched++; }
});
console.log('updated test/verify files:', touched);

// 4. build_cloud_bundle.py 里的 cloud package version
const bcPath = path.join(ROOT, 'tools/build_cloud_bundle.py');
let bc = fs.readFileSync(bcPath, 'utf8');
bc = bc.replace('"version": "33.47.0"', '"version": "33.53.0"');
fs.writeFileSync(bcPath, bc);
console.log('build_cloud_bundle.py -> 33.53.0');
