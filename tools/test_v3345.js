/**
 * v33.45 综合专项：S7 更名 / 手机震动 / 剧情称谓 / 版本串
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const idx = read('mobile-app/www/index.html');
const gm = read('mobile-app/www/js/game.js');
const srv = read('mobile-app/www/js/local-server.js');
const pve = read('mobile-app/www/js/pve.js');
const cg = read('mobile-app/www/js/story-cg.js');
const mf = read('mobile-app/www/manifest.json');
const cap = read('mobile-app/capacitor.config.json');
const str = read('mobile-app/android/app/src/main/res/values/strings.xml');
const dm = read('desktop-app/main.js');
const dp = read('desktop-app/package.json');
const sw = read('mobile-app/www/sw.js');

report('S1 品牌更名：网页/PWA/CG页脚/Android/桌面端',
  idx.includes('<title>破晓之战S7执行者</title>') &&
  mf.includes('"name": "破晓之战S7执行者"') &&
  cg.includes('破晓之战 S7 · 执行者') &&
  cap.includes('"appName": "破晓之战S7执行者"') &&
  str.includes('<string name="app_name">破晓之战S7执行者</string>') &&
  dm.includes("title: '破晓之战S7执行者'") &&
  dp.includes('"productName": "破晓之战S7执行者"'));

report('S2 内部标识兼容保留（联机发现协议不变）',
  read('desktop-app/host-server.js').includes("game: 'poxiaozhans5'"));

report('S3 手机震动：通用入口 + 史蒂夫大招 + Chara 长按二段',
  gm.includes('function vibrateDevice(pattern)') &&
  gm.includes("navigator.vibrate(pattern)") &&
  gm.includes("msg.data.event === 'steve_ult_cast'") &&
  gm.includes('vibrateDevice([45, 35, 110])') &&
  /vibrateDevice\(18\);[\s\S]{0,80}useSkill\(abId, 2\)/.test(gm) &&
  srv.includes("event: 'steve_ult_cast'"));

report('S4 剧情称谓：蝶四=李蝶四号分身 / blood=刺客blood',
  pve.includes('蝶四（李蝶四号分身）') &&
  pve.includes('blood（刺客blood）') &&
  pve.includes('单刀小队，李蝶四号分身（蝶四）、刺客blood、A营'));

report('S5 v33.45 版本串',
  idx.includes('js/local-server.js?v=194') &&
  idx.includes('js/game.js?v=222') &&
  idx.includes('js/pve.js?v=60') &&
  idx.includes('css/board.css?v=117') &&
  sw.includes('mc-card-battle-v1.3.247') &&
  dp.includes('"version": "34.33.0"'));

console.log('===== v33.45 综合专项: ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
