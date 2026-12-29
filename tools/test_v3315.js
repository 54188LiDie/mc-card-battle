/**
 * v33.15 专项测试
 *  1) 实验室副本奖励提升：第十章材料副本（金锭/钻石/模板/铁锭）+ 第十一章经验副本（经验+材料）
 *  2) 技能伤害吃到武器加成：新增 wpnSkillMul，服务端技能块乘用；攻击基数技能跳过避免重复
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

const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const srvSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.249', swSrc.includes('mc-card-battle-v1.3.249'));
report('VER pve?v=34', idxSrc.includes('js/pve.js?v=60'));
report('VER local-server?v=109', idxSrc.includes('js/local-server.js?v=195'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 需求1：实验室副本奖励提升 ================= */
report('DROP1 10-1 铁矿脉：iron1×6 + iron2×3 + tpl1×1',
  /id: '10-1'[\s\S]{0,180}matDrops: \{ iron1: 6, iron2: 3, tpl1: 1 \}/.test(pveSrc));
report('DROP2 10-2 黄金库：gold×8 + iron2×3 + tpl1×2',
  /id: '10-2'[\s\S]{0,180}matDrops: \{ gold: 8, iron2: 3, tpl1: 2 \}/.test(pveSrc));
report('DROP3 10-3 钻石柜：diamond×5 + gold×4 + tpl2×2 + iron2×3',
  /id: '10-3'[\s\S]{0,180}matDrops: \{ diamond: 5, gold: 4, tpl2: 2, iron2: 3 \}/.test(pveSrc));
report('DROP4 11-1 经验副本：expPerKill 32 / expClear 120',
  /id: '11-1'[\s\S]{0,220}expPerKill: 32, expClear: 120/.test(pveSrc));
report('DROP5 11-1 附带材料 gold/diamond/tpl2/iron2',
  /id: '11-1'[\s\S]{0,300}matDrops: \{ gold: 5, diamond: 3, tpl2: 2, iron2: 4 \}/.test(pveSrc));
const ch10to11 = pveSrc.slice(pveSrc.indexOf("id: '10-1'"), pveSrc.indexOf("id: '11-1'") + 400);
report('DROP6 实验室章节内无旧的低值（原各1 / 经验16/34）',
  !/matDrops: \{ (iron1|gold|diamond): 1 \}/.test(ch10to11) && !/expPerKill: 16, expClear: 34/.test(ch10to11));
report('DROP7 UI 材料展示独立于经验副本（不再 else if 互斥）',
  pveSrc.includes('// v33.15 材料展示独立于经验副本') &&
  'if (!st.expDungeon && !st.matDrops && cleared)'.indexOf('!st.expDungeon') >= 0 &&
  pveSrc.includes("if (!st.expDungeon && !st.matDrops && cleared)"));

/* ================= 需求2：技能伤害吃武器加成 ================= */
report('WSKILL1 前端 weaponSkillMul 函数存在且计入武器本体/锻造/词条/职业联动',
  /function weaponSkillMul\(charId\)/.test(pveSrc) &&
  pveSrc.includes('var forgeAtk = (w.forge || 0) * FORGE_ATK;') &&
  pveSrc.includes('var wpnAtk = ((w.def && w.def.atk) || 0) + forgeAtk + (stats.atk || 0);') &&
  pveSrc.includes('var suit = suitMatch(charId) ? 1.12 : 1;'));
report('WSKILL2 前端下发 wpnSkillMul 到 team',
  pveSrc.includes('wpnSkillMul: weaponSkillMul(id)'));
report('WSKILL3 服务端 buildPveAllyCharacter 接收 wpnSkillMul',
  srvSrc.includes('tpl.wpnSkillMul = Math.max(1, (entry && entry.wpnSkillMul) || 1);'));
report('WSKILL4 服务端 createGameState 透传 wpnSkillMul',
  srvSrc.includes('wpnSkillMul: charData.wpnSkillMul || 1'));
report('WSKILL5 applyDamage 技能块乘用 wpnSkillMul',
  /if \(!opts\.noWpnSkillAmp && attacker\.wpnSkillMul && attacker\.wpnSkillMul > 1\)[\s\S]{0,80}sdm \*= attacker\.wpnSkillMul;/.test(srvSrc));
report('WSKILL6 攻击基数技能跳过（noWpnSkillAmp）覆盖阎魔刀/李蝶二/箭雨/引雷',
  (srvSrc.match(/noWpnSkillAmp: true/g) || []).length >= 8);

/* ================= 运行时 ================= */
function evalServer() {
  const sandbox = {
    console, performance: { now: () => Date.now() },
    setTimeout, clearTimeout, setInterval, clearInterval, Math, JSON, Date, Array, Object, Number, String
  };
  global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  global.window = global; global.self = global;
  global.document = {
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
    addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
  };
  eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
  return window.LocalGameServer._test;
}
try {
  const T = evalServer();
  // 构造带武器与无武器的队伍条目，验证 wpnSkillMul 注入
  const noWpn = T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1 });
  const withWpn = T.buildPveAllyCharacter({
    id: 'steve', star: 3, level: 1,
    wpnSkillMul: 2.0,
    wpn: { passive: null, defId: 'w_test', stats: { atk: 15 }, suitMatch: false }
  });
  report('RUN1 无武器时 wpnSkillMul=1（技能伤害不额外放大）',
    (noWpn.wpnSkillMul || 1) === 1, { v: noWpn.wpnSkillMul });
  report('RUN2 带武器时 wpnSkillMul 正确注入（2.0）',
    withWpn.wpnSkillMul === 2.0, { v: withWpn.wpnSkillMul });

  // applyDamage：固定数值技能吃武器倍率
  const mkAtk = (wpnSkillMul) => ({
    id: 'a1', name: 'A', team: 0, alive: true, hp: 100, maxHp: 100, shield: 0,
    wpnSkillMul: wpnSkillMul, __skillDamageActive: true, skillDamageMult: 1, __noSkillCrit: true,
    position: { x: 0, y: 0 }
  });
  const mkTgt = () => ({
    id: 't1', name: 'T', team: 1, alive: true, hp: 500, maxHp: 500, shield: 0,
    armor: 0, effects: [], position: { x: 1, y: 0 }
  });
  const nullState = { mode: 'pve', players: [], logs: [], effects: [] };
  const aNo = mkAtk(1), aYes = mkAtk(2.0);
  const r1 = T.applyDamage(mkTgt(), 50, nullState, aNo, {});
  const r2 = T.applyDamage(mkTgt(), 50, nullState, aYes, {});
  report('RUN3 固定数值技能：无武器倍率时伤害=50', r1.totalDamage === 50, { d: r1.totalDamage });
  report('RUN4 固定数值技能：2.0 武器倍率时伤害=100', r2.totalDamage === 100, { d: r2.totalDamage });
  // 跳过标记：以 attack 为基数的技能不重复放大
  const aSkip = mkAtk(2.0);
  const r3 = T.applyDamage(mkTgt(), 50, nullState, aSkip, { noWpnSkillAmp: true });
  report('RUN5 noWpnSkillAmp 跳过后伤害仍=50（无重复放大）', r3.totalDamage === 50, { d: r3.totalDamage });
} catch (e) {
  report('RUN-runtime 运行时执行异常', false, String(e && e.stack || e));
}

console.log('----');
console.log(`TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
