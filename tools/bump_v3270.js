// v32.70 版本断言批量更新：game.js?v=86 -> 87，sw 1.3.79 -> 1.3.80
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname);
const files = fs.readdirSync(DIR).filter(f => /^test_.*\.js$/.test(f));
let total = 0;
const log = [];
files.forEach(f => {
  const p = path.join(DIR, f);
  let s = fs.readFileSync(p, 'utf8');
  const before = s;
  // 覆盖两种写法：'game.js?v=86' 与 "game.js?v=86"
  s = s.replace(/game\.js\?v=86/g, 'game.js?v=87');
  s = s.replace(/1\.3\.79/g, '1.3.80');
  if (s !== before) {
    fs.writeFileSync(p, s);
    const n = (before.match(/game\.js\?v=86/g) || []).length + (before.match(/1\.3\.79/g) || []).length;
    total += n;
    log.push(f + ' -> ' + n + ' 处');
  }
});
console.log('更新文件数：' + log.length + '，替换处数：' + total);
log.forEach(l => console.log('  ' + l));
