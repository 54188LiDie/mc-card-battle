// 统一把测试断言里的 sw 版本 1.3.63/1.3.64 → 1.3.65（正则字面量与字符串两种形态）
const fs = require('fs');
const BS = String.fromCharCode(92);
const files = fs.readdirSync('tools').filter(f => f.startsWith('test_') && f.endsWith('.js'));
let n = 0;
for (const f of files) {
  const p = 'tools/' + f;
  let t = fs.readFileSync(p, 'utf8');
  const b = t;
  ['63', '64'].forEach(old => {
    const o = '1' + BS + '.3' + BS + '.' + old;   // 1\.3\.63 正则字面量形态
    t = t.split(o).join('1' + BS + '.3' + BS + '.65');
    t = t.split('1.3.' + old).join('1.3.65');      // 字符串形态
  });
  if (t !== b) { fs.writeFileSync(p, t); n++; console.log('patched', f); }
}
console.log('total', n);
