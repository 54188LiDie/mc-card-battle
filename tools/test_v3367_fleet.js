/* v33.67 专项：格灵岛舰队入侵五关（海陆地图/避水咒/新怪物/守护单位/双阶段旗舰/绝境buff） */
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
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.67 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.259') &&
  html.includes('js/game.js?v=230') && html.includes('js/pve.js?v=61') &&
  html.includes('js/local-server.js?v=201') &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ================= 五关配置 ================= */
['12-6', '12-7', '12-8', '12-9', '12-10'].forEach(function (id, i) {
  report('STAGE ' + id + ' 存在且 16x16',
    new RegExp("id: '" + id + "', chapter: 12, no: " + (i + 6)).test(pv) &&
    /board: \{ w: 16, h: 16 \}/.test(pv.slice(pv.indexOf("id: '" + id + "'"), pv.indexOf("id: '" + id + "'") + 400)));
});
report('五关剧情 pre/post 齐全',
  ['s12_6_pre','s12_6_post','s12_7_pre','s12_7_post','s12_8_pre','s12_8_post',
   's12_9_pre','s12_9_post','s12_10_pre','s12_10_post'].every(function (k) { return pv.indexOf(k + ':') >= 0; }));
report('五关机制标记齐全',
  /holdTurns: 6/.test(pv) && /protectTowers: 2/.test(pv) && /breach: true/.test(pv) &&
  /gateHp: 400/.test(pv) && /flagship: true, turrets: 4/.test(pv));

/* ================= 避水咒 ================= */
report('避水咒存档字段 + 迁移',
  /waterCharm: false/.test(pv) && /d\.waterCharm !== 'boolean'/.test(pv));
report('避水咒剧情授予（12-6 pre 后）',
  /st\.id === '12-6' && !state\(\)\.waterCharm/.test(pv) && /state\(\)\.waterCharm = true/.test(pv));
report('避水咒仅五关生效 isFleetStage',
  /FLEET_STAGE_IDS = \['12-6', '12-7', '12-8', '12-9', '12-10'\]/.test(pv) &&
  /waterCharm: !!s\.waterCharm && isFleetStage\(st\.id\)/.test(pv));
report('服务端水中禁攻豁免避水咒',
  /hasWaterCharm = player\.waterCharm === true && player\.team === 0/.test(ls) &&
  /!isPufferSwimmer[\s\S]{0,40}!hasWaterCharm/.test(ls) &&
  /isGrinnWaterFoe/.test(ls)); // v33.72 格灵敌方水中豁免

/* ================= 海陆地图 ================= */
report('fleet 地图定义（上半水域/下半沙滩）',
  /'fleet_coast'/.test(ls) && /'fleet_deep'/.test(ls) && /'fleet_gate'/.test(ls) && /'fleet_flagship'/.test(ls) &&
  /function applyFleetRowTerrain/.test(ls) && /mapDef\.rowTerrain/.test(ls));

/* ================= 新怪物与 Boss ================= */
var mobs = ['gling_skiff','gling_infantry','gling_archer','gling_warship','gling_bombard','gling_heavy',
  'gling_engineer','gling_ironclad','gling_escort','gling_marine','gling_sniper','gling_siege','gling_catapult',
  'gling_turret','boss_gling_flagship','boss_gling_commander'];
report('16 种舰队怪物/BOSS 已定义（服务端+图鉴）',
  mobs.every(function (m) { return ls.indexOf(m + ':') >= 0 && pv.indexOf(m + ':') >= 0; }));
report('两张 Boss 贴图存在',
  fs.existsSync(path.join(WWW, 'images', 'boss_grinn_flagship.jpg')) &&
  fs.existsSync(path.join(WWW, 'images', 'boss_grinn_commander.jpg')));

/* ================= 核心机制 ================= */
report('守护单位生成（瞭望塔/炮台/城门）',
  /isFleetGuard: true/.test(ls) && /fleetGuardKey: g\.key/.test(ls) && /_fleetGuardIds/.test(ls));
report('tickFleetBattle 大回合机制',
  /function tickFleetBattle/.test(ls) && /tickFleetBattle\(room, state\)/.test(ls));
report('工程兵拆炮台 / 援军 / 爆破 / 精英突袭',
  /engineerPriority/.test(ls) && /allyReinforce/.test(ls) && /fleet_breach/.test(ls) && /fleet_elite_surge/.test(ls));
report('旗舰双阶段（破盾→统领登岸）',
  /flagshipShieldBroken/.test(ls) && /fleet_shield_broken/.test(ls) && /fleet_commander_spawn/.test(ls));
report('绝境buff（血低攻暴高）',
  /fleetDesperation/.test(ls) && /desperationBuff/.test(ls));
report('fleet 胜负判定',
  /state\.fleetBattle\) \{/.test(ls) && /guardIds\.length > 0/.test(ls));

/* ================= 运行时验证 ================= */
const _m = require(path.join(WWW, 'js', 'local-server.js'));
const L = (_m.LocalGameServer || global.LocalGameServer)._test;
const b = L.generateBoard(8, 'fleet_coast', false, { w: 16, h: 16 });
report('运行时 16x16 上半水域下半沙滩',
  b.length === 16 && b[0].length === 16 && b[2][8].id === 'water' && b[13][8].id === 'sand');
const room = {
  id: 999, mode: 'pve', mapId: 'fleet_coast', boardW: 16, boardH: 16,
  pve: { stageId: '12-6', allyCount: 1, waterCharm: true, fleet: { holdTurns: 6, protectTower: true } },
  players: [{ id: 1, name: '测试', character: 'steve', ws: null }]
};
const st = L.createGameState(room);
const squad = st.players.filter(function (p) { return p.team === 0 && !p.isFleetGuard; });
const guards = st.players.filter(function (p) { return p.isFleetGuard; });
report('运行时守护单位生成 + 避水咒字段',
  squad.length === 1 && squad[0].waterCharm === true && guards.length === 1 && guards[0].fleetGuardKey === 'tower');

console.log('\n结果 ' + pass + '/' + (pass + fail));
if (fail > 0) process.exitCode = 1;
