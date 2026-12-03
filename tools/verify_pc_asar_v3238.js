// v32.38 PC asar 校验
const asar = require('@electron/asar');
const fs = require('fs');
const path = require('path');

const exeDir = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/desktop-app/dist';
let asarPath = null;
for (const f of fs.readdirSync(exeDir)) {
  if (f.startsWith('win-unpacked')) { asarPath = path.join(exeDir, f, 'resources', 'app.asar'); break; }
}
if (!asarPath || !fs.existsSync(asarPath)) { console.log('NO asar found in', exeDir); process.exit(2); }
console.log('asar:', asarPath);

const rawFiles = asar.listPackage(asarPath); // 保留反斜杠原始路径，extractFile 需要
const files = rawFiles.map(p => p.replace(/\\/g, '/'));
function read(name) {
  const hit = rawFiles.find(p => p.replace(/\\/g, '/').endsWith(name));
  return hit ? asar.extractFile(asarPath, hit.replace(/^\\/, '')).toString('utf8') : '';
}
const server = read('js/local-server.js');
const game = read('js/game.js');
const html = read('index.html');
const board = read('css/board.css');
const battleCss = read('css/battle-v3.css');
const style = read('css/style.css');
const mainjs = asar.extractFile(asarPath, 'main.js').toString('utf8');

const checks = [];
const C = (d, ...c) => checks.push([d, c.every(Boolean)]);

C('S1 版本 32.48.0', JSON.parse(fs.readFileSync('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/desktop-app/package.json', 'utf8')).version === '32.48.0');
C('S2 改名 S6创世之力 (html/main.js)', html.includes('<title>破晓之战S6创世之力</title>'), mainjs.includes('破晓之战S6创世之力'));
C('S3 创造进化核心', server.includes('function createGenesisDeck') && server.includes('function mergeGenesisCards') && server.includes("case 'merge_cards':"));
C('S4 抽2+手牌上限10', server.includes("state.mode === 'genesis' ? 2 : (nextPlayer.chestMinecartActive ? 2 : 1)") && server.includes('if (p && p.isGenesis) return 10 +'));
C('S5 前端合成入口', html.includes("selectMode('genesis', this)") && game.includes('window.toggleMergeMode') && game.includes("action: 'merge_cards'"));
C('S6 导电地块', server.includes('cell.conductiveTurns = 3;') && server.includes("reason: 'conductive_cell'"));
C('S7 天候侵蚀', server.includes('function tickWeatherTerrainElements') && server.includes("heat: 'fire', cold: 'ice', storm: 'lightning', clear: 'nature'"));
C('S8 镜头常驻', game.includes('function centerCameraOnPiece') && game.includes('function markCamInteract') && game.includes('function recenterCameraIfIdle'));
C('S9 终末地跳字', board.includes('endfieldFloatPop') && board.includes('background-clip: text'));
C('S10 AI思考头像', game.includes('ai-thinking-face') && style.includes('ai-thinking-face') && server.includes('characterId: current.characterId'));
C('S11 导电渲染', game.includes('function renderConductiveCells') && board.includes('.cell-conductive-mark'));
C('S13 天候随机侵蚀', server.includes('opts.all') && server.includes('约1/3'));
C('S14 视角锁定', game.includes('State._camInit'));
C('S15 流浪者服务端', server.includes("'wanderer': { id: 'wanderer', name: '流浪者'") && server.includes("case 'frost_fall': {") && server.includes('function tickFrostZones'));
C('S16 流浪者前端', game.includes("function renderFrostZones") && board.includes('.board-cell.frost-zone'));
C('S17 苦力怕：定义/技能/爆炸/分身/被动', server.includes("'creeper': { id: 'creeper', name: '苦力怕'") && server.includes("case 'creeper_copy': {") && server.includes("case 'creeper_vanish': {") && server.includes("case 'creeper_blast': {") && server.includes("case 'creeper_soul_swap': {") && server.includes('function creeperExplode') && server.includes('function isVanished') && server.includes('chargedCreeper'));
C('S18 苦力怕前端+贴图', game.includes('creeper_soul_swap') && board.includes('vanish-active') && /creeper_charged\.jpg/.test(server));
C('S19 罪烨：定义/技能/被动/虚影/火盾/大招', server.includes("'zui_ye': { id: 'zui_ye', name: '罪烨'") && server.includes("case 'flame_slash': {") && server.includes("case 'ash_burn': {") && server.includes("case 'ember_ghost': {") && server.includes("case 'jun_yan_armor': {") && server.includes('function zuiyeApplyBurn') && server.includes('zuiye_phantom') && server.includes("'wanderer', 'creeper', 'zui_ye']"));
C('S20 罪烨前端+CSS+贴图', game.includes("skillId === 'flame_slash'") && game.includes("case 'jun_yan_armor':") && board.includes('zuiye-phantom') && board.includes('zuiye-ult-aura') && board.includes('zuiye-flame-cell') && /zuiye\.jpg/.test(server));
C('S21 流浪者技能目标修复', server.includes('let fsX = data.targetX, fsY = data.targetY') && server.includes('let abX = data.targetX, abY = data.targetY') && server.includes('const judge = caster || null;') && server.includes('isSameTeam(state, p, judge)') && server.includes('frostZoneStrike(room, state, zone, caster);') && game.includes("const mustPickEnemy = ['fine_snow', 'ash_burn', 'poison_arrow']") && game.includes("|| skillId === 'flame_slash' || skillId === 'fine_snow' || skillId === 'ash_burn' ||"));
C('S12 版本参数', html.includes('local-server.js?v=64') && html.includes('game.js?v=70') && html.includes('board.css?v=53') && html.includes('css/battle-v3.css?v=4'));
C('S21 横屏UI：新结构（self-slot/boss-slot/ult-slot/卡牌信息/旋转提示）', html.includes('id="self-slot"') && html.includes('id="boss-slot"') && html.includes('id="ult-slot"') && html.includes('id="card-info-dock"') && html.includes('id="rotate-hint"'));
C('S22 横屏UI：battle-v3.css 样式（网格布局/玩家面板/技能按钮/竖屏提示）', battleCss.includes('.battle-main') && battleCss.includes('.player-panel') && battleCss.includes('#rotate-hint') && battleCss.includes('skill-btn.stance-active'));

C('S23 v32.47 keybinds.js+Electron22(Win7)', html.includes('keybinds.js?v=1') && read('js/keybinds.js').includes('pkzs_keybind_slots_v1') && mainjs.length > 0 && JSON.parse(fs.readFileSync('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/electron/package.json', 'utf8')).version.startsWith('22.'));
const ok = checks.filter(c => c[1]).length;
checks.forEach(([d, r]) => console.log((r ? 'PASS' : 'FAIL'), '|', d));
console.log('\n========== verify_pc_asar_v3238: %d/%d ==========', ok, checks.length);
process.exit(ok === checks.length ? 0 : 1);
