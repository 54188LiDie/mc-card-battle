// 由 v33.22 验证脚本生成 v33.23 版本（版本替换 + 追加 v33.23 专项断言）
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
  ['v1.3.134', 'v1.3.135'],
  ['game.js?v=129', 'game.js?v=130'],
  ['local-server.js?v=112', 'local-server.js?v=113'],
  ['board.css?v=75', 'board.css?v=76'],
  ['33.22.0', '33.23.0'],
  ['v33.22', 'v33.23'],
  ['V3322', 'V3323'],
  ['height: 30px', 'height: 34px']
];

const apkExtra = `# --- v33.23 骨刺动画/距离4/CD2 + 审判旋转圆状 + 激光先大后小 + 分段字幕 + 审判淡蓝包裹 ---
check('V3323 骨刺距离4/CD2 + 地图锚点可见',
      'cd: 2, description: \\'向前方4格召唤骨刺' in ls and 'for (var bk = 1; bk <= 4; bk++)' in ls and
      'movesLeft: 4,' in ls and 'piece summon bone-spike-unit' in gj and '.bone-spike-aura' in bcss)
check('V3323 龙骨炮不打标记（仅骨刺附加）',
      'if (opts.mark === true) addBoneMark(state, p, 1)' in ls and 'opts.mark !== false' not in ls)
check('V3323 审判旋转圆状特效（棋子屏幕坐标）',
      'sans-judge-orbit' in gj and 'sans-orbit-disc' in gj and 'l2PieceCenter(d.targetId)' in gj and
      '@keyframes sansOrbitSpin' in bcss and 'targetId: jdTarget.id' in ls)
check('V3323 激光先大后小 + 0.2s 分段字幕',
      '@keyframes gbBeamFire' in bcss and 'height: 34px' in bcss and 'height: 2px' in bcss and
      '170 + k * 200' in gj and 'segments: segments' in ls and 'noFloat: true' in ls)
check('V3323 审判形态淡蓝包裹',
      'judgementAuraCls' in gj and 'piece.judgement-aura::before' in bcss and
      'sans-judge-wrap' in gj and 'judgeWrapBurst' in bcss)`;

const pcExtra = `// --- v33.23 ---
check('V3323 骨刺距离4/CD2 + 地图锚点',
      ls.includes("cd: 2, description: '向前方4格召唤骨刺") && ls.includes('for (var bk = 1; bk <= 4; bk++)') &&
      gm.includes('piece summon bone-spike-unit') && bcss.includes('.bone-spike-aura'));
check('V3323 龙骨炮不打标记', ls.includes('if (opts.mark === true) addBoneMark') && !ls.includes('opts.mark !== false'));
check('V3323 审判旋转圆状 + 棋子屏幕坐标',
      gm.includes('sans-judge-orbit') && gm.includes('l2PieceCenter(d.targetId)') &&
      bcss.includes('@keyframes sansOrbitSpin') && ls.includes('targetId: jdTarget.id'));
check('V3323 激光先大后小 + 分段字幕',
      bcss.includes('@keyframes gbBeamFire') && bcss.includes('height: 34px') &&
      gm.includes('170 + k * 200') && ls.includes('segments: segments'));
check('V3323 审判淡蓝包裹', gm.includes('judgementAuraCls') && bcss.includes('piece.judgement-aura::before') && gm.includes('sans-judge-wrap'));`;

gen('verify_apk_v3322.py', 'verify_apk_v3323.py', reps, 'passed = sum(', apkExtra);
gen('verify_pc_asar_v3322.js', 'verify_pc_asar_v3323.js', reps, 'const passed = results.filter', pcExtra);
