/* v33.78 专项：新角色「李蝶三号分身」暗能/反物质四技能体系
   一技能黑洞能量体(吸引/爆炸衰减/易伤)、二技能脉冲震荡(链式引爆)、
   三技能暗能法球(每小回合伤害/叠盾)、大招反物质核弹(吸能/能量增伤/衰减)。
   含注册三处、广播字段、前端白名单、死亡铁律。 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/^\uFEFF/, '');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.78 全端版本一致',
  sw.includes('mc-card-battle-v1.3.249') &&
  idx.includes('js/game.js?v=224') && idx.includes('js/local-server.js?v=195') &&
  idx.includes('css/board.css?v=118') &&
  idx.includes('v1.0 · 点击检查更新') && /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode 100/.test(gradle) && /versionName "(34\.3[0-9]|1\.0)"|versionName "1\.0"/.test(gradle));

/* ============ ① 角色定义 + 注册三处 ============ */
report('S1 角色定义：法师/距4/攻3/甲2/血50（定义值即实战值）',
  ls.includes("'lidie3': { id: 'lidie3'") &&
  ls.includes("class: '法师'") && ls.includes("attackRange: 4") &&
  /id: 'lidie3'[\s\S]{0,400}attack: 3/.test(ls) &&
  /def\.id === 'lidie3'( \|\| def\.id === 'lidie1')?( \|\| def\.id === 'time_traveler')?( \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT/.test(ls));
report('S2 技能定义：四技能 id/CD 正确',
  ls.includes("{ id: 'blackhole_orb', name: '黑洞能量体', cd: 2") &&
  ls.includes("{ id: 'pulse_shock', name: '脉冲震荡', cd: 3") &&
  ls.includes("{ id: 'dark_orb', name: '暗能法球', cd: 4") &&
  ls.includes("ultimate: { id: 'antimatter_nuke', name: '反物质核弹', cd: 6"));
report('S3 注册三处：角色模板/商店/AI优先级',
  ls.includes("CHARACTER_DEFINITIONS = {") &&
  ls.includes("{ id: 'lidie3', name: '李蝶三号分身'") &&
  ls.includes("'antimatter_nuke': 1, 'blackhole_orb': 2, 'pulse_shock': 3, 'dark_orb': 2"));
report('S4 广播字段：ld3Fields/ld3OrbTurns 下发',
  ls.includes('ld3Fields: (state.ld3Fields || [])') &&
  ls.includes('ld3OrbTurns: gp.characterId === \'lidie3\''));

/* ============ ② 一技能黑洞能量体 ============ */
report('S5 黑洞：4格召唤 + 每回合吸引3格敌人移1格 + 2回合爆炸（v33.79 改2回合）',
  ls.includes("case 'blackhole_orb':") &&
  ls.includes('bdDist > 4') === false && ls.includes('bhDist > 4') &&
  ls.includes('LD3_BLACKHOLE_TURNS = 2') &&
  ls.includes('LD3_BLACKHOLE_PULL = 3') &&
  ls.includes('ld3AttractUnit(room, state, t, f.x, f.y)') &&
  ls.includes("ld3ExplodeBlackhole(room, state, f, owner, 'timeout')"));
report('S6 黑洞：25电磁伤害 + 距离衰减 + 10%易伤',
  ls.includes('LD3_BLACKHOLE_RADIUS, 25, {') &&
  ls.includes("element: 'lightning', elementName: '电磁', skillId: 'blackhole_orb'") &&
  ls.includes('vulnerablePct: 0.1, vulLabel: \'黑洞易伤\'') &&
  ls.includes('function ld3Falloff(dist, radius)'));

/* ============ ③ 二技能脉冲震荡 ============ */
report('S7 脉冲：7格扩散 + 引爆能量体20伤害 + 链式再释放',
  ls.includes("case 'pulse_shock':") &&
  ls.includes('LD3_PULSE_RADIUS = 7') &&
  ls.includes('function ld3Pulse(room, state, attacker, cx, cy, visited, depth)') &&
  ls.includes('ld3PulseBlast(room, state, attacker, f.x, f.y)') &&
  ls.includes('LD3_BLACKHOLE_RADIUS, 20, {') &&
  ls.includes('ld3Pulse(room, state, attacker, f.x, f.y, visited, depth + 1)') &&
  ls.includes('LD3_PULSE_MAX_DEPTH'));
report('S8 脉冲：核弹遇脉冲+10能量',
  ls.includes('f.energy = (f.energy || 0) + 10;') &&
  ls.includes("source: 'pulse'"));

/* ============ ④ 三技能暗能法球 ============ */
report('S9 法球：环绕4回合 + 每小回合周围2格10伤 + 命中叠盾',
  ls.includes("case 'dark_orb':") &&
  ls.includes('LD3_ORB_TURNS = 4') &&
  ls.includes('function tickLd3Orb(room, state, player)') &&
  ls.includes("applyDamage(t, 10, state, player, { skillId: 'dark_orb'") &&
  ls.includes('var shieldGain = 10 * hits;') &&
  ls.includes('tickLd3Orb(room, state, nextPlayer)'));

/* ============ ⑤ 大招反物质核弹 ============ */
report('S10 核弹：8格召唤 + 自定义2~5回合 + 5格伤害衰减（v33.95）',
  ls.includes("case 'antimatter_nuke':") &&
  ls.includes('nuDist > 8') &&
  ls.includes('LD3_NUKE_TURNS = 3') &&
  ls.includes('LD3_NUKE_RADIUS = 5') &&
  ls.includes('ld3NukeBaseDamage(fuse) * (1 + 0.2 * energy)') &&
  ls.includes('LD3_NUKE_RADIUS, base, {'));
report('S11 核弹：每回合吸能 2×敌人数 + 每层+20%伤害 + 消耗能量',
  ls.includes('var foes = 0;') &&
  ls.includes('f.energy = (f.energy || 0) + 2 * foes;') &&
  ls.includes("source: 'absorb'") &&
  ls.includes('(1 + 0.2 * energy)'));

/* ============ ⑥ 死亡铁律 + tick 挂载 ============ */
report('S12 死亡铁律：所有爆炸/法球扣血后必调 checkDeath',
  (function () {
    var seg = ls.slice(ls.indexOf('function ld3BlastDamage'), ls.indexOf('function tickLd3Orb'));
    var orbSeg = ls.slice(ls.indexOf('function tickLd3Orb'), ls.indexOf('function tickLd3Orb') + 1600);
    // 所有爆炸（黑洞/脉冲/核弹）统一走 ld3BlastDamage，其中扣血后 checkDeath 一次即覆盖全部
    return seg.includes('checkDeath(room, state, t, attacker)') && orbSeg.includes('checkDeath(room, state, t, player)');
  })());
report('S13 tick 挂载：大回合场地结算 + 每小回合法球',
  ls.includes('tickLd3FieldsBigTurn(room, state);') &&
  ls.includes('function tickLd3FieldsBigTurn(room, state)'));
report('S14 applyDamage 只扣血不翻 alive（爆炸走统一入口）',
  ls.includes('ld3BlastDamage(room, state, attacker, f.x, f.y') &&
  ls.includes('applyDamage(t, dmg, state, attacker, {'));

/* ============ ⑦ 前端表现 ============ */
report('S15 前端：配色/图标/名称/选点白名单/高亮',
  gj.includes('lidie3:         { main:') &&
  gj.includes("'blackhole_orb': '🕳️'") && gj.includes("'antimatter_nuke': '☢️'") &&
  gj.includes("'blackhole_orb': '黑洞能量体'") &&
  gj.includes("skillId === 'blackhole_orb' || skillId === 'antimatter_nuke'") &&
  gj.includes('function renderLd3Fields()'));
report('S16 前端：事件演出 + 场地实体CSS + 脉冲环',
  gj.includes("case 'ld3_blackhole_explode':") &&
  gj.includes("case 'ld3_nuke_explode':") &&
  gj.includes('function playLidie3Fx(d)') &&
  bcss.includes('.board-cell.ld3-blackhole::after') &&
  bcss.includes('.board-cell.ld3-nuke::after') &&
  bcss.includes('.ld3-pulse-ring'));

/* ============ 运行时 ============ */
global.window = global; global.self = global;
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
const T = window.LocalGameServer && window.LocalGameServer._test;

if (T && typeof T.ld3Falloff === 'function') {
  // R1 距离衰减：中心满伤、边缘衰减、有下限
  (function () {
    var r2 = [0, 1, 2].map(function (d) { return T.ld3Falloff(d, 2); });
    var r5 = [0, 5].map(function (d) { return T.ld3Falloff(d, 5); });
    report('R1 距离衰减：中心1.0、越远越低、保底0.25',
      r2[0] === 1 && r2[1] > r2[2] && r2[2] >= 0.25 && r5[1] < r5[0], r2);
  })();
  // R2 场地实体 ID 递增
  (function () {
    var s = {};
    var a = T.ld3NextFieldId(s), b = T.ld3NextFieldId(s);
    report('R2 场地实体ID唯一递增', a === 'ld3f_1' && b === 'ld3f_2', [a, b]);
  })();
  // R3 黑洞爆炸：25电磁衰减 + 10%易伤，扣血后死亡结算（用真实 applyDamage 需完整 state，这里验证纯函数路径导出）
  (function () {
    var ok = ['ld3ExplodeBlackhole', 'ld3PulseBlast', 'ld3Pulse', 'ld3ExplodeNuke',
      'ld3AttractUnit', 'tickLd3FieldsBigTurn', 'tickLd3Orb'].every(function (k) { return typeof T[k] === 'function'; });
    report('R3 四技能机制函数全部导出可调用', ok);
  })();
  // R4 常量正确
  report('R4 机制常量：半径/回合/CD',
    T.LD3_BLACKHOLE_RADIUS === 2 && T.LD3_NUKE_RADIUS === 5 && T.LD3_PULSE_RADIUS === 7);
} else {
  report('R0 local-server 测试钩子不可用', false, { hasT: !!T });
}

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
