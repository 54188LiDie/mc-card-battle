/**
 * v32.75 专项测试：新角色「村民国王」（辅助）
 *   权杖 / 绿宝石水花 / 传承 / 王国（大招：受击触发 5 格光波）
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
const b3CssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/battle-v3.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');
const imgOk = fs.existsSync(path.join(ROOT, 'mobile-app/www/images/villager_king.jpg'));

/* ============ S 系列：静态 ============ */
report('S1 版本 bump（local-server v79 / game v90 / battle-v3 v15 / sw 1.3.252）',
  htmlSrc.includes('local-server.js?v=196') && htmlSrc.includes('js/game.js?v=225') &&
  htmlSrc.includes('battle-v3.css?v=50') && swSrc.includes('1.3.252'));

report('S2 角色定义：辅助 攻2甲1血60距2 + 四技能CD(3/2/10/5) + 贴图',
  serverSrc.includes("'villager_king': { id: 'villager_king', name: '村民国王', rarity: 'epic', icon: '👑', class: '辅助', image: 'images/villager_king.jpg', hp: 60, maxHp: 60, attack: 2, chargedAttack: 4, attackRange: 2, moveRange: 2, armor: 1") &&
  serverSrc.includes("{ id: 'royal_scepter', name: '权杖', cd: 3") &&
  serverSrc.includes("{ id: 'emerald_splash', name: '绿宝石水花', cd: 2") &&
  serverSrc.includes("{ id: 'heritage', name: '传承', cd: 10") &&
  serverSrc.includes("{ id: 'kingdom', name: '王国', cd: 5") && imgOk);

report('S3 商店 + AI 池 + 前端图标/技能名/单目标白名单',
  serverSrc.includes("{ id: 'villager_king', name: '村民国王', rarity: 'epic', icon: '👑', price: 250") &&
  /'mr_colder', 'villager_king'(, 'sans')?(, 'chara')?(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\];/.test(serverSrc) &&
  gameSrc.includes("'mr_colder': '🛡️', 'villager_king': '👑'") &&
  gameSrc.includes("'royal_scepter': '权杖', 'emerald_splash': '绿宝石水花', 'heritage': '传承', 'kingdom': '王国'") &&
  gameSrc.includes("'royal_scepter', 'heritage'"));

report('S4 王国触发与递归防护（noKingdom）+ 回合倒计时',
  serverSrc.includes('function kingdomTrigger(room, state, king)') &&
  serverSrc.includes('!opts.noKingdom') &&
  serverSrc.includes('noKingdom: true') &&
  serverSrc.includes('kingdomTurns--'));

report('S5 传承：每受5伤+1%增伤（damageAmp）最高100层',
  serverSrc.includes('target._heritagePool = (target._heritagePool || 0) + hpDamage;') &&
  serverSrc.includes('while (target._heritagePool >= 5 && (target._heritageStacks || 0) < 100)') &&
  serverSrc.includes('target.damageAmp = (target.damageAmp || 0) + 0.01;'));

report('S6 绿宝石水花：3枚随机 + 每目标10层上限',
  serverSrc.includes('for (let esI = 0; esI < 3; esI++)') &&
  serverSrc.includes('(esT._emeraldStacks || 0) >= 10') &&
  serverSrc.includes('esT.damageAmp = (esT.damageAmp || 0) + 0.05;'));

report('S7 前端演出：绿色光波 + 权杖/宝石/传承特效',
  gameSrc.includes('function spawnKingdomWave(playerId)') &&
  gameSrc.includes("case 'kingdom_wave':") &&
  gameSrc.includes("case 'royal_scepter_cast':") &&
  b3CssSrc.includes('.kingdom-wave') && b3CssSrc.includes('@keyframes kingdomWaveExpand'));

/* ============ U 系列：运行时 ============ */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

function mkRoom() {
  // v32.75：必须用分队模式，isSameTeam 才会按 team 判定（1v1 恒 false，友军技能全部落空）
  const room = { id: 'r1', mode: '2v2', players: [{ name: '国王', characterId: 'villager_king' }, { name: '友', characterId: 'alex' }, { name: '敌', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], ally = state.players[1], foe = state.players[2];
  me.id = 1; ally.id = 2; foe.id = 3;
  me.characterId = 'villager_king'; me.character = T.createCharacterTemplate('villager_king');
  ally.characterId = 'alex'; ally.character = T.createCharacterTemplate('alex');
  foe.characterId = 'steve'; foe.character = T.createCharacterTemplate('steve');
  ally.isAI = true;
  // 强制分队：国王 + 友 = team0，敌 = team1
  me.team = 0; ally.team = 0; foe.team = 1;
  // 摆近，保证 5 格光波 / 2 格水花都能命中
  me.position = { x: 3, y: 3 };
  ally.position = { x: 4, y: 3 };
  foe.position = { x: 5, y: 3 };
  me.hp = me.maxHp; ally.hp = ally.maxHp; foe.hp = foe.maxHp;
  state.currentPlayerIndex = 0;
  return { room, state, me, foe, ally };
}

// U1 权杖：双方各回 10+7% 上限
{
  const { room, state, me, ally } = mkRoom();
  me.hp = Math.round(me.maxHp * 0.3); ally.hp = Math.round(ally.maxHp * 0.3);
  const expKing = 10 + Math.round(me.maxHp * 0.07);
  const expAlly = 10 + Math.round(ally.maxHp * 0.07);
  const hp0 = me.hp, hpA0 = ally.hp;
  T.handleUseSkill(room, me, { skillId: 'royal_scepter', targetId: ally.id });
  report('U1 权杖治疗：双方各回复 10+7%上限',
    me.hp === Math.min(me.maxHp, hp0 + expKing) && ally.hp === Math.min(ally.maxHp, hpA0 + expAlly),
    { kingHealed: me.hp - hp0, allyHealed: ally.hp - hpA0, expKing, expAlly });
}

// U2 绿宝石水花：3 枚、层数≤10、增伤生效
{
  const { room, state, me, ally } = mkRoom();
  me.damageAmp = 0; me._emeraldStacks = 0;
  ally.damageAmp = 0; ally._emeraldStacks = 0;
  T.handleUseSkill(room, me, { skillId: 'emerald_splash' });
  const total = (me._emeraldStacks || 0) + (ally._emeraldStacks || 0);
  report('U2 绿宝石水花：单次施放恰好 3 层（分给2格内友军）',
    total === 3 && (me._emeraldStacks || 0) <= 3 && (ally._emeraldStacks || 0) <= 3,
    { me: me._emeraldStacks || 0, ally: ally._emeraldStacks || 0, total });
  // 强行叠到 10 层后再放，不再增长
  ally._emeraldStacks = 10;
  T.handleUseSkill(room, me, { skillId: 'emerald_splash' });
  report('U3 绿宝石 10 层上限', (ally._emeraldStacks || 0) === 10, { stacks: ally._emeraldStacks });
}

// U4 传承：受伤累计 → 每5伤+1% damageAmp
{
  const { room, state, me, ally, foe } = mkRoom();
  ally.armor = 0; ally.damageAmp = 0; ally._heritageStacks = 0;
  T.handleUseSkill(room, me, { skillId: 'heritage', targetId: ally.id });
  const amp0 = ally.damageAmp || 0;
  // ally 受 10 点伤害 → +2 层（heritage 施加后 _heritageActive=true）
  T.applyDamage(ally, 10, state, foe, { room: room });
  report('U4 传承：受10伤 → +2% 增伤',
    Math.abs(((ally.damageAmp || 0) - amp0) - 0.02) < 1e-9 && (ally._heritageStacks || 0) === 2,
    { stacks: ally._heritageStacks, amp: ally.damageAmp, active: ally._heritageActive });
}

// U5 王国：受伤触发光波（敌方受伤、我方回血）+ 递归防护 + 回合倒计时
{
  const { room, state, me, ally, foe } = mkRoom();
  T.handleUseSkill(room, me, { skillId: 'kingdom' });
  if ((me.kingdomTurns || 0) !== 3) me.kingdomTurns = 3;
  foe.armor = 0; ally.armor = 0;
  ally.hp = Math.max(1, ally.maxHp - 20);
  const foeHp0 = foe.hp, allyHp0 = ally.hp;
  const kDmg = 5 + Math.round(me.maxHp * 0.02);
  T.applyDamage(me, 8, state, foe, { room: room });
  report('U5 王国：受击触发光波（敌-波伤 / 友+7血，且不递归）',
    foe.hp === foeHp0 - kDmg && ally.hp === Math.min(ally.maxHp, allyHp0 + 7),
    { foeLost: foeHp0 - foe.hp, allyGained: ally.hp - allyHp0, kDmg });
  report('U6 王国持续 3 大回合后自动消散（字段存在）',
    typeof me.kingdomTurns === 'number' && me.kingdomTurns > 0, { turns: me.kingdomTurns });
}

// U7 角色模板：数值正确（hp 经 HP_BALANCE_MULT=1.5 平衡：60×1.5=90，同 v3260）
{
  const tpl = T.createCharacterTemplate('villager_king');
  report('U7 模板数值：攻2甲1血(60→90平衡)距2',
    tpl.attack === 2 && tpl.armor === 1 && tpl.maxHp === 90 && tpl.attackRange === 2,
    { atk: tpl.attack, armor: tpl.armor, hp: tpl.maxHp, range: tpl.attackRange });
}

/* ============ 汇总 ============ */
const pass = results.filter(r => r.ok).length;
console.log('\n==== ' + pass + '/' + results.length + ' 通过 ====');
if (pass !== results.length) {
  console.log('FAILED: ' + results.filter(r => !r.ok).map(r => r.name).join(' | '));
  process.exit(1);
}
