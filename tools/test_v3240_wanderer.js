// v32.40 流浪者 专项测试：源码断言(S) + 运行时(U，纯Node + _test钩子)
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/board.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const imgOk = fs.existsSync(path.join(ROOT, 'mobile-app/www/images/wanderer.jpg'));

// ============ S 系列：源码 ============
report('S1 版本号 bump（local-server?v=68 / game?v=84 / board.css?v=56 / sw 1.3.25x）',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('css/board.css?v=124') && serverSrc && /1.3.2[5-9][0-9]/.test(fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8')));
report('S2 角色定义：流浪者 射手 epic 攻3血40甲1距4 + 三技能 + 大招落霜 + 贴图',
  serverSrc.includes("'wanderer': { id: 'wanderer', name: '流浪者', rarity: 'epic', icon: '🧥', class: '射手'") &&
  serverSrc.includes("id: 'slow_arrow'") && serverSrc.includes("id: 'wanderer_cloak'") &&
  serverSrc.includes("id: 'fine_snow'") && serverSrc.includes("id: 'frost_fall'") &&
  serverSrc.includes("image: 'images/wanderer.jpg'") && imgOk);
report('S3 AI三处：AI_CHAR_POOL / 商店列表 / AI_SKILL_PRIORITY + getSkillRange',
  /'druid', 'wanderer', 'creeper', 'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king'(, 'sans')?(, 'chara')?(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(serverSrc) && serverSrc.includes("id: 'wanderer', name: '流浪者', rarity: 'epic', icon: '🧥', price: 250") &&
  serverSrc.includes("'slow_arrow': 1, 'fine_snow': 2, 'frost_fall': 3, 'wanderer_cloak': 4") &&
  serverSrc.includes("'slow_arrow': 4, 'fine_snow': 4, 'frost_fall': 4"));
report('S4 缓慢之箭：4格内所有敌方目标5冰伤+减速1（move_restricted）',
  serverSrc.includes("case 'slow_arrow': {") && serverSrc.includes("applyDamage(t, 5, state, player, { element: 'ice' })") &&
  serverSrc.includes("applySlowUnit(room, state, t, 1, '【缓慢之箭】')"));
report('S5 流浪斗篷：cloak_immune 免疫下一次普攻（resolveAttackDamage 入口拦截）+ 获得一张闪',
  serverSrc.includes("e.type === 'cloak_immune'") &&
  /function resolveAttackDamage\(room, state, player, target\) \{[\s\S]{0,600}cloak_immune/.test(serverSrc) &&
  /case 'wanderer_cloak': \{[\s\S]{0,900}c\.id === 'dodge'/.test(serverSrc));
report('S6 细雪：4格内单体10冰伤+减速3回合',
  serverSrc.includes("applyDamage(fsTarget, 10, state, player, { element: 'ice' })") &&
  serverSrc.includes("applySlowUnit(room, state, fsTarget, 3, '【细雪】')"));
report('S7 落霜：4格内地块，周围2格领域持续4回合，每大回合15冰伤+减速2（tickFrostZones 挂 tickIceShards 后）',
  /case 'frost_fall': \{[\s\S]{0,1200}state\.frostZones\.push\(\{ x: ffX, y: ffY, turnsLeft: 4, casterId: player\.id \}\)/.test(serverSrc) &&
  /function tickFrostZones\(room, state\) \{[\s\S]{0,900}frostZoneStrike/.test(serverSrc) &&
  /tickIceShards\(room, state\);\r?\n[\s\S]{0,200}tickFrostZones\(room, state\);/.test(serverSrc));
report('S8 广播白名单两处：frostZones（game_start + game_update）',
  (serverSrc.match(/frostZones: (room\.)?state\.frostZones \|\| \[\],/g) || []).length >= 2);
report('S9 前端六处：frost_fall选格/fine_snow选棋子/highlight/图标名/特效/音效 + 落霜渲染',
  gameSrc.includes("skillId === 'frost_fall' || skillId === 'creeper_soul_swap'") &&
  gameSrc.includes("|| skillId === 'flame_slash' || skillId === 'fine_snow' || skillId === 'ash_burn' ||") &&
  gameSrc.includes("if (skillId === 'frost_fall') {") && gameSrc.includes("if (skillId === 'fine_snow') {") &&
  gameSrc.includes("'slow_arrow': '缓慢之箭'") && gameSrc.includes("case 'frost_fall': AudioSystem.play('freeze')") &&
  gameSrc.includes('function renderFrostZones') && gameSrc.includes('.frost-zone'));
report('S10 CSS：落霜领域样式 + 状态chip（cloak_immune🧥 / move_restricted⛓️复用）',
  cssSrc.includes('.board-cell.frost-zone') && cssSrc.includes('frostZonePulse') &&
  gameSrc.includes("'cloak_immune':     ['🧥', '斗篷']"));

// ============ U 系列：运行时 ============
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
// 固定种子 PRNG：战斗结算里的暴击/闪避用 Math.random 掷点，不固定会导致 U 系列偶发 flake
(function () {
  let s = 20261101;
  Math.random = function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
})();
eval(fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8'));
const T = window.LocalGameServer._test;

function mkRoom() {
  const room = { id: 'r1', mode: '1v1', players: [{ name: 'A', characterId: 'wanderer' }, { name: 'B', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  me.characterId = 'wanderer'; me.character = T.createCharacterTemplate('wanderer');
  foe.characterId = 'steve'; foe.character = T.createCharacterTemplate('steve');
  return { room, state, me, foe };
}
function cleanup(st) {
  st.players.forEach(p => { p.damageAmp = 0; p.chargeLevel = 0; p.attack = p.character ? p.attack : p.attack; p.effects = []; p.conductive = 0; });
  (st.summons || []).forEach(s => { s.effects = []; });
}

try {
  const { room, state, me, foe } = mkRoom();
  // 测试环境：createGameState 已固化初始属性（steve），手动重铺流浪者模板属性（真实对局由 createGameState 读取定义自动生效）
  me.maxHp = T.CHARACTER_DEFINITIONS.wanderer.hp; me.hp = me.maxHp;
  me.armor = T.CHARACTER_DEFINITIONS.wanderer.armor; me.attackRange = T.CHARACTER_DEFINITIONS.wanderer.attackRange;
  report('U1 属性：攻3/血40/甲1/距4（定义值）',
    T.CHARACTER_DEFINITIONS.wanderer.attack === 3 && T.CHARACTER_DEFINITIONS.wanderer.hp === 40 &&
    T.CHARACTER_DEFINITIONS.wanderer.armor === 1 && T.CHARACTER_DEFINITIONS.wanderer.attackRange === 4 &&
    me.attack === 3 && me.maxHp === 40 && me.armor === 1 && me.attackRange === 4,
    { def: T.CHARACTER_DEFINITIONS.wanderer });

  // U2 缓慢之箭：4格内所有敌人 5冰伤+减速1
  me.position = { x: 4, y: 4 }; foe.position = { x: 4, y: 2 }; foe.hp = 100; foe.maxHp = 100; foe.effects = []; foe.armor = 0;
  state.currentPlayerIndex = 0;
  T.handleUseSkill(room, me, { skillId: 'slow_arrow' });
  report('U2 缓慢之箭：5冰伤+减速1回合', foe.hp === 95 && (foe.effects || []).some(e => e.type === 'move_restricted' && e.duration === 1),
    { hp: foe.hp, fx: (foe.effects || []).map(e => e.type + ':' + e.duration) });

  // U3 流浪斗篷：免疫下一次普攻 + 获得一张闪
  const handBefore = me.hand.length;
  T.handleUseSkill(room, me, { skillId: 'wanderer_cloak' });
  const hasCloak = (me.effects || []).some(e => e.type === 'cloak_immune');
  const gotDodge = me.hand.length === handBefore + 1 && me.hand[me.hand.length - 1].id === 'dodge';
  const dmgBefore = foe.hp;
  me.position = { x: 4, y: 3 }; foe.position = { x: 4, y: 2 };
  T.resolveAttackDamage(room, state, foe, me); // foe 普攻 me → 被斗篷挡下
  report('U3 流浪斗篷：免疫下一次普攻+获得闪（免疫消耗后恢复受伤）', hasCloak && gotDodge && me.hp === me.maxHp,
    { cloak: hasCloak, dodge: gotDodge, hp: me.hp });
  // 免疫已消耗：再挨打正常扣血
  foe.attack = 5; foe.chargeLevel = 0; foe.effects = []; foe.damageAmp = 0;
  T.resolveAttackDamage(room, state, foe, me);
  report('U4 免疫消耗后普攻正常生效', me.hp < me.maxHp, { hp: me.hp, max: me.maxHp });
  cleanup(state);

  // U5 细雪：10冰伤+减速3
  me.position = { x: 4, y: 4 }; foe.position = { x: 5, y: 5 }; foe.hp = 100; foe.effects = []; foe.armor = 0;
  T.handleUseSkill(room, me, { skillId: 'fine_snow', targetX: 5, targetY: 5 });
  report('U5 细雪：10冰伤+减速3回合', foe.hp === 90 && (foe.effects || []).some(e => e.type === 'move_restricted' && e.duration === 3),
    { hp: foe.hp, fx: (foe.effects || []).map(e => e.type + ':' + e.duration) });

  // U6 落霜：立即第一轮15冰伤+领域建立
  foe.hp = 100; foe.effects = []; foe.position = { x: 5, y: 5 };
  T.handleUseSkill(room, me, { skillId: 'frost_fall', targetX: 5, targetY: 5 });
  const zone = (state.frostZones || []).find(z => z.x === 5 && z.y === 5);
  report('U6 落霜：领域建立(turnsLeft=4)+首轮15冰伤+减速2', !!zone && zone.turnsLeft === 4 && foe.hp === 85 &&
    (foe.effects || []).some(e => e.type === 'move_restricted' && e.duration === 2),
    { zone: zone && zone.turnsLeft, hp: foe.hp });

  // U7 落霜大回合 tick：每大回合再降一轮并倒计时
  const hpBefore = foe.hp;
  T.tickFrostZones(room, state);
  report('U7 落霜tick：再15伤+领域倒计时3', foe.hp === hpBefore - 15 && zone.turnsLeft === 3,
    { hp: foe.hp, turnsLeft: zone.turnsLeft });

  // U8 减速期间移动范围=1
  foe.effects = [{ type: 'move_restricted', duration: 2 }];
  const slowRange = T.getEffectiveMoveRange ? T.getEffectiveMoveRange(foe, state) : null;
  report('U8 减速(move_restricted)移动范围=1', slowRange === 1, { slowRange });
} catch (e) {
  report('U 运行时异常', false, String(e && e.message || e));
}

console.log('');
console.log('========== v32.40 流浪者专项: ' + pass + '/' + (pass + fail) + ' ==========');
process.exit(fail > 0 ? 1 : 0);
