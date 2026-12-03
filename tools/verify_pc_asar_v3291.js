// v32.91 PC asar 验证：手机特效/字幕缩小 + 技能/普攻/卡牌特效朝向修复
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3291-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');

const gm = read('www/js/game.js');
const ls = read('www/js/local-server.js');
const pv = read('www/js/pve.js');
const sw = read('www/sw.js');
const idx = read('www/index.html');
const bd = read('www/css/board.css');
const st = read('www/css/style.css');
const bt = read('www/css/battle-v3.css');
const pkg = JSON.parse(read('package.json'));

// --- 版本 ---
check('版本 package.json 32.91.0', pkg.version === '32.91.0');
check('版本 SW v1.3.102', sw.includes('mc-card-battle-v1.3.102'));
check('版本 local-server?v=91 / game?v=105 / board.css?v=64 / battle-v3?v=19',
  idx.includes('js/local-server.js?v=91') && idx.includes('js/game.js?v=105') &&
  idx.includes('css/board.css?v=64') && idx.includes('css/battle-v3.css?v=19'));
check('版本 style.css?v=8 / pve.js?v=18 / pve.css?v=18',
  idx.includes('css/style.css?v=8') && idx.includes('js/pve.js?v=18') && idx.includes('css/pve.css?v=18'));

// --- v32.91 手机端缩小 ---
check('M1 --fxm 默认 1、触屏媒体查询降为 .72',
  bd.includes(':root { --fxm: 1; }') && bd.includes(':root { --fxm: .72; }') &&
  bd.includes('(min-width: 769px) and (any-pointer: coarse)'));
check('M2 特效尺寸 = 棋盘缩放 × 设备倍率（独立 scale）',
  bd.includes('scale: calc(var(--fxz, 1) * var(--fxm, 1));') &&
  !bd.includes('scale: var(--fxz, 1);') &&
  bd.includes('#board-container { --fxz: 1; }') &&
  gm.includes("bc.style.setProperty('--fxz', fz)"));
check('M3 手机端击杀字幕收小、桌面端不变',
  bd.includes('font-size: clamp(15px, 3.2vh, 26px);') &&
  bd.includes('font-size: clamp(10px, 1.5vh, 13px);') &&
  bd.includes('max-width: 68vw;') &&
  bd.includes('font-size: clamp(26px, 5.2vh, 48px);'));

// --- v32.91 朝向修复 ---
check('D1 --fxang + 四组关键帧都带 rotate(var(--fxang))',
  bd.includes(':root { --fxang: 0deg; }') &&
  ['beamFlash', 'skillBeamFlash', 'ultimatePurpleBeam', 'slashAnim'].every(k => {
    const i = bd.indexOf('@keyframes ' + k + ' {');
    return i >= 0 && bd.slice(i, i + 400).includes('rotate(var(--fxang, 0deg))');
  }) && !bd.includes('transform: scaleX(0);'));
check('D2 game.js 六处方向型特效写 --fxang，不再写内联 rotate',
  gm.split("setProperty('--fxang', angle + 'deg')").length - 1 === 6 &&
  !gm.includes("beam.style.transform = 'rotate(") && !gm.includes('slash.style.transform = '));
check('D3 AI 卡牌线改独立关键帧，消除同名覆盖并支持朝向',
  st.includes('@keyframes aiCardBeamPulse') && !st.includes('@keyframes beamFlash') &&
  st.includes('transform: rotate(var(--fxang, 0deg));'));
check('D4 玩家出牌补「出牌者 → 目标」方向连线',
  gm.includes('showCardUseEffect(d.targetId || d.playerId, card, d.playerId)') &&
  gm.includes("createAICardBeam(attackerId, targetId, '#ffd257')"));
check('D5 光束目标端箭头 + 攻击线非对称渐变',
  bd.includes('.attack-beam::after, .skill-beam::after {') &&
  bd.includes('border-left: 8px solid') && bd.includes('rgba(255,102,0,0) 0%, #ff6600 30%'));

// --- 防回退 ---
check('R1 v32.90 击杀字幕仅玩家本人击杀显示',
  idx.includes('id="kill-subtitle"') && gm.includes('function isPlayerKill(d)') &&
  gm.split('showKillSubtitle(d);').length - 1 === 2 &&
  ls.includes('summonType: target.type,\n        victimName: target.name,'));
check('R2 v32.90 非己方血条可见 + 特效坐标换算',
  bt.includes('bottom: 96px;') && bt.includes('width: min(136px, 16vw)') &&
  gm.includes('function fxCellCenter(x, y)') &&
  gm.split('var _fc = fxCellCenter(x, y);').length - 1 === 5);
check('R3 v32.90 苍杀暴击率 +2%/层、暴伤 +1%/层',
  ls.includes('attackCritRate += cangshaStacks * 0.02;') &&
  !ls.includes('attackCritRate += cangshaStacks * 0.01;') &&
  pv.includes('每次普攻使暴击率+2%、暴击伤害+1%'));
check('R4 v32.89 增量快照 + 对象池',
  ls.includes('function buildStatePatch(room, next, boardChanged)') &&
  gm.includes('function fxTake(layer)') && gm.includes('window.__fxPoolStats = function ()'));
check('R5 v32.88 兑换码 / 上线经验 / 队友托管 / 大招防遮挡',
  pv.includes("'李蝶100米': { pulls: 100") && pv.includes('welcomeExp') &&
  ls.includes('function handlePveSetAllyAuto') && idx.includes('id="btn-ally-auto"'));
check('R6 v32.87 四把新武器与装备升级',
  pv.includes('w6_cangsha') && pv.includes('w6_heavenfall') && pv.includes('function levelUpGear'));

fs.rmSync(tmp, { recursive: true, force: true });
const total = results.length, passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.91 TOTAL ${total} | PASS ${passed} | FAIL ${total - passed}`);
process.exit(passed === total ? 0 : 1);
