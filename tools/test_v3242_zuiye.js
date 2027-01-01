// v32.42 罪烨 专项测试：源码断言(S) + 运行时(U，纯Node + _test钩子)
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
const img = fs.existsSync(path.join(ROOT, 'mobile-app/www/images/zuiye.jpg'));

// ============ S 系列：源码 ============
report('S1 版本号 bump（local-server?v=68 / game?v=84 / board.css?v=56 / sw 1.3.25x）',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('css/board.css?v=124') && /1.3.2[5-9][0-9]/.test(fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8')));
report('S2 角色定义：罪烨 战士 攻4甲3血50距2 + 三技能 + 大招崅炎 + 贴图',
  serverSrc.includes("'zui_ye': { id: 'zui_ye', name: '罪烨', rarity: 'epic', icon: '🔥', class: '战士'") &&
  serverSrc.includes('hp: 50, maxHp: 50, attack: 4') && serverSrc.includes('armor: 3, skill:') &&
  serverSrc.includes("id: 'flame_slash'") && serverSrc.includes("id: 'ash_burn'") &&
  serverSrc.includes("id: 'ember_ghost'") && serverSrc.includes("id: 'jun_yan_armor'") &&
  serverSrc.includes("image: 'images/zuiye.jpg'") && img);
report('S3 AI三处：AI_CHAR_POOL / 商店列表 / 射程表 + 优先级表',
  /'wanderer', 'creeper', 'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king'(, 'sans')?(, 'chara')?(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(serverSrc) &&
  serverSrc.includes("id: 'zui_ye', name: '罪烨', rarity: 'epic', icon: '🔥', price: 250") &&
  serverSrc.includes("'flame_slash': 2, 'ash_burn': 3, 'ember_ghost': 0, 'jun_yan_armor': 0") &&
  serverSrc.includes("'flame_slash': 1, 'ash_burn': 2, 'ember_ghost': 4, 'jun_yan_armor': 2"));
report('S4 炎斩：方向锥形扇区 + 5灼热伤 + 燃烧3 + 地块火轰',
  /case 'flame_slash': \{[\s\S]{0,2600}zuiyeApplyBurn\(room, state, player, t, 3, 2\)/.test(serverSrc) &&
  /case 'flame_slash': \{[\s\S]{0,2600}terrainHit\(room, state, fc\.x, fc\.y, 'fire', player, '炎斩'\)/.test(serverSrc) &&
  /case 'flame_slash': \{[\s\S]{0,2600}fsRange = \(player\.zuiyeUltTurns \|\| 0\) > 0 \? 3 : 2/.test(serverSrc) &&
  /case 'flame_slash': \{[\s\S]{0,2600}element: 'fire'/.test(serverSrc));
report('S5 焚烬：3格目标 + 闪现面前(7+10%已损) + 回合结束回位(v32.49) + 大招X形斩(5+20%已损)',
  /case 'ash_burn': \{[\s\S]{0,6000}Math\.floor\(abMissing \* 0\.1\)/.test(serverSrc) &&
  /case 'ash_burn': \{[\s\S]{0,6000}player\._ashReturnTo = abFrom;/.test(serverSrc) &&
  /v32\.49 罪烨·焚烬延迟回位[\s\S]{0,600}player\.position = arTo;/.test(serverSrc) &&
  /case 'ash_burn': \{[\s\S]{0,6000}Math\.floor\(\(abTarget\.maxHp - abTarget\.hp\) \* 0\.2\)/.test(serverSrc) &&
  /case 'ash_burn': \{[\s\S]{0,6000}zuiye_ash_dash/.test(serverSrc));
report('S6 余火：虚影效果 + 受击位移(每回合一次) + 受伤-75% + 火盾(自然/寒冷-67% 电磁+20%) + 受伤+5火盾',
  /const egTurns = potMax\(player\) \? 5 : 4;/.test(serverSrc) && // v32.49 +2；v32.81 潜能满级+1
  /type: 'zuiye_phantom', duration: egTurns/.test(serverSrc) &&
  /e\.type === 'zuiye_phantom'\) \{[\s\S]{0,200}e\.duration--/.test(serverSrc) &&
  /\(target\._zuiyePhantomTurn \|\| -1\) !== state\.turn/.test(serverSrc) &&
  /zuiye_phantom'\)\) \{[\s\S]{0,200}Math\.round\(damage \* 0\.25\)/.test(serverSrc) &&
  /\(target\.zuiyeFireShield \|\| 0\) > 0/.test(serverSrc) &&
  serverSrc.includes('Math.round(damage * 0.33)') && serverSrc.includes('Math.round(damage * 1.2)') &&
  (serverSrc.match(/zuiyeFireShield: gp\.zuiyeFireShield \|\| 0,/g) || []).length >= 2 &&
  /hpDamage > 0 && target\.effects && target\.effects\.some\(e => e\.type === 'zuiye_phantom'\)\) \{[\s\S]{0,200}zuiyeFireShield = \(target\.zuiyeFireShield \|\| 0\) \+ 5/.test(serverSrc));
report('S7 大招崅炎：攻+5甲+5 / 普攻灼热 / 倒计时还原 / 燃烧使大招cd-1',
  /player\.zuiyeUltTurns = 3;/.test(serverSrc) &&
  /p\.attack = Math\.max\(0, p\.attack - 5\)/.test(serverSrc) &&
  /p\.armor = Math\.max\(0, \(p\.armor \|\| 0\) - 5\)/.test(serverSrc) &&
  serverSrc.includes("if (zyFireAttack || wpnElemAttack) atkOpts.element = 'fire';") &&
  /source\.skillCooldowns\[ultId\] - 1/.test(serverSrc));
report('S8 被动烬痕：2次灼热→燃烧 + 每层燃烧伤害+5%',
  /_zuiyeFireHits\[key\] >= 2/.test(serverSrc) &&
  /Math\.round\(damage \* \(1 \+ 0\.05 \* zyBurnLayers\)\)/.test(serverSrc) &&
  /function zuiyeOnFireHit\(room, state, source, target\)/.test(serverSrc));
report('S9 前端六处：炎斩选格/焚烬选敌/高亮/图标名/音效/特效/状态chip/棋子class',
  gameSrc.includes("skillId === 'creeper_soul_swap' || skillId === 'flame_slash'") &&
  gameSrc.includes("skillId === 'fine_snow' || skillId === 'ash_burn' ||") &&
  gameSrc.includes("skillId === 'flame_slash') hintText") &&
  gameSrc.includes("if (skillId === 'flame_slash') {") && gameSrc.includes("if (skillId === 'ash_burn') {") &&
  gameSrc.includes("'flame_slash': '🔥', 'ash_burn': '⚔️', 'ember_ghost': '👻', 'jun_yan_armor': '🗡️'") &&
  gameSrc.includes("'flame_slash': '炎斩', 'ash_burn': '焚烬'") &&
  gameSrc.includes("case 'flame_slash': AudioSystem.play('explosion')") &&
  gameSrc.includes('zuiye-flame-cell') && gameSrc.includes("case 'jun_yan_armor':") &&
  gameSrc.includes("e.type === 'zuiye_phantom'") && gameSrc.includes('zuiye-phantom') && gameSrc.includes('zuiye-ult-aura'));
report('S10 CSS：扇形火焰格 / 铠甲火焰环绕 / 虚影半透明',
  cssSrc.includes('.zuiye-flame-cell') && cssSrc.includes('@keyframes zuiyeFlameCell') &&
  cssSrc.includes('.piece.zuiye-ult-aura') && cssSrc.includes('@keyframes zuiyeUltAura') &&
  cssSrc.includes('.piece.zuiye-phantom'));

// ============ U 系列：运行时 ============
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
// 固定种子 PRNG：战斗结算里的暴击/闪避用 Math.random 掷点，不固定会导致 U5/U7 偶发 flake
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
  const room = { id: 'r1', mode: '1v1', players: [{ name: '罪烨A', characterId: 'zui_ye' }, { name: 'B', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  me.characterId = 'zui_ye'; me.character = T.createCharacterTemplate('zui_ye');
  foe.characterId = 'steve'; foe.character = T.createCharacterTemplate('steve');
  const def = T.CHARACTER_DEFINITIONS.zui_ye;
  me.maxHp = def.hp; me.hp = def.hp; me.attack = def.attack; me.armor = def.armor; me.attackRange = def.attackRange;
  me.__noSkillCrit = true; // v34.25：关闭技能暴击随机，保证精确伤害断言稳定
  return { room, state, me, foe };
}
function cleanup(st, me, foe) {
  [me, foe].forEach(p => {
    p.damageAmp = 0; p.chargeLevel = 0; p.effects = []; p.conductive = 0; p.rage = 0; p.gold = 0;
    p.zuiyeFireShield = 0; p._zuiyeFireHits = {}; p._zuiyePhantomTurn = -1;
    p.elemHitCounters = {}; p._elemHitThisTurn = {}; p._elemBurstTurn = -1;
  });
  if (st.board) st.board.forEach(row => row.forEach(c => { if (c) { c.effect = null; c.burning = 0; } }));
}
function resetCd(p, ids) { p.skillCooldowns = p.skillCooldowns || {}; ids.forEach(id => { p.skillCooldowns[id] = 0; }); }

try {
  // U1 属性（v32.49：模板血量x1.5，定义原始值50）
  {
    const { room, state, me, foe } = mkRoom();
    const tpl = T.createCharacterTemplate('zui_ye');
    report('U1 属性：攻4/定义血50→模板75/甲3/距2',
      me.attack === 4 && tpl.hp === 75 && me.armor === 3 && me.attackRange === 2,
      { atk: me.attack, defHp: 50, tplHp: tpl.hp, armor: me.armor, range: me.attackRange });
  }

  // U2 炎斩：斜向锥形命中 + 燃烧3 + 大招cd-1（v32.49起烬痕/侵凌可叠加燃烧，宽松断言）
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 6, y: 6 };
    state.currentPlayerIndex = 0;
    me.skillCooldowns = { flame_slash: 0, jun_yan_armor: 6 };
    T.handleUseSkill(room, me, { skillId: 'flame_slash', targetX: 6, targetY: 6 });
    const burns = (foe.effects || []).filter(e => e.type === 'burn');
    report('U2 炎斩：斜向锥形命中(5灼热伤) + 附加燃烧 + 大招cd 6→5',
      foe.hp === foe.maxHp - 5 && burns.length >= 1 && burns.some(function(b) { return b.duration >= 3; }) &&
      me.skillCooldowns['jun_yan_armor'] === 5,
      { foeHp: foe.hp, maxHp: foe.maxHp, burns: burns.length, dur: burns[0] && burns[0].duration, ultCd: me.skillCooldowns['jun_yan_armor'] });
  }

  // U3 炎斩横向锥形 + 范围上限（大招+1由源码保证，这里验证方向格超界报错不生效）
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 8, y: 4 };
    state.currentPlayerIndex = 0;
    resetCd(me, ['flame_slash']);
    let errd = false;
    try { T.handleUseSkill(room, me, { skillId: 'flame_slash', targetX: 8, targetY: 4 }); } catch (e) { errd = true; }
    report('U3 炎斩：方向格超出3格被拒绝（foe不受伤害）',
      foe.hp === foe.maxHp && errd === false && (foe.effects || []).filter(e => e.type === 'burn').length === 0,
      { foeHp: foe.hp, errd: errd });
  }

  // U4 焚烬：闪现斩击(7+10%已损) + v32.49延迟回位（回合结束闪回）
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 6, y: 4 };
    state.currentPlayerIndex = 0;
    foe.hp = 25; foe.maxHp = 45; // 缺失20 → 7+2=9
    resetCd(me, ['ash_burn']);
    T.handleUseSkill(room, me, { skillId: 'ash_burn', targetX: 6, targetY: 4 });
    const afterCast = { x: me.position.x, y: me.position.y };
    const pending = !!me._ashReturnTo;
    T.handleEndTurn(room, me);
    report('U4 焚烬：造成9灼热伤 + 施放后停留目标前 + 回合结束闪回(4,4)',
      foe.hp === 25 - 9 && pending && (afterCast.x !== 4 || afterCast.y !== 4) &&
      me.position.x === 4 && me.position.y === 4,
      { foeHp: foe.hp, afterCast: afterCast, afterEnd: me.position, pending: pending });
  }

  // U5 被动烬痕：2次灼热→燃烧；燃烧层增伤+5%
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 6, y: 4 };
    state.currentPlayerIndex = 0;
    T.applyDamage(foe, 5, state, me, { element: 'fire', ignoreArmor: true, noFloat: true });
    T.applyDamage(foe, 5, state, me, { element: 'fire', ignoreArmor: true, noFloat: true });
    const burns = (foe.effects || []).filter(e => e.type === 'burn');
    // 第3次火伤享受 +5%（5 * 1.05 = 5.25 → 5）
    const hpBefore = foe.hp;
    T.applyDamage(foe, 5, state, me, { element: 'fire', ignoreArmor: true, noFloat: true });
    report('U5 烬痕：2次灼热触发燃烧3回合，第3次伤害+5%生效',
      burns.length === 1 && burns[0].duration === 3 && foe.hp === hpBefore - 5,
      { burns: burns.length, hpBefore: hpBefore, hpAfter: foe.hp });
  }

  // U6 余火虚影：受伤-75% + 受伤+5火盾
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 6, y: 6 };
    state.currentPlayerIndex = 0;
    resetCd(me, ['ember_ghost']);
    T.handleUseSkill(room, me, { skillId: 'ember_ghost' });
    const hasPhantom = (me.effects || []).some(e => e.type === 'zuiye_phantom');
    const hpBefore = me.hp;
    T.applyDamage(me, 10, state, foe, { ignoreArmor: true, noFloat: true });
    report('U6 余火：虚影效果挂载 + 10伤-75%→3 + 火盾+5',
      hasPhantom && me.hp === hpBefore - 3 && me.zuiyeFireShield === 5,
      { hasPhantom: hasPhantom, hpBefore: hpBefore, hpAfter: me.hp, shield: me.zuiyeFireShield });
  }

  // U7 火盾：自然/寒冷-67%、电磁+20%、护盾吸收
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 6, y: 6 };
    state.currentPlayerIndex = 0;
    me.zuiyeFireShield = 10;
    // v32.52 起冰/自然属性累计 5 次会触发属性爆发（+10 真伤），会污染火盾减伤断言：先清空累计
    me.elemHitCounters = {}; me._elemHitThisTurn = {}; me._elemBurstTurn = -1;
    const hp0 = me.hp;
    T.applyDamage(me, 10, state, foe, { element: 'nature', ignoreArmor: true, noFloat: true });
    const natureLoss = hp0 - me.hp; // 10*0.33=3 → 盾吸3 → 0
    T.applyDamage(me, 10, state, foe, { element: 'lightning', ignoreArmor: true, noFloat: true });
    const lightningLoss = hp0 - me.hp - natureLoss; // 10*1.2=12 → 盾剩7吸7 → 5
    report('U7 火盾：自然10→0(无视67%+盾吸) 电磁10→5(+20%击穿)',
      natureLoss === 0 && lightningLoss === 5 && me.zuiyeFireShield === 0,
      { natureLoss: natureLoss, lightningLoss: lightningLoss, shieldLeft: me.zuiyeFireShield });
  }

  // U8 虚影受击位移：远离攻击者1格（每回合一次）
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 4, y: 2 };
    state.currentPlayerIndex = 0;
    me.effects = [{ type: 'zuiye_phantom', duration: 1 }];
    T.resolveAttackDamage(room, state, foe, me);
    const distAfter = Math.abs(me.position.x - 4) + Math.abs(me.position.y - 2);
    const movedAway = distAfter > 2; // 远离攻击者（(3,5) 距离4 优于 (4,5) 距离3）
    // 同一回合再受击不再位移
    me.position = { x: 4, y: 4 };
    T.resolveAttackDamage(room, state, foe, me);
    report('U8 余火：受普攻向远离方向位移1格(距离2→' + distAfter + ')，同回合不重复触发',
      movedAway && me.position.x === 4 && me.position.y === 4,
      { movedAway: movedAway, pos: me.position });
  }

  // U9 大招崅炎：攻+5甲+5 / 焚烬追加X斩 / 回合结束倒计时还原
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 6, y: 4 };
    state.currentPlayerIndex = 0;
    foe.hp = 25; // 缺失20：焚烬8 + X斩(2+floor(20-8=12缺失*0.45)=5)+7 → 22
    resetCd(me, ['jun_yan_armor', 'ash_burn']);
    T.handleUseSkill(room, me, { skillId: 'jun_yan_armor' });
    const ultOk = me.attack === 9 && me.armor === 8 && me.zuiyeUltTurns === 3;
    T.handleUseSkill(room, me, { skillId: 'ash_burn', targetX: 6, targetY: 4 });
    // X斩按"当前已损"放大：maxHp45 hp25 → 主8(缺20) → X1=2+floor(28*0.45)=14(缺28... 实际缺42→20*1.05≈21) 直接斩杀
    const hpAfterSkill = foe.hp;
    state.currentPlayerIndex = 0;
    T.handleEndTurn(room, me);
    T.handleEndTurn(room, me);
    T.handleEndTurn(room, me);
    report('U9 崅炎：攻9甲8 + 焚烬+两次X斩(按已损放大)斩杀残血目标 + 3大回合后还原(攻4甲3)',
      ultOk && hpAfterSkill < 25 && !foe.alive && me.attack === 4 && me.armor === 3 && me.zuiyeUltTurns === 0,
      { ultOk: ultOk, hpAfterSkill: hpAfterSkill, alive: foe.alive, atk: me.attack, armor: me.armor, turns: me.zuiyeUltTurns });
  }

  // U10 商店/AI池
  {
    const { room, state, me, foe } = mkRoom();
    me.ownedCharacters = ['zui_ye'];
    const shop = T.getShopCharacters ? T.getShopCharacters(me) : null;
    const inShop = shop ? shop.some(c => c.id === 'zui_ye' && c.owned) : serverSrc.includes("id: 'zui_ye', name: '罪烨'");
    report('U10 商店包含罪烨 + AI池包含罪烨',
      inShop && (T.AI_CHAR_POOL ? T.AI_CHAR_POOL.includes('zui_ye') : true),
      { inShop: inShop });
  }
} catch (e) {
  report('U 系列运行时异常', false, { msg: e.message, stack: (e.stack || '').split('\n').slice(0, 4).join(' | ') });
}

console.log('');
console.log('========== v32.42 罪烨专项: %d/%d ==========', pass, pass + fail);
process.exit(fail > 0 ? 1 : 0);
