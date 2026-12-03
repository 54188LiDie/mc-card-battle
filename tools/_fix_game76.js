// 测试断言条件里的 game.js?v=75 → 76（S1 断言有两处：文案 + 条件，上次只替换了文案形态）
const fs = require('fs');
const files = fs.readdirSync('tools').filter(f => (f.startsWith('test_') && f.endsWith('.js')) || f.startsWith('verify_'));
let n = 0;
for (const f of files) {
  const p = 'tools/' + f;
  let t = fs.readFileSync(p, 'utf8');
  const b = t;
  t = t.split('game.js?v=75').join('game.js?v=76');
  if (t !== b) { fs.writeFileSync(p, t); n++; console.log('patched', f); }
}
console.log('total', n);
