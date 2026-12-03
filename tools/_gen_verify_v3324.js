// 由 v33.23 验证脚本生成 v33.24 版本（版本替换 + 追加 MISS 闪避修复断言）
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
  ['v1.3.135', 'v1.3.136'],
  ['local-server.js?v=113', 'local-server.js?v=114'],
  ['33.23.0', '33.24.0'],
  ['v33.23', 'v33.24'],
  ['V3323', 'V3324']
];

const apkExtra = `# --- v33.24 MISS 闪避修复：服务端回合门禁放行受击响应 ---
check('V3324 MISS 受击响应技非回合放行',
      'var isSansMissResponse = data.action ===' in ls and
      'state.pendingSansMiss.targetId === gamePlayer.id' in ls and
      'if (!isSansMissResponse && state.players[state.currentPlayerIndex].id !== gamePlayer.id)' in ls)
check('V3324 MISS 测试钩子导出',
      'handleGameAction: handleGameAction' in ls and 'handleSansMissResponse: handleSansMissResponse' in ls)`;

const pcExtra = `// --- v33.24 MISS 闪避修复 ---
check('V3324 MISS 受击响应技非回合放行',
      ls.includes('var isSansMissResponse = data.action ===') &&
      ls.includes('state.pendingSansMiss.targetId === gamePlayer.id') &&
      ls.includes('if (!isSansMissResponse && state.players[state.currentPlayerIndex].id !== gamePlayer.id)'));
check('V3324 MISS 测试钩子导出',
      ls.includes('handleGameAction: handleGameAction') && ls.includes('handleSansMissResponse: handleSansMissResponse'));`;

gen('verify_apk_v3323.py', 'verify_apk_v3324.py', reps, 'passed = sum(', apkExtra);
gen('verify_pc_asar_v3323.js', 'verify_pc_asar_v3324.js', reps, 'const passed = results.filter', pcExtra);
