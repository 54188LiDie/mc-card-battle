// v32.90 PC asar 验证：击杀字幕 / 非己方血条可见 / 特效尺寸跟随缩放 / 苍杀暴击率 2%
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3290-'));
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
const bt = read('www/css/battle-v3.css');
const pkg = JSON.parse(read('package.json'));

// --- 版本 ---
check('版本 package.json 32.90.0', pkg.version === '32.90.0');
check('版本 SW v1.3.101', sw.includes('mc-card-battle-v1.3.101'));
check('版本 local-server?v=91 / game?v=104 / board.css?v=63 / battle-v3?v=19',
  idx.includes('js/local-server.js?v=91') && idx.includes('js/game.js?v=104') &&
  idx.includes('css/board.css?v=63') && idx.includes('css/battle-v3.css?v=19'));
check('版本 style.css?v=7 / pve.js?v=18 / pve.css?v=18',
  idx.includes('css/style.css?v=7') && idx.includes('js/pve.js?v=18') && idx.includes('css/pve.css?v=18'));

// --- 击杀字幕 ---
check('K1 击杀字幕 DOM', idx.includes('id="kill-subtitle"') && idx.includes('id="kill-subtitle-name"'));
check('K2 字幕样式与动画',
  bd.includes('.kill-subtitle.show {') && bd.includes('@keyframes killSubtitleFade') &&
  bd.includes('@keyframes killSubtitlePop') && bd.includes('pointer-events: none;'));
check('K3 仅玩家本人击杀显示（killerId === myId）',
  gm.includes('function isPlayerKill(d)') && gm.includes('String(d.killerId) === String(g.myId)') &&
  gm.includes('if (!isPlayerKill(d)) return false;'));
check('K4 两个击杀事件接入字幕 + 击杀跳字限玩家',
  gm.split('showKillSubtitle(d);').length - 1 === 2 &&
  gm.includes("if (isPlayerKill(d)) showSkillFloatText(d.victimId, '💀击杀!'") &&
  gm.includes("case 'kill_feedback':") && gm.includes("case 'summon_killed':"));
check('K5 服务端 summon_killed 补目标名',
  ls.includes('event: \'summon_killed\'') &&
  ls.includes('summonType: target.type,\n        victimName: target.name,'));

// --- 非己方血条可见 ---
check('B1 左栏带状布局 + 动态对齐底栏',
  bt.includes('bottom: 96px;') && bt.includes('transform: none;') &&
  gm.includes('left.style.bottom !== val') && gm.includes('var bh = getChromeDims().bh;'));
check('B2 血条加宽加高、数值加粗',
  bt.includes('width: min(136px, 16vw)') && bt.includes('height: 12px; border-color') &&
  bt.includes('font-size: 9px; font-weight: 700'));

// --- 特效尺寸跟随缩放 ---
check('F1 --fxz + CSS 独立 scale 属性',
  bd.includes('#board-container { --fxz: 1; }') && bd.includes('scale: var(--fxz, 1);') &&
  bd.includes('#effects-layer > *, #float-text-layer > *,'));
check('F2 applyZoom 同步写系数 + 缓存',
  gm.includes("bc.style.setProperty('--fxz', fz)") && gm.includes('if (fz !== _lastFxZoom)'));
check('F3 五处格子坐标特效改用 fxCellCenter',
  gm.includes('function fxCellCenter(x, y)') &&
  gm.split('var _fc = fxCellCenter(x, y);').length - 1 === 5 &&
  !gm.includes('var cx = x * (cellSize + 1) + cellSize / 2;'));

// --- 苍杀：暴击率每层 2%，暴伤仍 1% ---
check('C1 暴击率 +2%/层（满层 +40%）',
  ls.includes('attackCritRate += cangshaStacks * 0.02;') &&
  !ls.includes('attackCritRate += cangshaStacks * 0.01;'));
check('C2 暴击伤害仍 +1%/层、上限 20',
  ls.includes("(wpnPassiveId === 'cangsha_crit') ? cangshaStacks * 0.01 : 0") &&
  ls.includes('Math.min(20, player.cangshaStacks || 0)'));
check('C3 武器描述与叠层日志同步',
  pv.includes('每次普攻使暴击率+2%、暴击伤害+1%') &&
  ls.includes('暴击率 +${player.cangshaStacks * 2}%'));

// --- 防回退 ---
check('R1 v32.89 增量快照 + 对象池',
  ls.includes('function buildStatePatch(room, next, boardChanged)') &&
  gm.includes('function fxTake(layer)') && gm.includes('window.__fxPoolStats = function ()'));
check('R2 v32.88 100 抽兑换码 + 上线送 100 经验',
  pv.includes("'李蝶100米': { pulls: 100") && pv.includes('welcomeExp') && pv.includes('exp: 100,'));
check('R3 v32.88 队友托管 + 大招防遮挡',
  ls.includes('function handlePveSetAllyAuto') && idx.includes('id="btn-ally-auto"') &&
  bt.includes('bottom: calc(96px + env(safe-area-inset-bottom, 0px));'));
check('R4 v32.87 四把新武器 + 装备升级',
  pv.includes('w6_cangsha') && pv.includes('w6_heavenfall') && pv.includes('function levelUpGear'));

fs.rmSync(tmp, { recursive: true, force: true });
const total = results.length, passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.90 TOTAL ${total} | PASS ${passed} | FAIL ${total - passed}`);
process.exit(passed === total ? 0 : 1);
