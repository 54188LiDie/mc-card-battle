/* v34.07 专项测试：
 *  - 猪灵祭司放技能自愈 + PVE 大招 CD=3
 *  - 李蝶四号大招 CD=3
 *  - 李蝶一号满潜强化（烈炎 40% 大招加成 + 15 真伤 / 紫电刷新普攻 + 35% 电磁加成）
 *  - 12 件新饰品定义 + 副本掉落池 + 被动服务端映射/结算
 *  - PVE 角色配置四格 UI + 20 件一页 picker
 *  - 自动索敌设置/评分/释放 hook + 后加角色技能范围提示
 * 用法: node tools/test_v3407.js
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
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');

/* ===================== A. 技能 CD 与自愈（静态） ===================== */
report('A1 李蝶四号大招三式箭术 CD=3',
  /ultimate: \{ id: 'arrow_ult', name: '三式箭术', cd: 3/.test(ls));
report('A2 猪灵祭司 PVE 大招 CD 覆盖为 3（仅 PVE）',
  /charId === 'piglin_priest' && tpl\.ultimate && tpl\.ultimate\.cd > 0/.test(ls) &&
  /tpl\.ultimate\.cd = 3/.test(ls));
report('A3 猪灵祭司放技能自愈：[光辉岁月] 描述含立即回复自身5生命',
  /每次释放技能立即回复自身 5 点生命/.test(ls));
report('A4 猪灵祭司自愈在 useSkill 成功块实现（piglin_self_heal）',
  /player\.characterId === 'piglin_priest'/.test(ls) &&
  /source: 'piglin_self_heal'/.test(ls) &&
  /Math\.max\(1, Math\.round\(5 \* \(player\.pveHealMul \|\| 1\)\)\)/.test(ls));

/* ===================== B. 李蝶一号满潜强化（静态） ===================== */
report('B1 满潜描述条目完整（烈炎40%+15真伤 / 紫电刷新普攻+35%电磁）',
  /烈炎形态：每层熔火使大招伤害加成提升至 40%，大招额外造成 15 基础真伤/.test(ls) &&
  /紫电形态：每次使用技能刷新普攻次数，大招受到 35% 电磁伤害加成/.test(ls));
report('B2 空明斩满潜每层熔火 0.40 + 15 基础真伤',
  /var emberPerStack = potMax\(player\) \? 0\.40 : 0\.20/.test(ls) &&
  /var bonusTrue = potMax\(player\) \? Math\.round\(15 \* mul\) : 0/.test(ls) &&
  /skillId: 'ld1_flame_slash_true'/.test(ls));
report('B3 五雷杀满潜 35% 电磁加成',
  /if \(potMax\(player\)\) ftMul \*= 1\.35/.test(ls));
report('B4 紫电满潜放技能后刷新普攻次数',
  /player\.characterId === 'lidie1' && player\.lidie1Form === 'zidian' && potMax\(player\)/.test(ls) &&
  /state\.actionUsed\.attack = false/.test(ls));

/* ===================== C. 12 件新饰品定义与掉落池（静态） ===================== */
const NEW_ACC = [
  ['a_fire_heart', '烈火之心', 5, 'acc_burn_aura'],
  ['a_prophet_eye', '预言之眼', 5, 'acc_prophecy'],
  ['a_dark_erosion', '黑暗侵蚀', 5, 'acc_dark_night'],
  ['a_tree_guard', '树灵守护', 5, 'acc_life'],
  ['a_berserk_core', '狂暴核心', 5, 'acc_frenzy'],
  ['a_clear_mirror', '明晰镜', 5, 'acc_insight'],
  ['a_dyson_sphere', '戴森球', 5, 'acc_devour'],
  ['a_god_bane', '鬼神引', 6, 'acc_burnout'],
  ['a_raging_wave', '怒涛', 5, 'acc_rage_wave'],
  ['a_source_core', '源能核心', 5, 'acc_source_core'],
  ['a_named_blade', '名刀司命', 5, 'acc_kusanagi'],
  ['a_butler_orb', '执事法球', 5, 'acc_butler_orb']
];
report('C1 12 件新饰品全部定义（id/名称/星级/被动 id）', NEW_ACC.every(function (a) {
  const re = new RegExp("id: '" + a[0] + "', name: '" + a[1] + "', star: " + a[2]);
  return re.test(pv) && pv.indexOf("id: '" + a[3] + "'") >= 0;
}), NEW_ACC.filter(function (a) {
  const re = new RegExp("id: '" + a[0] + "', name: '" + a[1] + "', star: " + a[2]);
  return !(re.test(pv) && pv.indexOf("id: '" + a[3] + "'") >= 0);
}));
report('C2 5★池含 11 件新饰品、6★池含鬼神引，副本掉落经 pickAccByStar',
  /5: \[[^\]]*a_fire_heart[^\]]*a_butler_orb[^\]]*\]/.test(pv) &&
  /6: \[[^\]]*a_god_bane[^\]]*\]/.test(pv) &&
  /function pickAccByStar\(star\)/.test(pv) &&
  /kind: 'acc', name: ACC_DEFS\[id\]\.name/.test(pv));

/* ===================== D. PVE 角色配置四格 UI + 20 件分页（静态） ===================== */
report('D1 四格 UI：武器/装备/饰品1/饰品2',
  /function renderEquipSlots\(cid\)/.test(pv) &&
  /function slotEquippedInfo\(cid, slotType\)/.test(pv) &&
  /武器/.test(pv) && /饰品1/.test(pv) && /饰品2/.test(pv));
report('D2 分页大小 20 件一页',
  /var EQUIP_PICKER_PAGE_SIZE = 20/.test(pv) &&
  /function openEquipPicker\(cid, slotType, page\)/.test(pv) &&
  /items\.slice\(page \* EQUIP_PICKER_PAGE_SIZE, \(page \+ 1\) \* EQUIP_PICKER_PAGE_SIZE\)/.test(pv));
report('D3 picker 导出（openEquipPicker/renderEquipSlots/分页/三类装备包装）',
  /openEquipPicker: openEquipPicker, renderEquipSlots: renderEquipSlots, slotEquippedInfo: slotEquippedInfo/.test(pv) &&
  /equipWFromPicker:/.test(pv) && /equipGFromPicker:/.test(pv) && /equipAFromPicker:/.test(pv));
report('D4 四格 UI 样式与分页导航样式存在',
  /\.pve-equip-slots/.test(css) && /\.pve-equip-slot/.test(css) && /\.pve-picker-nav/.test(css));

/* ===================== E. 自动索敌 + 技能范围提示（静态） ===================== */
report('E1 自动索敌设置项与存储键',
  /var AUTO_TARGET_KEY = 'mc_auto_target'/.test(gm) &&
  /var AUTO_TARGET_MODE_KEY = 'mc_auto_target_mode'/.test(gm) &&
  /id: 'distance'[\s\S]*id: 'relHp'[\s\S]*id: 'absHp'[\s\S]*id: 'shield'/.test(gm));
report('E2 四种索敌优先级评分',
  /if \(mode === 'relHp'\) return hp \/ maxHp/.test(gm) &&
  /if \(mode === 'absHp'\) return hp/.test(gm) &&
  /if \(mode === 'shield'\) return -\(shield\)/.test(gm) &&
  /return dist;\s*\/\/ 默认距离最近/.test(gm));
report('E3 技能/普攻自动释放 hook 与导出',
  /function tryAutoCastSkill\(skillId, asCell\)/.test(gm) &&
  /function tryAutoAttack\(\)/.test(gm) &&
  /window\.tryAutoAttack = tryAutoAttack/.test(gm) &&
  /window\.tryAutoCastSkill = tryAutoCastSkill/.test(gm));
report('E4 点击技能即自动索敌释放（piece 与 cell 两条 hook）',
  /if \(AUTO_CELL_ATTACK\[skillId\] && tryAutoCastSkill\(skillId, true\)\) return/.test(gm) &&
  /if \(tryAutoCastSkill\(skillId, false\)\) return/.test(gm) &&
  /if \(mode === 'attack' && tryAutoAttack\(\)\) return/.test(gm));
report('E5 设置弹窗新增自动索敌开关与优先级切换',
  /id="settings-auto-target-item"/.test(html) &&
  /onclick="closeBattleSettings\(\);toggleAutoTarget\(\);"/.test(html) &&
  /id="settings-auto-mode-item"/.test(html) &&
  /id="settings-auto-mode-name"/.test(html) &&
  /window\.toggleAutoTarget = function/.test(gm) &&
  /window\.cycleAutoTargetMode = function/.test(gm));
report('E6 后加角色技能范围提示（李蝶一号三形态/猪灵祭司）',
  /ld1_edge/.test(gm) && /skill-range-danger/.test(gm) &&
  /skillId === 'ld1_flower_spear' \|\| skillId === 'ld1_five_thunder'/.test(gm) &&
  /skillId === 'ld1_dash' \|\| skillId === 'ld1_flame_dash' \|\| skillId === 'ld1_thunder_thrust' \|\| skillId === 'ld1_fire_ring'/.test(gm) &&
  /skillId === 'light_arrow'/.test(gm) && /skillId === 'halo'/.test(gm));
report('E7 自动索敌射程表覆盖新锁定技能',
  /ld1_five_thunder: 3, ld1_edge: 3, ld1_flower_spear: 4/.test(gm) &&
  /ld1_edge: 1, ld1_flower_spear: 1/.test(gm));

/* ===================== F. 饰品被动服务端映射/结算（静态） ===================== */
report('F1 buildPveAllyCharacter 映射全部新被动标记',
  /tpl\.accCritDamageBonus = Math\.max\(tpl\.accCritDamageBonus \|\| 0, 0\.50\)/.test(ls) &&
  /tpl\.skillDamageMult = \(tpl\.skillDamageMult \|\| 1\) \* 1\.75/.test(ls) &&
  /tpl\.equipArmorPierce = Math\.max\(tpl\.equipArmorPierce \|\| 0, 0\.60\)/.test(ls) &&
  /tpl\.accFrenzy = accPassives\.indexOf\('acc_frenzy'\) >= 0/.test(ls) &&
  /tpl\.accBurnAura = accPassives\.indexOf\('acc_burn_aura'\) >= 0/.test(ls) &&
  /tpl\.accProphecy = accPassives\.indexOf\('acc_prophecy'\) >= 0/.test(ls) &&
  /tpl\.accLife = accPassives\.indexOf\('acc_life'\) >= 0/.test(ls) &&
  /tpl\.accBurnout = accPassives\.indexOf\('acc_burnout'\) >= 0/.test(ls) &&
  /tpl\.accRageWave = accPassives\.indexOf\('acc_rage_wave'\) >= 0/.test(ls) &&
  /tpl\.accSourceCore = accPassives\.indexOf\('acc_source_core'\) >= 0/.test(ls) &&
  /tpl\.accKusanagi = accPassives\.indexOf\('acc_kusanagi'\) >= 0/.test(ls) &&
  /tpl\.accButlerOrb = accPassives\.indexOf\('acc_butler_orb'\) >= 0/.test(ls));
report('F2 createGameState 转移饰品字段到 player 顶层',
  /accDamageReduce: charData\.accDamageReduce \|\| 0/.test(ls) &&
  /accCritDamageBonus: charData\.accCritDamageBonus \|\| 0/.test(ls) &&
  /equipArmorPierce: charData\.equipArmorPierce \|\| 0/.test(ls) &&
  /accFrenzy: !!charData\.accFrenzy/.test(ls) &&
  /accKusanagiUsed: false/.test(ls) &&
  /accButlerOrb: !!charData\.accButlerOrb/.test(ls));
report('F3 伤害结算：源能核心/怒涛/燃尽本源增伤 + 名刀无敌 + 预言减速',
  /attacker\.accSourceCore && \(dmgElement === 'lightning' \|\| dmgElement === 'fire'\)/.test(ls) &&
  /attacker\.accRageWave && state && state\.board && attacker\.position/.test(ls) &&
  /rwCell && rwCell\.id === 'water'/.test(ls) &&
  /attacker\.accBurnout && \(attacker\.accBurnoutTurns \|\| 0\) > 0/.test(ls) &&
  /target\.effects\.some\(e => e\.type === 'acc_invincible'\)/.test(ls) &&
  /target\.accProphecyCd = 1/.test(ls));
report('F4 名刀司命免死（30%血+3回合无敌）与 effect 倒计时',
  /target\.accKusanagi && !target\.accKusanagiUsed/.test(ls) &&
  /type: 'acc_invincible', duration: 3/.test(ls) &&
  /e\.type === 'acc_invincible'/.test(ls));
report('F5 执事法球 40% 冷却缩减',
  /player\.accButlerOrb && cd > 1/.test(ls) &&
  /cd = Math\.max\(1, Math\.ceil\(cd \* 0\.6\)\)/.test(ls));
report('F6 狂暴核心额外普攻在 handleAttack/shaRestoreAttack/回合重置实现',
  /const isAccFrenzy = !!player\.accFrenzy/.test(ls) &&
  /player\.accFrenzyAttacksLeft = 2/.test(ls) &&
  /nextPlayer\.accFrenzy/.test(ls));
report('F7 tickEquipTurnStart 回合饰品效果（燃烧/生命/怒涛/鬼神引/预言CD）',
  /accBurnAura/.test(ls) && /accLife/.test(ls) &&
  /accRageWave/.test(ls) && /accBurnout/.test(ls) &&
  /accProphecyCd/.test(ls));

/* ===================== G. 运行时动态断言 ===================== */
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;

function mkDuel(charId, accPassives) {
  const entry = { id: charId, star: 6, potential: 0, level: 1, accPassives: accPassives || [] };
  const mk = () => T.buildPveAllyCharacter(entry);
  const room = {
    id: 'r07', mode: 'pve',
    players: [
      { name: '我', characterId: charId, character: mk() },
      { name: '敌', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1 }) }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 1 }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 'p0'; foe.id = 'p1';
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 1, y: 1 }; foe.position = { x: 2, y: 1 };
  foe.hp = 500; foe.maxHp = 500; foe.shield = 0; foe.armor = 0; foe.effects = [];
  me.hp = 500; me.maxHp = 500; me.shield = 0; me.armor = 0; me.effects = [];
  return { room, state, me, foe };
}

/* G1: 猪灵祭司 PVE 大招 CD=3（PVP 保持6） */
{
  const pveChar = T.buildPveAllyCharacter({ id: 'piglin_priest', star: 5, level: 1 });
  report('G1 PVE 模板猪灵祭司大招 CD=3', pveChar.ultimate && pveChar.ultimate.cd === 3,
    { cd: pveChar.ultimate && pveChar.ultimate.cd });
  const ld4 = T.buildPveAllyCharacter({ id: 'lidie4', star: 6, level: 1 });
  report('G2 李蝶四号大招 CD=3', ld4.ultimate && ld4.ultimate.cd === 3,
    { cd: ld4.ultimate && ld4.ultimate.cd });
}

/* G3: 名刀司命免死 —— 致死伤害后复活 30% 血 + 3 回合无敌 */
{
  const c = mkDuel('steve', ['acc_kusanagi']);
  c.me.maxHp = 100;
  c.me.accKusanagi = true; c.me.accKusanagiUsed = false;
  c.me.hp = 0;  // 必须 hp<=0 才触发免死
  T.checkDeath(c.room, c.state, c.me, c.foe);
  const inv = c.me.effects.find(e => e.type === 'acc_invincible');
  report('G3 名刀司命免死：复活30%血+3回合无敌标记',
    c.me.alive === true && c.me.hp === 30 && !!inv && inv.duration === 3,
    { alive: c.me.alive, hp: c.me.hp, inv });
  // 免死只能用一次：清掉无敌后再次致死
  c.me.effects = c.me.effects.filter(e => e.type !== 'acc_invincible');
  c.me.hp = 0;
  T.checkDeath(c.room, c.state, c.me, c.foe);
  report('G4 名刀司命免死仅触发一次（第二次不再复活）',
    c.me.hp <= 0 && c.me.accKusanagiUsed === true,
    { hp: c.me.hp, used: c.me.accKusanagiUsed });
}

/* G5: 源能核心增伤（电磁/灼热） —— 同基线对比 */
{
  const c1 = mkDuel('steve', ['acc_source_core']);
  const c2 = mkDuel('steve', []);
  // applyDamage 需要真实伤害值，取 100 基线对比（无护甲/护盾）
  c1.foe.hp = 100000; c1.foe.maxHp = 100000;
  c2.foe.hp = 100000; c2.foe.maxHp = 100000;
  const r1 = T.applyDamage(c1.foe, 100, c1.state, c1.me, { room: c1.room, noSkillCrit: true, element: 'lightning', noFloat: true });
  const r2 = T.applyDamage(c2.foe, 100, c2.state, c2.me, { room: c2.room, noSkillCrit: true, element: 'lightning', noFloat: true });
  report('G5 源能核心电磁伤害+85%（100→185）',
    r1.totalDamage === 185 && r2.totalDamage === 100,
    { withCore: r1.totalDamage, baseline: r2.totalDamage });
}

/* G6: 明确镜像增伤不误伤其他元素（物理） */
{
  const c = mkDuel('steve', ['acc_source_core']);
  c.foe.hp = 100000; c.foe.maxHp = 100000;
  const r = T.applyDamage(c.foe, 100, c.state, c.me, { room: c.room, noSkillCrit: true, element: 'physical', noFloat: true });
  report('G6 源能核心不影响物理伤害（仍100）', r.totalDamage === 100, { dmg: r.totalDamage });
}

console.log('\n==== v34.07 专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
