// v32.86 PC asar 验证：剑气特效方向修复（--l2ang 变量旋转不被动画覆盖）
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3286-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond, detail = '') {
  results.push(cond);
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');

const gm = read('www/js/game.js');
const ls = read('www/js/local-server.js');
const sw = read('www/sw.js');
const idx = read('www/index.html');
const bd = read('www/css/board.css');
const pkg = JSON.parse(read('package.json'));

// --- 版本 ---
check('版本 package.json 32.86.0', pkg.version === '32.86.0', pkg.version);
check('版本 SW缓存 v1.3.95', sw.includes('mc-card-battle-v1.3.95'));
check('版本 local-server.js?v=87', idx.includes('js/local-server.js?v=87'));
check('版本 game.js?v=99', idx.includes('js/game.js?v=99'));
check('版本 board.css?v=62', idx.includes('css/board.css?v=62'));

// --- v32.86 剑气特效方向修复 ---
check('A1 旋转角度走 --l2ang 变量', gm.includes("el.style.setProperty('--l2ang', ang + 'deg')"));
check('A2 关键帧 rotate+scaleX 组合（3帧）', bd.split('rotate(var(--l2ang, 0deg)) scaleX').length - 1 >= 3);
check('A2a 0%/30%/100% 帧', bd.includes('rotate(var(--l2ang, 0deg)) scaleX(.4)') &&
  bd.includes('rotate(var(--l2ang, 0deg)) scaleX(1.15)') &&
  bd.includes('rotate(var(--l2ang, 0deg)) scaleX(1)'));

// --- v32.85 保留 ---
check('B1 大招魂影双生 cd:1', /id: 'shadow_twin', name: '魂影双生', cd: 1,/.test(ls));
check('B2 刀锋剑气伤害30', ls.includes('applyDamage(hit, 30, state, owner)'));
check('B3 流血附加20%易伤', ls.includes("type: 'vulnerable', duration: dur, ampPct: 0.2, label: '流血易伤', source: 'lidie2_bleed'"));

// --- v32.84 保留 ---
check('C1 被动随机减CD仍在', ls.includes('function lidie2RandomCdReduce(player, room, state)'));
check('C2 剑气附魔仍在', ls.includes('player.lidie2BladeAura = true'));
check('C3 轻量广播仍在', ls.includes('function broadcastFx(room, event)') && gm.includes("'fx_event'"));
check('C4 一闪虚影/斩杀高亮仍在', gm.includes('createL2ShadowPhantom(d.from.x, d.from.y)') && gm.includes("btn.classList.add('l2-exec-ready')"));

fs.rmSync(tmp, { recursive: true, force: true });
const total = results.length, passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.86 TOTAL ${total} | PASS ${passed} | FAIL ${total - passed}`);
process.exit(passed === total ? 0 : 1);
