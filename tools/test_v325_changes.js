/**
 * v32.5 验证（纯Node，离线 LocalGameServer）
 *  A. 护盾法杖改为对2格内全体友军生效（详见 test_v324_lich.js C 段）
 *  B. AI 不攻击队友的召唤物（isAllySummon + handleAttackSummon 对AI拦截）
 *  C. 聊天栏「终焉之力」→ 玩家变身执行之龙（applyDragonForceCheat），且无聊天/日志提示
 *  D. isAllySummon 判定：自己/同队/敌方/法则能量
 *  E. 源码级：AI 召唤物目标过滤已统一用 isAllySummon
 */
const path = require('path');
const fs = require('fs');
const mod = require(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'local-server.js'));
const S = mod.LocalGameServer;
const T = S._test;

const results = [];
function assert(name, cond, detail) {
  results.push({ name, ok: !!cond });
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const src = fs.readFileSync(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'local-server.js'), 'utf8');

// ============ B. AI 不攻击队友召唤物 ============
const roomB = T.buildBossRoom([
  { id: 41, name: 'H1', ws: null, character: 'twilight_lich' },
  { id: 42, name: 'H2', ws: null, character: 'steve' }
], 9201, 'random', null, 'dragon');
roomB.state = T.createGameState(roomB);
const h1 = roomB.state.players.find(p => p.name === 'H1');
const h2 = roomB.state.players.find(p => p.name === 'H2');
const boss = roomB.state.players.find(p => p.characterId === 'execution_dragon');
h1.isAI = true; h2.isAI = true;

roomB.state.summons = [];
T.handleUseSkill(roomB, h1, { skillId: 'zombie_staff' });
const zombie = roomB.state.summons.find(s => s.type === 'zombie');
assert('B1 队友H1成功召唤僵尸', !!zombie, JSON.stringify((roomB.state.summons || []).map(s => s.type)));

if (zombie) {
  // 同队AI H2 攻击该僵尸 → 守卫拦截，HP不变
  h2.position = { x: zombie.position.x, y: zombie.position.y + 1 };
  const hpBefore = zombie.hp;
  T.handleAttackSummon(roomB, h2, zombie);
  assert('B2 同队AI不攻击队友的僵尸（HP不变）', zombie.hp === hpBefore, `hp ${hpBefore}→${zombie.hp}`);

  // 敌方BOSS攻击同一僵尸 → 造成伤害
  boss.position = { x: zombie.position.x, y: zombie.position.y + 1 };
  h2.position = { x: 0, y: 0 };
  const hpBefore2 = zombie.hp;
  T.handleAttackSummon(roomB, boss, zombie);
  assert('B3 敌方(BOSS)仍可攻击该僵尸', zombie.hp < hpBefore2, `hp ${hpBefore2}→${zombie.hp}`);
}

// ============ D. isAllySummon 判定 ============
if (zombie) {
  assert('D1 自己拥有的召唤物 → true', T.isAllySummon(roomB.state, h1, zombie) === true);
  assert('D2 同队队友的召唤物 → true', T.isAllySummon(roomB.state, h2, zombie) === true);
  assert('D3 敌方的召唤物 → false', T.isAllySummon(roomB.state, boss, zombie) === false);
}
const law = { id: 'law1', ownerId: boss.id, type: 'law_energy', hp: 30, position: { x: 3, y: 3 } };
assert('D4 执行之龙的法则能量对猎人是敌方', T.isAllySummon(roomB.state, h1, law) === false);
assert('D5 法则能量对BOSS自身是友方（AI龙不打自己法能）', T.isAllySummon(roomB.state, boss, law) === true);

// ============ C. 终焉之力作弊码 ============
const roomC = T.buildBossRoom([
  { id: 51, name: 'P1', ws: null, character: 'steve' }
], 9202, 'random', null, 'dragon');
roomC.state = T.createGameState(roomC);
const p1 = roomC.state.players.find(p => p.name === 'P1');
const okCheat = T.applyDragonForceCheat(roomC, p1);
assert('C1 返回true生效', okCheat === true);
assert('C2 变身执行之龙(characterId)', p1.characterId === 'execution_dragon', p1.characterId);
assert('C3 满血重生(300)且bossPhase=2', p1.hp === 300 && p1.maxHp === 300 && p1.bossPhase === 2, `hp=${p1.hp} phase=${p1.bossPhase}`);
assert('C4 攻/甲/距离套用龙模板(7/7/3)', p1.attack === 7 && p1.armor === 7 && p1.attackRange === 3, `atk=${p1.attack} armor=${p1.armor} range=${p1.attackRange}`);
assert('C5 幂等：再次变身返回false', T.applyDragonForceCheat(roomC, p1) === false);

// 源码级：聊天栏分支存在且静默
assert('C6 聊天栏含终焉之力分支', src.includes("chatText === '终焉之力'"));
assert('C7 终焉之力分支处理后直接break（不广播聊天=无提示）',
  /chatText === '终焉之力'[\s\S]{0,220}?applyDragonForceCheat\(playerRoom, player\);\s*break;/.test(src));
const fnStart = src.indexOf('function applyDragonForceCheat');
const fnEnd = src.indexOf('\r\n}\r\n', fnStart);
const fnBody = src.slice(fnStart, fnEnd);
assert('C8 变身函数无 addLog/聊天广播（无提示）', !fnBody.includes('addLog(') && !fnBody.includes("'chat'"));

// ============ E. 源码级：AI 过滤统一 isAllySummon ============
assert('E1 AI召唤物目标过滤已统一用 isAllySummon（≥4处）',
  (src.match(/!isAllySummon\(state, aiPlayer, s\)/g) || []).length >= 4,
  `count=${(src.match(/!isAllySummon\(state, aiPlayer, s\)/g) || []).length}`);
assert('E2 handleAttackSummon 含AI同队拦截', /player\.isAI && isAllySummon\(state, player, summon\)/.test(src));

console.log('\n=== SUMMARY ===');
const pass = results.filter(r => r.ok).length;
console.log(pass + '/' + results.length + ' PASS');
results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.name));
process.exit(pass === results.length ? 0 : 1);
