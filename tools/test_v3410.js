/* v34.10 专项测试：新角色 NULL零值（黑暗君主）
 *  - 角色定义/商店/AI池/广播字段
 *  - 湮灭之息叠层、受击引爆、易伤、随机减CD
 *  - 黑雾位移 + 无法选中、湮灭扩散 AOE、君临加成与持续回合
 *  - 前端技能注册、范围提示、黑色雾气特效
 * 用法: node tools/test_v3410.js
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
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ===================== A. 服务端静态断言 ===================== */
report('A1 NULL角色定义：刺客/攻7血45甲3距2/四技能ID',
  /'null_lord': \{ id: 'null_lord', name: 'NULL零值'/.test(ls) &&
  /hp: 45, maxHp: 45, attack: 7, chargedAttack: 10, attackRange: 2, moveRange: 2, armor: 3/.test(ls) &&
  /class: '刺客'/.test(ls) &&
  /id: 'null_annihilate'/.test(ls) && /id: 'null_smoke'/.test(ls) &&
  /id: 'null_spread'/.test(ls) && /id: 'null_reign'/.test(ls));

report('A2 三处注册：AI池/商店/HP倍率例外',
  /'snake_him', 'ssr', 'null_lord', 'dread_lord'(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(ls) &&
  /ownedCharacters\.includes\('null_lord'\)/.test(ls) &&
  /def\.id === 'null_lord'( \|\| def\.id === 'dread_lord')?( \|\| def\.id === 'time_traveler')?( \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT/.test(ls));

report('A3 nullReignTurns 初始化 + 两处广播字段',
  /nullReignTurns: charData\.id === 'null_lord' \? 0 : undefined/.test(ls) &&
  (ls.match(/nullReignTurns: gp\.characterId === 'null_lord'/g) || []).length >= 2);

report('A4 湮灭之息：永久层/引爆/易伤6%每层/随机减CD',
  /type: 'nihil_breath', stacks: 0, srcId: srcId, label: '湮灭之息'/.test(ls) &&
  /ampPct: 0\.06 \* layers/.test(ls) &&
  /source: 'null_nihil_burst'/.test(ls) &&
  /ignoreArmor: true, noFloat: true, noBurst: true, skillId: 'null_nihil_burst'/.test(ls) &&
  /NULL_MINOR_SKILLS\.concat\(\['null_reign'\]\)/.test(ls));

report('A5 applyDamage 接入：君临×1.75 + 每层+5 + 受击引爆',
  /damage = Math\.round\(damage \* 1\.75\)/.test(ls) &&
  /var nlBonus = nullReignDamageBonus\(attacker, target\)/.test(ls) &&
  /nihilBreathStacks\(target\) > 0 && !opts\.noNihilBurst/.test(ls) &&
  /nullNihilBurst\(nbRoom, state, nbOwner, target, opts\)/.test(ls));

report('A6 君临移动+1 / 持续2大回合递减 / 广播结束事件',
  /player\.characterId === 'null_lord' && \(player\.nullReignTurns \|\| 0\) > 0\) base \+= 1/.test(ls) &&
  /p\.nullReignTurns--/.test(ls) &&
  /event: 'null_reign_end'/.test(ls));

report('A7 四个技能服务端 case + 黑雾/扩散/君临轻量演出事件',
  /case 'null_annihilate':/.test(ls) && /case 'null_smoke':/.test(ls) &&
  /case 'null_spread':/.test(ls) && /case 'null_reign':/.test(ls) &&
  /event: 'null_smoke'/.test(ls) && /event: 'null_spread'/.test(ls) && /event: 'null_reign'/.test(ls));

report('A8 AI 注册：技能范围/优先级/决策分支',
  /'null_annihilate': 2, 'null_smoke': 3, 'null_spread': 2, 'null_reign': 0/.test(ls) &&
  /'null_reign': 1, 'null_spread': 2, 'null_annihilate': 3, 'null_smoke': 4/.test(ls) &&
  /case 'null_reign':/.test(ls) && /case 'null_spread':/.test(ls) && /case 'null_smoke':/.test(ls));

/* ===================== B. 前端静态断言 ===================== */
report('B1 技能图标/名称/角色主题配色已注册',
  /'null_annihilate': '🌑', 'null_smoke': '🌫️', 'null_spread': '💀', 'null_reign': '👑'/.test(gm) &&
  /'null_annihilate': '湮灭之力', 'null_smoke': '黑雾', 'null_spread': '湮灭扩散', 'null_reign': '君临'/.test(gm) &&
  /null_lord:\s*\{ main:'#1a1a24'/.test(gm));

report('B2 湮灭之力进入单体敌人选择链路（含自动索敌射程）',
  /skillId === 'null_annihilate'\) \{/.test(gm) &&
  /null_annihilate: 2/.test(gm) &&
  /'sh_heavy', 'null_annihilate'\]/.test(gm) &&
  /skillId === 'null_annihilate'\) setHint\('🌑【湮灭之力】/.test(gm));

report('B3 黑雾进入选点链路 + 范围提示；扩散/君临给即时范围提示',
  /skillId === 'null_smoke'\) \{/.test(gm) &&
  /skillId === 'null_smoke'\) hintText = '🌫️【黑雾】/.test(gm) &&
  /skillId === 'null_spread'\) showToast\('💀【湮灭扩散】/.test(gm) &&
  /skillId === 'null_reign'\) showToast\('👑【君临】/.test(gm));

report('B4 范围高亮：湮灭之力2格敌人标红 / 黑雾1~3格落点',
  /if \(skillId === 'null_annihilate'\) \{/.test(gm) &&
  /if \(skillId === 'null_smoke'\) \{/.test(gm) &&
  /<= 2\) \{[\s\S]{0,240}skill-range-danger/.test(gm));

report('B5 状态栏显示湮灭之息，技能特效映射虚空',
  /'nihil_breath':\s*\['🌑', '湮灭'\]/.test(gm) &&
  /'thunder_cloud','nihil_breath'(,'dread_root')?\]/.test(gm) &&
  /null_annihilate: 'void', null_smoke: 'void', null_spread: 'void', null_reign: 'void'/.test(gm));

report('B6 黑色雾气特效：池化雾气节点 + CSS 动画 + fx_event 接入',
  /function spawnNullMistAt\(p, size, ms\)/.test(gm) &&
  /el\.className = 'null-mist-fx'/.test(gm) &&
  /parkLater\(el, ms \|\| 1000\)/.test(gm) &&
  /function playNullFx\(d\)/.test(gm) &&
  /playNullFx\(msg\.data\)/.test(gm) &&
  /\.null-mist-fx \{/.test(css) && /nullMistSwirl/.test(css));

report('B7 版本串已 bump 到 v34.10',
  /js\/game\.js\?v=2[0-9][0-9]/.test(html) &&
  /css\/style\.css\?v=2[0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.2[0-9][0-9]/.test(sw) &&
  /v34\.(1[0-9]|[2-9][0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html));

/* ===================== C. 运行时环境 ===================== */
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;

function mkDuel() {
  const mk = (id) => T.buildPveAllyCharacter({ id: id, star: 6, level: 1 });
  const room = {
    id: 'r10_' + Math.random().toString(36).slice(2), mode: 'pve',
    players: [
      { name: 'NULL', characterId: 'null_lord', character: mk('null_lord') },
      { name: '敌', characterId: 'alex', character: mk('alex') },
      { name: '邻', characterId: 'alex', character: mk('alex') }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 1 }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1], near = state.players[2];
  me.id = 'p0'; foe.id = 'p1'; near.id = 'p2';
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 1, y: 1 }; foe.position = { x: 2, y: 1 }; near.position = { x: 2, y: 2 };
  [me, foe, near].forEach(function (p) {
    p.hp = 500; p.maxHp = 500; p.shield = 0; p.armor = 0; p.effects = [];
    p.pveAllyDodgeRate = 0; p.pveCardDmgDouble = false; p.__noSkillCrit = true;
    p.damageAmp = 0; p.skillDamageMult = 1; p.pveAtkMul = 1;
  });
  state.currentPlayerId = me.id;
  return { room: room, state: state, me: me, foe: foe, near: near };
}

report('C0 测试钩子可用', !!(T && T.handleUseSkill && T.addNihilBreath && T.applyDamage && T.getEffectiveMoveRange && T.handleEndTurn));

/* C1: 角色定义数值 */
{
  const def = T.CHARACTER_DEFINITIONS.null_lord;
  report('C1 定义数值 攻7/血45/甲3/距2，三小技能CD 5/5/6，大招CD5',
    def && def.attack === 7 && def.hp === 45 && def.armor === 3 && def.attackRange === 2 &&
    def.abilities.map(a => a.cd).join(',') === '5,5,6' && def.ultimate.cd === 5,
    def && { atk: def.attack, hp: def.hp, armor: def.armor, range: def.attackRange, cds: def.abilities.map(a => a.cd) });
}

/* C2: 湮灭之力：5伤害 + 5层 */
{
  const c = mkDuel();
  const beforeHp = c.foe.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'null_annihilate', targetId: c.foe.id });
  const stacks = T.nihilBreathStacks(c.foe);
  report('C2 湮灭之力：附加5层湮灭之息并造成伤害',
    stacks === 5 && c.foe.hp < beforeHp, { stacks: stacks, dmg: beforeHp - c.foe.hp });
}

/* C3: 受击引爆：清层 + 6%×层数易伤 + 周围1格4真伤/层 */
{
  const c = mkDuel();
  T.addNihilBreath(c.state, c.room, c.foe, 5, c.me.id);
  const nearBefore = c.near.hp;
  T.applyDamage(c.foe, 10, c.state, c.me, { room: c.room, noSkillCrit: true });
  const vuln = (c.foe.effects || []).find(e => e.type === 'vulnerable');
  report('C3 湮灭引爆：层数清零、目标+30%易伤、邻格受20真伤',
    T.nihilBreathStacks(c.foe) === 0 &&
    !!vuln && Math.abs((vuln.ampPct || 0) - 0.30) < 1e-9 &&
    nearBefore - c.near.hp === 20,
    { stacks: T.nihilBreathStacks(c.foe), ampPct: vuln && vuln.ampPct, nearDmg: nearBefore - c.near.hp });
}

/* C4: 引爆减少 NULL 随机一个技能 CD 1 回合 */
{
  const c = mkDuel();
  c.me.skillCooldowns = { null_annihilate: 5, null_smoke: 4, null_spread: 3 };
  const before = Object.assign({}, c.me.skillCooldowns);
  T.addNihilBreath(c.state, c.room, c.foe, 1, c.me.id);
  T.applyDamage(c.foe, 10, c.state, c.me, { room: c.room, noSkillCrit: true });
  const reduced = T.NULL_MINOR_SKILLS.filter(id => c.me.skillCooldowns[id] === before[id] - 1);
  report('C4 每层湮灭引爆让 NULL 随机一个技能CD-1',
    reduced.length >= 1, { before: before, after: c.me.skillCooldowns });
}

/* C5: 黑雾：无视地形位移3格 + 无法选中1大回合 */
{
  const c = mkDuel();
  c.state.board[1][4] = { id: 'mountain', name: '山脉', passable: false, x: 4, y: 1 };
  T.handleUseSkill(c.room, c.me, { skillId: 'null_smoke', targetX: 4, targetY: 1 });
  const vanish = (c.me.effects || []).find(e => e.type === 'vanish');
  report('C5 黑雾：无视山脉位移到3格落点并获得vanish（1大回合）',
    c.me.position.x === 4 && c.me.position.y === 1 && !!vanish && vanish.duration === 1 && vanish.bigRound === true,
    { pos: c.me.position, vanish: vanish });
}

/* C6: 湮灭扩散：2格内所有敌人15伤 + 2层 */
{
  const c = mkDuel();
  const hpF = c.foe.hp, hpN = c.near.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'null_spread' });
  report('C6 湮灭扩散：2格内两名敌人均受伤并附加2层',
    c.foe.hp < hpF && c.near.hp < hpN &&
    T.nihilBreathStacks(c.foe) === 2 && T.nihilBreathStacks(c.near) === 2,
    { foeStacks: T.nihilBreathStacks(c.foe), nearStacks: T.nihilBreathStacks(c.near) });
}

/* C7: 君临：2大回合 + 小技能CD-2 + 移动+1 + 每层+5 */
{
  const c = mkDuel();
  c.me.skillCooldowns = { null_annihilate: 5, null_smoke: 4, null_spread: 3, null_reign: 0 };
  const baseMove = T.getEffectiveMoveRange(c.state, c.me);
  T.handleUseSkill(c.room, c.me, { skillId: 'null_reign' });
  T.addNihilBreath(c.state, c.room, c.foe, 3, c.me.id);
  const afterMove = T.getEffectiveMoveRange(c.state, c.me);
  report('C7 君临：持续2回合、小技能CD-2、移动+1、每层湮灭+5伤',
    c.me.nullReignTurns === 2 &&
    c.me.skillCooldowns.null_annihilate === 3 && c.me.skillCooldowns.null_smoke === 2 &&
    c.me.skillCooldowns.null_spread === 1 && c.me.skillCooldowns.null_reign === 5 &&
    afterMove === baseMove + 1 && T.nullReignDamageBonus(c.me, c.foe) === 15,
    { turns: c.me.nullReignTurns, cds: c.me.skillCooldowns, baseMove, afterMove,
      bonus: T.nullReignDamageBonus(c.me, c.foe) });
}

/* C8: 君临增伤：同为20基础伤，开启君临后伤害更高 */
{
  const a = mkDuel(), b = mkDuel();
  [a, b].forEach(function (c) { T.addNihilBreath(c.state, c.room, c.foe, 3, c.me.id); });
  b.me.nullReignTurns = 2;
  const da = T.applyDamage(a.foe, 20, a.state, a.me, { room: a.room, noSkillCrit: true, noNihilBurst: true }).hpDamage || 0;
  const db = T.applyDamage(b.foe, 20, b.state, b.me, { room: b.room, noSkillCrit: true, noNihilBurst: true }).hpDamage || 0;
  report('C8 君临期间伤害显著提升（×1.75 + 每层+5）',
    db > da, { plain: da, reign: db });
}

/* C9: 君临与黑雾无法选中按大回合（所有人轮一遍）递减，小回合不递减 */
{
  const c = mkDuel();
  c.me.nullReignTurns = 2;
  c.me.effects.push({ type: 'vanish', duration: 1, bigRound: true, source: 'null_smoke', label: '黑雾·无法选中' });
  // 小回合：本人/对手结束，不触发大回合回绕
  T.handleEndTurn(c.room, c.me);
  T.handleEndTurn(c.room, c.foe);
  const midReign = c.me.nullReignTurns;
  const midVanish = (c.me.effects || []).some(e => e.type === 'vanish' && e.bigRound);
  // 第3人结束 → 顺序表回绕 = 1大回合
  T.handleEndTurn(c.room, c.near);
  const t1 = c.me.nullReignTurns;
  const v1 = (c.me.effects || []).some(e => e.type === 'vanish' && e.bigRound);
  T.handleEndTurn(c.room, c.me); T.handleEndTurn(c.room, c.foe); T.handleEndTurn(c.room, c.near);
  const t2 = c.me.nullReignTurns;
  report('C9 君临2大回合/黑雾1大回合按大回合递减',
    midReign === 2 && midVanish === true && t1 === 1 && v1 === false && t2 === 0,
    { midReign, midVanish, t1, v1, t2 });
}

/* C10: 无法选中目标不能被普攻/技能指定（isVanished 判定链路） */
report('C10 服务端目标合法性检查调用 isVanished（普攻/技能/伤害入口）',
  /isVanished\(naTarget\)/.test(ls) &&
  /isVanished\(q\)/.test(ls) &&
  /isVanished\(target\)/.test(ls));

console.log('\n===== v34.10 专项：' + pass + ' PASS / ' + fail + ' FAIL =====');
// local-server.js 在 Node 端 eval 会注册常驻定时器，必须显式退出，否则 CLI 挂住
process.exit(fail ? 1 : 0);
