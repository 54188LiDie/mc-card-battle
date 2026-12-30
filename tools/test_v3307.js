/**
 * v33.07 专项测试：
 *   A. PVE 地狱模式（hell 难度 / BOSS 血量下限 7000 / 困难通关解锁）
 *   B. 材料·经验副本不算主线章节（dungeon 分区 / 前置跳过副本 / 章节连续编号）
 *   C. 阎魔刀严格连贯连招（严格顺序 / 错误动作打断 / 已解锁保留）
 * 用法: node tools/test_v3307.js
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
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ==================== S 系列：静态断言 ==================== */
report('S1 版本 bump（v33.44）',
  htmlSrc.includes('js/game.js?v=225') && htmlSrc.includes('local-server.js?v=196') &&
  htmlSrc.includes('js/pve.js?v=60') && htmlSrc.includes('pve.css?v=44') &&
  swSrc.includes('1.3.252'));

// --- 地狱模式 ---
report('S2 前端地狱常量与解锁函数',
  pveSrc.includes("hell:   { id: 'hell',   name: '地狱'") &&
  pveSrc.includes('var HELL_BASE = 5.00, HELL_PER_LEVEL = 0.05, HELL_MAX = 8.00, HELL_BOSS_HP_FLOOR = 10000;') &&
  pveSrc.includes('function hellMobScale(playerLevel)') &&
  pveSrc.includes('function hellUnlocked(stageId)'));
report('S3 地狱解锁门槛（未解锁拒绝 + 困难通关置位）',
  pveSrc.includes("if (d === 'hell' && !hellUnlocked(stageId))") &&
  pveSrc.includes('sNow.hellUnlockedStages[st.id] = true;') &&
  pveSrc.includes("if (win && runDiff === 'hard' && st)"));
report('S4 难度 UI 三按钮 + 地狱提示 + 解锁横幅样式',
  pveSrc.includes("PVE.setDifficulty(\\'hell\\')") &&
  pveSrc.includes('pve-hell-unlock') && pveCss.includes('.pve-diff-btn.hell.active') &&
  pveCss.includes('.pve-hell-unlock'));
report('S5 存档 hellUnlocked 字段 + 老存档迁移',
  pveSrc.includes('hellUnlocked: false,') &&
  pveSrc.includes("if (typeof d.hellUnlocked !== 'boolean') d.hellUnlocked = false;"));
report('S6 服务端地狱倍率 + BOSS 血量下限',
  lsSrc.includes('const PVE_HELL = { base: 5.00, perLevel: 0.05, max: 8.00, bossHpFloor: 10000 };') &&
  lsSrc.includes('function pveHellScale(playerLevel)') &&
  lsSrc.includes("if (difficulty === 'hell')") &&
  lsSrc.includes('if (isBoss && o.bossHpFloor > 0) buffedHp = Math.max(buffedHp, Math.round(o.bossHpFloor));'));

// --- 副本不算章节 ---
report('S7 副本章 dungeon 标记 + 主线/副本分组函数',
  pveSrc.includes("id: 5, name: '秘境试炼', icon: '🏛️', open: true, act: 1, dungeon: true") &&
  pveSrc.includes("id: 6, name: '经验试炼', icon: '🧪', open: true, act: 1, dungeon: true") &&
  pveSrc.includes('function mainChapters(act)') && pveSrc.includes('function dungeonChapters(act)'));
report('S8 主线前置跳过副本 + 分区渲染',
  pveSrc.includes('function prevMainStageId(idx)') &&
  pveSrc.includes('var prevId = prevMainStageId(idx);') &&
  pveSrc.includes('pve-mainline-title') && pveSrc.includes('pve-dungeon-title') &&
  pveSrc.includes('dungeonChapters(curAct)') &&
  pveSrc.includes("renderChapter(ch, '副本', true); });") &&
  pveCss.includes('.pve-chapter.is-dungeon'));

// --- 阎魔刀严格连招 ---
report('S9 严格连招模式表（5 特殊技）',
  lsSrc.includes('const YAMATO_COMBO_PATTERNS = {') &&
  lsSrc.includes("void_blade:            ['move', 'yamato_lift', 'yamato_thrust']") &&
  lsSrc.includes("samidare:              ['yamato_lift', 'move', 'yamato_thrust']") &&
  lsSrc.includes("phantom_blade:         ['yamato_thrust', 'move']") &&
  lsSrc.includes("dimensional_slash_max: ['yamato_thrust', 'yamato_lift', 'attack', 'yamato_slash']"));
report('S10 错误动作打断 + 打牌清序列',
  lsSrc.includes('function yamatoBreakCombo(player)') &&
  lsSrc.includes("if (player.character && player.character.wpnPassive === 'yamato') yamatoBreakCombo(player);") &&
  lsSrc.includes('if (YAMATO_SPECIAL_IDS.includes(action)) {'));
report('S11 连招描述写明「严格连贯」',
  lsSrc.includes('严格连贯') && gjSrc.includes('严格连贯'));

/* ==================== U 系列：运行时（local-server + pve） ==================== */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
(function () {
  let seed = 20261101 >>> 0;
  Math.random = function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
eval(lsSrc);
eval(pveSrc);
const T = window.LocalGameServer._test;
const P = window.PVE;

// ---------- 地狱倍率运行时 ----------
report('U1 hell 倍率：Lv1=5.0 单调递增 上限8.0', (() => {
  const a = T.pveHellScale(1), b = T.pveHellScale(45), c = T.pveHellScale(90);
  return Math.abs(a - 5.0) < 1e-9 && a < b && b < c && c <= 8.0;
})(), { a: T.pveHellScale(1), b: T.pveHellScale(45), c: T.pveHellScale(90) });

report('U2 hell 倍率对象：攻/甲/技能全放大且带 bossHpFloor', (() => {
  const h = T.pveDifficultyScale('hell', 60);
  return h.difficulty === 'hell' && h.hpMul > 5 && h.atkMul > 5 && h.armorAdd > 20 && h.skillMul === h.hpMul && h.bossHpFloor === 10000 && h.hellFury === true;
})(), T.pveDifficultyScale('hell', 60));

report('U3 普通/困难倍率不受 hell 影响（回归保护）', (() => {
  const n = T.pveDifficultyScale('normal', 90), h = T.pveDifficultyScale('hard', 90);
  return n.hpMul === 1 && n.bossHpFloor === undefined && h.difficulty === 'hard' && h.bossHpFloor === undefined;
})());

report('U4 地狱 BOSS 血量不低于 10000（含最弱 BOSS）', (() => {
  const cfg = T.pveDifficultyScale('hell', 1);
  const bossIds = ['boss_golem', 'boss_screecher', 'boss_magma', 'boss_ghast', 'boss_warden', 'boss_wither', 'boss_enderdragon', 'boss_nameless'];
  return bossIds.every(k => T.buildPveMonsterCharacter(k, cfg).maxHp >= 10000);
})(), {
  golem: T.buildPveMonsterCharacter('boss_golem', T.pveDifficultyScale('hell', 1)).maxHp,
  nameless: T.buildPveMonsterCharacter('boss_nameless', T.pveDifficultyScale('hell', 1)).maxHp
});

report('U5 地狱小怪不受 10000 下限影响（纯倍率）', (() => {
  const cfg = T.pveDifficultyScale('hell', 1);
  const z = T.buildPveMonsterCharacter('zombie', cfg);
  return z.maxHp === Math.round(50 * 1.35 * cfg.hpMul) && z.maxHp < 10000;
})(), T.buildPveMonsterCharacter('zombie', T.pveDifficultyScale('hell', 1)).maxHp);

report('U6 地狱 BOSS 攻/甲显著高于困难', (() => {
  const h = T.pveDifficultyScale('hard', 60), e = T.pveDifficultyScale('hell', 60);
  const bh = T.buildPveMonsterCharacter('boss_wither', h), be = T.buildPveMonsterCharacter('boss_wither', e);
  return be.attack > bh.attack && be.armor > bh.armor && be.maxHp > bh.maxHp;
})());

// ---------- 副本分组运行时 ----------
report('U7 主线 9 章 + 副本 5 组（v33.76 三幕 + BOSS挑战）', (() => {
  const m = P.mainChapters(), d = P.dungeonChapters();
  const m1 = P.mainChapters(1), m2 = P.mainChapters(2), m3 = P.mainChapters(3);
  const d1 = P.dungeonChapters(1), d2 = P.dungeonChapters(2);
  const d3 = P.dungeonChapters(3);
  return m.length === 9 && d.length === 5 && m.every(c => !c.dungeon) && d.every(c => c.dungeon) &&
    m1.length === 5 && m2.length === 2 && m3.length === 2 && d1.length === 2 && d2.length === 2 && d3.length === 1;
})());

report('U8 主线前置跳过副本（7-1 前置为 4-5）', (() => {
  const s = P.state();
  // 清空通关记录
  Object.keys(s.cleared).forEach(k => delete s.cleared[k]);
  if (P.stageUnlocked('7-1')) return false;           // 前置未通关 → 锁
  s.cleared['4-5'] = true;
  const ok = P.stageUnlocked('7-1');                    // 主线前置 4-5 通关 → 解锁
  delete s.cleared['4-5'];
  return ok;
})());

report('U9 副本默认解锁（材料 5-1 / 经验 6-1）',
  P.stageUnlocked('5-1') && P.stageUnlocked('6-1'));

// ---------- 阎魔刀严格连招运行时 ----------
function mkYamato() {
  const p = {
    character: { wpnPassive: 'yamato' },
    techniquePower: 8, tpMax: 8,
    yamatoCombo: { seq: [], moved: false, moveAfterLift: false, lastMove: null },
    yamatoComboReady: {}
  };
  return p;
}
report('U10 虚无刀界严格顺序 move→lift→thrust 解锁', (() => {
  const p = mkYamato();
  T.yamatoRecordMove(p); T.yamatoRecordCombo(p, 'yamato_lift'); T.yamatoRecordCombo(p, 'yamato_thrust');
  return p.yamatoComboReady.void_blade === true;
})());
report('U11 顺序错误（lift→move→thrust）不解锁虚无刀界', (() => {
  const p = mkYamato();
  T.yamatoRecordCombo(p, 'yamato_lift'); T.yamatoRecordMove(p); T.yamatoRecordCombo(p, 'yamato_thrust');
  return p.yamatoComboReady.void_blade !== true;
})());
report('U12 中途插入错误动作（打牌 break）→ 连招作废', (() => {
  const p = mkYamato();
  T.yamatoRecordMove(p); T.yamatoRecordCombo(p, 'yamato_lift');
  T.yamatoBreakCombo(p); // 打牌打断
  T.yamatoRecordCombo(p, 'yamato_thrust');
  return p.yamatoComboReady.void_blade !== true && p.yamatoCombo.seq.length === 1;
})());
report('U13 已解锁技能在错误动作后保留', (() => {
  const p = mkYamato();
  T.yamatoRecordMove(p); T.yamatoRecordCombo(p, 'yamato_lift'); T.yamatoRecordCombo(p, 'yamato_thrust');
  const before = p.yamatoComboReady.void_blade;
  T.yamatoBreakCombo(p);
  return before === true && p.yamatoComboReady.void_blade === true && p.yamatoCombo.seq.length === 0;
})());
report('U14 幻影剑 刺→移动 解锁', (() => {
  const p = mkYamato();
  T.yamatoRecordCombo(p, 'yamato_thrust'); T.yamatoRecordMove(p);
  return p.yamatoComboReady.phantom_blade === true;
})());
report('U15 次元斩·极 严格顺序 刺→挑→普攻→斩 + 满技力', (() => {
  const p = mkYamato();
  T.yamatoRecordCombo(p, 'yamato_thrust'); T.yamatoRecordCombo(p, 'yamato_lift');
  T.yamatoRecordAttack(p); T.yamatoRecordCombo(p, 'yamato_slash');
  return p.yamatoComboReady.dimensional_slash_max === true;
})());
report('U16 次元斩·极 顺序错误不解锁', (() => {
  const p = mkYamato();
  T.yamatoRecordCombo(p, 'yamato_thrust'); T.yamatoRecordCombo(p, 'yamato_slash');
  T.yamatoRecordAttack(p); T.yamatoRecordCombo(p, 'yamato_lift');
  return p.yamatoComboReady.dimensional_slash_max !== true;
})());
report('U17 次元斩·极 技力不足不解锁', (() => {
  const p = mkYamato(); p.techniquePower = 3;
  T.yamatoRecordCombo(p, 'yamato_thrust'); T.yamatoRecordCombo(p, 'yamato_lift');
  T.yamatoRecordAttack(p); T.yamatoRecordCombo(p, 'yamato_slash');
  return p.yamatoComboReady.dimensional_slash_max !== true;
})());
report('U18 次元斩 连续用尽斩/挑/刺（任意顺序）解锁', (() => {
  const p = mkYamato();
  T.yamatoRecordCombo(p, 'yamato_slash'); T.yamatoRecordCombo(p, 'yamato_thrust'); T.yamatoRecordCombo(p, 'yamato_lift');
  return p.yamatoComboReady.dimensional_slash === true;
})());
report('U19 释放衍生技后清空序列（避免自我重点亮）', (() => {
  const p = mkYamato();
  T.yamatoRecordMove(p); T.yamatoRecordCombo(p, 'yamato_lift'); T.yamatoRecordCombo(p, 'yamato_thrust');
  T.yamatoRecordCombo(p, 'void_blade'); // success 钩子
  return p.yamatoCombo.seq.length === 0;
})());

console.log('----');
console.log(`v33.07 TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
