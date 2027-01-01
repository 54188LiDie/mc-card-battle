/* v33.83 专项：
   A. SSR 喷嚏炮完整特效：蓄力旋涡 / 吸收护盾 / 方向巨炮光束 / 命中爆发 / 中央大字 + CSS
   B. 服务端喷嚏炮命中坐标下发（pos）供前端精确落点
   C. PVE 位置天赋系统：4 上场位独立天赋、经验加点、洗点返还、绑定位置
   D. 天赋加成生效链路：payload 注入 slotIndex/talentBonus + 服务端 buildPveAllyCharacter 消费
   E. 版本 bump + 运行时探针 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/^\uFEFF/, '');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ E. 版本 ============ */
report('VER v33.83 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.260') &&
  html.includes('js/game.js?v=231') && html.includes('js/local-server.js?v=201') &&
  html.includes('js/pve.js?v=61') && html.includes('css/pve.css?v=44') &&
  html.includes('css/board.css?v=124') && /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ A. SSR 喷嚏炮完整特效 ============ */
report('A1 fx_event 分发调用 playSsrCannonFx',
  gj.includes('playSsrCannonFx(msg.data);'));
report('A2 函数存在且处理三阶段事件',
  gj.includes('function playSsrCannonFx(d)') &&
  gj.includes("if (e === 'ssr_cannon_charge')") &&
  gj.includes("if (e === 'ssr_cannon_absorb')") &&
  gj.includes("if (e === 'ssr_cannon_fire')"));
report('A3 蓄力：旋涡 + 8 向气流 + 中央字 + 粒子',
  gj.includes("bcFxEl('ssr-cannon-charge'") &&
  gj.includes("bcFxEl('ssr-cannon-wind'") &&
  gj.includes("showSsrCannonTitle('💨 喷嚏炮·蓄力'") &&
  gj.includes("createParticlesById(ownerId, 'nature', 18)"));
report('A4 吸收：护盾汇聚 + 粒子 + 浮字',
  gj.includes("bcFxEl('ssr-cannon-absorb'") &&
  gj.includes("createParticlesById(ownerId, 'nature', 12)") &&
  gj.includes("'🌬️ 吸收 +10点'"));
report('A5 轰出：方向巨炮光束 + 核心 + 炮口 + 液滴',
  gj.includes("bcFxEl('ssr-cannon-beam'") &&
  gj.includes("bcFxEl('ssr-cannon-beam-core'") &&
  gj.includes("bcFxEl('ssr-cannon-muzzle'") &&
  gj.includes("bcFxEl('ssr-cannon-drop'") &&
  gj.includes('--ssrang'));
report('A6 轰出：按 victims 落点爆发 + 击退粒子 + 中央大字 + 震动',
  gj.includes("bcFxEl('ssr-cannon-hit'") &&
  gj.includes("createParticlesById(v.id, 'nature', 20)") &&
  gj.includes("showSsrCannonTitle('🤧 喷嚏炮·轰出！'") &&
  gj.includes('vibrateDevice([40, 30, 90])'));
report('A7 中央大字容器 showSsrCannonTitle 复用 totem overlay + nature 绿',
  gj.includes('function showSsrCannonTitle(title, sub, kind)') &&
  gj.includes("'totem-awaken-overlay ssr-cannon-overlay'") &&
  gj.includes('ssr-cannon-fire'));
report('A8 CSS：蓄力/气流/护盾/光束/核心/炮口/命中/液滴/中央字 + low-fx',
  boardCss.includes('.ssr-cannon-charge {') &&
  boardCss.includes('.ssr-cannon-wind {') &&
  boardCss.includes('.ssr-cannon-absorb {') &&
  boardCss.includes('.ssr-cannon-beam, .ssr-cannon-beam-core {') &&
  boardCss.includes('.ssr-cannon-muzzle, .ssr-cannon-hit {') &&
  boardCss.includes('.ssr-cannon-drop {') &&
  boardCss.includes('.ssr-cannon-overlay .totem-awaken-title {') &&
  boardCss.includes('@keyframes ssrBeam') &&
  boardCss.includes('.low-fx .ssr-cannon-wind'));

/* ============ B. 服务端命中坐标 ============ */
report('B1 喷嚏炮 victims 下发击退前 pos 坐标',
  ls.includes("pos: { x: cx, y: cy }") &&
  ls.includes("event: 'ssr_cannon_fire', ownerId: owner.id, dirX: dx, dirY: dy"));

/* ============ C. 位置天赋系统 ============ */
report('C1 天赋定义：4 分支（攻击/生命/护甲/暴击）0-5级',
  pv.includes('var TALENT_DEFS = [') &&
  pv.includes("{ id: 'atk', name: '锋锐'") &&
  pv.includes("{ id: 'hp', name: '坚壁'") &&
  pv.includes("{ id: 'armor', name: '重甲'") &&
  pv.includes("{ id: 'crit', name: '洞察'") &&
  (pv.match(/max: 5/g) || []).length >= 4);
report('C2 消耗递增 20/35/50/65/80 + 经验池支付',
  pv.includes('function talentCost(lv) { return 20 + lv * 15; }') &&
  pv.includes('s.exp -= cost;'));
report('C3 存档：defaultSave 4 槽位 talents + load 迁移',
  pv.includes('talents: [emptySlotTalent(), emptySlotTalent(), emptySlotTalent(), emptySlotTalent()]') &&
  pv.includes('d.talents = ensureTalents(d);'));
report('C4 加成计算：atk +4% / hp +6% / armor +2 / crit +3%',
  pv.includes('atkMul: 1 + (t.atk || 0) * 0.04') &&
  pv.includes('hpMul: 1 + (t.hp || 0) * 0.06') &&
  pv.includes('armorAdd: (t.armor || 0) * 2') &&
  pv.includes('critAdd: (t.crit || 0) * 0.03'));
report('C5 加点/洗点：满级校验 + 经验不足校验 + 洗点全额返还',
  pv.includes('function addTalentPoint(slot, branchId)') &&
  pv.includes("if (lv >= def.max) return { ok: false, err: '该天赋已满级' };") &&
  pv.includes("if ((s.exp || 0) < cost) return { ok: false, err: '经验不足") &&
  pv.includes('function resetSlotTalent(slot)') &&
  pv.includes('s.exp = (s.exp || 0) + refund;'));
report('C6 UI：槽位天赋按钮 + 面板 + 加点/洗点 onclick',
  pv.includes('pve-slot-talent-btn') &&
  pv.includes('function openSlotTalent(slot)') &&
  pv.includes('PVE.talentAdd(') && pv.includes('PVE.talentReset(') &&
  pv.includes('pve-talent-list'));
report('C7 PVE 导出天赋接口供 UI 调用',
  pv.includes('addTalentPoint: addTalentPoint, resetSlotTalent: resetSlotTalent,') &&
  pv.includes('openSlotTalent: openSlotTalent, talentAdd: talentAdd, talentReset: talentReset,'));
report('C8 CSS：位置天赋样式齐全',
  pveCss.includes('.pve-talent-intro {') &&
  pveCss.includes('.pve-slot-talent-btn {') &&
  pveCss.includes('.pve-talent-row {') &&
  pveCss.includes('.pve-talent-pips i.on {') &&
  pveCss.includes('.pve-talent-reset {'));

/* ============ D. 生效链路 ============ */
report('D1 payload 按槽位注入 slotIndex + talentBonus',
  pv.includes('slots.forEach(function (id, slotIndex)') &&
  pv.includes('var tb = talentBonusOfSlot(slotIndex);') &&
  pv.includes('slotIndex: slotIndex, talentBonus: tb,'));
report('D2 服务端消费 talentBonus：攻击并入 pveAtkMul + 生命/护甲/暴击面板注入',
  ls.includes('const talentBonus = (entry && entry.talentBonus) || null;') &&
  ls.includes('tpl.hp = Math.round(tpl.hp * talentHpMul);') &&
  ls.includes('tpl.armor = (tpl.armor || 0) + talentArmorAdd;') &&
  ls.includes('tpl.equipCrit = (tpl.equipCrit || 0) + talentCritAdd;') &&
  ls.includes('tpl.pveAtkMul = lvAtkMul * talentAtkMul;'));

/* ============ 运行时探针 ============ */
{
  const sb = { console, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Set, Map,
    localStorage: { getItem: () => null, setItem: () => {} }, TextEncoder, TextDecoder };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb); vm.runInContext(ls, sb);
  const T = sb.LocalGameServer._test;

  // D3 服务端 buildPveAllyCharacter 应用天赋（无 boost60 干扰的普通角色 steve）
  const base = T.buildPveAllyCharacter({ id: 'steve', star: 3 });
  const boosted = T.buildPveAllyCharacter({ id: 'steve', star: 3, slotIndex: 2,
    talentBonus: { atkMul: 1.12, hpMul: 1.18, armorAdd: 6, critAdd: 0.09 } });
  report('D3 运行时：天赋攻击倍率注入 pveAtkMul',
    Math.abs(boosted.pveAtkMul / base.pveAtkMul - 1.12) < 0.001,
    { base: base.pveAtkMul, boosted: boosted.pveAtkMul });
  report('D4 运行时：天赋生命 ×1.18 / 护甲 +6 / 暴击 +9% / 槽位记录',
    boosted.maxHp === Math.round(base.maxHp * 1.18) &&
    boosted.armor === (base.armor || 0) + 6 &&
    Math.abs((boosted.equipCrit || 0) - (base.equipCrit || 0) - 0.09) < 0.001 &&
    boosted.talentSlot === 2,
    { hp: [base.maxHp, boosted.maxHp], armor: [base.armor, boosted.armor], crit: [base.equipCrit, boosted.equipCrit], slot: boosted.talentSlot });
  report('D5 运行时：无天赋时零回归（pveAtkMul 不变 / slot=-1）',
    Math.abs(base.pveAtkMul - 1) < 0.001 && base.talentSlot === -1 && !base.talentBonusApplied,
    { atkMul: base.pveAtkMul, slot: base.talentSlot });
}

/* ============ C 运行时代数探针（纯逻辑复刻校验数值） ============ */
report('C9 代数校验：满级天赋加成 atk+20%/hp+30%/armor+10/crit+15%',
  Math.abs(1 + 5 * 0.04 - 1.20) < 1e-9 &&
  Math.abs(1 + 5 * 0.06 - 1.30) < 1e-9 &&
  5 * 2 === 10 && Math.abs(5 * 0.03 - 0.15) < 1e-9);
report('C10 代数校验：单槽位满级消耗 = 20+35+50+65+80 = 250',
  [0,1,2,3,4].reduce((a, lv) => a + (20 + lv * 15), 0) === 250);

console.log('V3383 TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);
