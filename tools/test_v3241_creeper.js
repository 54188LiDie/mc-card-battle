// v32.41 苦力怕 专项测试：源码断言(S) + 运行时(U，纯Node + _test钩子)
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
const imgA = fs.existsSync(path.join(ROOT, 'mobile-app/www/images/creeper.jpg'));
const imgB = fs.existsSync(path.join(ROOT, 'mobile-app/www/images/creeper_charged.jpg'));

// ============ S 系列：源码 ============
report('S1 版本号 bump（local-server?v=68 / game?v=84 / board.css?v=56 / sw 1.3.25x）',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('css/board.css?v=124') && /1.3.2[5-9][0-9]/.test(fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8')));
report('S2 角色定义：苦力怕 法师 攻1血20甲2距2 + 三技能 + 大招魂移 + 双贴图',
  serverSrc.includes("'creeper': { id: 'creeper', name: '苦力怕', rarity: 'rare', icon: '💥', class: '法师'") &&
  serverSrc.includes("hp: 20, maxHp: 20, attack: 1") && serverSrc.includes('armor: 2, skill:') &&
  serverSrc.includes("attackRange: 2") &&
  serverSrc.includes("id: 'creeper_copy'") && serverSrc.includes("id: 'creeper_vanish'") &&
  serverSrc.includes("id: 'creeper_blast'") && serverSrc.includes("id: 'creeper_soul_swap'") &&
  serverSrc.includes("image: 'images/creeper.jpg'") && imgA && imgB);
report('S3 AI三处：AI_CHAR_POOL / 商店列表 / 射程表 + 优先级表',
  /'wanderer', 'creeper', 'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king'(, 'sans')?(, 'chara')?(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(serverSrc) &&
  serverSrc.includes("id: 'creeper', name: '苦力怕', rarity: 'rare', icon: '💥', price: 200") &&
  serverSrc.includes("'creeper_copy': 2, 'creeper_vanish': 0, 'creeper_blast': 0, 'creeper_soul_swap': 0") &&
  serverSrc.includes("'creeper_copy': 2, 'creeper_blast': 1, 'creeper_vanish': 3, 'creeper_soul_swap': 4"));
report('S4 复制：creeper_clone 召唤（与本体同名同图，敌人无法分辨）+ 每小回合自爆 AI',
  /case 'creeper_copy': \{[\s\S]{0,2200}type: 'creeper_clone'/.test(serverSrc) &&
  /case 'creeper_copy': \{[\s\S]{0,2400}name: player\.name/.test(serverSrc) &&
  serverSrc.includes("summon.type === 'creeper_clone'") &&
  /summon\.type === 'spirit_archer' \|\| summon\.type === 'creeper_clone'/.test(serverSrc) &&
  /summon\.type === 'creeper_clone'\) \{[\s\S]{0,600}creeperExplode/.test(serverSrc));
report('S5 隐匿：vanish 效果 + isVanished/clearVanish + 受伤显形 + 普攻/单体技能守卫 + 倒计时',
  serverSrc.includes("function isVanished(unit)") && serverSrc.includes("function clearVanish(room, state, unit, reason)") &&
  /if \(target && damage > 0 && isVanished\(target\)\)/.test(serverSrc) &&
  /if \(target\.id !== player\.id && isVanished\(target\)\)/.test(serverSrc) &&
  serverSrc.includes("singleTargetSkills.includes(skillId)") &&
  /if \(e\.type === 'vanish'\) \{[\s\S]{0,160}e\.duration--;/.test(serverSrc));
report('S6 自爆：扣当前一半血量 + 2格内敌人20爆炸(火)伤害',
  /case 'creeper_blast': \{[\s\S]{0,700}Math\.floor\(player\.hp \/ 2\)/.test(serverSrc) &&
  serverSrc.includes("function creeperExplode(room, state, owner, origin, opts)") &&
  /creeperExplode[\s\S]{0,900}element: 'fire'/.test(serverSrc));
report('S7 魂移：与复制体换位 + 恢复10生命',
  /case 'creeper_soul_swap': \{[\s\S]{0,800}player\.position = \{ x: swX, y: swY \}/.test(serverSrc) &&
  /case 'creeper_soul_swap': \{[\s\S]{0,1200}Math\.min\(10, player\.maxHp - player\.hp\)/.test(serverSrc));
report('S8 被动闪电苦力怕：电磁伤害触发 + 爆炸+10 + 快照字段 + 立绘切换',
  /opts\.element === 'lightning' && target\.characterId === 'creeper'/.test(serverSrc) &&
  /function creeperBlastDamage\(owner\) \{[\s\S]{0,200}const base = 20 \+ \(owner && owner\.chargedCreeper \? 10 : 0\);/.test(serverSrc) &&
  /function creeperBlastDamage\(owner\) \{[\s\S]{0,400}Math\.round\(base \* 1\.2\)/.test(serverSrc) &&
  (serverSrc.match(/chargedCreeper: gp\.chargedCreeper \|\| false,/g) || []).length >= 2 &&
  serverSrc.includes("function resolveCharacterImage(gp)") &&
  serverSrc.includes("if (gp.character && gp.character.id === 'creeper' && gp.chargedCreeper) return 'images/creeper_charged.jpg';"));
report('S9 前端六处：魂移选格 / 复制体高亮 / 图标名 / 音效 / 特效 / 状态chip / 隐匿半透明',
  gameSrc.includes("skillId === 'frost_fall' || skillId === 'creeper_soul_swap'") &&
  /if \(skillId === 'creeper_soul_swap'\) \{[\s\S]{0,300}creeper_clone/.test(gameSrc) &&
  gameSrc.includes("'creeper_blast': '自爆'") && gameSrc.includes("case 'creeper_blast': AudioSystem.play('explosionBig')") &&
  gameSrc.includes("case 'creeper_vanish':") && gameSrc.includes("'vanish':           ['👻', '隐匿']") &&
  gameSrc.includes('vanish-active') && gameSrc.includes("p.chargedCreeper"));
report('S10 CSS：隐匿棋子 + 复制体格子闪光',
  cssSrc.includes('.piece.vanish-active') && cssSrc.includes('.board-cell.creeper-copy-flash') &&
  cssSrc.includes('@keyframes creeperCopyFlash'));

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
  const room = { id: 'r1', mode: '1v1', players: [{ name: 'A', characterId: 'creeper' }, { name: 'B', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  me.characterId = 'creeper'; me.character = T.createCharacterTemplate('creeper');
  foe.characterId = 'steve'; foe.character = T.createCharacterTemplate('steve');
  // 测试环境重铺苦力怕属性
  const def = T.CHARACTER_DEFINITIONS.creeper;
  me.maxHp = def.hp; me.hp = def.hp; me.attack = def.attack; me.armor = def.armor; me.attackRange = def.attackRange;
  return { room, state, me, foe };
}
function cleanup(st, me, foe) {
  [me, foe].forEach(p => { p.damageAmp = 0; p.chargeLevel = 0; p.effects = []; p.conductive = 0; p.rage = 0; p.gold = 0; });
  st.elemHitCounters = {}; st._elemHitThisTurn = {}; st._elemBurstTurn = -1;
  (st.summons || []).forEach(s => { s.effects = []; });
  if (st.board) st.board.forEach(row => row.forEach(c => { if (c) c.effect = null; }));
}
function resetCd(p, ids) { p.skillCooldowns = p.skillCooldowns || {}; ids.forEach(id => { p.skillCooldowns[id] = 0; }); }

try {
  const { room, state, me, foe } = mkRoom();
  me.position = { x: 4, y: 4 }; foe.position = { x: 6, y: 6 };
  state.currentPlayerIndex = 0;
  state.summons = [];

  report('U1 属性：攻1/血20/甲2/距2',
    me.attack === 1 && me.maxHp === 20 && me.armor === 2 && me.attackRange === 2,
    { atk: me.attack, hp: me.maxHp, armor: me.armor, range: me.attackRange });

  // U2 复制：同名同图复制体
  resetCd(me, ['creeper_copy']);
  T.handleUseSkill(room, me, { skillId: 'creeper_copy' });
  let clones = (state.summons || []).filter(s => s.type === 'creeper_clone' && s.ownerId === me.id);
  const c1 = clones[0];
  report('U2 复制：召唤1个复制体（同名同图、距本体≤2格）',
    clones.length === 1 && c1 && c1.name === me.name && c1.image === 'images/creeper.jpg' &&
    c1.isClone === true && c1.charId === 'creeper' &&
    (Math.abs(c1.position.x - 4) + Math.abs(c1.position.y - 4)) <= 2,
    { clones: clones.length, c1: c1 && { name: c1.name, img: c1.image, pos: c1.position } });

  // U3 复制上限 2
  resetCd(me, ['creeper_copy']);
  T.handleUseSkill(room, me, { skillId: 'creeper_copy' });
  resetCd(me, ['creeper_copy']);
  try { T.handleUseSkill(room, me, { skillId: 'creeper_copy' }); } catch (e) { /* ws 为空时 send 可能抛，忽略 */ }
  clones = (state.summons || []).filter(s => s.type === 'creeper_clone' && s.ownerId === me.id);
  report('U3 复制上限：最多同时2个复制体', clones.length === 2, { n: clones.length });

  // U4 自爆：扣一半血 + 2格内20爆炸伤害（3格外不受影响）
  cleanup(state, me, foe);
  me.hp = 20; me.maxHp = 20; me.position = { x: 4, y: 4 };
  foe.position = { x: 4, y: 6 }; foe.hp = 100; foe.maxHp = 100; foe.armor = 0; foe.effects = [];
  resetCd(me, ['creeper_blast']);
  T.handleUseSkill(room, me, { skillId: 'creeper_blast' });
  const nearOk = me.hp === 10 && foe.hp === 80;
  // 3格外不受影响
  cleanup(state, me, foe);
  me.hp = 20; me.maxHp = 20; me.position = { x: 2, y: 2 };
  foe.position = { x: 2, y: 5 }; foe.hp = 100; foe.armor = 0; foe.effects = [];
  resetCd(me, ['creeper_blast']);
  T.handleUseSkill(room, me, { skillId: 'creeper_blast' });
  report('U4 自爆：损失10生命，2格内敌人-20，3格外不受影响',
    nearOk && foe.hp === 100, { nearOk, foe: foe.hp, me: me.hp });

  // U5 隐匿 + 受伤显形
  cleanup(state, me, foe);
  me.hp = 20;
  resetCd(me, ['creeper_vanish']);
  T.handleUseSkill(room, me, { skillId: 'creeper_vanish' });
  const vanished = T.isVanished(me);
  T.applyDamage(me, 5, state, foe, { element: 'fire' });
  report('U5 隐匿：进入隐匿（不可被指定），受到伤害立即显形',
    vanished === true && T.isVanished(me) === false && me.hp === 17, // 5 - 护甲2 = 3
    { vanished, after: T.isVanished(me), hp: me.hp });

  // U6 魂移：换位 + 回10血
  cleanup(state, me, foe);
  me.hp = 8; me.maxHp = 20; me.position = { x: 4, y: 4 };
  const cloneForSwap = (state.summons || []).find(s => s.type === 'creeper_clone' && s.ownerId === me.id);
  cloneForSwap.position = { x: 5, y: 5 };
  resetCd(me, ['creeper_soul_swap']);
  T.handleUseSkill(room, me, { skillId: 'creeper_soul_swap', targetX: 5, targetY: 5 });
  report('U6 魂移：与复制体换位 + 恢复10生命',
    me.position.x === 5 && me.position.y === 5 && cloneForSwap.position.x === 4 && cloneForSwap.position.y === 4 && me.hp === 18,
    { me: me.position, clone: cloneForSwap.position, hp: me.hp });

  // U7 被动：电磁伤害 → 闪电苦力怕（爆炸+10）
  cleanup(state, me, foe);
  me.chargedCreeper = false; me.hp = 20;
  T.applyDamage(me, 4, state, foe, { element: 'lightning' });
  const chargedDmg = T.creeperBlastDamage(me);
  report('U7 被动：受电磁伤害化身闪电苦力怕，爆炸伤害 20→30',
    me.chargedCreeper === true && chargedDmg === 30, { charged: me.chargedCreeper, dmg: chargedDmg });

  // U8 闪电苦力怕自爆 = 30伤害
  cleanup(state, me, foe);
  me.hp = 20; me.maxHp = 20; me.position = { x: 4, y: 4 };
  foe.position = { x: 4, y: 5 }; foe.hp = 100; foe.armor = 0; foe.effects = [];
  resetCd(me, ['creeper_blast']);
  T.handleUseSkill(room, me, { skillId: 'creeper_blast' });
  report('U8 闪电苦力怕自爆：30爆炸伤害', foe.hp === 70, { foe: foe.hp, me: me.hp });

  // U9 复制体自动自爆（processSummonsAtTurnStart）
  cleanup(state, me, foe);
  const autoClone = (state.summons || []).find(s => s.type === 'creeper_clone' && s.ownerId === me.id && s.hp > 0);
  autoClone.hp = 5; autoClone.position = { x: 5, y: 5 };
  foe.position = { x: 5, y: 6 }; foe.hp = 100; foe.armor = 0; foe.effects = [];
  me.position = { x: 0, y: 0 };
  const beforeCloneHp = foe.hp;
  T.processSummonsAtTurnStart(room, state);
  const cloneGone = !(state.summons || []).some(s => s.id === autoClone.id);
  report('U9 复制体自动自爆：残血被贴脸时引爆并消失',
    cloneGone && foe.hp < beforeCloneHp, { gone: cloneGone, foe: foe.hp, before: beforeCloneHp });

  // U10 AI 池
  report('U10 AI 池包含苦力怕', T.AI_CHAR_POOL ? T.AI_CHAR_POOL.includes('creeper') : /'creeper', 'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king'(, 'sans')?(, 'chara')?(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(serverSrc));
} catch (e) {
  report('U 运行时异常', false, String(e && e.message || e));
}

console.log('');
console.log('========== v32.41 苦力怕专项: ' + pass + '/' + (pass + fail) + ' ==========');
process.exit(fail > 0 ? 1 : 0);
