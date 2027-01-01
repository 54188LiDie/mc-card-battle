/**
 * v32.78 专项测试
 *   · PVE 难度选择（普通 / 困难），困难怪物强度随队伍平均等级提升
 *   · 经验副本：每击杀 +10 经验 / 通关 +20 经验，高强度怪物，可重复
 *   · 所有副本默认解锁
 *   · 黑暗史诗剧情与演绎表现 / 技能表现特效
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const pveSrc = R('mobile-app/www/js/pve.js');
const gameSrc = R('mobile-app/www/js/game.js');
const serverSrc = R('mobile-app/www/js/local-server.js');
const pveCss = R('mobile-app/www/css/pve.css');
const b3Css = R('mobile-app/www/css/battle-v3.css');
const htmlSrc = R('mobile-app/www/index.html');
const swSrc = R('mobile-app/www/sw.js');

/* ============ S 系列：静态 ============ */
report('S1 版本 bump（local-server 80 / game 91 / pve 15 / pve.css 15 / battle-v3 16 / sw 1.3.25x）',
  htmlSrc.includes('local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('js/pve.js?v=61') && htmlSrc.includes('pve.css?v=44') &&
  htmlSrc.includes('battle-v3.css?v=52') && swSrc.includes('1.3.260'));

report('S2 前端难度常量与函数（1.30 基础 / 每级 0.012 / 上限 2.40）',
  pveSrc.includes('var HARD_BASE = 1.30, HARD_PER_LEVEL = 0.012, HARD_MAX = 2.40;') &&
  pveSrc.includes('function hardMobScale(playerLevel)') &&
  pveSrc.includes('function teamLevel()') &&
  pveSrc.includes('function setDifficulty(d, stageId)') &&
  serverSrc.includes('const PVE_HARD = { base: 1.30, perLevel: 0.012, max: 2.40 };') &&
  serverSrc.includes('function pveDifficultyScale(difficulty, playerLevel)'));

report('S3 难度存档字段 + 老存档归一化 + 关卡页切换按钮',
  pveSrc.includes("difficulty: 'normal', // v33.07") &&
  pveSrc.includes("if (d.difficulty !== 'hard' && d.difficulty !== 'hell' && d.difficulty !== 'normal') d.difficulty = 'normal';") &&
  pveSrc.includes('class="pve-difficulty-bar"') &&
  pveSrc.includes('PVE.setDifficulty') &&
  pveSrc.includes('onclick="PVE.setDifficulty') &&
  pveCss.includes('.pve-diff-btn.hard.active'));

report('S4 第六章「经验试炼」+ 6-1 经验副本（+10 / +20 / 高强度 / 可重复）',
  pveSrc.includes("{ id: 6, name: '经验试炼'") &&
  pveSrc.includes("id: '6-1', chapter: 6, no: 1,") &&
  pveSrc.includes('expDungeon: true,') &&
  pveSrc.includes('expPerKill: 10,') && pveSrc.includes('expClear: 20,') &&
  /id: '6-1'[\s\S]{0,900}boss_warden[\s\S]{0,900}boss_wither/.test(pveSrc) &&
  pveSrc.includes("name: '余烬回廊'"));

report('S5 所有副本默认解锁（材料 + 经验，不再依赖 4-5）',
  pveSrc.includes('function isRepeatStage(st) { return !!(st && (st.matDrops || st.expDungeon)); }') &&
  pveSrc.includes('if (isRepeatStage(STAGES[idx])) return true;') &&
  pveSrc.includes('if (isRepeatStage(st)) {') &&
  !pveSrc.includes("return !!s.cleared['4-5'];"));

report('S6 经验结算：普通 1/2，经验副本 10/20',
  pveSrc.includes('var isExpRun = !!(st && st.expDungeon);') &&
  pveSrc.includes('var perKill = isExpRun ? (st.expPerKill || 10) : 1;') &&
  pveSrc.includes('var clearExp = isExpRun ? (st.expClear || 20) : 2;') &&
  pveSrc.includes('var expGain = kills * perKill + (win ? clearExp : 0);') &&
  pveSrc.includes('击杀 \' + kills + \'×\' + perKill'));

report('S7 难度参数全链路透传（PVE → game → 服务端 createPveGame）',
  pveSrc.includes('difficulty: diff, playerLevel: lv') &&
  gameSrc.includes("difficulty: cfg.difficulty || 'normal'") &&
  gameSrc.includes("playerLevel: cfg.playerLevel || 1") &&
  (serverSrc.includes("const diffCfg = pveDifficultyScale(cfg.difficulty, cfg.playerLevel);") ||
   serverSrc.includes("const diffCfg = pveDifficultyScale(contractCfg ? 'hard' : cfg.difficulty, cfg.playerLevel);")) &&
  (serverSrc.includes('buildPveMonsterCharacter(kind, diffCfg)') ||
   serverSrc.includes('buildPveMonsterCharacter(kind, mobOpts)')) &&
  serverSrc.includes('mobScale: diffCfg'));

report('S8 服务端倍率落地（怪物模板 / BOSS 技能 / 自爆 / 再生）',
  serverSrc.includes('* hpMul)') && serverSrc.includes('baseAtk * atkMul') &&
  serverSrc.includes('armor: (d.armor || 0) + armorAdd') &&
  serverSrc.includes('pveMobScale: o.scale || 1') &&
  serverSrc.includes('Math.round((ready.damage || 10) * sm)') &&
  serverSrc.includes('Math.round((ready.burn.damage || 3) * sm)') &&
  serverSrc.includes('Math.round((def.enrage.atkBonus || 0) * sm)') &&
  serverSrc.includes('Math.min(Math.round(def.regen * sm)') &&
  serverSrc.includes('const boom = Math.max(1, Math.round((ex.damage || 40) * sm));') &&
  serverSrc.includes('pveMobHit(room, state, me, f, boom, { element: \'fire\' });'));

report('S9 黑暗史诗编年史 5 篇 + 立意 + 开场/终章重写',
  pveSrc.includes('var CHRONICLE_ORDER = [') &&
  ['epic_prologue', 'epic_ch1', 'epic_ch2', 'epic_ch3', 'epic_ch4'].every(k => pveSrc.includes(k + ': [')) &&
  pveSrc.includes('不必再向黑暗讨光的权利') &&
  pveSrc.includes('星门不是出口。是磨盘。') &&
  pveSrc.includes('别学我。别把代价，说成理想。') &&
  pveSrc.includes('不必再有人替它写') &&
  pveSrc.includes('CHRONICLE_ORDER.forEach(function (c) { DIALOGUES[c.key] = EPIC_CHRONICLE[c.key]; });'));

report('S10 演绎系统（题词卡 / 氛围 / 全屏旁白 / 情绪 / 震屏 / 闪光 / 慢速）',
  pveSrc.includes("id=\"gos-dlg-titlecard\"") &&
  pveSrc.includes('class="gos-dlg-atmos"') &&
  pveSrc.includes("id=\"gos-dlg-flash\"") &&
  pveSrc.includes("' titlecard-mode'") && pveSrc.includes("' epic-narr'") &&
  pveSrc.includes("' mood-' + ln.mood") && pveSrc.includes("' scene-' + ln.scene") &&
  pveSrc.includes('var speed = ln.beat ? 58 : (ln.narr ? 34 : 24);') &&
  pveSrc.includes('root.classList.add(\'shake\')') &&
  pveSrc.includes('function playChronicle(key)') &&
  pveCss.includes('.gos-dlg.titlecard-mode .gos-dlg-titlecard') &&
  pveCss.includes('@keyframes gosFlash') && pveCss.includes('@keyframes gosShake') &&
  pveCss.includes('.pve-chronicle-btn'));

report('S11 技能表现特效（映射表 / 施法者·目标 / BOSS 招式 / CSS 动画）',
  gameSrc.includes('var SKILL_VFX_MAP = {') &&
  gameSrc.includes('function skillVfxKind(skillId, element)') &&
  gameSrc.includes('function spawnVfxRing(targetId, kind, delay)') &&
  gameSrc.includes('function spawnVfxStreak(targetId, kind)') &&
  gameSrc.includes('function playSkillVfx(d, skillId, isUltimate, targets)') &&
  gameSrc.includes('try { playSkillVfx(d, skillId, isUltimate, targets); } catch (e) {}') &&
  gameSrc.includes('var kind = style ? style.r : skillVfxKind(d.skillId, d.kind === \'nova\' ? \'fire\' : null);') &&
  gameSrc.includes('magma_erupt: \'fire\'') && gameSrc.includes('sonic_boom: \'void\'') &&
  b3Css.includes('.vfx-skill-ring {') && b3Css.includes('@keyframes vfxSkillRing') &&
  b3Css.includes('@keyframes vfxSkillStreak') &&
  b3Css.includes('.vfx-particle.vfx-lightning'));

report('S12 关卡页展示难度标记与经验奖励',
  pveSrc.includes('🔥 困难 ×') &&
  pveSrc.includes('🧪 每击杀 +') &&
  pveSrc.includes('🏆 通关 +') &&
  pveSrc.includes('💀 高强度') &&
  pveSrc.includes('🔁 可重复 · 默认开放') &&
  pveCss.includes('.pve-reward-tag.exp') && pveCss.includes('.pve-hard-tag'));

/* ============ U 系列：运行时（local-server） ============ */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

report('U1 普通模式倍率恒为 1（不受等级影响）', (() => {
  const a = T.pveDifficultyScale('normal', 1), b = T.pveDifficultyScale('normal', 90);
  return a.scale === 1 && b.scale === 1 && a.hpMul === 1 && b.skillMul === 1;
})());

report('U2 困难倍率：Lv.1 = 1.30，随等级单调递增，Lv.90 命中上限内', (() => {
  const s1 = T.pveHardScale(1), s30 = T.pveHardScale(30), s60 = T.pveHardScale(60), s90 = T.pveHardScale(90);
  return Math.abs(s1 - 1.30) < 1e-9 && s1 < s30 && s30 < s60 && s60 < s90 && s90 <= 2.40;
})(), { s1: T.pveHardScale(1), s30: T.pveHardScale(30), s60: T.pveHardScale(60), s90: T.pveHardScale(90) });

report('U3 困难倍率对象：血量 / 攻击 / 护甲 / 技能全部放大', (() => {
  const h = T.pveDifficultyScale('hard', 60);
  return h.hpMul > 1 && h.atkMul > 1 && h.armorAdd >= 1 && h.skillMul > 1 && h.playerLevel === 60;
})(), T.pveDifficultyScale('hard', 60));

report('U4 普通怪物数值回归保护（zombie 血 68 / 攻 7 / 甲 0）', (() => {
  const z = T.buildPveMonsterCharacter('zombie');
  return z.maxHp === 68 && z.attack === 7 && z.armor === 0 && z.pveMobScale === 1;
})());

report('U5 困难怪物模板确实吃到倍率（血/攻/甲全面高于普通）', (() => {
  const base = T.buildPveMonsterCharacter('zombie');
  const cfg = T.pveDifficultyScale('hard', 60);
  const hard = T.buildPveMonsterCharacter('zombie', cfg);
  const bossBase = T.buildPveMonsterCharacter('boss_wither');
  const bossHard = T.buildPveMonsterCharacter('boss_wither', cfg);
  return hard.maxHp === Math.round(50 * 1.35 * cfg.hpMul) &&
    hard.attack > base.attack && hard.armor > base.armor &&
    hard.pveMobScale === cfg.scale &&
    bossHard.maxHp > bossBase.maxHp && bossHard.attack > bossBase.attack;
})());

report('U6 等级越高怪物越强（30 / 60 / 90 递增）', (() => {
  const hp = lv => T.buildPveMonsterCharacter('boss_wither', T.pveDifficultyScale('hard', lv)).maxHp;
  return hp(30) < hp(60) && hp(60) < hp(90);
})(), { lv30: T.buildPveMonsterCharacter('boss_wither', T.pveDifficultyScale('hard', 30)).maxHp,
        lv60: T.buildPveMonsterCharacter('boss_wither', T.pveDifficultyScale('hard', 60)).maxHp,
        lv90: T.buildPveMonsterCharacter('boss_wither', T.pveDifficultyScale('hard', 90)).maxHp });

const pass = results.filter(r => r.ok).length;
console.log('\n========== v32.78 难度/经验副本/剧情特效专项: ' + pass + '/' + results.length + ' ==========');
if (pass !== results.length) console.log('FAILED: ' + results.filter(r => !r.ok).map(r => r.name).join(', '));
process.exit(pass === results.length ? 0 : 1);
