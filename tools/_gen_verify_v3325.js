// 由 v33.24 验证脚本生成 v33.25 版本（版本替换 + 追加蓄力/激光修复断言）
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;

function gen(srcName, dstName, reps, anchor, extra) {
  let s = fs.readFileSync(path.join(ROOT, srcName), 'utf8');
  reps.forEach(function (p) { s = s.split(p[0]).join(p[1]); });
  if (!s.includes(anchor)) throw new Error('anchor not found: ' + anchor + ' in ' + srcName);
  s = s.replace(anchor, extra + '\n' + anchor);
  fs.writeFileSync(path.join(ROOT, dstName), s, 'utf8');
  console.log('GEN', dstName);
}

const reps = [
  ['v1.3.136', 'v1.3.137'],
  ['local-server.js?v=114', 'local-server.js?v=115'],
  ['game.js?v=130', 'game.js?v=131'],
  ['33.24.0', '33.25.0'],
  ['v33.24', 'v33.25'],
  ['V3324', 'V3325']
];

const apkExtra = `# --- v33.25 审判蓄力一个大回合 + 激光显示修复 + 移除旧粒子小激光 ---
check('V3325 审判炮群蓄力一个大回合后齐射',
      'chargeTurn: jdChargeTurn' in ls and 'if (turnNow - chargeTurn >= 1) ready.push(entry)' in ls and
      'state.pendingSansBlasters = waiting' in ls)
check('V3325 龙骨炮激光坐标夹取 + 旧粒子激光移除',
      'function l2CellCenterClamped(pos)' in gj and 'l2CellCenterClamped(d.from)' in gj and
      'window.FX.beam(a.x, a.y, b.x, b.y' not in gj)
check('V3325 MISS 闪避技能/卡牌等一切攻击',
      'missDeferred: true' in ls and 'missPd.deferred.push(missEntry)' in ls and
      'pdMiss.deferred.forEach' in ls and 'noMissPrompt: true' in ls)`;

const pcExtra = `// --- v33.25 ---
check('V3325 审判炮群蓄力一个大回合后齐射',
      ls.includes('chargeTurn: jdChargeTurn') && ls.includes('if (turnNow - chargeTurn >= 1) ready.push(entry)') &&
      ls.includes('state.pendingSansBlasters = waiting'));
check('V3325 龙骨炮激光坐标夹取 + 旧粒子激光移除',
      gm.includes('function l2CellCenterClamped(pos)') && gm.includes('l2CellCenterClamped(d.from)') &&
      !gm.includes('window.FX.beam(a.x, a.y, b.x, b.y'));
check('V3325 MISS 闪避技能/卡牌等一切攻击',
      ls.includes('missDeferred: true') && ls.includes('missPd.deferred.push(missEntry)') &&
      ls.includes('pdMiss.deferred.forEach') && ls.includes('noMissPrompt: true'));`;

gen('verify_apk_v3324.py', 'verify_apk_v3325.py', reps, 'passed = sum(', apkExtra);
gen('verify_pc_asar_v3324.js', 'verify_pc_asar_v3325.js', reps, 'const passed = results.filter', pcExtra);
