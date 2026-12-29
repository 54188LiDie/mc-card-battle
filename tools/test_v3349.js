/**
 * v33.52 专项测试：
 *  A. 昼夜时间系统（白天/黑夜 6 大回合轮换）
 *  B. GOS会长香蕉猫（三处注册 + 五技能 + 双被动 + A营联动）
 *  C. Chara 大招：冻结时间跳过敌方回合 → 目标定身(pve_root)
 *  D. PVE 百分比伤害不吃加成（noPveAmp）
 *  E. 前端六处白名单 + 昼夜/香蕉猫特效
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const srvPath = path.join(ROOT, 'mobile-app/www/js/local-server.js');
const gamePath = path.join(ROOT, 'mobile-app/www/js/game.js');
const srv = fs.readFileSync(srvPath, 'utf8');
const game = fs.readFileSync(gamePath, 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/board.css'), 'utf8');
const battleCss = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/battle-v3.css'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + JSON.stringify(detail) : '')); }
}

/* ---------- 静态源码断言 ---------- */
// A 昼夜系统
report('A1 昼夜常量与轮换函数',
  srv.includes('const TIME_PHASES = [') &&
  srv.includes('const DAY_NIGHT_CYCLE = TIME_PHASES.length;') &&
  srv.includes('function dayNightAt(bigTurn)') &&
  srv.includes('function refreshDayNight(room, state)'));
report('A2 昼夜状态初始化 + 下发 + 事件',
  srv.includes('dayNight: (function ()') &&
  srv.includes('dayNight: state.dayNight || null,') &&
  srv.includes("event: 'day_night_change'"));
report('A3 大回合推进时调用昼夜刷新',
  /refreshWeather\(room, state\);\s*\/\/ v33\.49[\s\S]{0,80}refreshDayNight\(room, state\);/.test(srv) ||
  (srv.includes('refreshWeather(room, state);') && srv.includes('refreshDayNight(room, state);')));
report('A4 前端昼夜显示 + CSS',
  html.includes('id="daynight-indicator"') &&
  game.includes('function renderDayNightIndicator') &&
  game.includes("case 'day_night_change':") &&
  battleCss.includes('.daynight-indicator'));

// B 香蕉猫
report('B1 角色定义（攻5血45甲3距2 + 五技能）',
  srv.includes("'banana_cat': { id: 'banana_cat'") &&
  srv.includes("image: 'images/banana_cat_gos.jpg'") &&
  srv.includes("id: 'starfield_domain'") &&
  srv.includes("id: 'star_thrust'") &&
  srv.includes("id: 'midnight_slash'") &&
  srv.includes("id: 'moonfall'"));
report('B2 三处注册（定义/商店/AI池）',
  srv.includes("'banana_cat': { id: 'banana_cat'") &&
  srv.includes("{ id: 'banana_cat', name: 'GOS会长香蕉猫'") &&
  /AI_CHAR_POOL = \[[^\]]*'banana_cat'/.test(srv));
report('B3 血量特例（45不被×1.5，v33.96 含 lidie1）',
  /def\.id === 'chara' \|\| def\.id === 'tv_yi' \|\| def\.id === 'banana_cat' \|\| def\.id === 'puffer_joe' \|\| def\.id === 'mustard' \|\| def\.id === 'snake_him' \|\| def\.id === 'ssr' \|\| def\.id === 'lidie3' \|\| def\.id === 'lidie1' \|\| def\.id === 'null_lord' \|\| def\.id === 'dread_lord'( \|\| def\.id === 'time_traveler')?( \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT/.test(srv));
report('B4 被动·昼夜普攻 + 寂夜叠层',
  srv.includes('function bcBasicAttackDamage(state)') &&
  srv.includes('function bcAddSilentNight(state, target, amount)') &&
  srv.includes("player.characterId === 'banana_cat'") &&
  srv.includes('bcAddSilentNight(state, target, 1)'));
report('B5 寂夜被暴击率+5%/层（最多5层）',
  srv.includes('Math.max(0, Math.min(5, before + (amount || 1)))') &&
  srv.includes('attackCritRate += bcMarks * 0.05') &&
  srv.includes('bcSnStacksForArmor * 0.05'));
report('B6 星辰领域（6格 +20%/-5% + 2层寂夜 + 星爆20无视护甲 + 5小回合）',
  srv.includes("case 'starfield_domain':") &&
  srv.includes('var bcDomainTurns = 5;') &&
  srv.includes('radius: 6, turnsLeft: bcDomainTurns') &&
  srv.includes('bcAddSilentNight(state, t, 2)') &&
  srv.includes('baseDamage = Math.round(baseDamage * 1.2)') &&
  srv.includes('baseDamage = Math.max(1, Math.round(baseDamage * 0.95))') &&
  srv.includes("skillId: 'starfield_domain', element: 'nature', ignoreArmor: true, noPveAmp: true"));
report('B7 星辰突刺（方向位移 + 落点1格2伤 + 每层寂夜追加）',
  srv.includes("case 'star_thrust':") &&
  srv.includes("message: '请选择星辰突刺的位移方向（点击3格内落点）'") &&
  srv.includes('var stHits = 1 + stStacks;') &&
  srv.includes("charaHit(room, state, player, stTarget, 2"));
report('B8 午夜斩击（20段+最后3伤击飞+2道5伤剑气）',
  srv.includes("case 'midnight_slash':") &&
  srv.includes('for (var msI = 0; msI < 20; msI++)') &&
  srv.includes('var msDmg = msLast ? 3 : 2;') &&
  srv.includes("type: 'disable_attack', duration: 1, canCleanse: true, label: '击飞'") &&
  srv.includes('charaHit(room, state, player, msTarget, 5'));
report('B9 月辉坠星（8陨石10~15伤无视护甲）',
  srv.includes("case 'moonfall':") &&
  srv.includes('for (var mfI = 0; mfI < 8; mfI++)') &&
  (srv.includes('var mfDmg = 10 + Math.floor(Math.random() * 6)') || srv.includes('var mfRoll = bcPveRoll(state, player, 10, 15);') || srv.includes('Math.round(13 * mfAmp)')) &&
  srv.includes("element: 'nature', ignoreArmor: true"));
report('B10 A营联动（我方有A营全员闪避+防御5%）',
  srv.includes('function bcTeamHasACamp(state, owner)') &&
  srv.includes("bcTeamHasACamp(state, target) && isSameTeam(state, target, attacker) === false") &&
  srv.includes('Math.random() < 0.05') &&
  srv.includes('effArmor = Math.round(effArmor * 1.05)'));
report('B11 AI 会用香蕉猫技能',
  srv.includes("'starfield_domain': 1") &&
  srv.includes("case 'starfield_domain':") &&
  srv.includes("case 'moonfall':"));

// C Chara 大招改造
report('C1 大招不再设置冻结（不可达分支）',
  srv.includes('if (false && room && player) {') &&
  srv.includes('v33.49：大招不再冻结时间'));
report('C2 落斩给目标加真正生效的定身 pve_root',
  srv.includes("victim.effects.push({ type: 'pve_root', duration: 2, source: 'chara_genocide', label: '屠杀·定身' })"));

// D PVE 百分比伤害
report('D1 applyDamage noPveAmp 开关（仅 PVE 生效）',
  srv.includes("var pctNoAmp = !!opts.noPveAmp && !!(state && state.mode === 'pve') &&") &&
  srv.includes('!(state && state.__ultAmpActive) && !opts.ultAmp;') &&
  (srv.includes('!opts.noLevelAmp && !pctNoAmp') || srv.includes('!opts.noLevelAmp && !ampSkip') ||
   srv.includes('!opts.noLevelAmp && !opts.summonAttack && !ampSkip')) &&
  (srv.includes('attacker.__skillDamageActive && !pctNoAmp') || srv.includes('attacker.__skillDamageActive && !ampSkip')) &&
  (srv.includes('(attacker.damageAmp || 0) > 0 && !pctNoAmp') || srv.includes('(attacker.damageAmp || 0) > 0 && !ampSkip')) &&
  (srv.includes('potionAtkBuff.turns > 0 && !opts.noPotionAmp && !pctNoAmp') || srv.includes('potionAtkBuff.turns > 0 && !opts.noPotionAmp && !ampSkip')));
report('D2 chara 二段斩击 + 大招 + 罪烨二技能均标记 noPveAmp',
  srv.includes("damageOpts: { noPveAmp: true }") &&
  srv.includes("let abCapOpts = { element: 'fire', noPveAmp: true };"));

// E 前端白名单与特效
report('E1 前端技能图标/名称/提示',
  game.includes("'starfield_domain': '🌌'") &&
  game.includes("'moonfall': '☄️'") &&
  game.includes("'star_thrust': '星辰突刺'") &&
  game.includes('skillId === \'star_thrust\''));
report('E2 前端白名单（午夜斩击选敌，星辰突刺选落点）',
  /'blink_strike', 'midnight_slash'[^\]]*\]/.test(game) &&
  /dimensional_slash', 'midnight_slash'[^\]]*\]/.test(game) &&
  game.includes('function highlightSkillTargets'));
report('E3 前端特效函数 + 事件分发',
  game.includes('function playBananaCatFx(d)') &&
  game.includes('playBananaCatFx(msg.data);') &&
  game.includes("event === 'bc_meteor'") &&
  css.includes('.bc-meteor') && css.includes('.bc-domain-ring') && css.includes('bcMidnightSlash'));

/* ---------- 运行时验证 ---------- */
let sandbox = { console, Math, Date, setTimeout, clearTimeout, setInterval, clearInterval };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
try {
  vm.createContext(sandbox);
  vm.runInContext(srv, sandbox, { filename: 'local-server.js' });
} catch (e) {
  report('R0 local-server.js 可加载', false, e.message);
}
const T = sandbox.__LOCAL_SERVER_TEST || (sandbox.LocalGameServer && sandbox.LocalGameServer._test) || null;
// 定位测试导出对象
const testObj = T || (function () {
  try { return vm.runInContext('typeof __LOCAL_SERVER_TEST !== "undefined" ? __LOCAL_SERVER_TEST : null', sandbox); }
  catch (e) { return null; }
})();

if (testObj) {
  // 八时段轮换：1=早晨，7=午夜，9=早晨
  report('R1 八时段轮换',
    testObj.dayNightAt(1) === 'morning' && testObj.dayNightAt(6) === 'ziye' &&
    testObj.dayNightAt(7) === 'midnight' && testObj.dayNightAt(8) === 'dawn' &&
    testObj.dayNightAt(9) === 'morning' && testObj.DAY_NIGHT_CYCLE === 8);
  // 八时段普攻伤害：早晨5 → 午夜15
  var stDay = { dayNight: { id: 'morning' }, turnProgress: 0 };
  var stNight0 = { dayNight: { id: 'ziye' }, turnProgress: 5 };
  var stNightMid = { dayNight: { id: 'midnight' }, turnProgress: 6 };
  report('R2 八时段普攻 5→15',
    testObj.bcBasicAttackDamage(stDay) === 5 &&
    testObj.bcBasicAttackDamage(stNight0) === 12 &&
    testObj.bcBasicAttackDamage(stNightMid) === 15);
  // 寂夜叠层上限5
  var target = { alive: true, effects: [] };
  var fakeState = { log: [] };
  for (var i = 0; i < 8; i++) testObj.bcAddSilentNight(fakeState, target, 1);
  report('R3 寂夜最多5层',
    testObj.bcSilentNightStacks(target) === 5 &&
    target.effects[0].totalApplied === 8);
  // 角色注册
  var defs = testObj.CHARACTER_DEFINITIONS;
  report('R4 角色定义生效（血45攻5甲3距2）',
    !!defs && !!defs.banana_cat &&
    defs.banana_cat.hp === 45 && defs.banana_cat.attack === 5 &&
    defs.banana_cat.armor === 3 && defs.banana_cat.attackRange === 2);
  report('R5 AI池含香蕉猫', testObj.AI_CHAR_POOL.indexOf('banana_cat') >= 0);
} else {
  report('R* 测试导出对象定位', false, '未找到 _test 导出');
}

console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
