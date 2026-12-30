/* v1.0 专项：死灵骑士 + Him（动画人生） + 恐惧魔王地狱空间 5 回合限制
 * 用法: node tools/test_v1_0_chars.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const au = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');

/* ===== A. 注册、贴图与数值 ===== */
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;
const DEFS = window.CHARACTER_DEFINITIONS;
const shop = T.getShopCharacters({ ownedCharacters: ['steve'] });
const nk = DEFS.necro_knight, him = DEFS.him_anim;

report('A1 三处注册 + 贴图文件 + 语音库',
  !!nk && !!him &&
  shop.some(c => c.id === 'necro_knight' && c.class === '刺客/战士') &&
  shop.some(c => c.id === 'him_anim' && c.class === '法师') &&
  T.AI_CHAR_POOL.includes('necro_knight') && T.AI_CHAR_POOL.includes('him_anim') &&
  nk.image === 'images/necro_knight.webp' && him.image === 'images/him_anim.webp' &&
  fs.existsSync(path.join(WWW, 'images', 'necro_knight.webp')) &&
  fs.existsSync(path.join(WWW, 'images', 'him_anim.webp')) &&
  au.includes('necro_knight:') && au.includes('him_anim:'));

report('A2 死灵骑士数值 攻4/血55/甲3/距1 + 技能 CD 2/2/2 + 大招 CD6',
  nk.class === '刺客/战士' && nk.attack === 4 && nk.hp === 55 && nk.maxHp === 55 && nk.armor === 3 && nk.attackRange === 1 &&
  nk.abilities.map(a => a.id + ':' + a.cd).join(',') === 'nk_death_blade:2,nk_phantom_charge:2,nk_soul_recall:2' &&
  nk.ultimate.id === 'nk_soul_liberation' && nk.ultimate.cd === 6);

report('A3 Him（动画人生）数值 攻5/血60/甲2/距3 + 技能 CD 3/5/7 + 大招无CD',
  him.class === '法师' && him.attack === 5 && him.hp === 60 && him.maxHp === 60 && him.armor === 2 && him.attackRange === 3 &&
  him.abilities.map(a => a.id + ':' + a.cd).join(',') === 'him_lightning:3,him_thunder_fall:5,him_undead_legion:7' &&
  him.ultimate.id === 'him_god_will' && him.ultimate.cd === 0);

report('A4 实战模板不吃全局血量倍率（55/60 精确）',
  T.createCharacterTemplate('necro_knight').hp === 55 && T.createCharacterTemplate('him_anim').hp === 60);

function mkDuel(meId, foeId) {
  const mk = (id) => T.buildPveAllyCharacter({ id: id, star: 6, level: 1 });
  const room = {
    id: 'r10_' + Math.random().toString(36).slice(2), mode: 'pve',
    players: [
      { name: '我', characterId: meId, character: mk(meId) },
      { name: '敌1', characterId: foeId || 'alex', character: mk(foeId || 'alex') },
      { name: '敌2', characterId: foeId || 'alex', character: mk(foeId || 'alex') },
      { name: '友', characterId: 'steve', character: mk('steve') },
      { name: '远敌', characterId: foeId || 'alex', character: mk(foeId || 'alex') }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 2 }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1], near = state.players[2], ally = state.players[3], far = state.players[4];
  [me, foe, near, ally, far].forEach((p, i) => { p.id = 'p' + i; });
  me.team = 0; ally.team = 0; foe.team = 1; near.team = 1; far.team = 1;
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 2, y: 2 };
  foe.position = { x: 3, y: 2 };    // 距1
  near.position = { x: 3, y: 3 };   // 距2
  ally.position = { x: 1, y: 2 };   // 友军距1
  far.position = { x: 6, y: 6 };    // 距8
  state.players.forEach(p => {
    p.hp = 500; p.maxHp = 500; p.shield = 0; p.armor = 0; p.effects = [];
    p.pveAllyDodgeRate = 0; p.pveCardDmgDouble = false; p.__noSkillCrit = true;
    p.damageAmp = 0; p.skillDamageMult = 1; p.pveAtkMul = 1;
  });
  me.skillCooldowns = {};
  state.currentPlayerId = me.id;
  state.currentPlayerIndex = 0;
  state.weather = null;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  return { room, state, me, foe, near, ally, far };
}

/* ===== B. 死灵骑士技能 ===== */
{
  const c = mkDuel('necro_knight');
  const f0 = c.foe.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'nk_death_blade', targetX: 3, targetY: 2 });
  report('B1 亡灵之刃：3格内地块投刃，格上敌人7伤并标记地块，CD2',
    f0 - c.foe.hp === 7 && c.state.undeadBlades['3,2'] &&
    c.state.undeadBlades['3,2'].ownerId === c.me.id && c.me.skillCooldowns.nk_death_blade === 2,
    { dmg: f0 - c.foe.hp, blades: Object.keys(c.state.undeadBlades || {}), cd: c.me.skillCooldowns.nk_death_blade });
}
{
  const c = mkDuel('necro_knight');
  c.foe.position = { x: 3, y: 2 }; // 距1
  c.near.position = { x: 5, y: 2 }; // 落点(4,2)前方1格
  const f0 = c.foe.hp, n0 = c.near.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'nk_phantom_charge', targetX: 4, targetY: 2 });
  report('B2 幽灵冲锋：位移3格内并在落点前方投刃7伤',
    c.me.position.x === 4 && c.me.position.y === 2 &&
    f0 === c.foe.hp && n0 - c.near.hp === 7 && c.state.undeadBlades['5,2'],
    { pos: c.me.position, foeDmg: f0 - c.foe.hp, nearDmg: n0 - c.near.hp, blades: Object.keys(c.state.undeadBlades || {}) });
}
{
  const c = mkDuel('necro_knight');
  c.state.undeadBlades = { '0,2': { ownerId: c.me.id, team: c.me.team, x: 0, y: 2 } }; // 路径 0,2 -> 1,2 -> 2,2
  c.foe.position = { x: 1, y: 2 }; // 在召回路径上，友军格旁边
  c.foe.hp = 300; c.foe.maxHp = 500; // 已损200 → 3+30=33
  c.me.hp = 400;
  c.near.position = { x: 3, y: 2 }; // 周围2格被动攻击目标
  const f0 = c.foe.hp, n0 = c.near.hp, me0 = c.me.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'nk_soul_recall' });
  report('B3 回魂引：路径3+15%已损血量伤害（33）+ 被动攻击周围2格10伤并回血5',
    f0 - c.foe.hp >= 33 && n0 - c.near.hp === 10 && !c.state.undeadBlades['0,2'] &&
    c.me.hp > me0 && c.me.skillCooldowns.nk_soul_recall === 2,
    { pathDmg: f0 - c.foe.hp, passiveDmg: n0 - c.near.hp, heal: c.me.hp - me0, cd: c.me.skillCooldowns.nk_soul_recall });
}
{
  const c = mkDuel('necro_knight');
  const atk0 = c.me.attack, mv0 = T.getEffectiveMoveRange(c.state, c.me);
  T.handleUseSkill(c.room, c.me, { skillId: 'nk_soul_liberation' });
  report('B4 灵魂解放：基础攻+3、移速+1、持续4回合，CD6',
    c.me.nkLiberationTurns === 4 && c.me.attack === atk0 + 3 &&
    T.getEffectiveMoveRange(c.state, c.me) === mv0 + 1 && c.me.skillCooldowns.nk_soul_liberation === 6,
    { turns: c.me.nkLiberationTurns, atk: c.me.attack - atk0, move: T.getEffectiveMoveRange(c.state, c.me) - mv0 });
}
{
  const c = mkDuel('necro_knight');
  T.handleUseSkill(c.room, c.me, { skillId: 'nk_soul_liberation' });
  c.state.undeadBlades = { '3,2': { ownerId: c.me.id, team: c.me.team, x: 3, y: 2 } };
  c.foe.position = { x: 5, y: 2 };
  c.me.hp = 400;
  const f0 = c.foe.hp, dmgExpect = c.me.attack * 2, me0 = c.me.hp;
  T.handleAttack(c.room, c.me, { targetId: c.foe.id });
  report('B5 灵魂解放普攻改4格冲刺：路径2倍普攻伤害 + 经刃格落点15伤8回血',
    c.me.position.x === 5 && c.me.position.y === 2 &&
    f0 - c.foe.hp >= dmgExpect + 15 && c.me.hp > me0 && !c.state.undeadBlades['3,2'],
    { pos: c.me.position, dmg: f0 - c.foe.hp, expect: dmgExpect + 15, heal: c.me.hp - me0 });
}
{
  const c = mkDuel('necro_knight');
  c.state.undeadBlades = { '2,3': { ownerId: c.me.id, team: c.me.team, x: 2, y: 3 } };
  c.foe.position = { x: 0, y: 0 };
  c.me.hp = 400;
  const n0 = c.near.hp, me0 = c.me.hp;
  T.handleMove(c.room, c.me, { target: { x: 2, y: 3 } });
  report('B6 被动：踏入亡灵之刃地块自动拾取，周围2格10伤、每命中回5血',
    c.me.position.y === 3 && n0 - c.near.hp === 10 && c.me.hp === me0 + 5 && !c.state.undeadBlades['2,3'],
    { pos: c.me.position, dmg: n0 - c.near.hp, heal: c.me.hp - me0 });
}

/* ===== C. Him（动画人生）技能 ===== */
{
  const c = mkDuel('him_anim');
  c.foe.position = { x: 4, y: 2 };  // 距2，4格内
  c.near.position = { x: 5, y: 5 }; // 距6，4格外
  const f0 = c.foe.hp, n0 = c.near.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'him_lightning' });
  report('C1 闪电：4格内所有敌人8电磁伤 + 50%法术脆弱',
    f0 - c.foe.hp === 8 && n0 === c.near.hp &&
    c.foe.effects.some(e => e.type === 'vulnerable' && e.ampPct === 0.5 && e.spellOnly) &&
    c.me.skillCooldowns.him_lightning === 3,
    { dmg: f0 - c.foe.hp, farDmg: n0 - c.near.hp, vuln: c.foe.effects.find(e => e.source === 'him_lightning') });
}
{
  const c = mkDuel('him_anim');
  c.me.skillCooldowns = {};
  c.foe.position = { x: 5, y: 2 }; // 距3
  const f0 = c.foe.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'him_thunder_fall', targetX: 5, targetY: 2 });
  report('C2 落雷：4格内单地块20电磁伤害，CD5',
    f0 - c.foe.hp === 20 && c.me.skillCooldowns.him_thunder_fall === 5,
    { dmg: f0 - c.foe.hp, cd: c.me.skillCooldowns.him_thunder_fall });
}
{
  const c = mkDuel('him_anim');
  c.me.skillCooldowns = {};
  T.handleUseSkill(c.room, c.me, { skillId: 'him_undead_legion' });
  const sm = (c.state.players || []).find(p => p.isLegionSummon);
  report('C3 不死军团：AI 控制的真实角色（303/NULL零值/恐惧魔王/死灵骑士随机），助战2回合，CD7',
    !!sm && sm.isAI && sm.legionTurnsLeft === 2 && sm.legionOwnerId === c.me.id &&
    sm.team === c.me.team && sm.characterId === sm.legionCharId &&
    T.HIM_LEGION_IDS.includes(sm.legionCharId) &&
    (c.state._turnOrder || []).includes(c.state.players.indexOf(sm)) &&
    c.me.skillCooldowns.him_undead_legion === 7,
    sm && { id: sm.id, char: sm.legionCharId, turns: sm.legionTurnsLeft, cd: c.me.skillCooldowns.him_undead_legion });
}
{
  const c = mkDuel('him_anim');
  const sm = T.himSpawnLegion(c.room, c.state, c.me);
  const rev = T.himPossessOnDeath(c.room, c.state, c.me);
  report('C4 神之意志：阵亡附身不死军团 AI 角色，宿主+20%基础数值',
    rev && sm.himPossessed && c.me.himPendingRevive && !!c.state.himRevive &&
    c.state.himRevive.hostType === 'legion' &&
    sm.attack === Math.round(DEFS[sm.legionCharId].attack * 1.2),
    { rev, atk: sm.attack, base: DEFS[sm.legionCharId].attack });
  T.himOnHostLeave(c.room, c.state, sm);
  report('C5 附身的不死军团角色退场 → Him 以20%血量上限复活',
    c.me.alive && c.me.hp === Math.round(c.me.maxHp * 0.2) && !c.me.himPendingRevive && !c.state.himRevive,
    { alive: c.me.alive, hp: c.me.hp, expect: Math.round(c.me.maxHp * 0.2) });
}
{
  const c = mkDuel('him_anim');
  const ally0 = c.ally.attack, allyMax0 = c.ally.maxHp;
  const ok = T.himPossessOnDeath(c.room, c.state, c.me);
  report('C6 无召唤物时附身队友并增加20%基础数值',
    ok && c.ally.himPossessed && c.ally.attack === Math.round(ally0 * 1.2) &&
    c.ally.maxHp === Math.round(allyMax0 * 1.2) && c.state.himRevive.hostType === 'player',
    { atk: c.ally.attack, expectAtk: Math.round(ally0 * 1.2), maxHp: c.ally.maxHp });
}

/* ===== D. 恐惧魔王地狱空间 5 回合 ===== */
{
  const c = mkDuel('dread_lord');
  const hell = T.enterDreadHellDuel(c.room, c.state, c.me, c.foe);
  report('D1 地狱空间机制存在且最多5回合', !!hell && hell.active && hell.turn === 1 &&
    /hell\.turn > 5/.test(ls) && typeof T.exitDreadHellDuelDraw === 'function');
  // 模拟双方连续行动5回合无人死亡
  for (let r = 0; r < 5; r++) {
    for (let k = 0; k < 2; k++) {
      if (!c.state.hellDuel || !c.state.hellDuel.active) break;
      const cur = c.state.hellDuel.players[c.state.hellDuel.currentIndex];
      const isDread = cur.id === c.state.hellDuel.dreadId;
      T.handleHellAction(c.room, isDread ? c.me : c.foe, { action: 'hell_end_turn' });
    }
  }
  report('D2 5回合无人死亡 → 双方退出返回主战场原位',
    !c.state.hellDuel && !c.me.inHellDuel && !c.foe.inHellDuel &&
    c.me.position.x === 2 && c.me.position.y === 2 && c.foe.position.x === 3 && c.foe.position.y === 2,
    { hell: c.state.hellDuel, me: c.me.position, foe: c.foe.position });
}

/* ===== E. 前端白名单与视觉特效 ===== */
report('E1 前端六处白名单齐备',
  gm.includes("'nk_death_blade': '🗡️'") && gm.includes("'nk_soul_liberation': '💀'") &&
  gm.includes("'him_lightning': '⚡'") && gm.includes("'him_god_will': '✨'") &&
  gm.includes("'nk_soul_recall': '回魂引'") && gm.includes("'him_undead_legion': '不死军团'") &&
  gm.includes("skillId === 'nk_death_blade' || skillId === 'nk_phantom_charge' || skillId === 'him_thunder_fall'") &&
  gm.includes("else if (skillId === 'him_thunder_fall') hintText") &&
  /dread_orb: 1, dread_hand: 1, wg_thunder_strike: 1, nk_death_blade: 3, him_thunder_fall: 1/.test(gm) &&
  /function playNecroHimFx\(ev, d\)/.test(gm));

report('E2 血红黑 / 蓝白闪电特效与状态栏',
  /necro_knight:\s*\{ main:'#ff2b45'/.test(gm) && /him_anim:\s*\{ main:'#7cd8ff'/.test(gm) &&
  bcss.includes('.ground-trap-undead-blade') && bcss.includes('.fx-necro-slash') &&
  bcss.includes('.fx-him-flash') && bcss.includes('.fx-him-arc') &&
  gm.includes("chips.push({ icon: '💀', text: '灵魂解放 '") &&
  gm.includes("chips.push({ icon: '✨', text: '神之意志'") &&
  gm.includes("ground-trap-undead-blade"));

console.log('\n==== v1.0 死灵骑士 / Him / 地狱空间专项：' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
