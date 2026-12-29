/**
 * v32.60 专项测试：末影龙（法师）四技能 + 传说皮肤「MC战纪」
 * 龙息(5格地块紫息6灼热×3回合) / 冲撞(位移3+周1格5伤+眩晕) / 振翼(周2击退3格)
 * 吞噬(大招：10真伤×5回合+不能移动+目标跟随+2格内吐出) / 皮肤购买门禁
 * 纯 Node eval local-server.js（同 test_v3249 模式）
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const boardCssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/board.css'), 'utf8');
const styleCssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/style.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');

// ============ S 系列：静态 ============
report('S1 版本号 bump（game?v=84 / board.css?v=56 / style.css?v=4 / sw 1.3.249）',
  htmlSrc.includes('js/game.js?v=224') && htmlSrc.includes('board.css?v=118') &&
  htmlSrc.includes('style.css?v=27') && swSrc.includes('1.3.249'));

report('S2 角色定义：末影龙 攻5甲3血60距3 + 四技能CD(3/3/2/9)',
  serverSrc.includes("'ender_dragon': { id: 'ender_dragon', name: '末影龙', rarity: 'legendary', icon: '🐉', class: '法师', image: 'images/ender_dragon.jpg', hp: 60, maxHp: 60, attack: 5, chargedAttack: 8, attackRange: 3, moveRange: 2, armor: 3") &&
  serverSrc.includes("{ id: 'ender_breath', name: '龙息', cd: 3") &&
  serverSrc.includes("{ id: 'dragon_ram', name: '冲撞', cd: 3") &&
  serverSrc.includes("{ id: 'wing_flap', name: '振翼', cd: 2") &&
  serverSrc.includes("{ id: 'roar', name: '咆哮', cd: 9")); // v32.93：大招由吞噬改为咆哮

report('S3 商店/图鉴/AI池/皮肤定义',
  serverSrc.includes("{ id: 'ender_dragon', name: '末影龙', rarity: 'legendary', icon: '🐉', price: 500") &&
  /'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king'(, 'sans')?(, 'chara')?(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(serverSrc) &&
  serverSrc.includes("{ id: 'skin-enderdragon-mcwar', name: 'MC战纪', charId: 'ender_dragon', icon: '🦇', price: 800, rarity: 'legendary', image: 'images/ender_dragon_mcwar.jpg', fx: '龙息敌人环绕粒子 · 吞噬爆血粒子' }"));

report('S4 皮肤购买门禁（角色未解锁禁止购买）',
  serverSrc.includes('需先解锁角色') &&
  serverSrc.includes('charUnlocked: !skin.charId || player.ownedCharacters.includes(skin.charId)'));

report('S5 结算链路：v32.93 咆哮每回合15伤/3回合；底层吞噬10真伤+被吞免疫保留',
  serverSrc.includes('function tickRoar(room, state)') &&
  serverSrc.includes('field.turnsLeft--;') &&
  serverSrc.includes('const res = applyDamage(t, 15, state, caster);') &&
  serverSrc.includes('target.hp = Math.max(0, target.hp - 10);') &&
  !serverSrc.includes("return rejectMove('devour', '吞噬期间无法移动');") &&
  serverSrc.includes("return rejectMove('devoured', '被吞噬中，无法行动');") &&
  serverSrc.includes('target && target.devouredBy && damage > 0') &&
  serverSrc.includes('从末影龙体内挣脱出来'));

report('S6 前端：技能注册（选目标/高亮/图标/事件/吐出模式）',
  gameSrc.includes("skillId === 'ender_breath' || skillId === 'dragon_ram' || skillId === 'spit_out'") &&
  gameSrc.includes("skillId === 'alloy_dagger' || skillId === 'devour'") &&
  gameSrc.includes("'roar': '咆哮'") && gameSrc.includes("'devour': '吞噬'") &&
  gameSrc.includes("case 'ender_breath_cast':") && gameSrc.includes("case 'devour_tick':") &&
  gameSrc.includes("case 'roar_cast':") && gameSrc.includes('function enterSpitTargeting'));

report('S7 CSS：紫色龙息领域 + 被吞隐藏 + 吞噬环绕 + 皮肤贴图预览',
  boardCssSrc.includes('.board-cell.ender-breath-zone') &&
  boardCssSrc.includes('.piece.devoured-hidden') && boardCssSrc.includes('.piece.devouring-aura') &&
  styleCssSrc.includes('.skin-preview-img'));

// ============ U 系列：运行时 ============
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

function mkRoom() {
  const room = { id: 'r1', mode: '1v1', players: [{ name: '龙骑', characterId: 'ender_dragon' }, { name: '敌', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  me.characterId = 'ender_dragon'; me.character = T.createCharacterTemplate('ender_dragon');
  foe.characterId = 'steve'; foe.character = T.createCharacterTemplate('steve');
  // v34.04 技能可暴击：机制测试关闭技能暴击，保持精确伤害断言确定性
  me.__noSkillCrit = true; foe.__noSkillCrit = true;
  // 随机地图→全平原化，消除地形阻挡导致的测试 flaky
  if (T.TERRAIN_TYPES && T.TERRAIN_TYPES.PLAIN && state.board) {
    state.board.forEach((row, y) => row.forEach((c, x) => {
      state.board[y][x] = Object.assign({}, T.TERRAIN_TYPES.PLAIN, { x, y });
    }));
  }
  return { room, state, me, foe };
}
function resetFoe(foe, st) {
  foe.hp = foe.maxHp; foe.effects = []; foe.armor = 0; foe.shield = 0;
  foe.devouredBy = null; foe.damageAmp = 0;
  if (st.board) st.board.forEach(row => row.forEach(c => { if (c) { c.effect = null; c.burning = 0; } }));
}

// U1 角色模板数值（hp 经 HP_BALANCE_MULT=1.5 平衡：60×1.5=90）
{
  const tpl = T.createCharacterTemplate('ender_dragon');
  report('U1 末影龙模板：hp60(×1.5=90) atk5 甲3 距3',
    tpl && tpl.maxHp === 90 && tpl.attack === 5 && tpl.armor === 3 && tpl.attackRange === 3,
    { hp: tpl && tpl.maxHp, atk: tpl && tpl.attack, armor: tpl && tpl.armor, range: tpl && tpl.attackRange });
}

// U2 龙息：立即6伤+区域建立+每回合tick6伤×3回合
{
  const { room, state, me, foe } = mkRoom();
  me.position = { x: 4, y: 4 }; foe.position = { x: 6, y: 4 };
  state.currentPlayerIndex = 0;
  me.skillCooldowns = { ender_breath: 0 };
  const hp0 = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'ender_breath', targetX: 6, targetY: 4 });
  const afterCast = foe.hp;
  const zone = (state.enderBreathZones || []).find(z => z.x === 6 && z.y === 4);
  const zoneOk = zone && zone.turnsLeft === 3 && zone.ownerId === me.id;
  T.tickEnderBreathZones(room, state);
  const tick1 = foe.hp;
  T.tickEnderBreathZones(room, state);
  T.tickEnderBreathZones(room, state);
  report('U2 龙息：立即6伤+领域3回合+每tick6灼热伤害后消散',
    (hp0 - afterCast) === 6 && zoneOk && (afterCast - tick1) === 6 && (state.enderBreathZones || []).length === 0,
    { hp0, afterCast, tick1, zones: state.enderBreathZones, zoneTurns: zone && zone.turnsLeft });
}

// U3 冲撞：位移到(4,4)（1-3格内空位），对落点周1格的敌人5伤+眩晕
{
  const { room, state, me, foe } = mkRoom();
  me.position = { x: 2, y: 4 }; foe.position = { x: 5, y: 4 };
  state.currentPlayerIndex = 0;
  me.skillCooldowns = { dragon_ram: 0 };
  const hp0 = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'dragon_ram', targetX: 4, targetY: 4 });
  const moved = me.position.x === 4 && me.position.y === 4;
  const stunned = (foe.effects || []).some(e => e.type === 'stun');
  const dmg = hp0 - foe.hp;
  report('U3 冲撞：位移到落点+周围1格5伤+眩晕1回合',
    moved && dmg === 5 && stunned,
    { pos: me.position, dmg, stunned });
}

// U4 振翼：周围2格敌人击退3格
{
  const { room, state, me, foe } = mkRoom();
  me.position = { x: 4, y: 4 }; foe.position = { x: 5, y: 4 };
  state.currentPlayerIndex = 0;
  me.skillCooldowns = { wing_flap: 0 };
  T.handleUseSkill(room, me, { skillId: 'wing_flap' });
  const d = Math.abs(foe.position.x - 4) + Math.abs(foe.position.y - 4);
  report('U4 振翼：2格内敌人被击退（离龙≥3格或被阻挡提前停）',
    d >= 3, { foePos: foe.position, dist: d });
}

// U5b v32.71：吞噬期间龙自己可以正常移动
{
  const { room, state, me, foe } = mkRoom();
  me.position = { x: 4, y: 4 }; foe.position = { x: 5, y: 4 };
  state.currentPlayerIndex = 0;
  // v32.93：吞噬已由大招「咆哮」替换，直接构造底层状态验证保留链路仍可工作
  me.devour = { targetId: foe.id, turnsLeft: 5 };
  foe.devouredBy = me.id;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  const moved = T.handleMove(room, me, { target: { x: 3, y: 4 } });
  // 目标跟随由 tickDevour 结算（U5 已验证），这里只断言移动未被 devour 守卫拒绝
  const movedOk = moved && me.position.x === 3 && me.position.y === 4 && state._moveRejectLast !== 'devour';
  report('U5b 吞噬期间末影龙可移动（不再被 devour 守卫拒绝）', movedOk,
    { moved, pos: me.position, lastReject: state._moveRejectLast });
}

// U5 吞噬：吞入+每小回合10真伤+目标跟随+结束后吐出待选
{
  const { room, state, me, foe } = mkRoom();
  me.position = { x: 4, y: 4 }; foe.position = { x: 5, y: 4 };
  state.currentPlayerIndex = 0;
  // v32.93：吞噬底层链路直接构造状态（大招已是咆哮）
  const hp0 = foe.hp;
  me.devour = { targetId: foe.id, turnsLeft: 5 };
  foe.devouredBy = me.id;
  const swallowed = foe.devouredBy === me.id && !!me.devour && me.devour.turnsLeft === 5;
  // 目标跟随：龙位移后 tick 同步
  me.position = { x: 6, y: 4 };
  T.tickDevour(room, state);
  const followed = foe.position.x === 6 && foe.position.y === 4;
  const afterTick1 = foe.hp;
  for (let i = 0; i < 4; i++) T.tickDevour(room, state);
  const spitReady = !!me.spitPending && me.devour && me.devour.turnsLeft === 0;
  report('U5 吞噬：吞入+跟随+每回合扣10×5+结束后进入吐出待选',
    swallowed && followed && (hp0 - afterTick1) === 10 && (hp0 - foe.hp) === 50 && spitReady,
    { swallowed, followed, dot: hp0 - foe.hp, spitPending: me.spitPending, turns: me.devour && me.devour.turnsLeft });
}

// U6 吐出：2格内任选地块放出目标
{
  const { room, state, me, foe } = mkRoom();
  me.position = { x: 4, y: 4 }; foe.position = { x: 5, y: 4 };
  state.currentPlayerIndex = 0;
  // v32.93：吞噬已由大招「咆哮」替换，直接构造底层状态验证保留链路仍可工作
  me.devour = { targetId: foe.id, turnsLeft: 5 };
  foe.devouredBy = me.id;
  T.tickDevour(room, state);
  T.tickDevour(room, state);
  T.tickDevour(room, state);
  T.tickDevour(room, state);
  T.tickDevour(room, state); // 5次 → turnsLeft 0 → spitPending
  const hadPending = !!me.spitPending;
  T.handleUseSkill(room, me, { skillId: 'spit_out', targetX: 3, targetY: 5 }); // 距龙(4,4)曼哈顿2格
  const spat = !me.spitPending && foe.devouredBy === null && foe.position.x === 3 && foe.position.y === 5;
  report('U6 吐出：5回合后待选状态→2格内任选地块释放目标',
    hadPending && spat, { hadPending, foePos: foe.position, devouredBy: foe.devouredBy });
}

// U7 被吞目标：免疫外界伤害 + AI回合跳过
{
  const { room, state, me, foe } = mkRoom();
  me.position = { x: 4, y: 4 }; foe.position = { x: 5, y: 4 };
  state.currentPlayerIndex = 0;
  // v32.93：吞噬已由大招「咆哮」替换，直接构造底层状态验证保留链路仍可工作
  me.devour = { targetId: foe.id, turnsLeft: 5 };
  foe.devouredBy = me.id;
  const hp0 = foe.hp;
  const res = T.applyDamage(foe, 20, state, null, {});
  report('U7 被吞目标免疫外界伤害（applyDamage 返回 devoured）',
    res && res.devoured === true && foe.hp === hp0,
    { hp: foe.hp, res: res && { devoured: res.devoured, totalDamage: res.totalDamage } });
}

// U8 皮肤购买门禁：未解锁角色→拒绝；解锁后→扣绿宝石购买+装备（离线模式 send 不落 ws，按状态断言）
{
  const player = { gems: 1000, ownedCharacters: ['steve'], ownedSkins: ['skin-default'], equippedSkin: 'skin-default', redeemedCodes: [] };
  const wsStub = { readyState: 1, send: () => {} };
  T.handleBuySkin(wsStub, player, { skinId: 'skin-enderdragon-mcwar' });
  const denied = player.gems === 1000 && !player.ownedSkins.includes('skin-enderdragon-mcwar');
  player.ownedCharacters.push('ender_dragon');
  T.handleBuySkin(wsStub, player, { skinId: 'skin-enderdragon-mcwar' });
  const bought = player.gems === 200 && player.ownedSkins.includes('skin-enderdragon-mcwar');
  T.handleEquipSkin(wsStub, player, { skinId: 'skin-enderdragon-mcwar' });
  const equipped = player.equippedSkin === 'skin-enderdragon-mcwar';
  report('U8 皮肤：未解锁拒绝→解锁后800绿宝石购买→装备成功',
    denied && bought && equipped, { denied, bought, equipped, gems: player.gems });
}

// U9 快照立绘：装备MC战纪后末影龙贴图换肤（普通角色不受影响）
{
  const gpDragon = { character: { id: 'ender_dragon', image: 'images/ender_dragon.jpg' }, equippedSkin: 'skin-enderdragon-mcwar' };
  const gpDragonNoSkin = { character: { id: 'ender_dragon', image: 'images/ender_dragon.jpg' }, equippedSkin: 'skin-default' };
  const gpSteve = { character: { id: 'steve', image: 'images/steve.png' }, equippedSkin: 'skin-enderdragon-mcwar' };
  const img1 = T.resolveCharacterImage ? T.resolveCharacterImage(gpDragon) : null;
  const img2 = T.resolveCharacterImage ? T.resolveCharacterImage(gpDragonNoSkin) : null;
  const img3 = T.resolveCharacterImage ? T.resolveCharacterImage(gpSteve) : null;
  report('U9 皮肤贴图：龙装MC战纪换贴图 / 未装备用默认 / 别的角色不套用',
    img1 === 'images/ender_dragon_mcwar.jpg' && img2 === 'images/ender_dragon.jpg' && img3 === 'images/steve.png',
    { dragon: img1, dragonDefault: img2, steve: img3 });
}
if (!T.resolveCharacterImage) {
  // 兜底：暴露钩子后不会走到这里
  report('U9 皮肤贴图（resolveCharacterImage 钩子缺失）', false, 'no hook');
}

// 汇总
const pass = results.filter(r => r.ok).length;
console.log('========== 结果汇总：' + pass + '/' + results.length + ' ==========');
process.exit(pass === results.length ? 0 : 1);
