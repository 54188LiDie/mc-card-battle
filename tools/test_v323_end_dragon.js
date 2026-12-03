/**
 * v32.3 验证（纯Node，离线 LocalGameServer）
 * 覆盖：
 *  A. 执行之龙角色定义（300血/攻7/甲7；技能CD；贴图；大招）
 *  B. buildBossRoom bossType=dragon + createGameState bossType
 *  C. 龙息：立即15伤(甲后13)+区域持续5回合每回合15伤+消散
 *  D. 冲撞：击退成功10伤 / 靠墙20伤 + BOSS位移到目标位置
 *  E. 冲击波：P1被拒、P2击退+15伤
 *  F. 无名之地：领域内玩家伤害被挡；法则能量；击杀→BOSS-50+爆炸20；5回合消散清场
 *  G. 门板=10盾；弹反=+15盾
 *  H. 303：代码空间内任意移动；空间内伤害+10%；每回合回5血
 *  I. 默认bossType=storm
 * 注：猎人为史蒂夫（甲2），实际扣血 = 原始伤害 - 2
 */
const path = require('path');
const mod = require(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'local-server.js'));
const S = mod.LocalGameServer;
const T = S._test;

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}
function assert(name, cond, detail) { report(name, !!cond, detail); }

// ============ A. 角色定义 ============
const room0 = T.buildBossRoom(
  [{ id: 1, name: 'P1', ws: null, character: 'steve' }],
  9001, 'random', null, 'dragon'
);
const bossP = room0.players[room0.players.length - 1];
assert('A1 BOSS为执行之龙且排最后', bossP.isBoss && bossP.character.id === 'execution_dragon' && bossP.character.name === '执行之龙');
assert('A2 一阶段数值 300/攻7/甲7', bossP.character.hp === 300 && bossP.character.attack === 7 && bossP.character.armor === 7);
assert('A3 贴图 execution_dragon.jpg', bossP.character.image === 'images/execution_dragon.jpg');
const abIds = bossP.character.abilities.map(a => a.id);
assert('A4 技能组 龙息/冲撞/冲击波', abIds.includes('dragon_breath') && abIds.includes('dragon_charge') && abIds.includes('shockwave'));
const breathAb = bossP.character.abilities.find(a => a.id === 'dragon_breath');
const chargeAb = bossP.character.abilities.find(a => a.id === 'dragon_charge');
const shockAb = bossP.character.abilities.find(a => a.id === 'shockwave');
assert('A5 技能CD 龙息5/冲撞3/冲击波2', breathAb.cd === 5 && chargeAb.cd === 3 && shockAb.cd === 2);
assert('A6 大招无名之地CD7', bossP.character.ultimate && bossP.character.ultimate.id === 'nameless_domain' && bossP.character.ultimate.cd === 7);

// ============ B. createGameState ============
const state = T.createGameState(room0);
room0.state = state;
assert('B1 state.bossType=dragon', state.bossType === 'dragon');
assert('B2 BOSS初始bossPhase=1', state.players.find(p => p.isBoss).bossPhase === 1);
assert('B3 BOSS无卡牌', state.players.find(p => p.isBoss).deck.length === 0);

const boss = state.players.find(p => p.isBoss);
const hunter = state.players.find(p => !p.isBoss);
const HUNTER_ARMOR = hunter.armor || 2;

function resetHunter(x, y) {
  hunter.hp = hunter.maxHp;
  hunter.alive = true;
  hunter.effects = [];
  hunter.position = { x, y };
}
function resetBoss(x, y) {
  boss.hp = boss.maxHp;
  boss.alive = true;
  boss.skillCooldowns = {};
  boss.position = { x, y };
}

// ============ C. 龙息 ============
resetBoss(2, 6);
resetHunter(4, 6);
T.handleUseSkill(room0, boss, { skillId: 'dragon_breath', targetX: 4, targetY: 6 });
assert('C1 龙息立即造成15伤(甲后13)', hunter.maxHp - hunter.hp === 15 - HUNTER_ARMOR, `实际${hunter.maxHp - hunter.hp}`);
assert('C2 龙息区域已创建(5回合)', state.breathZones.length === 1 && state.breathZones[0].turnsLeft === 5);
assert('C3 龙息CD=5', boss.skillCooldowns['dragon_breath'] === 5);
const hpAfterCast = hunter.hp;
T.tickBreathZonesPerTurn(room0, state);
assert('C4 区域tick再造成15伤(甲后13)', hunter.hp === hpAfterCast - (15 - HUNTER_ARMOR), `hp=${hunter.hp}`);
assert('C5 区域剩余4回合', state.breathZones[0].turnsLeft === 4);
hunter.position = { x: 0, y: 0 };
const hpOut = hunter.hp;
for (let i = 0; i < 4; i++) T.tickBreathZonesPerTurn(room0, state);
assert('C6 移出区域后不再受伤且5回合后消散', hunter.hp === hpOut && state.breathZones.length === 0);

// ============ D. 冲撞 ============
resetBoss(4, 6);
resetHunter(6, 6);
state.summons = [];
T.handleUseSkill(room0, boss, { skillId: 'dragon_charge', targetId: hunter.id });
assert('D1 冲撞：BOSS位移到目标位置', boss.position.x === 6 && boss.position.y === 6, `boss=(${boss.position.x},${boss.position.y})`);
assert('D2 冲撞：击退1格+10伤(甲后8)', hunter.position.x === 7 && (hunter.maxHp - hunter.hp) === 10 - HUNTER_ARMOR, `pos=(${hunter.position.x},${hunter.position.y}) dmg=${hunter.maxHp - hunter.hp}`);
// 靠墙：x=0列
resetBoss(2, 1);
resetHunter(0, 1);
T.handleUseSkill(room0, boss, { skillId: 'dragon_charge', targetId: hunter.id });
assert('D3 冲撞：靠墙20伤(甲后18)', (hunter.maxHp - hunter.hp) === 20 - HUNTER_ARMOR, `dmg=${hunter.maxHp - hunter.hp}`);

// ============ E. 冲击波 ============
resetBoss(2, 1);
resetHunter(3, 1);
const swHp0 = hunter.hp;
T.handleUseSkill(room0, boss, { skillId: 'shockwave' });
assert('E1 一阶段冲击波被拒（无伤害）', hunter.hp === swHp0);
boss.bossPhase = 2;
state.bossPhase = 2;
resetHunter(4, 1);
const swXBefore = hunter.position.x;
const swHp1 = hunter.hp;
T.handleUseSkill(room0, boss, { skillId: 'shockwave' });
assert('E2 二阶段冲击波造成15伤(甲后13)', (swHp1 - hunter.hp) === 15 - HUNTER_ARMOR, `dmg=${swHp1 - hunter.hp}`);
assert('E3 冲击波击退(远离BOSS)', hunter.position.x > swXBefore, `x ${swXBefore}→${hunter.position.x}`);

// ============ F. 无名之地 ============
resetBoss(2, 1);
resetHunter(5, 1);
T.handleUseSkill(room0, boss, { skillId: 'nameless_domain' });
assert('F1 领域已展开(5回合)', state.domain && state.domain.turnsLeft === 5);
let energies = state.summons.filter(s => s.type === 'law_energy');
assert('F2 初始生成2个法则能量(血30)', energies.length === 2 && energies.every(e => e.hp === 30 && e.maxHp === 30));
boss.hp = 350;
const resBlocked = T.applyDamage(boss, 30, state, hunter);
assert('F3 领域内玩家无法伤害BOSS', resBlocked.domainBlocked === true && boss.hp === 350);
// 击杀法能：与猎人同格 → 爆炸20(甲后18)
const en0 = energies[0];
en0.position = { x: hunter.position.x, y: hunter.position.y };
const hunterHpBefore = hunter.hp;
T.onLawEnergyKilled(room0, state, en0, hunter);
assert('F4 击杀法则能量→BOSS扣50', boss.hp === 300, `bossHp=${boss.hp}`);
assert('F5 法能爆炸对周围2格玩家20伤(甲后18)', (hunterHpBefore - hunter.hp) === 20 - HUNTER_ARMOR, `dmg=${hunterHpBefore - hunter.hp}`);
state.summons = state.summons.filter(s => s.type !== 'law_energy');
T.tickDragonMechanics(room0, state, boss);
assert('F6 领域倒计时4且回补法能', state.domain && state.domain.turnsLeft === 4 && state.summons.filter(s => s.type === 'law_energy').length === 2);
for (let i = 0; i < 4; i++) T.tickDragonMechanics(room0, state, boss);
assert('F7 5回合后领域消散且法能清除', state.domain === null && !state.summons.some(s => s.type === 'law_energy'));
resetHunter(5, 1);
boss.hp = 350;
const resAfter = T.applyDamage(boss, 30, state, hunter);
assert('F8 领域消散后玩家可正常伤害BOSS', !resAfter.domainBlocked && boss.hp === 350 - (resAfter.hpDamage || 0) && resAfter.hpDamage > 0, `hpDamage=${resAfter.hpDamage}`);

// ============ G. 门板/弹反 ============
const room1 = {
  id: 9002, mode: '1v1', mapId: 'random',
  players: [
    { id: 'a', name: 'Steve', ws: null, character: 'steve', isAI: false },
    { id: 'b', name: 'Blood', ws: null, character: 'blood_abyss', isAI: true }
  ],
  state: null, isAI: true
};
room1.state = T.createGameState(room1);
const steve = room1.state.players.find(p => p.characterId === 'steve');
const blood = room1.state.players.find(p => p.characterId === 'blood_abyss');
T.handleUseSkill(room1, steve, { skillId: 'door_shield' });
assert('G1 门板获得10点护盾', steve.shield === 10, `shield=${steve.shield}`);
T.handleUseSkill(room1, blood, { skillId: 'parry' });
assert('G2 弹反额外获得15点护盾', blood.shield === 15, `shield=${blood.shield}`);
assert('G3 门板描述为10护盾', steve.character.abilities.find(a => a.id === 'door_shield').description.includes('10点护盾'));
assert('G4 弹反描述含15护盾', blood.character.abilities.find(a => a.id === 'parry').description.includes('15点护盾'));

// ============ H. 303 代码空间 ============
const room2 = {
  id: 9003, mode: '1v1', mapId: 'random',
  players: [
    { id: 'c', name: 'E303', ws: null, character: 'entity303', isAI: false },
    { id: 'd', name: 'Foe', ws: null, character: 'steve', isAI: true }
  ],
  state: null, isAI: true
};
room2.state = T.createGameState(room2);
const p303 = room2.state.players.find(p => p.characterId === 'entity303');
const foe = room2.state.players.find(p => p.characterId === 'steve');
p303.formState = 'tachi';
p303.position = { x: 3, y: 3 };
foe.position = { x: 5, y: 3 };
T.handleUseSkill(room2, p303, { skillId: 'code_space' });
assert('H1 代码空间已展开', room2.state.codeSpace && room2.state.codeSpace.radius === 5 && room2.state.codeSpace.cx === 3 && room2.state.codeSpace.cy === 3);
// 任意移动：找空间内一个距离>2且可通行的地块（随机地图可能有山，扫描保证确定性）
room2.state.actionUsed.move = false;
p303.position = { x: 3, y: 3 };
let freeFar = null;
outer:
for (let dy = -5; dy <= 5; dy++) {
  for (let dx = -5; dx <= 5; dx++) {
    const d = Math.abs(dx) + Math.abs(dy);
    if (d <= 2 || d > 5) continue; // 必须在代码空间内（距中心≤5）且超出普适移动范围（>2）
    const tx = 3 + dx, ty = 3 + dy;
    if (tx < 0 || tx > 7 || ty < 0 || ty > 7) continue;
    const cell = room2.state.board[ty][tx];
    if (!cell.passable) continue;
    const occupied = room2.state.players.some(p => p.alive && p.id !== p303.id && p.position.x === tx && p.position.y === ty);
    if (occupied) continue;
    freeFar = { x: tx, y: ty, d };
    break outer;
  }
}
assert('H2pre 空间内存在距离>2的可行地块', !!freeFar, JSON.stringify(freeFar));
T.handleMove(room2, p303, { target: freeFar });
assert('H2 代码空间内超距移动被允许', p303.position.x === freeFar.x && p303.position.y === freeFar.y, `pos=(${p303.position.x},${p303.position.y}) want=(${freeFar.x},${freeFar.y})`);
// 空间外超距移动仍被拒
room2.state.actionUsed.move = false;
p303.position = { x: 0, y: 0 };
T.handleMove(room2, p303, { target: { x: 5, y: 0 } });
assert('H3 空间外超距移动仍被拒', p303.position.x === 0 && p303.position.y === 0);
// 空间内伤害+10%（10→11，甲2后实际扣9）
p303.position = { x: 4, y: 4 };
const foeHpBefore = foe.hp;
T.applyDamage(foe, 10, room2.state, p303);
const dealt = foeHpBefore - foe.hp;
assert('H4 代码空间内303伤害+10%', dealt === 11 - (foe.armor || 0), `10→扣血${dealt}`);
// 每回合回5血
p303.hp = p303.maxHp - 10;
T.tickCodeSpace(room2, room2.state);
assert('H5 代码空间每回合回5血', p303.hp === p303.maxHp - 5, `hp=${p303.hp}`);

// ============ I. 默认bossType ============
const roomS = T.buildBossRoom([{ id: 9, name: 'X', ws: null, character: 'steve' }], 9004, 'random', null);
assert('I1 默认bossType=storm（凋灵风暴）', roomS.players[roomS.players.length - 1].character.id === 'wither_storm_boss');
assert('I2 龙房间mode仍为boss（复用链路）', room0.mode === 'boss');

const passCount = results.filter(r => r.ok).length;
console.log('==============================');
console.log(`TOTAL: ${passCount}/${results.length} PASS`);
process.exit(passCount === results.length ? 0 : 1);
