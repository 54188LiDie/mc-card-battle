/* v33.96 专项：李蝶一号分身（武道→烈炎/紫电 三形态永久变身）
 * ①角色定义 + 三形态属性 + 12技能
 * ②能量变身（每次伤害+20，满100二选一永久变身）
 * ③冲锋逐格判定（途中撞敌即停，非终点判定）
 * ④武术格挡（复用 sans MISS 窗口，0.5秒）
 * ⑤熔火/火圈/雷影乱枪/强化普攻/三形态伤害类型
 * ⑥PVP+PVE 双端注册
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

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');

/* ===== A. 静态接线 ===== */
report('A1 角色定义注册（武道基础属性 攻4血50甲2距1）',
  ls.includes("'lidie1': { id: 'lidie1'") && ls.includes("image: 'images/lidie1_wudao.jpg'") &&
  ls.includes("hp: 50, maxHp: 50, attack: 4, chargedAttack: 6, attackRange: 1, moveRange: 2, armor: 2"));

report('A2 三形态常量表属性正确',
  ls.includes("LIDIE1_FORMS = {") &&
  ls.includes("lieyan: { name: '烈炎'") && ls.includes("hp: 69, attack: 7, chargedAttack: 10, armor: 4, range: 2") &&
  ls.includes("zidian: { name: '紫电'") && ls.includes("hp: 40, attack: 9, chargedAttack: 12, armor: 2, range: 3"));

report('A3 12技能定义齐全（三形态各3小技能+大招）',
  ["ld1_dash", "ld1_edge", "ld1_guard", "ld1_transcend", "ld1_flame_dash", "ld1_fire_ring",
   "ld1_flame_body", "ld1_flame_slash", "ld1_thunder_thrust", "ld1_flower_spear", "ld1_shadow_spear", "ld1_five_thunder"]
   .every(id => ls.includes("'" + id + "'")));

report('A4 能量变身常量+函数（20/次，满100，二选一）',
  ls.includes('LIDIE1_ENERGY_PER_HIT = 20') && ls.includes('LIDIE1_ENERGY_MAX = 100') &&
  ls.includes('function lidie1GainEnergy') && ls.includes('function lidie1Transform') &&
  ls.includes("chosenForm = data.mode === 'lieyan' || data.mode === 'zidian'"));

report('A5 冲锋逐格判定（途中撞敌即停，非终点）',
  ls.includes('function lidie1ChargeStep') &&
  ls.includes('// 逐格判定敌人：途中任意一格碰到敌人即撞击停下（关键判定）') &&
  ls.includes('ld1_charge_step'));

report('A6 武术格挡复用 MISS 窗口（0.5秒，missType 区分）',
  ls.includes('player.characterId === \'lidie1\') return 500') &&
  ls.includes('function isMissResponseTarget') &&
  ls.includes("isMissResponseTarget(target) && !sansMissIsLocked(target)") &&
  (ls.includes("_missType = (target.characterId === 'lidie1') ? 'ld1_guard' : 'sans_miss'") || ls.includes('missResponseSkillId(target)')));

report('A7 熔火/火圈/雷影乱枪/强化普攻机制落地',
  ls.includes('function lidie1AddEmber') && ls.includes('function lidie1ConsumeEmbers') &&
  ls.includes('function lidie1SpawnFireRing') && ls.includes('function lidie1SpawnSpearField') &&
  ls.includes('function handleLidie1EnhancedAttack') &&
  ls.includes("kind === 'sweep'") && ls.includes("kind === 'pierce'") &&
  ls.includes('type: \'ld1_flameBody\'') && ls.includes('type: \'ld1_spearGuard\''));

report('A8 三形态伤害类型（灼热fire/电磁lightning/真伤ignoreArmor）',
  ls.includes("charge.element === 'fire' ? 'ld1_flame_dash' : 'ld1_dash'") &&
  ls.includes("element: 'lightning', room: room") &&
  ls.includes("ignoreArmor: true, noMissPrompt: true, room: room"));

report('A9 形态技能组互斥门控（formAbilitiesForPlayer/dynamicUltimateForPlayer/兜底查找）',
  ls.includes("gp.character.id === 'lidie1'") &&
  ls.includes('LIDIE1_FORM_ABILITIES[l1Form]') &&
  ls.includes('LIDIE1_FORM_ULTIMATES[l1UltForm]') &&
  ls.includes("LIDIE1_ALL_SKILL_IDS.indexOf(skillId) >= 0"));

report('A10 火圈只进不能出（移动拦截）',
  ls.includes("'ld1_fire_ring_lock', '火圈只能进不能出'"));

report('A11 双端注册：AI池 + PVE共鸣池（CHARACTER_DEFINITIONS单一数据源）',
  ls.includes("'lidie2', 'lidie1', 'twilight_lich'") &&
  /def\.id === 'lidie1' \|\| def\.id === 'null_lord' \|\| def\.id === 'dread_lord'( \|\| def\.id === 'time_traveler')?( \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT/.test(ls));

report('A12 前端六处：图标/名称/选点/hint/变身弹窗/主题/事件',
  gj.includes("'ld1_dash': '💨'") && gj.includes("'ld1_dash': '无畏冲锋'") &&
  gj.includes("skillId === 'ld1_dash' || skillId === 'ld1_flame_dash'") &&
  gj.includes("skillId === 'ld1_dash') hintText") &&
  gj.includes('function showLidie1TransformModal()') &&
  gj.includes("lidie1:         { main:'#ffcf4a'") &&
  gj.includes("case 'ld1_transform_state'"));

report('A13 大招动画视频落地+播放接线（补帧60fps/音效/末段横扫戳刺）',
  gj.includes("playUltimateVideo('videos/lidie1_flame_ult.mp4'") &&
  gj.includes("playUltimateVideo('videos/lidie1_thunder_ult.mp4'") &&
  fs.existsSync(path.join(WWW, 'videos', 'lidie1_flame_ult.mp4')) &&
  fs.existsSync(path.join(WWW, 'videos', 'lidie1_thunder_ult.mp4')) &&
  fs.statSync(path.join(WWW, 'videos', 'lidie1_flame_ult.mp4')).size > 100000 &&
  fs.statSync(path.join(WWW, 'videos', 'lidie1_thunder_ult.mp4')).size > 100000);

/* ===== B. 运行时 ===== */
global.window = global; global.self = global;
global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer && window.LocalGameServer._test;

report('B1 运行时导出钩子齐全', !!(T && T.LIDIE1_FORMS && T.LIDIE1_FORM_ABILITIES &&
  T.lidie1Transform && T.lidie1GainEnergy && T.lidie1ChargeStep && T.isMissResponseTarget));

if (T && T.LIDIE1_FORMS) {
  report('B2 形态表数值（运行时）',
    T.LIDIE1_FORMS.wudao.hp === 50 && T.LIDIE1_FORMS.lieyan.attack === 7 &&
    T.LIDIE1_FORMS.zidian.attack === 9 && T.LIDIE1_FORMS.zidian.range === 3);
}
if (T && T.LIDIE1_FORM_ABILITIES) {
  const wu = T.LIDIE1_FORM_ABILITIES.wudao.map(a => a.id);
  const lie = T.LIDIE1_FORM_ABILITIES.lieyan.map(a => a.id);
  const zi = T.LIDIE1_FORM_ABILITIES.zidian.map(a => a.id);
  report('B3 三形态技能组互斥（无交集）',
    wu.length === 3 && lie.length === 3 && zi.length === 3 &&
    !wu.some(x => lie.includes(x) || zi.includes(x)) && !lie.some(x => zi.includes(x)));
}
if (T && T.isMissResponseTarget) {
  report('B4 响应技判定（sans + lidie1）',
    T.isMissResponseTarget({ characterId: 'sans', alive: true }) === true &&
    T.isMissResponseTarget({ characterId: 'lidie1', alive: true }) === true &&
    T.isMissResponseTarget({ characterId: 'steve', alive: true }) === false);
}
if (T && T.lidie1GainEnergy) {
  const fakePlayer = { characterId: 'lidie1', lidie1Form: 'wudao', lidie1Energy: 80 };
  T.lidie1GainEnergy(fakePlayer, null, null, 20);
  report('B5 能量累积封顶100', fakePlayer.lidie1Energy === 100);
  const fakePlayer2 = { characterId: 'lidie1', lidie1Form: 'lieyan', lidie1Energy: 0 };
  T.lidie1GainEnergy(fakePlayer2, null, null, 20);
  report('B6 已变身形态不再积攒能量', fakePlayer2.lidie1Energy === 0);
}
if (T && T.lidie1Transform) {
  const fakePlayer = {
    characterId: 'lidie1', lidie1Form: 'wudao', lidie1Energy: 100,
    hp: 50, maxHp: 50, attack: 4, chargedAttack: 6, armor: 2, attackRange: 1, moveRange: 2,
    skillCooldowns: {}, effects: [], character: { id: 'lidie1', image: 'images/lidie1_wudao.jpg' },
    position: { x: 2, y: 2 }, name: '测试蝶一'
  };
  const ok = T.lidie1Transform(null, null, fakePlayer, 'lieyan');
  report('B7 变身烈炎：属性/贴图/技能组刷新',
    ok === true && fakePlayer.lidie1Form === 'lieyan' && fakePlayer.lidie1FormTransformed === true &&
    fakePlayer.maxHp === 69 && fakePlayer.attack === 7 && fakePlayer.armor === 4 &&
    fakePlayer.attackRange === 2 && fakePlayer.character.image === 'images/lidie1_lieyan.jpg' &&
    fakePlayer.lidie1Energy === 0);
  const ok2 = T.lidie1Transform(null, null, fakePlayer, 'zidian');
  report('B8 永久变身不可二次切换', ok2 === false && fakePlayer.lidie1Form === 'lieyan');
}

console.log('\n==== v3396 专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
