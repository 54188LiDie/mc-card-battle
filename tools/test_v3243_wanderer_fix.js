// v32.43 流浪者技能目标修复 专项测试：源码断言(S) + 运行时(U)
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

// ============ S 系列：源码 ============
report('S0 版本号 bump（local-server?v=68 / game?v=84 / battle-v3?v=10 / sw 1.3.25x）',
  fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8').includes('js/local-server.js?v=201') &&
  fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8').includes('js/game.js?v=231') &&
  fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8').includes('css/battle-v3.css?v=52') &&
  /1.3.2[5-9][0-9]/.test(fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8')));
report('S1 前端把细雪/焚烬归入「选地块」链路（服务端只认 targetX/targetY）',
  gameSrc.includes("|| skillId === 'flame_slash' || skillId === 'fine_snow' || skillId === 'ash_burn' ||") &&
  !gameSrc.includes("skillId === 'alloy_dagger' || skillId === 'fine_snow' || skillId === 'ash_burn'"));
report('S2 前端提示文案：细雪/焚烬都写明"点击敌人"',
  gameSrc.includes("【细雪】点击4格内的敌人") && gameSrc.includes("【焚烬】点击3格内的敌人"));
report('S3 前端拦截：必须点敌人（mustPickEnemy + foeHere 校验）',
  /const mustPickEnemy = \['fine_snow', 'ash_burn', 'poison_arrow', 'blink_strike'(, 'star_thrust')?(, 'midnight_slash')?(, 'puffer_bounce')?(, 'mustard_arm')?(, 'sh_heavy')?\]/.test(gameSrc) &&
  /const foeHere = \(State\.game\.players \|\| \[\]\)\.some/.test(gameSrc) &&
  /if \(!foeHere\) \{ showToast\('请点击敌方棋子选择目标'/.test(gameSrc));
report('S4 服务端细雪：targetId 兜底解析坐标',
  /let fsX = data\.targetX, fsY = data\.targetY/.test(serverSrc) &&
  /const fsById = state\.players\.find\(q => q\.alive && String\(q\.id\) === String\(data\.targetId\)\)/.test(serverSrc));
report('S5 服务端焚烬：targetId 兜底解析坐标',
  /let abX = data\.targetX, abY = data\.targetY/.test(serverSrc) &&
  /const abById = state\.players\.find\(q => q\.alive && String\(q\.id\) === String\(data\.targetId\)\)/.test(serverSrc));
report('S6 落霜领域：敌我过滤（judge/attacker + isSameTeam + ownerId）',
  /const judge = caster \|\| null;/.test(serverSrc) &&
  /const attacker = \(caster && caster\.alive\) \? caster : null;/.test(serverSrc) &&
  /if \(judge && \(p === judge \|\| String\(p\.id\) === String\(judge\.id\) \|\| isSameTeam\(state, p, judge\)\)\) return;/.test(serverSrc) &&
  /if \(String\(s\.ownerId\) === String\(judge\.id\)\) return;/.test(serverSrc) &&
  /if \(sOwner && isSameTeam\(state, sOwner, judge\)\) return;/.test(serverSrc));
report('S7 落霜 tick 传施法者归属（阵亡也保留，用于敌我判定）',
  /frostZoneStrike\(room, state, zone, caster\);/.test(serverSrc) &&
  !/frostZoneStrike\(room, state, zone, caster && caster\.alive \? caster : null\);/.test(serverSrc));
report('S8 缓慢之箭依旧只打敌方（p !== player && !isSameTeam）',
  /const saTargets = state\.players\.filter\(p => p\.alive && p !== player && !isSameTeam\(state, player, p\)/.test(serverSrc));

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

function mkRoom(charId) {
  const cid = charId || 'wanderer';
  const room = { id: 'r1', mode: '1v1', players: [{ name: 'A', characterId: cid }, { name: 'B', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  me.characterId = cid; me.character = T.createCharacterTemplate(cid);
  foe.characterId = 'steve'; foe.character = T.createCharacterTemplate('steve');
  const def = T.CHARACTER_DEFINITIONS[cid];
  me.maxHp = def.hp; me.hp = def.hp; me.attack = def.attack; me.armor = def.armor; me.attackRange = def.attackRange;
  foe.armor = 0;
  // v32.51 起属性爆发（冰系累计5次 +10）会污染伤害断言：本套件统一关闭爆发累计
  foe.elemHitCounters = {}; foe._elemHitThisTurn = {}; foe._elemBurstTurn = -1;
  me.elemHitCounters = {}; me._elemHitThisTurn = {}; me._elemBurstTurn = -1;
  me.__noSkillCrit = true; // v34.25：关闭技能暴击随机，保证精确伤害断言稳定
  me.position = { x: 4, y: 4 }; foe.position = { x: 6, y: 4 };
  state.currentPlayerIndex = 0;
  [me, foe].forEach(p => {
    p.damageAmp = 0; p.chargeLevel = 0; p.effects = []; p.conductive = 0; p.rage = 0; p.gold = 0;
    p.elemHitCounters = {}; p._elemHitThisTurn = {}; p._elemBurstTurn = -1;
  });
  if (state.board) state.board.forEach(row => row.forEach(c => { if (c) { c.effect = null; c.burning = 0; } }));
  return { room, state, me, foe };
}
function cd(p, ids) { p.skillCooldowns = p.skillCooldowns || {}; ids.forEach(i => { p.skillCooldowns[i] = 0; }); }

try {
  // U1 细雪（targetId 调用，即前端原 bug 路径）
  {
    const { room, me, foe } = mkRoom();
    cd(me, ['fine_snow']);
    const before = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'fine_snow', targetId: foe.id });
    const slow = (foe.effects || []).filter(e => e.type === 'move_restricted');
    report('U1 细雪(targetId)：敌人掉10血 + 减速3回合',
      before - foe.hp === 10 && slow.length === 1 && slow[0].duration === 3,
      { dmg: before - foe.hp, slow: slow.map(s => s.duration) });
  }

  // U2 细雪（坐标调用）
  {
    const { room, me, foe } = mkRoom();
    cd(me, ['fine_snow']);
    const before = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'fine_snow', targetX: 6, targetY: 4 });
    report('U2 细雪(坐标)：敌人掉10血', before - foe.hp === 10, { dmg: before - foe.hp });
  }

  // U3 细雪 指向自己 → 拒绝且自己不掉血
  {
    const { room, me } = mkRoom();
    cd(me, ['fine_snow']);
    const before = me.hp;
    T.handleUseSkill(room, me, { skillId: 'fine_snow', targetId: me.id });
    T.handleUseSkill(room, me, { skillId: 'fine_snow', targetX: 4, targetY: 4 });
    report('U3 细雪不能对友军/自己生效（血量不变）', me.hp === before, { meHp: me.hp, before: before });
  }

  // U4 细雪 超距 → 拒绝
  {
    const { room, me, foe } = mkRoom();
    cd(me, ['fine_snow']);
    foe.position = { x: 9, y: 4 };
    const before = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'fine_snow', targetId: foe.id });
    report('U4 细雪超过4格无效', foe.hp === before, { foeHp: foe.hp });
  }

  // U5 焚烬（targetId 调用）：造成伤害 + v32.49延迟回位（施放后停留目标前，标记 _ashReturnTo）
  {
    const { room, me, foe } = mkRoom('zui_ye');
    cd(me, ['ash_burn']);
    const before = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'ash_burn', targetId: foe.id });
    report('U5 焚烬(targetId)：敌人掉血(7+10%已损) + 施法者停留目标前且回位标记',
      before - foe.hp === 7 && !!me._ashReturnTo && (me.position.x !== 4 || me.position.y !== 4),
      { dmg: before - foe.hp, pos: me.position, pending: !!me._ashReturnTo });
  }

  // U6 焚烬（坐标调用）+ 已损血加成
  {
    const { room, me, foe } = mkRoom('zui_ye');
    cd(me, ['ash_burn']);
    foe.maxHp = 45; foe.hp = 25;
    const before = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'ash_burn', targetX: 6, targetY: 4 });
    // 已损 20 → 7 + floor(20*0.1) = 9
    report('U6 焚烬(坐标)：已损血量加成 20→9点伤害 + 回位标记',
      before - foe.hp === 9 && !!me._ashReturnTo,
      { dmg: before - foe.hp, pending: !!me._ashReturnTo });
  }

  // U7 落霜落在自己与敌人之间：只伤敌，不自伤
  {
    const { room, me, foe } = mkRoom();
    cd(me, ['frost_fall']);
    const mh = me.hp, fh = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'frost_fall', targetX: 5, targetY: 4 });
    report('U7 落霜不自伤：施法者满血不变 + 敌人掉15血',
      me.hp === mh && fh - foe.hp === 15,
      { meHp: me.hp, meBefore: mh, foeDmg: fh - foe.hp });
  }

  // U8 落霜领域 tick：仍只伤敌
  {
    const { room, state, me, foe } = mkRoom();
    cd(me, ['frost_fall']);
    T.handleUseSkill(room, me, { skillId: 'frost_fall', targetX: 5, targetY: 4 });
    const mh = me.hp, fh = foe.hp;
    T.tickFrostZones(room, state);
    report('U8 落霜领域每回合 tick 不自伤（仅敌人继续掉血）',
      me.hp === mh && foe.hp < fh,
      { meHp: me.hp, meBefore: mh, foeDmg: fh - foe.hp });
  }

  // U9 缓慢之箭：4格内敌人掉5血 + 减速1，自身不掉血
  {
    const { room, me, foe } = mkRoom();
    cd(me, ['slow_arrow']);
    const mh = me.hp, fh = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'slow_arrow' });
    const slow = (foe.effects || []).filter(e => e.type === 'move_restricted');
    report('U9 缓慢之箭：敌人掉血+减速1回合，自身无伤',
      fh - foe.hp > 0 && slow.length === 1 && me.hp === mh,
      { dmg: fh - foe.hp, slow: slow.length, meHp: me.hp });
  }

  // U10 缓慢之箭：4格外敌人不受伤
  {
    const { room, me, foe } = mkRoom();
    cd(me, ['slow_arrow']);
    foe.position = { x: 9, y: 4 };
    const fh = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'slow_arrow' });
    report('U10 缓慢之箭不打4格外目标', foe.hp === fh, { foeHp: foe.hp, before: fh });
  }
} catch (e) {
  fail++;
  console.log('FAIL | 异常 | ' + e.message + '\n' + e.stack);
}

console.log('\n==== v32.43 流浪者技能目标修复: ' + pass + ' pass / ' + fail + ' fail ====');
process.exit(fail > 0 ? 1 : 0);
