// 统一把测试断言里的 sw 版本 1.3.66 → 1.3.67（正则字面量与字符串两种形态）
const fs = require('fs');
const BS = String.fromCharCode(92);
const files = fs.readdirSync('tools').filter(f => f.startsWith('test_') && f.endsWith('.js'));
let n = 0;
for (const f of files) {
  const p = 'tools/' + f;
  let t = fs.readFileSync(p, 'utf8');
  const b = t;
  const o = '1' + BS + '.3' + BS + '.66';           // 1\.3\.66 正则字面量形态
  t = t.split(o).join('1' + BS + '.3' + BS + '.67');
  t = t.split('1.3.66').join('1.3.67');             // 字符串形态
  if (t !== b) { fs.writeFileSync(p, t); n++; console.log('patched', f); }
}
console.log('total', n);
