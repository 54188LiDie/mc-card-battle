// v32.52 PC asar 校验：AI 聊天挑衅 + 自动横屏 + 既有系统回归
const asar = require('@electron/asar');
const fs = require('fs');
const path = require('path');

const exeDir = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/desktop-app/dist';
let asarPath = null;
for (const f of fs.readdirSync(exeDir)) {
  if (f.startsWith('win-unpacked')) { asarPath = path.join(exeDir, f, 'resources', 'app.asar'); break; }
}
if (!asarPath || !fs.existsSync(asarPath)) { console.log('NO asar found'); process.exit(2); }
console.log('asar:', asarPath);

const rawFiles = asar.listPackage(asarPath);
const norm = rawFiles.map(p => p.replace(/\\/g, '/'));
function read(name) {
  const hit = rawFiles.find(p => p.replace(/\\/g, '/').endsWith(name));
  return hit ? asar.extractFile(asarPath, hit.replace(/^\\/, '')).toString('utf8') : '';
}
const server = read('js/local-server.js');
const game = read('js/game.js');
const html = read('index.html');
const swjs = read('sw.js');
const battlecss = read('css/battle-v3.css');
const pkg = asar.extractFile(asarPath, 'package.json').toString('utf8');

const checks = [];
const C = (d, ...c) => checks.push([d, c.every(Boolean)]);

C('P1 package.json 版本 32.52.0', pkg.includes('32.52.0'));
C('P2 版本参数 v68/v74/battle-v3?v=8',
  html.includes('js/local-server.js?v=76'), html.includes('js/game.js?v=74'), html.includes('css/battle-v3.css?v=8'));
C('P3 SW 1.3.62', swjs.includes('mc-card-battle-v1.3.62'));

// AI 垃圾话
C('P4 台词池（通用 10 场景 + 角色专属 8 角色）',
  server.includes('var AI_TAUNT_LINES = {'),
  ['start', 'hurt', 'lowhp', 'dodge', 'kill', 'dominate', 'timeout', 'end_win', 'end_lose']
    .every(k => server.includes(k + ': [')),
  ['zui_ye', 'ice_mage', 'drowned_king', 'druid', 'wanderer', 'creeper', 'illusionist', 'sha']
    .every(c => server.includes(c + ': {')));
C('P5 aiTaunt 频控 + BOSS 沉默',
  server.includes('function aiTaunt(room, ai, scene, opts)'), server.includes('AI_TAUNT_LAST_AT'),
  server.includes('if (ai.isBoss) return null;'));
C('P6 七个触发点接入',
  server.includes("aiTaunt(room, ap, 'start'"), server.includes("aiTaunt(room, killer, 'kill'"),
  server.includes("aiTaunt(room, attacker, 'dodge'"), server.includes("aiTaunt(room, impatientAi, 'timeout'"),
  server.includes("'end_win' : 'end_lose'"));
C('P7 聊天面板（列表 + 输入行 + AI 气泡 + 💬闪烁）',
  html.includes('id="chat-messages"'), html.includes('chat-input-row'),
  game.includes('function appendChatMessage(data)'), battlecss.includes('.chat-msg.ai'),
  battlecss.includes('chatRing'));

// 自动横屏
C('P8 lockBattleLandscape 入口 + 幂等',
  game.includes('function lockBattleLandscape(on)'), game.includes('if (_appliedOrient === on) return;'));
C('P9 三重保障（原生桥 + orientation.lock + 全屏）',
  game.includes('function _nativeOrientation(on)'), game.includes('setBattleLandscape'),
  game.includes("screen.orientation.lock('landscape')"), game.includes('_fsRequested'));
C('P10 进对局锁横屏 / 离局恢复竖屏',
  /lockBattleLandscape\(id === 'game-screen'/.test(game), game.includes('screen.orientation.unlock'));

// 既有系统
C('P11 闪避 + 点目标即释放 + 流畅度（v32.50）',
  server.includes('function handleDodgeRequest'), game.includes('function releaseSkillNow(opts)'),
  game.includes('function scheduleCameraWrite()'));
C('P12 属性侵凌 + 血量x1.5 + 创世 + 口令',
  server.includes('elemStrike'), server.includes('HP_BALANCE_MULT'),
  server.includes('function mergeGenesisCards'), server.includes('verify_password'));
C('P13 关键资源（index/game/sw/6贴图/music/sounds）',
  norm.some(p => p.endsWith('/www/index.html')), norm.some(p => p.endsWith('/www/sw.js')),
  ['zuiye', 'ice_mage', 'druid', 'creeper', 'wanderer', 'drowned_king'].every(i => norm.some(p => p.endsWith('/www/images/' + i + '.jpg'))),
  norm.some(p => p.includes('/www/music/')), norm.some(p => p.includes('/www/sounds/')));

let ok = 0;
for (const [d, r] of checks) { if (r) ok++; console.log((r ? 'PASS' : 'FAIL') + ' | ' + d); }
console.log('\n========== verify_pc_asar_v3252: ' + ok + '/' + checks.length + ' ==========');
process.exit(ok === checks.length ? 0 : 1);
