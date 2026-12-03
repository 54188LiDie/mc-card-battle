// v32.70 补丁：替换正则字面量形式的 sw 版本断言 1\.3\.79 -> 1\.3\.80
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const files = fs.readdirSync(DIR).filter(f => /^test_.*\.js$/.test(f));
let total = 0;
const log = [];
files.forEach(f => {
  const p = path.join(DIR, f);
  let s = fs.readFileSync(p, 'utf8');
  const before = s;
  // 源码里写作 /1\.3\.79/，字面串即 1\.3\.79
  s = s.split('1\\.3\\.79').join('1\\.3\\.80');
  if (s !== before) {
    fs.writeFileSync(p, s);
    const n = before.split('1\\.3\\.79').length - 1;
    total += n;
    log.push(f + ' -> ' + n);
  }
});
console.log('files=' + log.length + ' hits=' + total);
log.forEach(l => console.log('  ' + l));
