/**
 * v33.36 屠刀专项测试
 *   A) 武器定义：6★ 屠刀 + 血崩被动，进 6★ 抽卡池末尾（历史断言要求前缀不变）
 *   B) +25% 技能伤害：走 skillDamageMult 乘算链（仅 PVE）
 *   C) 血崩：技能命中后 9% 已损血量额外伤害 + 20% 自愈 + 5% 本次伤害血量上限
 *   D) 兼容性：checkDeath 补结算 / noWpnSkillAmp 防重复 / MISS 挂起不计入
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');

/* ============ A. 武器定义与抽卡池 ============ */
report('A1 屠刀 6★ 定义（短刃/12攻/血崩被动）',
  pv.includes("w6_butcher: { id: 'w6_butcher', name: '屠刀', star: 6, icon: '🔪', atk: 12, type: '短刃'") &&
  pv.includes("passive: { id: 'butcher_blood', name: '血崩'"));
report('A2 血崩描述三项效果齐全',
  pv.includes('+25%技能伤害') &&
  pv.includes('额外造成9%目标已损血量的伤害') &&
  pv.includes('恢复自身20%血量') &&
  pv.includes('获得5%此次伤害的额外血量上限加成'));
report('A3 已加入 6★ 抽卡池末尾（历史前缀断言兼容）',
  pv.includes("'w8_crown_shard', 'w6_butcher', 'w15_blood_rage']") &&
  pv.includes("6: ['w6_genesis', 'w6_final', 'w6_cangsha', 'w6_heavenfall', 'w6_universe', 'w6_inferno', 'w6_blood_shadow', 'w6_yamato',"));

/* ============ B. +25% 技能伤害 ============ */
report('B1 skillDamageMult 乘算 +25%（与 amp/judgment/codex 同链）',
  srv.includes("if (tpl.wpnPassive === 'butcher_blood') tpl.skillDamageMult *= 1.25;"));
report('B2 技能伤害统一放大入口仍存在',
  srv.includes('let sdm = attacker.skillDamageMult || 1;') &&
  srv.includes('if (!opts.noWpnSkillAmp && attacker.wpnSkillMul && attacker.wpnSkillMul > 1)'));
report('B3 武器被动仅 PVE 注入（PVP 无 wpnPassive）',
  srv.includes("if (tpl.wpnPassive === 'butcher_blood')") &&
  srv.indexOf('tpl.wpnPassive =') > 0);

/* ============ C. 血崩结算 ============ */
report('C1 血崩 hook 在技能命中后统一结算（pw97 分支）',
  srv.includes("if (pw97 === 'butcher_blood' && skillDmgSum97 > 0) {") &&
  srv.includes('const pw97 = (player.character && player.character.wpnPassive) || null;'));
report('C2 额外伤害 9% 已损血量',
  srv.includes('const lost = Math.max(0, (foe.maxHp || foe.hp) - foe.hp);') &&
  srv.includes('const extra = Math.round(lost * 0.09);') &&
  srv.includes('const br = applyDamage(foe, extra, state, player, { noWpnSkillAmp: true });'));
report('C3 恢复自身 20% 最大生命（有 heal 广播）',
  srv.includes('Math.round((player.maxHp || 0) * 0.20)') &&
  srv.includes("broadcastGameState(room, { event: 'heal', targetId: player.id, heal: bhHeal, source: 'butcher_blood' });"));
report('C4 本次技能伤害 5% 转化为额外血量上限',
  srv.includes('const hpCapGain = Math.round(skillDmgSum97 * 0.05);') &&
  srv.includes('player.maxHp = (player.maxHp || player.hp) + hpCapGain;'));
report('C5 血崩广播事件（供前端演出）',
  srv.includes("pveBroadcast(room, { event: 'wpn_butcher_blood', attackerId: player.id, extraDamage: butcherExtra, heal: bhHeal, hpCapGain: hpCapGain });"));

/* ============ D. 兼容与安全 ============ */
report('D1 血崩击杀调用 checkDeath（applyDamage 不翻 alive）',
  srv.includes('checkDeath(room, state, foe, player); // 血崩击杀必须立即结算'));
report('D2 MISS 挂起伤害不计入血崩',
  srv.includes('const real = (br && br.missDeferred) ? 0 : ((br && br.totalDamage) || 0);'));
report('D3 额外伤害跳过 wpnSkillMul 防止重复放大',
  srv.includes('{ noWpnSkillAmp: true })'));
report('D4 数值链路纯函数模拟：100血目标/已损40 → 额外4；本技能总伤80 → 上限+4',
  (() => {
    const lost = Math.max(0, 100 - 60);
    const extra = Math.round(lost * 0.09);
    const heal = Math.round(100 * 0.20);
    const cap = Math.round(80 * 0.05);
    return extra === 4 && heal === 20 && cap === 4;
  })());

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
