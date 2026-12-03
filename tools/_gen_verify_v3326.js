// 由 v33.25 验证脚本生成 v33.26（版本替换 + 追加 Chara 全套断言）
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
  ['v1.3.137', 'v1.3.138'],
  ['local-server.js?v=115', 'local-server.js?v=116'],
  ['game.js?v=131', 'game.js?v=132'],
  ['board.css?v=76', 'board.css?v=77'],
  ['33.25.0', '33.26.0'],
  ['v33.25', 'v33.26'],
  ['V3325', 'V3326']
];

const apkExtra = `# --- v33.26 Chara 联动角色 + 视频同款技能UI/特效 ---
check('V3326 Chara角色三处注册 + 贴图',
      "'chara': { id: 'chara'" in ls and "'villager_king', 'sans', 'chara']" in ls and
      'assets/public/images/chara.jpg' in NAMES)
check('V3326 真刀/旋刀双段 + 连砍 + 红白刀被动',
      "case 'chara_true_blade'" in ls and "case 'chara_spin_blade'" in ls and
      "case 'chara_slash_combo'" in ls and 'function charaSplitQi' in ls and
      'charaSpinStage === 2) ? 1 : 2' in ls)
check('V3326 屠杀蓄力/禁锢12段/刷新CD + 随机角度全路径斩击',
      'function processPendingCharaGenocide' in ls and 'for (var i = 0; i < 12; i++)' in ls and
      "player.skillCooldowns['chara_true_blade'] = 0" in ls and 'Math.random() * Math.PI * 2' in ls)
check('V3326 视频同款圆形技能UI + 屠杀红幕特效',
      "classList.toggle('chara-ui'" in gj and 'css/battle-v3.css?v=29' in idx and
      '.chara-ult-overlay' in bcss and '.chara-random-slash' in bcss)`;

const pcExtra = `// --- v33.26 ---
check('V3326 Chara角色三处注册 + 贴图',
      ls.includes("'chara': { id: 'chara'") && ls.includes("'villager_king', 'sans', 'chara']") &&
      exists('www/images/chara.jpg'));
check('V3326 真刀/旋刀双段 + 连砍 + 红白刀被动',
      ls.includes("case 'chara_true_blade'") && ls.includes("case 'chara_spin_blade'") &&
      ls.includes("case 'chara_slash_combo'") && ls.includes('function charaSplitQi') &&
      ls.includes('charaSpinStage === 2) ? 1 : 2'));
check('V3326 屠杀蓄力/禁锢12段/刷新CD + 随机角度全路径斩击',
      ls.includes('function processPendingCharaGenocide') && ls.includes('for (var i = 0; i < 12; i++)') &&
      ls.includes("player.skillCooldowns['chara_true_blade'] = 0") && ls.includes('Math.random() * Math.PI * 2'));
check('V3326 视频同款圆形技能UI + 屠杀红幕特效',
      gm.includes("classList.toggle('chara-ui'") && idx.includes('css/battle-v3.css?v=29') &&
      bcss.includes('.chara-ult-overlay') && bcss.includes('.chara-random-slash'));`;

gen('verify_apk_v3325.py', 'verify_apk_v3326.py', reps, 'passed = sum(', apkExtra);
gen('verify_pc_asar_v3325.js', 'verify_pc_asar_v3326.js', reps, 'const passed = results.filter', pcExtra);
