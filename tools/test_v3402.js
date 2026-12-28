/* v34.02 回归专项：PVE 中李蝶一号转换形态后继承初始形态的养成增伤（普攻/技能/大招）
 * 根因：lidie1Transform 变身时把 attack/baseAttack/chargedAttack/maxHp/armor 直接重置为
 *       LIDIE1_FORMS 的形态基础固定值（烈炎7/紫电9），覆盖了 buildPveAllyCharacter 注入的
 *       养成高攻击面板（星级/等级/武器/天赋），导致普攻伤害暴跌。
 * 修复：参照 v33.72 蛇刃 pveSnakeAtk，PVE 注入养成基准，变身时按形态比例缩放；PVP 无基准保持固定值。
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

/* ===== A. 静态：养成基准注入 ===== */
report('A1 buildPveAllyCharacter 为 lidie1 注入 4 项养成基准',
  /if \(charId === 'lidie1'\) \{[\s\S]{0,240}tpl\.pveLidie1Atk = tpl\.attack;[\s\S]{0,240}tpl\.pveLidie1Charged = tpl\.chargedAttack;[\s\S]{0,240}tpl\.pveLidie1Hp = tpl\.maxHp;[\s\S]{0,240}tpl\.pveLidie1Armor = tpl\.armor;/.test(ls));
report('A2 createGameState 仅 PVE 下发基准（PVP=0）',
  /pveLidie1Atk: \(isPve && charData\.id === 'lidie1'\) \? \(charData\.pveLidie1Atk \|\| 0\) : 0/.test(ls) &&
  ls.includes('pveLidie1Charged: (isPve && charData.id === \'lidie1\')') &&
  ls.includes('pveLidie1Hp: (isPve && charData.id === \'lidie1\')') &&
  ls.includes('pveLidie1Armor: (isPve && charData.id === \'lidie1\')'));
report('A3 变身按形态比例缩放（以 wudao 为基础分母）',
  ls.includes('var wudaoBase = LIDIE1_FORMS.wudao;') &&
  ls.includes('if ((player.pveLidie1Atk || 0) > 0) {') &&
  /player\.pveLidie1Atk \* cfg\.attack \/ wudaoBase\.attack/.test(ls) &&
  /player\.pveLidie1Hp \* cfg\.hp \/ wudaoBase\.hp/.test(ls) &&
  /player\.pveLidie1Armor \* cfg\.armor \/ wudaoBase\.armor/.test(ls));
report('A4 PVP 无基准走固定值分支（兼容历史）',
  /\} else \{\s*newAtk = cfg\.attack;\s*newCharged = cfg\.chargedAttack;\s*newMaxHp = cfg\.hp;\s*newArmor = cfg\.armor;\s*\}/.test(ls));
report('A5 变身不清除养成增伤倍率字段（普攻/技能/大招共用）',
  /pveAtkMul \/ skillDamageMult \/ wpnSkillMul \/ damageAmp[\s\S]{0,260}变身不清除/.test(ls) &&
  !/delete player\.pveAtkMul|player\.pveAtkMul = 1/.test(ls));
report('A6 character 面板同步为缩放后数值 + 日志用真实数值',
  ls.includes('player.character.attack = newAtk;') &&
  ls.includes('player.character.maxHp = newMaxHp;') &&
  ls.includes('攻${player.attack}/甲${player.armor}/血${player.maxHp}'));

/* ===== B. 运行时：验证比例缩放与增伤继承 ===== */
global.window = global; global.self = global;
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer && window.LocalGameServer._test;

if (T && T.buildPveAllyCharacter) {
  // B1: PVE 养成基准注入真实数值（高 attack 体现养成）
  const ally = T.buildPveAllyCharacter({ id: 'lidie1', star: 6, potential: 5,
    wpn: { stats: { atk: 100 }, passive: 'amp' }, lvAtkMul: 2, atkDisplay: 0 });
  report('B1 buildPveAllyCharacter 注入养成基准（attack 经星级/武器放大）',
    ally.pveLidie1Atk > 100 && ally.pveLidie1Hp === ally.maxHp &&
    ally.pveLidie1Charged === ally.chargedAttack && ally.pveLidie1Armor === ally.armor,
    { atk: ally.pveLidie1Atk, hp: ally.pveLidie1Hp, charged: ally.pveLidie1Charged });
  report('B2 养成增伤倍率字段存在（skillDamageMult 潜能 + amp 武器）',
    ally.skillDamageMult > 1 && ally.wpnSkillMul >= 1,
    { skillDamageMult: ally.skillDamageMult, wpnSkillMul: ally.wpnSkillMul });
}

if (T && T.lidie1Transform) {
  // 模拟 PVE 养成后的李蝶一号（基准 attack=100, hp=200, charged=150, armor=10）
  function mkPvePlayer() {
    return {
      characterId: 'lidie1', lidie1Form: 'wudao', lidie1Energy: 100,
      hp: 200, maxHp: 200, attack: 100, baseAttack: 100, chargedAttack: 150, armor: 10,
      attackRange: 1, moveRange: 2, skillCooldowns: {}, effects: [],
      pveLidie1Atk: 100, pveLidie1Charged: 150, pveLidie1Hp: 200, pveLidie1Armor: 10,
      pveAtkMul: 2.2, skillDamageMult: 1.4, wpnSkillMul: 1.15, damageAmp: 0.3, pveHealMul: 2,
      character: { id: 'lidie1', image: 'images/lidie1_wudao.jpg' },
      position: { x: 2, y: 2 }, name: '测试蝶一'
    };
  }
  const p = mkPvePlayer();
  const ok = T.lidie1Transform(null, null, p, 'lieyan');
  // 烈炎：attack 100*7/4=175, charged 150*10/6=250, hp 200*69/50=276, armor 10*4/2=20
  report('B3 PVE 变身烈炎：面板按形态比例缩放（继承养成）',
    ok === true && p.lidie1Form === 'lieyan' && p.attack === 175 &&
    p.baseAttack === 175 && p.chargedAttack === 250 && p.maxHp === 276 && p.armor === 20 &&
    p.character.attack === 175 && p.character.maxHp === 276,
    { atk: p.attack, charged: p.chargedAttack, hp: p.maxHp, armor: p.armor });
  report('B4 变身不清除增伤倍率（普攻/技能/大招增伤链保留）',
    p.pveAtkMul === 2.2 && p.skillDamageMult === 1.4 && p.wpnSkillMul === 1.15 && p.damageAmp === 0.3,
    { pveAtkMul: p.pveAtkMul, skillDamageMult: p.skillDamageMult, wpnSkillMul: p.wpnSkillMul, damageAmp: p.damageAmp });
  report('B4b 变身保留血量加成倍率（pveHealMul 回血/护盾链）',
    p.pveHealMul === 2, { pveHealMul: p.pveHealMul });
  const p2 = mkPvePlayer();
  T.lidie1Transform(null, null, p2, 'zidian');
  // 紫电：attack 100*9/4=225, hp 200*40/50=160
  report('B5 PVE 变身紫电：面板按比例缩放',
    p2.attack === 225 && p2.maxHp === 160 && p2.chargedAttack === 300,
    { atk: p2.attack, hp: p2.maxHp, charged: p2.chargedAttack });

  // B6: PVP 无基准 → 固定值（兼容 test_v3396 B7）
  const pvp = { characterId: 'lidie1', lidie1Form: 'wudao', lidie1Energy: 100,
    hp: 50, maxHp: 50, attack: 4, chargedAttack: 6, armor: 2, attackRange: 1, moveRange: 2,
    skillCooldowns: {}, effects: [], character: { id: 'lidie1', image: 'images/lidie1_wudao.jpg' },
    position: { x: 2, y: 2 }, name: 'PVP蝶一' };
  T.lidie1Transform(null, null, pvp, 'lieyan');
  report('B6 PVP 无养成基准仍用固定值（零回归）',
    pvp.attack === 7 && pvp.maxHp === 69 && pvp.armor === 4 && pvp.chargedAttack === 10,
    { atk: pvp.attack, hp: pvp.maxHp, armor: pvp.armor, charged: pvp.chargedAttack });
}

/* ===== C. 运行时：伤害链吃到增伤（普攻/技能/大招） ===== */
if (T && T.applyDamage) {
  function mkDmgCtx(atk) {
    const attacker = Object.assign({
      id: 'p_atk', name: '蝶一', characterId: 'lidie1', team: 0,
      pveAtkMul: 2.2, skillDamageMult: 1.4, wpnSkillMul: 1.15, damageAmp: 0.3,
      __skillDamageActive: false,
      __noSkillCrit: true // v34.04 技能暴击：隔离养成倍率精确断言
    }, atk || {});
    const target = { id: 'p_tgt', name: '目标', hp: 100000, maxHp: 100000, armor: 0, alive: true,
      team: 1, position: { x: 3, y: 3 }, effects: [], skillCooldowns: {} };
    const state = { started: true, mode: 'pve', board: { w: 9, h: 9 }, players: [attacker, target], log: [], actionUsed: {} };
    const room = { id: 'r_dmg', mode: 'pve', players: [attacker, target], state: state };
    return { attacker, target, state, room };
  }
  // 普攻：baseAtk=175（形态缩放后），吃 pveAtkMul + damageAmp
  const c1 = mkDmgCtx({ attack: 175 });
  const r1 = T.applyDamage(c1.target, 175, c1.state, c1.attacker, { room: c1.room });
  const expectedAtk = Math.round(Math.round(175 * 2.2) * 1.3); // pveAtkMul 后 damageAmp
  report('C1 普攻吃养成增伤（pveAtkMul × damageAmp）',
    r1.totalDamage === expectedAtk && expectedAtk > 175,
    { got: r1.totalDamage, expected: expectedAtk });
  // 技能：固定数值技能吃 pveAtkMul + skillDamageMult + wpnSkillMul + damageAmp
  // 16 × 2.2(pveAtkMul) × 1.4(skillDamageMult) × 1.15(wpnSkillMul) × 1.3(damageAmp) ≈ 73
  const c2 = mkDmgCtx({ attack: 175, __skillDamageActive: true });
  const r2 = T.applyDamage(c2.target, 16, c2.state, c2.attacker, { skillId: 'ld1_edge', room: c2.room });
  report('C2 技能吃养成增伤（pveAtkMul × skillDamageMult × wpnSkillMul × damageAmp）',
    r2.totalDamage > 16 && r2.totalDamage === 73,
    { got: r2.totalDamage });
  // 大招：ultAmp 标记，吃 pveAtkMul + damageAmp（技能倍率需 __skillDamageActive，延迟结算时按实际链路）
  // 20 × 2.2(pveAtkMul) × 1.3(damageAmp) ≈ 57
  const c3 = mkDmgCtx({ attack: 175 });
  const r3 = T.applyDamage(c3.target, 20, c3.state, c3.attacker,
    { skillId: 'ld1_flame_slash', element: 'fire', room: c3.room, ultAmp: true });
  report('C3 大招吃养成增伤（ultAmp 全链路）',
    r3.totalDamage > 20 && r3.totalDamage === 57,
    { got: r3.totalDamage });
}

console.log('\n==== v3402 专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
