/* v34.03 回归专项：蝶一五雷杀/空明斩机制 + 变身禁格挡 + 蛇刃继承加成
 * 7 子项：
 *  1) 五雷杀消耗目标所有导电层数，每层本次伤害+10%
 *  2) 场上每有1个目标被施加导电，紫电蝶一五雷杀CD-1
 *  3) 烈炎普攻命中燃烧目标：150%伤害 + 消耗燃烧 + 获得1层熔火
 *  4) 烈炎每获得1层熔火，空明斩CD-1
 *  5) PVE 五雷杀吃普攻加成(pveAtkMul)，空明斩吃双倍技能伤害加成(skillDamageMult×2)
 *  6) 两个大招CD都是5（修复此前误取武道 ld1_transcend.cd=0）
 *  7) 变身后不能用武术格挡；蛇刃变身后受到所有加成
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
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');

/* ===== A. 静态断言 ===== */
report('A1 五雷杀释放时消耗导电并锁定（case 清零 conductive）',
  /var ftConductive = ftTarget\.conductive \|\| 0;/.test(ls) &&
  /ftTarget\.conductive = 0;/.test(ls) &&
  /conductive: ftConductive/.test(ls));
report('A2 五雷杀结算每层导电+10%（ftMul = 1 + cond*0.10）',
  /var ftMul = 1 \+ ftCond \* 0\.10;/.test(ls) &&
  /Math\.round\(7 \* ftMul\)/.test(ls) &&
  /Math\.round\(\(15 \+ Math\.floor\(lostHp \* 0\.05\)\) \* ftMul\)/.test(ls));
report('A3 applyConductive 施加导电 → 紫电蝶一五雷杀CD-1',
  /function applyConductive\(target, layers, state, source\)/.test(ls) &&
  /p\.characterId !== 'lidie1' \|\| p\.lidie1Form !== 'zidian'/.test(ls) &&
  /p\.skillCooldowns\.ld1_five_thunder - 1/.test(ls));
report('A4 烈炎普攻燃烧目标150%伤害 + 消耗燃烧 + 获得熔火',
  /dmgResult\.damage \* 1\.5/.test(ls) &&
  /ld1BurnPunish/.test(ls) &&
  /target\.effects = target\.effects\.filter\(function \(e\) \{ return e\.type !== 'burn'; \}\);/.test(ls) &&
  /lidie1AddEmber\(player, 1\);/.test(ls));
report('A5 烈炎每获得1层熔火空明斩CD-1',
  /player\.lidie1Form === 'lieyan' && add > 0/.test(ls) &&
  /player\.skillCooldowns\.ld1_flame_slash - add/.test(ls));
report('A6 PVE 五雷杀吃普攻加成(pveAtkMul) + 空明斩双倍技能加成',
  /opts\.ld1FiveThunder && state && state\.mode === 'pve'/.test(ls) &&
  /opts\.ld1FlameSlash && state && state\.mode === 'pve'\) sdm \*= 2/.test(ls) &&
  /ld1FlameSlash: true/.test(ls) && /ld1FiveThunder: true/.test(ls));
report('A7 形态大招CD固定5（修复误取武道cd=0）',
  /skillId === 'ld1_flame_slash' \|\| skillId === 'ld1_five_thunder'/.test(ls) &&
  /cd = l1UltCdDef\.cd;/.test(ls) &&
  ls.includes("lieyan: { id: 'ld1_flame_slash', name: '烈炎空明斩', cd: 5") &&
  ls.includes("zidian: { id: 'ld1_five_thunder', name: '极闪五雷杀', cd: 5"));
report('A8 变身后不能用武术格挡（服务端+前端）',
  /target\.characterId === 'lidie1'\) return \(target\.lidie1Form \|\| 'wudao'\) === 'wudao'/.test(ls) &&
  /gamePlayer\.characterId === 'lidie1' && \(gamePlayer\.lidie1Form \|\| 'wudao'\) === 'wudao'/.test(ls) &&
  /_guardFree = skillId === 'ld1_guard' && _myL1Form === 'wudao'/.test(gj));
report('A9 蛇刃变身后 character 面板同步为缩放后值（继承加成）',
  /player\.character\.attack = player\.attack;/.test(ls) &&
  /player\.character\.chargedAttack = player\.chargedAttack \|\| player\.attack;/.test(ls) &&
  /pveAtkMul\/skillDamageMult\/wpnSkillMul\/damageAmp 是玩家独立字段/.test(ls));

/* ===== B. 运行时：vm 沙箱 ===== */
global.window = global; global.self = global;
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer && window.LocalGameServer._test;

function mkCtx(over) {
  const attacker = Object.assign({
    id: 'p_atk', name: '蝶一', characterId: 'lidie1', team: 0, lidie1Form: 'zidian',
    pveAtkMul: 2, skillDamageMult: 1.5, wpnSkillMul: 1, damageAmp: 0, __skillDamageActive: true
  }, (over && over.attacker) || {});
  const target = Object.assign({
    id: 'p_tgt', name: '目标', hp: 100000, maxHp: 100000, armor: 0, alive: true, team: 1,
    position: { x: 3, y: 3 }, effects: [], skillCooldowns: {}, conductive: 0
  }, (over && over.target) || {});
  const state = Object.assign({
    started: true, mode: 'pve', players: [attacker, target], summons: [], log: [],
    actionUsed: {}, board: Array.from({ length: 9 }, () => new Array(9).fill({}))
  }, (over && over.state) || {});
  const room = { id: 'r_t', mode: 'pve', players: [attacker, target], state: state };
  return { attacker, target, state, room };
}

/* B1: 五雷杀结算 —— 导电层数倍率作用于雷击与终结 */
if (T && T.applyLidie1FiveThunderDamage) {
  const c0 = mkCtx({ target: { conductive: 0 } });
  const before0 = c0.target.hp;
  T.applyLidie1FiveThunderDamage(c0.room, c0.state, c0.attacker, { targetId: c0.target.id, conductive: 0 });
  const dmg0 = before0 - c0.target.hp;

  const c5 = mkCtx({ target: { conductive: 0 } });
  const before5 = c5.target.hp;
  T.applyLidie1FiveThunderDamage(c5.room, c5.state, c5.attacker, { targetId: c5.target.id, conductive: 5 });
  const dmg5 = before5 - c5.target.hp;

  report('B1 五雷杀5层导电伤害显著高于0层（每层+10%）',
    dmg5 > dmg0 && dmg5 >= dmg0 * 1.35,
    { dmg0: dmg0, dmg5: dmg5, ratio: (dmg5 / dmg0).toFixed(2) });
  const c2 = mkCtx({ target: { conductive: 0 } });
  c2.target.conductive = 7;
  // 模拟释放时清零（通过 handleUseSkill 路径较复杂，这里直接验证 applyConductive 清零链路存在 + 结算读 data.conductive）
  report('B2 五雷杀结算读 data.conductive 而非实时目标值（动画期间锁定）',
    /data\.conductive \|\| 0/.test(ls));
}

/* B3: 施加导电 → 紫电蝶一五雷杀CD-1 */
if (T && T.applyConductive) {
  const c = mkCtx({ target: { conductive: 0 } });
  c.attacker.skillCooldowns = { ld1_five_thunder: 5 };
  T.applyConductive(c.target, 2, c.state, null);
  report('B3 导电施加后紫电蝶一五雷杀CD-1',
    c.target.conductive === 2 && c.attacker.skillCooldowns.ld1_five_thunder === 4,
    { conductive: c.target.conductive, cd: c.attacker.skillCooldowns.ld1_five_thunder });
  // 武道形态不受益
  const c2 = mkCtx({ target: { conductive: 0 } });
  c2.attacker.lidie1Form = 'wudao';
  c2.attacker.skillCooldowns = { ld1_five_thunder: 5 };
  T.applyConductive(c2.target, 1, c2.state, null);
  report('B3b 武道形态不因导电减五雷杀CD',
    c2.attacker.skillCooldowns.ld1_five_thunder === 5,
    { cd: c2.attacker.skillCooldowns.ld1_five_thunder });
}

/* B4: 熔火获得 → 空明斩CD-1 */
if (T && T.lidie1AddEmber) {
  const p = { characterId: 'lidie1', lidie1Form: 'lieyan', lidie1Embers: 0,
    skillCooldowns: { ld1_flame_slash: 5 }, id: 'p_e', position: { x: 1, y: 1 } };
  T.lidie1AddEmber(p, 1);
  report('B4 烈炎获得1层熔火 → 空明斩CD 5→4',
    p.lidie1Embers === 1 && p.skillCooldowns.ld1_flame_slash === 4,
    { embers: p.lidie1Embers, cd: p.skillCooldowns.ld1_flame_slash });
  const p2 = { characterId: 'lidie1', lidie1Form: 'wudao', lidie1Embers: 0,
    skillCooldowns: { ld1_flame_slash: 5 }, id: 'p_e2', position: { x: 1, y: 1 } };
  T.lidie1AddEmber(p2, 1);
  report('B4b 武道获得熔火不减空明斩CD',
    p2.skillCooldowns.ld1_flame_slash === 5, { cd: p2.skillCooldowns.ld1_flame_slash });
}

/* B5: PVE 空明斩双倍技能加成（skillDamageMult×2） */
if (T && T.applyDamage) {
  function slashDmg(withMark) {
    const c = mkCtx({ attacker: { lidie1Form: 'lieyan', __skillDamageActive: true, skillDamageMult: 1.5, pveAtkMul: 1, wpnSkillMul: 1, damageAmp: 0 },
      target: { hp: 100000, maxHp: 100000 } });
    const before = c.target.hp;
    // v34.04：关闭技能暴击，避免暴击随机性干扰双倍技能加成倍率对比
    const opts = { skillId: 'ld1_flame_slash', element: 'fire', room: c.room, ultAmp: true, noSkillCrit: true };
    if (withMark) opts.ld1FlameSlash = true;
    T.applyDamage(c.target, 20, c.state, c.attacker, opts);
    return before - c.target.hp;
  }
  const noMark = slashDmg(false);   // 20 * 1.5 = 30
  const withMark = slashDmg(true);  // 20 * 3 = 60
  report('B5 PVE 空明斩双倍技能加成（标记后伤害约2倍）',
    withMark > noMark && withMark >= noMark * 1.9,
    { noMark: noMark, withMark: withMark, ratio: (withMark / noMark).toFixed(2) });
}

/* B5b: PVE 武器条件增伤被动作用于技能伤害（白银/破舰/碎冠） */
if (T && T.applyDamage) {
  // 通用技能伤害测试：固定基数20，skillDamageMult=1, wpnSkillMul=1, pveAtkMul=1，仅测武器被动增量
  function skillWpnDmg(passive, targetOver, attackerOver) {
    const c = mkCtx({
      attacker: Object.assign({ lidie1Form: undefined, __skillDamageActive: true,
        skillDamageMult: 1, pveAtkMul: 1, wpnSkillMul: 1, damageAmp: 0,
        character: { wpnPassive: passive } }, attackerOver || {}),
      target: Object.assign({ hp: 100000, maxHp: 100000, armor: 0 }, targetOver || {})
    });
    const before = c.target.hp;
    // v34.04：禁用技能暴击，避免暴击随机性干扰武器被动增量对比
    T.applyDamage(c.target, 20, c.state, c.attacker, { skillId: 'test_skill', ignoreArmor: true, noSkillCrit: true, room: c.room });
    return before - c.target.hp;
  }
  const base = skillWpnDmg('none', {});                       // 20
  const silverHigh = skillWpnDmg('silver_edge', { armor: 10 });// 20*1.25=25
  const silverLow = skillWpnDmg('silver_edge', { armor: 2 });  // 20（护甲<8不触发）
  report('B5b-1 白银之刃：技能对高甲(≥8)目标+25%，低甲不触发',
    silverHigh >= base * 1.24 && silverLow === base,
    { base, silverHigh, silverLow });
  // 水域目标：需要 board 中目标格为 water
  function skillGrinnDmg(cellId) {
    const c = mkCtx({
      attacker: { lidie1Form: undefined, __skillDamageActive: true, skillDamageMult: 1,
        pveAtkMul: 1, wpnSkillMul: 1, damageAmp: 0, character: { wpnPassive: 'grinn_edge' } },
      target: { hp: 100000, maxHp: 100000, armor: 0, position: { x: 2, y: 2 } }
    });
    c.state.board[2][2] = { id: cellId };
    const before = c.target.hp;
    // v34.04：禁用技能暴击，避免暴击随机性干扰武器被动增量对比
    T.applyDamage(c.target, 20, c.state, c.attacker, { skillId: 'test_skill', ignoreArmor: true, noSkillCrit: true, room: c.room });
    return before - c.target.hp;
  }
  const grinnWater = skillGrinnDmg('water');   // 20*1.3=26
  const grinnLand = skillGrinnDmg('grass');    // 20
  report('B5b-2 破舰·格灵之刃：技能对水域目标+30%，陆地不触发',
    grinnWater >= base * 1.29 && grinnLand === base,
    { grinnWater, grinnLand });
  const crownHigher = skillWpnDmg('crown_shard', { armor: 10 }, { armor: 3 }); // 20*1.35=27
  const crownLower = skillWpnDmg('crown_shard', { armor: 2 }, { armor: 8 });   // 20
  report('B5b-3 碎冠之刃：技能对护甲更高目标+35%，护甲更低不触发',
    crownHigher >= base * 1.34 && crownLower === base,
    { crownHigher, crownLower });
  // noWpnSkillAmp 门禁：以 attack 为基数的技能跳过武器加成，避免重复
  function skillNoWpnAmp(passive) {
    const c = mkCtx({
      attacker: { lidie1Form: undefined, __skillDamageActive: true, skillDamageMult: 1,
        pveAtkMul: 1, wpnSkillMul: 2.5, damageAmp: 0, character: { wpnPassive: passive } },
      target: { hp: 100000, maxHp: 100000, armor: 12 }
    });
    const before = c.target.hp;
    T.applyDamage(c.target, 20, c.state, c.attacker, { skillId: 'test_skill', noWpnSkillAmp: true, noSkillCrit: true, ignoreArmor: true, room: c.room });
    return before - c.target.hp;
  }
  report('B5b-4 noWpnSkillAmp 技能跳过武器加成（含条件增伤），避免重复',
    skillNoWpnAmp('silver_edge') === base, { dmg: skillNoWpnAmp('silver_edge'), base });
}

/* B6: isMissResponseTarget 变身后禁用格挡 */
if (T && T.isMissResponseTarget) {
  const wudao = { characterId: 'lidie1', lidie1Form: 'wudao', alive: true };
  const lieyan = { characterId: 'lidie1', lidie1Form: 'lieyan', alive: true };
  const zidian = { characterId: 'lidie1', lidie1Form: 'zidian', alive: true };
  report('B6 武道可格挡、烈炎/紫电不可格挡',
    T.isMissResponseTarget(wudao) === true &&
    T.isMissResponseTarget(lieyan) === false &&
    T.isMissResponseTarget(zidian) === false);
}

/* B7: 蛇刃变身后 character 面板同步为缩放后值 + 加成字段保留 */
if (T && T.snakeHimTransform) {
  const sh = { characterId: 'snake_him', snakeForm: 'liberated', hp: 100, maxHp: 100,
    attack: 350, baseAttack: 350, chargedAttack: 350, armor: 3, attackRange: 2, moveRange: 2,
    pveSnakeAtk: 350, pveAtkMul: 2, skillDamageMult: 1.5, wpnSkillMul: 1.2, damageAmp: 0.1,
    skillCooldowns: {}, effects: [],
    character: { id: 'snake_him', image: 'images/snake_him_liberated.jpg' },
    position: { x: 1, y: 1 }, name: '蛇刃' };
  T.snakeHimTransform(null, null, sh, 'devoured', '测试进化');
  report('B7 蛇刃变身后 character.attack 同步缩放后值（非形态基础8）',
    sh.character.attack === sh.attack && sh.attack > 100 &&
    sh.character.chargedAttack === sh.chargedAttack,
    { atk: sh.attack, charAtk: sh.character.attack, charged: sh.character.chargedAttack });
  report('B7b 蛇刃变身不清除养成加成字段',
    sh.pveAtkMul === 2 && sh.skillDamageMult === 1.5 && sh.wpnSkillMul === 1.2 && sh.damageAmp === 0.1,
    { pveAtkMul: sh.pveAtkMul, skillDamageMult: sh.skillDamageMult });
}

console.log('\nTOTAL %d | PASS %d | FAIL %d', pass + fail, pass, fail);
process.exit(fail === 0 ? 0 : 1);
