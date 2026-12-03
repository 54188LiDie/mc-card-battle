/**
 * v33.08 平衡性/解锁专项（后段三组需求）：
 *   1. PVE 蝶二满潜 30% 吸血
 *   2. PVE 罪烨【焚烬】对 BOSS 总伤害封顶 33% 最大生命
 *   3. 地狱按关卡解锁 + 困难血量 = 2 × 玩家等级加成
 * 用法: node tools/test_v3308_balance.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');

/* ========== 1. 蝶二满潜吸血 ========== */
report('L1 满潜效果表登记 lidie2 30% 吸血',
  lsSrc.includes("lidie2: ['潜能满级：获得 30% 吸血"));
report('L2 满潜钩子写入 lifesteal +0.30',
  lsSrc.includes("if (charId === 'lidie2') tpl.lifesteal = (tpl.lifesteal || 0) + 0.30;"));

/* ========== 2. 罪烨焚烬封顶 ========== */
report('Z1 applyDamage 支持 maxTotalDamage 硬上限',
  lsSrc.includes('if (opts.maxTotalDamage != null && isFinite(opts.maxTotalDamage) && damage > opts.maxTotalDamage)'));
report('Z2 焚烬按 BOSS 最大生命 33% 设上限',
  lsSrc.includes('const abCap = Math.floor((abTarget.maxHp || 0) * 0.33);'));
report('Z3 焚烬主斩 + 两段X斩共享累计额度',
  lsSrc.includes('abUsed += abRes.totalDamage || 0;') &&
  lsSrc.includes('abCapOpts.maxTotalDamage - abUsed'));

/* ========== 3. 按关解锁 + 困难血量 ========== */
report('H1 存档新增按关解锁表',
  pveSrc.includes('hellUnlockedStages: {}'));
report('H2 hellUnlocked(stageId) 按关判定',
  pveSrc.includes('function hellUnlocked(stageId)') &&
  pveSrc.includes('if (stageId != null) return map[stageId] === true;'));
report('H3 setDifficulty 支持按关校验',
  pveSrc.includes('function setDifficulty(d, stageId)') &&
  pveSrc.includes('if (d === \'hell\' && !hellUnlocked(stageId))'));
report('H4 startStage 拦截未解锁的本关地狱',
  pveSrc.includes("if (difficulty() === 'hell' && !hellUnlocked(stageId))"));
report('H5 通关困难只置位本关',
  pveSrc.includes('if (win && runDiff === \'hard\' && st)') &&
  pveSrc.includes('sNow.hellUnlockedStages[st.id] = true;'));
report('H6 服务端困难血量 = 2 × 等级加成',
  lsSrc.includes('hpMul: scale * 2,'));

/* ========== 运行时 ========== */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(lsSrc);
const T = window.LocalGameServer._test;

const lidie5 = T.buildPveAllyCharacter({ id: 'lidie2', star: 3, potential: 5, level: 1 });
const lidie4 = T.buildPveAllyCharacter({ id: 'lidie2', star: 3, potential: 4, level: 1 });
report('L3 满潜蝶二 lifesteal = 0.30', Math.abs((lidie5.lifesteal || 0) - 0.30) < 1e-9, { ls: lidie5.lifesteal });
report('L4 未满潜蝶二不获得该吸血', (lidie4.lifesteal || 0) < 0.30, { ls: lidie4.lifesteal });
report('L5 满潜标记正确', lidie5.potentialMax === true && lidie4.potentialMax === false);

const hard1 = T.pveDifficultyScale('hard', 1);
const hard10 = T.pveDifficultyScale('hard', 10);
report('H7 困难 Lv.1 血量 ×2.60（1.30×2）', Math.abs(hard1.hpMul - 2.6) < 1e-9, { hpMul: hard1.hpMul });
report('H8 困难 Lv.10 血量 = 2×等级加成', Math.abs(hard10.hpMul - hard10.scale * 2) < 1e-9, { hpMul: hard10.hpMul, scale: hard10.scale });
report('H9 困难攻击倍率未被翻倍', Math.abs(hard1.atkMul - (1 + (hard1.scale - 1) * 0.7)) < 1e-9, { atkMul: hard1.atkMul });

// BOSS 目标：验证 maxTotalDamage 在真实 applyDamage 链路上限幅
const boss = T.buildPveMonsterCharacter('boss_gold_crown', {});
const attacker = T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 });
const state = {
  mode: 'pve', board: [], players: [attacker, boss],
  log: [], summons: []
};
const cap = Math.floor(boss.maxHp * 0.33);
const res = T.applyDamage(boss, 99999, state, attacker, { maxTotalDamage: cap });
report('Z4 真实 applyDamage 将伤害压到 33% 上限', res.totalDamage === cap, { totalDamage: res.totalDamage, cap });
const res2 = T.applyDamage(boss, 10, state, attacker, { maxTotalDamage: cap });
report('Z5 未触及上限时不改动原伤害', res2.totalDamage > 0 && res2.totalDamage <= cap, { totalDamage: res2.totalDamage });

console.log('----');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
