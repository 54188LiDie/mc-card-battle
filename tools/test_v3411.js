/* v34.11 专项测试：水桶地形改造 / 视野暗化与跨视野范围技 / 大回合语义 / 恐惧魔王与地狱空间
 * 用法: node tools/test_v3411.js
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

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 恐惧魔王定义：法师/攻3甲4血60距4，CD 2/4/0/5',
  /'dread_lord': \{ id: 'dread_lord', name: '恐惧魔王'/.test(ls) &&
  /hp: 60, maxHp: 60, attack: 3, chargedAttack: 5, attackRange: 4, moveRange: 2, armor: 4/.test(ls) &&
  /class: '法师'/.test(ls) &&
  /id: 'dread_orb', name: '凋灵法球', cd: 2/.test(ls) &&
  /id: 'dread_hand', name: '死亡之手', cd: 4/.test(ls) &&
  /id: 'dread_parry', name: '死亡弹反', cd: 0/.test(ls) &&
  /ultimate: \{ id: 'dread_eye', name: '恐惧之眼', cd: 5/.test(ls));

report('A2 三处注册：AI池/商店/HP倍率例外 + 头像五端',
  /'snake_him', 'ssr', 'null_lord', 'dread_lord'(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(ls) &&
  /ownedCharacters\.includes\('dread_lord'\)/.test(ls) &&
  /def\.id === 'dread_lord'/.test(ls) &&
  ['mobile-app/www', 'mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public']
    .every(d => fs.existsSync(path.join(ROOT, d, 'images', 'dread_lord.jpg'))));

report('A3 广播字段：dreadFearTarget / dreadFearStacks / hellDuel',
  /dreadFearTarget: gp\.characterId === 'dread_lord'/.test(ls) &&
  /dreadFearStacks: gp\.dreadFearStacks \|\| 0/.test(ls) &&
  /hellDuel: hellPublic\(state\.hellDuel\)/.test(ls));

report('A4 水桶地块改造 + 入水解燃烧',
  /data\.subAction === 'flood'/.test(ls) &&
  /TERRAIN_TYPES\.WATER, x: tx, y: ty/.test(ls) &&
  /reason: 'water_bucket_flood'/.test(ls) &&
  /cell\.id === 'water' && unit\.effects/.test(ls) &&
  /event: 'water_extinguish'/.test(ls));

report('A5 大回合语义：统一 tickBigRoundEffects，回绕处触发、bigRound 跳过小回合递减',
  /function tickBigRoundEffects\(room, state\)/.test(ls) &&
  /tickBigRoundEffects\(room, state\);/.test(ls) &&
  /if \(e\.bigRound\) \{[\s\S]{0,120}shouldKeep = true/.test(ls) &&
  /type: 'vanish', duration: nsTurns, bigRound: true/.test(ls) &&
  /type: 'dread_root', duration: 1, bigRound: true/.test(ls));

report('A6 死亡弹反：0.6秒窗口 + 2发13灼热穿透黑激光',
  /if \(player\.characterId === 'dread_lord'\) return 600/.test(ls) &&
  /if \(target && target\.characterId === 'dread_lord'\) return 'dread_parry'/.test(ls) &&
  /if \(target\.characterId === 'dread_lord'\) return true/.test(ls) &&
  /origins\.forEach\(function \(origin, shot\)/.test(ls) &&
  /applyDamage\(t, 13, state, parrier, \{/.test(ls) &&
  /event: 'dread_laser'/.test(ls));

report('A7 恐惧之眼与地狱空间独立回合',
  /function enterDreadHellDuel\(room, state, dread, target\)/.test(ls) &&
  /function hellPublic\(hell\)/.test(ls) &&
  /function handleHellAction\(room, player, data\)/.test(ls) &&
  /data\.action === 'hell_action' \|\| String\(data\.action \|\| ''\)\.indexOf\('hell_'\) === 0/.test(ls) &&
  /dreadHellCd\(baseCd\)/.test(ls));

report('A8 视野外地块变暗 + 范围技跨视野',
  /function isCellInMyVision\(x, y\)/.test(gm) &&
  /function canRangeSkillHitOutsideVision\(skillId\)/.test(gm) &&
  /el\.classList\.toggle\('vision-dark', !isCellInMyVision\(x, y\)\)/.test(gm) &&
  /\.board-cell\.vision-dark \{ filter: brightness/.test(css));

report('A9 前端技能图标/名称/状态/红紫特效/地狱UI/调度器',
  /'dread_orb': '🔮', 'dread_hand': '✋', 'dread_parry': '⚡', 'dread_eye': '👁️'/.test(gm) &&
  /'dread_orb': '凋灵法球', 'dread_hand': '死亡之手', 'dread_parry': '死亡弹反', 'dread_eye': '恐惧之眼'/.test(gm) &&
  /'dread_root':\s*\['✋', '禁锢'\]/.test(gm) &&
  /function playDreadFx\(d\)/.test(gm) &&
  /playDreadFx\(msg\.data\)/.test(gm) &&
  /function renderHellDuel\(\)/.test(gm) &&
  /renderHellDuel\(\);/.test(gm) &&
  /hellDuel: 1/.test(gm) &&
  /#hell-duel-overlay \{/.test(css) &&
  /\.hell-duel-grid \{/.test(css));

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
report('A10 资源串 bump v34.11+',
  /js\/local-server\.js\?v=(18[0-9]|19[0-9]|2[0-9][0-9])/.test(html) &&
  /js\/game\.js\?v=2[0-9][0-9]/.test(html) &&
  /css\/style\.css\?v=2[0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.(2[0-9][0-9]|3[0-9][0-9])/.test(sw) &&
  /v34\.(1[0-9]|[2-9][0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html));

/* ===================== B. 运行时环境 ===================== */
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;

function mkDuel() {
  const mk = (id) => T.buildPveAllyCharacter({ id: id, star: 6, level: 1 });
  const room = {
    id: 'r11_' + Math.random().toString(36).slice(2), mode: 'pve',
    players: [
      { name: '恐惧魔王', characterId: 'dread_lord', character: mk('dread_lord') },
      { name: '敌', characterId: 'alex', character: mk('alex') },
      { name: '身后', characterId: 'alex', character: mk('alex') },
      { name: '邻', characterId: 'alex', character: mk('alex') }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 1 }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1], behind = state.players[2], near = state.players[3];
  me.id = 'p0'; foe.id = 'p1'; behind.id = 'p2'; near.id = 'p3';
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 1, y: 1 }; foe.position = { x: 3, y: 1 }; behind.position = { x: 6, y: 1 }; near.position = { x: 3, y: 3 };
  [me, foe, behind, near].forEach(function (p) {
    p.hp = 500; p.maxHp = 500; p.shield = 0; p.armor = 0; p.effects = [];
    p.pveAllyDodgeRate = 0; p.pveCardDmgDouble = false; p.__noSkillCrit = true;
    p.damageAmp = 0; p.skillDamageMult = 1; p.pveAtkMul = 1; p.fireResist = false;
    p.skillCooldowns = {};
  });
  state.currentPlayerId = me.id;
  return { room: room, state: state, me: me, foe: foe, behind: behind, near: near };
}

function giveWaterBucket(c) {
  c.me.hand = [{ uid: 'wb_' + Math.random(), id: 'water_bucket', name: '水桶', type: 'buff', range: 3 }];
  return c.me.hand[0].uid;
}

report('B0 测试钩子可用', !!(T && T.handleUseSkill && T.handleUseCard && T.applyDamage &&
  T.applyCellEntryEffects && T.handleMove && T.handleHellAction && T.dreadAddFear && T.enterDreadHellDuel));

/* B1 定义数值 */
{
  const def = T.CHARACTER_DEFINITIONS.dread_lord;
  report('B1 定义数值 攻3/甲4/血60/距4，CD 2/4/0/5',
    def && def.attack === 3 && def.armor === 4 && def.hp === 60 && def.attackRange === 4 &&
    def.abilities.map(a => a.cd).join(',') === '2,4,0' && def.ultimate.cd === 5);
}

/* B2 水桶：自身攻击距离内地块替换为水域并清除该地块燃烧 */
{
  const c = mkDuel();
  const uid = giveWaterBucket(c);
  c.state.board[3][3] = { id: 'lava', name: '岩浆', passable: true, burning: 2, x: 3, y: 3 };
  c.foe.position = { x: 3, y: 3 };
  c.foe.effects.push({ type: 'burn', damage: 2, duration: 3 });
  T.handleUseCard(c.room, c.me, { cardUid: uid, subAction: 'flood', targetPos: { x: 3, y: 3 } });
  report('B2 水桶把攻击距离内地块替换为水域并清除地块/单位燃烧',
    c.state.board[3][3].id === 'water' && !c.state.board[3][3].burning &&
    !c.foe.effects.some(e => e.type === 'burn'),
    { cell: c.state.board[3][3], effects: c.foe.effects });
}

/* B3 水桶超出攻击距离的地块不改造 */
{
  const c = mkDuel();
  const uid = giveWaterBucket(c);
  T.handleUseCard(c.room, c.me, { cardUid: uid, subAction: 'flood', targetPos: { x: 7, y: 7 } });
  report('B3 水桶不能改造超出自身攻击距离的地块',
    c.state.board[7][7].id === 'plain');
}

/* B4 走入水域去除燃烧 */
{
  const c = mkDuel();
  c.state.board[2][2] = { id: 'water', name: '水域', passable: true, x: 2, y: 2 };
  c.me.position = { x: 2, y: 2 };
  c.me.effects.push({ type: 'burn', damage: 2, duration: 3 });
  T.applyCellEntryEffects(c.room, c.state, c.me);
  report('B4 走入水域立即清除身上燃烧',
    !c.me.effects.some(e => e.type === 'burn'), c.me.effects);
}

/* B5 凋灵法球：中心15灼热 / 周围2格10灼热 */
{
  const c = mkDuel();
  const hpF = c.foe.hp, hpN = c.near.hp, hpB = c.behind.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'dread_orb', targetX: 3, targetY: 1 });
  report('B5 凋灵法球中心15、周围2格10灼热，超出2格不受伤',
    hpF - c.foe.hp === 15 && hpN - c.near.hp === 10 && hpB - c.behind.hp === 0,
    { center: hpF - c.foe.hp, near: hpN - c.near.hp, far: hpB - c.behind.hp });
}

/* B6 死亡之手：4灼热 + 点燃 + 禁锢1大回合，禁锢期间无法移动 */
{
  const c = mkDuel();
  const hpF = c.foe.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'dread_hand', targetX: 3, targetY: 1 });
  const root = c.foe.effects.find(e => e.type === 'dread_root');
  const burn = c.foe.effects.find(e => e.type === 'burn');
  T.handleMove(c.room, c.foe, { target: { x: 4, y: 1 } });
  report('B6 死亡之手：4灼热+点燃+禁锢1大回合且禁止移动',
    hpF - c.foe.hp === 4 && !!burn && !!root && root.bigRound === true &&
    c.foe.position.x === 3 && c.foe.position.y === 1,
    { dmg: hpF - c.foe.hp, burn: !!burn, root: root, pos: c.foe.position });
}

/* B7 禁锢期间每受一次伤害减少死亡之手CD 1回合 */
{
  const c = mkDuel();
  T.handleUseSkill(c.room, c.me, { skillId: 'dread_hand', targetX: 3, targetY: 1 });
  c.me.skillCooldowns.dread_hand = 4;
  const afterCast = c.me.skillCooldowns.dread_hand;
  T.applyDamage(c.foe, 5, c.state, c.me, { room: c.room, noSkillCrit: true });
  T.applyDamage(c.foe, 5, c.state, c.me, { room: c.room, noSkillCrit: true });
  report('B7 禁锢目标连续受击2次，死亡之手CD共减2',
    c.me.skillCooldowns.dread_hand === afterCast - 2,
    { afterCast, afterHits: c.me.skillCooldowns.dread_hand });
}

/* B8 死亡弹反窗口 0.6 秒 + 2发13灼热穿透黑激光 */
{
  const c = mkDuel();
  const win = T.sansMissWindowMs(c.me);
  const hpF = c.foe.hp, hpB = c.behind.hp;
  T.resolveSansMissSuccess(c.room, c.state, c.me, c.foe.id);
  report('B8 死亡弹反0.6秒窗口 + 2发13穿透激光命中攻击者与身后目标',
    win === 600 && hpF - c.foe.hp === 26 && hpB - c.behind.hp === 26,
    { win, foeDmg: hpF - c.foe.hp, behindDmg: hpB - c.behind.hp });
}

/* B9 恐惧之眼：凝视后每次受伤叠1层，5层进地狱空间；未凝视不叠层 */
{
  const c = mkDuel();
  T.applyDamage(c.foe, 5, c.state, c.me, { room: c.room, noSkillCrit: true });
  const noGaze = c.foe.dreadFearStacks || 0;
  T.handleUseSkill(c.room, c.me, { skillId: 'dread_eye', targetId: c.foe.id });
  for (let i = 0; i < 4; i++) {
    T.applyDamage(c.foe, 5, c.state, c.me, { room: c.room, noSkillCrit: true });
  }
  const stacks4 = c.foe.dreadFearStacks;
  T.applyDamage(c.foe, 5, c.state, c.me, { room: c.room, noSkillCrit: true });
  report('B9 凝视后叠5层恐惧进入6×6地狱空间（未凝视不叠层）',
    noGaze === 0 && stacks4 === 4 && !!(c.state.hellDuel && c.state.hellDuel.active) &&
    c.state.hellDuel.board.length === 6 && c.state.hellDuel.board[0].length === 6 &&
    c.state.hellDuel.board.every(row => row.every(cell => cell.id === 'lava')),
    { noGaze, stacks4, hellActive: !!(c.state.hellDuel && c.state.hellDuel.active) });
}

/* B10 地狱空间：随机初始位置 + 独立回合 + 主战场行动被拦截 */
{
  const c = mkDuel();
  T.enterDreadHellDuel(c.room, c.state, c.me, c.foe);
  const h = c.state.hellDuel;
  const pub = T.hellPublic(h);
  const distinct = h.players[0].position.x !== h.players[1].position.x || h.players[0].position.y !== h.players[1].position.y;
  const inBounds = h.players.every(u => u.position.x >= 0 && u.position.x < 6 && u.position.y >= 0 && u.position.y < 6);
  // 主战场回合推进不影响地狱独立回合
  const idxBefore = h.currentIndex, turnBefore = h.turn;
  T.handleEndTurn(c.room, c.foe);
  const independent = h.currentIndex === idxBefore && h.turn === turnBefore;
  report('B10 地狱空间随机位置、独立回合数据下发、与主战场回合解耦',
    distinct && inBounds && pub && pub.active === true && pub.players.length === 2 &&
    pub.currentPlayerId === h.dreadId && independent,
    { positions: h.players.map(u => u.position), current: pub && pub.currentPlayerId, independent });
}

/* B11 地狱空间：恐惧魔王50%减伤、25%冷却缩减、免疫岩浆伤害 */
{
  const c = mkDuel();
  T.enterDreadHellDuel(c.room, c.state, c.me, c.foe);
  const h = c.state.hellDuel;
  const d = h.players[0], t = h.players[1];
  d.position = { x: 0, y: 0 }; t.position = { x: 3, y: 0 }; // 固定进入攻击距离
  // 恐惧魔王结束回合：自己免疫岩浆，目标受到3点岩浆伤害，轮到目标
  const dHp0 = d.hp, tHp0 = t.hp;
  T.handleHellAction(c.room, d, { action: 'hell_end_turn' });
  const dreadLava = dHp0 - d.hp;
  const targetLava = tHp0 - t.hp;
  // 目标攻击恐惧魔王：50%伤害减免
  const dHp1 = d.hp;
  T.handleHellAction(c.room, t, { action: 'hell_attack', targetId: d.id });
  const dmgToDread = dHp1 - d.hp;
  report('B11 地狱恐惧魔王50%减伤/免疫岩浆，目标受岩浆3伤，25%冷却缩减',
    dmgToDread === Math.max(1, Math.round((t.attack || 1) * 0.5)) &&
    dreadLava === 0 && targetLava === 3 && T.dreadHellCd(4) === 3 && T.dreadHellCd(2) === 2,
    { dmgToDread, dreadLava, targetLava, cd4: T.dreadHellCd(4), cd2: T.dreadHellCd(2) });
}

/* B12 地狱决斗结束：恐惧魔王落败 → 胜者回主战场原位、败者死亡 */
{
  const c = mkDuel();
  const foeMainPos = { x: c.foe.position.x, y: c.foe.position.y };
  T.enterDreadHellDuel(c.room, c.state, c.me, c.foe);
  const h = c.state.hellDuel;
  const d = h.players[0], t = h.players[1];
  d.position = { x: 0, y: 0 }; t.position = { x: 3, y: 0 };
  t.attackRange = 4; // 固定射程，避免 buildPveAllyCharacter 随机装备导致偶发超距
  d.hp = 1;
  T.handleHellAction(c.room, d, { action: 'hell_end_turn' });
  T.handleHellAction(c.room, t, { action: 'hell_attack', targetId: d.id });
  report('B12 地狱内恐惧魔王死亡：胜者回主战场原位、败者死亡',
    !c.state.hellDuel && c.me.hp === 0 && c.me.alive === false &&
    c.foe.alive === true && c.foe.position.x === foeMainPos.x && c.foe.position.y === foeMainPos.y,
    { hellActive: !!(c.state.hellDuel && c.state.hellDuel.active), dreadHp: c.me.hp,
      dreadAlive: c.me.alive, foePos: c.foe.position });
}

/* B13 地狱决斗结束：目标落败 → 恐惧魔王回主战场原位继续战斗 */
{
  const c = mkDuel();
  const dreadMainPos = { x: c.me.position.x, y: c.me.position.y };
  T.enterDreadHellDuel(c.room, c.state, c.me, c.foe);
  const h = c.state.hellDuel;
  const d = h.players[0], t = h.players[1];
  d.position = { x: 0, y: 0 }; t.position = { x: 3, y: 0 };
  t.hp = 1;
  T.handleHellAction(c.room, d, { action: 'hell_attack', targetId: t.id });
  report('B13 地狱内目标死亡：恐惧魔王回主战场原位继续战斗',
    !c.state.hellDuel && c.foe.hp === 0 && c.me.alive === true &&
    c.me.position.x === dreadMainPos.x && c.me.position.y === dreadMainPos.y,
    { hellActive: !!(c.state.hellDuel && c.state.hellDuel.active), foeHp: c.foe.hp,
      dreadPos: c.me.position });
}

console.log('\n===== v34.11 专项：' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
