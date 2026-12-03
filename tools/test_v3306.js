// v33.06 专项：① 击杀/暴击浮层提升到最高层（不被卡牌栏遮挡）② PVE 普攻场外/局内攻击力一致
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, cond, detail) {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ============ 一、击杀浮层层级 ============ */
report('L1 提升函数存在并标注 v33.06',
  gj.includes('promoteKillOverlaysToTop') && gj.includes('v33.06 击杀/暴击浮层提升到最高层'));
report('L2 三个浮层都被提升到 game-screen',
  /\['kill-subtitle', 'kill-feed', 'crit-subtitle'\]/.test(gj) && /gs\.appendChild\(el\)/.test(gj));
report('L3 只提升尚未在 game-screen 下的浮层（幂等）',
  /el\.parentElement !== gs/.test(gj));
report('L4 缩放变量同步到根元素（浮层提升后仍跟随缩放）',
  /document\.documentElement\.style\.setProperty\('--fxz', fz\)/.test(gj));
report('L5 击杀 UI z-index 仍高于 footer(40)',
  /\.kill-feed \{[\s\S]{0,400}?z-index: 76/.test(fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8')));

/* ============ 二、PVE 普攻场外/局内一致（源码） ============ */
report('A1 buildStagePayload 下发 atkDisplay = effAttack',
  /atkDisplay: effAttack\(id\)/.test(pv));
report('A2 服务端 buildPveAllyCharacter 消费 atkDisplay',
  /entry\.atkDisplay/.test(ls) && typeof ls === 'string' && ls.includes('const atkDisplay ='));
report('A3 剥离等级倍率避免与 pveAtkMul 双重结算',
  /Math\.round\(atkDisplay \/ lvAtkMul\)/.test(ls));
report('A4 蓄力攻击按同比例放大',
  /chargedAttack[\s\S]{0,60}?aligned \/ prevAtk/.test(ls));
report('A5 未下发 atkDisplay 时行为不变（向后兼容）',
  /atkDisplay > 0\) \{/.test(ls) && /entry && typeof entry\.atkDisplay === 'number'/.test(ls));

/* ============ 三、运行时一致性：局内 attack × pveAtkMul == 场外 effAttack ============ */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
const mockDoc = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {},
  body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
global.document = mockDoc;
eval(ls);
const T = window.LocalGameServer._test;
eval(pv);
const P = window.PVE;

function checkAlign(label, entry, lvAtkMul) {
  const display = entry.atkDisplay;
  const tpl = T.buildPveAllyCharacter(Object.assign({}, entry, { lvAtkMul: lvAtkMul }));
  const inBattle = Math.round(tpl.attack * tpl.pveAtkMul);
  // 允许 ±1 取整误差
  const ok = Math.abs(inBattle - display) <= 1;
  report(label, ok, { display: display, inBattle: inBattle, attack: tpl.attack, pveAtkMul: tpl.pveAtkMul });
}

// 场景1：无武器、3星、无等级 → effAttack 应等于基础 attack ×2.4 ×星级
{
  P.resetSave();
  const s = P.state();
  const cid = P.teamChars().filter(Boolean)[0];
  const display = P.effAttack(cid);
  const r = s.roster[cid];
  checkAlign('N1 无加成角色局内伤害=场外显示',
    { id: cid, star: r.star || 3, level: r.level || 1, atkDisplay: display }, 1);
}

// 场景2：不同等级倍率下剥离/还原正确
{
  const display = 240;
  checkAlign('N2 等级倍率2：240/2=120 attack, ×2=240', { id: 'steve', star: 4, atkDisplay: display }, 2);
  checkAlign('N3 等级倍率1.35：剥离后还原一致', { id: 'alex', star: 5, atkDisplay: 200 }, 1.35);
}

// 场景3：带武器 stats 的条目，覆盖后不与 stats.atk 重复叠加
{
  const tpl = T.buildPveAllyCharacter({ id: 'steve', star: 6, atkDisplay: 300,
    wpn: { defId: 'w6_universe', stats: { atk: 20, crit: 0.1 }, suitMatch: true } });
  const inBattle = Math.round(tpl.attack * tpl.pveAtkMul);
  report('N4 带武器 stats 时 attack 被权威值覆盖（不重复叠加）',
    Math.abs(inBattle - 300) <= 1, { inBattle, attack: tpl.attack });
}

// 场景4：旧调用（无 atkDisplay）行为不变
{
  const a = T.buildPveAllyCharacter({ id: 'steve', star: 4 });
  const b = T.buildPveAllyCharacter({ id: 'steve', star: 4, atkDisplay: 0 });
  report('N5 无/零 atkDisplay 时 attack 一致（兼容旧逻辑）',
    a.attack === b.attack, { a: a.attack, b: b.attack });
}

/* ============ 四、防回退 ============ */
report('R1 击杀总数语义仍在（无 chainTimer）', !gj.includes('chainTimer'));
report('R2 第七章 PVE 仍在', pv.includes("id: 7, name: '遗页'"));
report('R3 皮肤光环/角色主题仍在', gj.includes('var SKIN_AURA_THEMES = {'));

console.log('\n==== v33.06 专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
