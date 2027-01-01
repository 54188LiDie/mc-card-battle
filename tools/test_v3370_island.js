/* v33.70 专项：第十三章 · 格灵岛反攻突袭八关（13-1~13-8）—— 地形机制 / BOSS改写地图 / 新指令 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.70 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.260') &&
  html.includes('js/game.js?v=231') && html.includes('js/local-server.js?v=201') &&
  html.includes('js/pve.js?v=61') && html.includes('css/board.css?v=124') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ ① 章节与八关数据 ============ */
report('C1 第十三章已注册（act3）',
  pv.includes("{ id: 13, name: '格灵岛反攻'") && pv.includes("act: 3, sub: '登陆、突入、夺还"));
report('C2 八关 13-1~13-8 全部存在',
  ['13-1','13-2','13-3','13-4','13-5','13-6','13-7','13-8'].every(id => pv.includes("id: '" + id + "'")));
report('C3 ISLAND_STAGE_IDS / isIslandStage 导出',
  pv.includes("var ISLAND_STAGE_IDS = ['13-1'") && pv.includes('function isIslandStage(id)') &&
  pv.includes('isIslandStage: isIslandStage'));
report('C4 buildStagePayload 下发 island/isIsland',
  pv.includes('island: st.island || null') && pv.includes('isIsland: isIslandStage(st.id)'));
report('C5 八关剧情 pre/post 齐备',
  ['s13_1_pre','s13_1_post','s13_2_pre','s13_4_post','s13_6_pre','s13_7_post','s13_8_pre','s13_8_post'].every(k => pv.includes(k + ':')));
report('C6 章末武器 w14_grinn_core',
  pv.includes('w14_grinn_core:') && pv.includes("weapon: 'w14_grinn_core'"));

/* ============ ② 服务端八关机制引擎 ============ */
report('M1 islandBattle 状态创建（非反攻关为 null）',
  ls.includes('islandBattle: (isPve && room.pve && room.pve.island)'));
report('M2 tickIslandBattle 接入大回合推进',
  ls.includes("if (typeof tickIslandBattle === 'function') tickIslandBattle(room, state);"));
report('M3 八关 kind 机制分支齐全',
  ["kind === 'tide'","kind === 'jungle'","kind === 'fort'","kind === 'swamp'","kind === 'mountain'","kind === 'city'","kind === 'temple'","kind === 'throne'"].every(k => ls.includes(k)));
report('M4 BOSS 技能直接改写地图格子（islandSetCell 调用≥8处）',
  (ls.match(/islandSetCell\(room, state/g) || []).length >= 8);
report('M5 checkGameOver islandBattle 专用胜负分支',
  ls.includes('if (state.islandBattle) {') && ls.includes("ib.kind === 'throne'") && ls.includes('ib.phase >= 2'));
report('M6 格子签名含地形 id/mech（地形改写同步前端）',
  ls.includes('v33.70 第十三章反攻：地形 id / mech 参与签名') && ls.includes('c.mech.charCodeAt'));
report('M7 islandBattle 广播到前端',
  ls.includes('islandBattle: state.islandBattle ? {') && ls.includes('cmd: state.islandBattle.cfg'));

/* ============ ③ 八个新地图主题 ============ */
report('G1 八个 island_* 地图定义',
  ['island_tide','island_jungle','island_fort','island_swamp','island_mountain','island_city','island_temple','island_throne'].every(id => ls.includes("'" + id + "': {")));
report('G2 applyIslandTerrain 确定性覆盖并接入 generateBoard',
  ls.includes('function applyIslandTerrain(board, kind, w, h)') && ls.includes('if (mapDef && mapDef.islandTerrain) applyIslandTerrain'));
report('G3 八种地形 mech 标记写入',
  ["'tidal'","'bush'","'turret'","'highland'","'ramp'","'point_plaza'","'rune'","'vein'"].every(m => ls.includes('mech' ) && ls.includes(m)));

/* ============ ④ 新指令系统 ============ */
report('K1 handleIslandCommand 统一入口 + 五种指令',
  ls.includes('function handleIslandCommand(room, player, data)') &&
  ['cmd === \'scout\'','cmd === \'purify\'','cmd === \'rush\'','cmd === \'puzzle\'','cmd === \'combo\''].every(c => ls.includes(c)));
report('K2 island_command 消息路由',
  ls.includes("case 'island_command':") && ls.includes('handleIslandCommand(room, gamePlayer, data)'));
report('K3 前端指令按钮 + 元数据',
  gj.includes('ISLAND_CMD_META') && gj.includes('window.doIslandCommand') && gj.includes("action: 'island_command'"));
report('K4 冲锋选向交互',
  gj.includes("State.actionMode = 'island_rush'") && gj.includes("State.actionMode === 'island_rush'"));
report('K5 前端格子 mech→im-* class 渲染',
  gj.includes("var im = cell.mech ? ('im-' + cell.mech) : ''") && bcss.includes('.board-cell.im-flag'));

/* ============ ⑤ 怪物定义双写 ============ */
report('D1 服务端 8 BOSS + 召唤物齐全',
  ['boss_tide_centurion','boss_mist_hunter','boss_iron_admiral','boss_mire_matron','boss_landslide_giant','boss_flame_marquis','boss_dual_priest','boss_grinn_lord'].every(id => ls.includes(id + ':')));
report('D2 图鉴 MONSTER_DEFS 同步',
  pv.includes('boss_tide_centurion:') && pv.includes('boss_grinn_lord:') && pv.includes("chapter: '第十三章 · 格灵岛反攻'"));

/* ============ 运行时测试（VM 加载 local-server） ============ */
global.window = global; global.self = global;
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
const TEST = window.LocalGameServer && window.LocalGameServer._test;

if (TEST && typeof TEST.applyIslandTerrain === 'function') {
  // R1 潮滩地形：出现 tidal/reef/flag mech
  (function () {
    var board = [];
    for (var y = 0; y < 12; y++) { board[y] = []; for (var x = 0; x < 12; x++) board[y][x] = { id: 'sand', passable: true }; }
    TEST.applyIslandTerrain(board, 'tide', 12, 12);
    var mechs = {};
    board.forEach(function (row) { row.forEach(function (c) { if (c.mech) mechs[c.mech] = (mechs[c.mech] || 0) + 1; }); });
    report('R1 潮滩地形生成 tidal/reef/flag', !!(mechs.tidal && mechs.reef && mechs.flag), mechs);
  })();
  // R2 王座地形：6 脉格 + 王座
  (function () {
    var board = [];
    for (var y = 0; y < 13; y++) { board[y] = []; for (var x = 0; x < 13; x++) board[y][x] = { id: 'plain', passable: true }; }
    TEST.applyIslandTerrain(board, 'throne', 13, 13);
    var veins = 0, throne = 0;
    board.forEach(function (row) { row.forEach(function (c) { if (c.mech === 'vein') veins++; if (c.mech === 'throne') throne++; }); });
    report('R2 王座地形 6 脉格 + 1 王座', veins === 6 && throne === 1, { veins: veins, throne: throne });
  })();
  // R3 神殿符文 4 块
  (function () {
    var board = [];
    for (var y = 0; y < 12; y++) { board[y] = []; for (var x = 0; x < 12; x++) board[y][x] = { id: 'plain', passable: true }; }
    TEST.applyIslandTerrain(board, 'temple', 12, 12);
    var runes = 0;
    board.forEach(function (row) { row.forEach(function (c) { if (c.mech === 'rune') runes++; }); });
    report('R3 神殿 4 块符文石板', runes === 4, { runes: runes });
  })();
  report('R4 机制引擎测试钩子已导出',
    typeof TEST.tickIslandBattle === 'function' && typeof TEST.handleIslandCommand === 'function' && typeof TEST.islandKindOf === 'function');
} else {
  report('R0 local-server 测试钩子不可用', false, { hasTest: !!TEST });
}

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
