// v32.96 专项测试：装备的武器/护甲再次点击可卸下
// 用法: node tools/test_v3296_unequip.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');

report('S1 equipW 再次点击已装备武器 → 传 null 卸下',
  pveSrc.includes('if (s.roster[cid] && s.roster[cid].weapon === instId)') &&
  pveSrc.includes('equipWeapon(cid, null);'), {});
report('S2 equipG 再次点击已装备护甲 → 传 null 卸下',
  pveSrc.includes('if (s.roster[cid] && s.roster[cid].gear === gid)') &&
  pveSrc.includes('equipGear(cid, null);'), {});
report('S3 比较在 equip 之前（防止被改写后失效）',
  pveSrc.indexOf('s.roster[cid].weapon === instId') < pveSrc.indexOf('equipWeapon(cid, null)') &&
  pveSrc.indexOf('s.roster[cid].gear === gid') < pveSrc.indexOf('equipGear(cid, null)'), {});
report('S4 equipWeapon 原生支持 null（instId || null）',
  pveSrc.includes('s.roster[charId].weapon = instId || null;'), {});
report('S5 UI 文案改为「点击卸下」',
  (pveSrc.match(/class="pve-on-tag">点击卸下</g) || []).length >= 2, {});
report('S6 卸下后有 toast 提示',
  (pveSrc.match(/toast\('已卸下(武器|护甲)'/g) || []).length >= 2, {});

console.log('----');
console.log(`v32.96 UNEQUIP TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
