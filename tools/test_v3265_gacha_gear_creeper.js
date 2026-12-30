// v32.65 专项测试：抽卡掉护甲 + 一键出售 + 角色界面贴图 + 吞噬 UX 收尾 + 右键卡牌详情浮动 + 苦力怕复制体独立分身
// 用法: node tools/test_v3265_gacha_gear_creeper.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail || null)); }
}

const indexHtml = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const bv3Css = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');

// ---------- 静态 ----------
report('S1 版本（local-server?v=73 / game?v=84 / pve.js?v=10 / pve.css?v=10 / sw 1.3.251）',
  indexHtml.includes('js/local-server.js?v=196') && indexHtml.includes('js/game.js?v=225') &&
  indexHtml.includes('js/pve.js?v=60') && indexHtml.includes('css/pve.css?v=44') &&
  swJs.includes("CACHE_NAME = 'mc-card-battle-v1.3.251'"),
  {});

report('S2 抽卡出护甲：GEAR_POOL 星级池 + grantGear 入 gearBag + rollNormal 武器位 25% 变体',
  pveSrc.includes('var GEAR_POOL = {') &&
  pveSrc.includes("3: ['g_leather', 'g_iron'],") &&
  pveSrc.includes("4: ['g_diamond'],") &&
  pveSrc.includes("5: ['g_nether']") &&
  pveSrc.includes('function grantGear(star) {') &&
  (pveSrc.includes('state().gearBag.push(defId);') || pveSrc.includes('s.gearBag.push(defId);')) &&
  /return \{ kind: 'gear', defId: defId, star: gd\.star, name: gd\.name, icon: gd\.icon,[\s\S]{0,120}dup: (?:had|false) \}/.test(pveSrc) &&
  pveSrc.includes('if (Math.random() < 0.25) res = grantGear(star);'), // v32.93：6★护甲也可掉落；v33.52 重复护甲觉醒潜能
  {});

report('S3 抽卡文案：出货标注护甲 / renderGacha 副标题与概率说明',
  pveSrc.includes("x.kind === 'weapon' ? ' 武器' : x.kind === 'gear' ? ' 护甲' : ' 角色'") &&
  pveSrc.includes("hero.kind === 'gear' ? '新护甲 · ' + qualityName") &&
  pveSrc.includes('角色 · 武器 · 护甲') &&
  (pveSrc.includes('武器位有 25% 概率改掉同星级护甲') || pveSrc.includes('独立护甲池')),
  {});

report('S4 一键出售：SELL_PRICE / sellPreview 跳过已装备 / 确认弹窗 / doSellWeapons 折算入账',
  pveSrc.includes('var SELL_PRICE = { 3: 2, 4: 5, 5: 10, 6: 20 };') &&
  pveSrc.includes('function sellPreview(maxStar) {') &&
  pveSrc.includes('refund += weaponSellValue(instId);') &&
  pveSrc.includes('function sellWeaponsModal() {') &&
  pveSrc.includes('PVE.doSellWeapons()') &&
  pveSrc.includes('s.emeralds += pv.total;') &&
  pveSrc.includes('pve-btn-danger'),
  {});

report('S5 出售入口：角色 tab 仓库行 + 按钮 + pve.css 样式段',
  pveSrc.includes('pve-warehouse-row') &&
  pveSrc.includes('PVE.sellWeaponsModal()') &&
  pveSrc.includes('💰 一键出售 3/4★ 武器护甲') &&
  pveCss.includes('.pve-warehouse-row') && pveCss.includes('.pve-sell-btn') && pveCss.includes('.pve-btn-danger'),
  {});

report('S6 角色界面贴图：renderChars 卡片 / renderTeam 头像 / 选人卡 / 详情横幅 + pve.css',
  pveSrc.includes('function charImgOf(defId) {') &&
  pveSrc.includes("'<img class=\"pve-char-img\" src=\"' + timg + '\" alt=\"\">'") &&
  pveSrc.includes("'<img class=\"pve-char-img\" src=\"' + pimg + '\" alt=\"\">'") &&
  pveSrc.includes("cimg ? '<img class=\"pve-char-img\" src=\"' + cimg + '\" alt=\"\">'") &&
  pveSrc.includes("'<div class=\"pve-char-hero\"><img class=\"pve-char-heroimg\" src=\"' + heroImg + '\" alt=\"\"></div>'") &&
  pveCss.includes('.pve-char-img') && pveCss.includes('.pve-char-heroimg') &&
  pveCss.includes('.pve-team-avatar') && pveCss.includes('.pve-pick-icon'),
  {});

report('S7 吞噬收尾：无目标不进选目标态 + 召唤物 3 格射程校验',
  gjSrc.includes("'alloy_dagger', 'devour', 'fine_snow', 'ash_burn', 'royal_scepter', 'heritage'") &&
  gjSrc.includes("State.skillTargetId === 'devour'") &&
  gjSrc.includes('3格内没有可吞噬的目标') &&
  gjSrc.includes('吞噬范围为 3 格内——先移动靠近') &&
  gjSrc.includes('吞噬：召唤物目标同样要过 3 格射程校验'),
  {});

report('S8 右键卡牌详情：v32.68 改道右侧「卡牌信息」面板（showCardInfoDock）+ battle-v3.css 面板样式',
  gjSrc.includes('function showCardDetail(card, anchorEl) {') &&
  gjSrc.includes('showCardDetail(card, cardEl)') &&
  gjSrc.includes('function showCardInfoDock(html, autoHideMs)') &&
  gjSrc.includes('window.hideCardInfoDock') &&
  bv3Css.includes('#game-screen .card-info-body') &&
  bv3Css.includes('.card-info-close'),
  {});

report('S9 苦力怕复制体：渲染分支 creeper-clone-unit + 三处目标白名单 + 点击说明',
  gjSrc.includes("s.type === 'creeper_clone'") &&
  gjSrc.includes("'piece summon creeper-clone-unit'") &&
  /\|\| summon\.type === 'creeper_clone'(\s*\|\|\s*summon\.type === 'mustard_puppet')?\)/.test(gjSrc) &&
  gjSrc.includes("s.type !== 'creeper_clone'") &&
  gjSrc.includes('的复制体：攻击'),
  {});

report('S10 复制体自主战斗：服务端小回合行动 + 包围/残血自爆 20 伤 + 追击逻辑',
  lsSrc.includes("summon.type === 'creeper_clone'") &&
  lsSrc.includes('manhattanDistance(summon.position, p.position) <= 2).length;') &&
  lsSrc.includes('surgeCount >= 2 || (surgeCount >= 1 && summon.hp <= summon.maxHp * 0.5)') &&
  lsSrc.includes('creeperExplode(room, state, sOwner, summon.position, { selfId: summon.id, damage: 20 });') &&
  lsSrc.includes('所有召唤物在每个小回合（每名玩家回合开始）都行动一次，不再仅限归属者回合'),
  {});

// ---------- 运行时：GOS 护甲 + 一键出售 ----------
// 固定种子 PRNG（套件铁律：运行时必须固定随机数）
(function () {
  let s = 20261102;
  Math.random = function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
})();

global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global;
global.document = {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {},
  body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};

// allCharDefs 依赖 window.CHARACTER_DEFINITIONS（game.js 提供），node 环境补最小桩（含 steve/alex 以便 defaultSave 绑定初始装备）
global.CHARACTER_DEFINITIONS = {
  steve: { name: '史蒂夫', icon: '🧑', rarity: 'rare' },
  alex: { name: '艾利克斯', icon: '🧑‍🦰', rarity: 'rare' },
  test_rare1: { name: '测试甲', icon: '🧪', rarity: 'rare' },
  test_rare2: { name: '测试乙', icon: '🧫', rarity: 'rare' },
  test_epic1: { name: '测试丙', icon: '🔬', rarity: 'epic' }
};

eval(pveSrc);
const P = window.PVE;

// U1 grantGear：3★/5★/6★ 护甲入库 gearBag（v32.93 起 6★ 夜铠/昭阳进入护甲池）
{
  P.resetSave();
  const s = P.state();
  const before = s.gearBag.length;
  const g3 = P.grantGear(3);
  const g5 = P.grantGear(5);
  const g6 = P.grantGear(6);
  report('U1 grantGear：3★入池 / 5★合金 / 6★夜铠或昭阳 / gearBag 增长',
    g3.kind === 'gear' && g3.star === 3 && ['g_leather', 'g_iron'].includes(g3.defId) &&
    g5.defId === 'g_nether' && g5.star === 5 &&
    g6.star === 6 && ['g_night_veil', 'g_zhaoyang', 'g_swift_boots', 'g_aurora', 'g_thunder_flame', 'g_nightwatch', 'g_lava', 'g_sea_god', 'g_beast_guard', 'g_wrist_guard', 'g_ancient_armor'].includes(g6.defId) &&
    s.gearBag.length === before + 3,
    { g3: [g3.defId, g3.star], g5: [g5.defId, g5.star], g6: [g6.defId, g6.star], bag: s.gearBag.length, before });
}
// U2 rollNormal：武器位 25% 出护甲（固定种子 300 连抽，必出护甲且星级 ≤6）
{
  P.resetSave();
  const s = P.state();
  let gearCnt = 0, weaponCnt = 0, charCnt = 0, badGearStar = 0;
  for (let i = 0; i < 300; i++) {
    const r = P.rollNormal();
    if (r.kind === 'gear') { gearCnt++; if (r.star > 6 || !['g_leather', 'g_iron', 'g_diamond', 'g_nether', 'g_night_veil', 'g_zhaoyang'].includes(r.defId)) badGearStar++; }
    else if (r.kind === 'weapon') weaponCnt++;
    else charCnt++;
  }
  report('U2 rollNormal 300 连抽：出护甲 ≥1 且无非法星级',
    gearCnt >= 1 && badGearStar === 0 && (gearCnt + weaponCnt + charCnt) === 300,
    { gearCnt, weaponCnt, charCnt, badGearStar });
}
// U3 一键出售：初始 w_1(3★,steve装备) + 新增 3★×2（其中一把锻造2级）+ 4★×1(alex装备) + 5★×1 → 只卖未装备的 3★×2
{
  P.resetSave();
  const s = P.state();
  s.weapons['w_a'] = { defId: 'w3_wood', forge: 0 };
  s.weapons['w_b'] = { defId: 'w3_iron', forge: 2 }; // 锻造2级 → 2+2=4💚
  s.weapons['w_eq'] = { defId: 'w4_diamond', forge: 0 };
  s.weapons['w_5'] = { defId: 'w5_nether', forge: 0 };
  s.roster['alex'].weapon = 'w_eq';
  const pv = P.sellPreview(4);
  const em0 = s.emeralds;
  let threw = false;
  try { P.doSellWeapons(); } catch (e) { threw = true; } // renderChars 在 node 环境无 DOM，允许抛出，状态以入库为准
  const kept = !!s.weapons['w_1'] && !!s.weapons['w_eq'] && !!s.weapons['w_5'] && !s.weapons['w_a'] && !s.weapons['w_b'];
  report('U3 一键出售：折算 2+4=6💚 / 已装备与5★保留 / 入账正确',
    pv.n3 === 2 && pv.n4 === 0 && pv.refund === 6 && pv.equipped === 2 &&
    kept && s.emeralds === em0 + 6,
    { pv, threw, kept, em0, em1: s.emeralds });
}
// U4 无可售武器：初始 w_1 已被 steve 装备 + 再给 alex 装备一把 → 全部已装备跳过
{
  P.resetSave();
  const s = P.state();
  s.weapons['w_eq'] = { defId: 'w3_wood', forge: 0 };
  s.roster['alex'].weapon = 'w_eq';
  const pv = P.sellPreview(4);
  report('U4 全部已装备：无可售（n3=0 refund=0 equipped=2）',
    pv.n3 === 0 && pv.n4 === 0 && pv.refund === 0 && pv.equipped === 2, pv);
}

console.log('\n========== v32.65 护甲/出售/贴图/吞噬/卡牌详情/复制体 专项: ' + pass + ' PASS / ' + fail + ' FAIL ==========');
process.exit(fail > 0 ? 1 : 0);
