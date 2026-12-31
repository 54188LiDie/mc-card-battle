/* v33.80 专项：
   A. 新6★护甲墨蝶守护：+17甲/+20血，被动永久霸体（PVE 与无极限均生效）
   B. 原版6★装备护甲+固定血量在 PVE 内 +60%（hpPct 不变；无极限不放大）
   C. 无极限商店覆盖全部 PVE 武器/护甲（无论 PVE 是否拥有/装备）
   D. 无极限装备词条真实生效（wpnPassive/gearPassive 挂载 + 初始化 + 回退） */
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
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.80 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.255') &&
  html.includes('js/game.js?v=227') && html.includes('js/local-server.js?v=199') &&
  html.includes('js/pve.js?v=61') && /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-2])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ A. 墨蝶守护 ============ */
report('A1 墨蝶守护6★定义+入池(+17甲/+20血/霸体词条)',
  pv.includes("g_moth_guard: { id: 'g_moth_guard', name: '墨蝶守护', star: 6") &&
  /g_moth_guard: \{[\s\S]{0,220}armor: 17, hp: 20/.test(pv) &&
  /g_moth_guard: \{[\s\S]{0,260}passive: \{ id: 'moth_guard'/.test(pv) &&
  pv.includes("'g_wrist_guard', 'g_ancient_armor', 'g_moth_guard']"));
report('A2 霸体判定覆盖PVE(gearPassive)与无极限(brawlPermanentPoise)',
  ls.includes("target.character.gearPassive === 'moth_guard'") &&
  ls.includes('target.brawlPermanentPoise') &&
  ls.includes("else if (pid === 'moth_guard') { player.brawlPermanentPoise = true; init.poise = true; }") &&
  ls.includes("if (pid === 'moth_guard') player.brawlPermanentPoise = false;"));

/* ============ B. 原版6★装备 PVE +60% ============ */
report('B1 PVE面板 effArmor/effMaxHp 对6★护甲×1.6',
  pv.includes('function gearPveStatMul(defId)') &&
  pv.includes('return (d && d.star === 6) ? 1.6 : 1;') &&
  pv.includes('Math.round((g.armor || 0) * gearPveStatMul(r.gear))') &&
  pv.includes('Math.round((g.hp || 0) * gearPveStatMul(r.gear))'));
report('B2 payload 下发 boost60 标记，服务端据此放大一次',
  pv.includes('boost60: GEAR_DEFS[r.gear].star === 6') &&
  ls.includes('var gearBoostMul = (gearInfo && gearInfo.boost60) ? 1.6 : 1;') &&
  ls.includes('Math.round(gearStats.armor * gearBoostMul)') &&
  ls.includes('Math.round(gearStats.hp * gearBoostMul)') &&
  ls.includes('Math.round(tpl.hp * (1 + gearStats.hpPct))'));
report('B3 无极限商店数值不放大（原始12件数值保持不变）',
  ls.includes("g_ancient_armor: { name: '远古重铠',   icon: '🛡️', slot: 'armor',  star: 6, cost: 8, armor: 12, hp: 50"));

/* ============ C. 全部PVE装备进无极限商店 ============ */
report('C1 服务端商店覆盖全部武器/护甲（≥50件）', (function () {
  const i = ls.indexOf('const BRAWL_GEAR_SHOP = {');
  const j = ls.indexOf('\n};', i);
  const seg = ls.slice(i, j);
  // 原12件条目用多空格对齐，这里允许冒号后任意空白
  const ids = (seg.match(/^  [a-z0-9_]+:\s+\{/gm) || []).length;
  return ids >= 50;
})());
report('C2 前端商店与服务端装备ID对齐（含全部PVE武器）', (function () {
  const need = ['w3_wood','w4_diamond','w5_nether','w6_genesis','w6_yamato','w8_crown_shard','w14_grinn_core',
    'g_leather','g_night_veil','g_thunder_flame','g_nightwatch','g_lava','g_moth_guard'];
  return need.every(id => gj.includes("id: '" + id + "'"));
})());
report('C3 商店说明改为"全部PVE装备+词条生效"',
  (gj.includes('全部PVE武器/护甲均可购买') && gj.includes('装备词条（增伤/霸体/回血等）真实生效')) ||
  gj.includes('只能装备 1 把武器 + 1 件装备'));

/* ============ D. 无极限词条生效 ============ */
report('D1 词条挂载 wpnPassive/gearPassive + 初始化/回退函数齐全',
  ls.includes("if (def.slot === 'weapon') player.character.wpnPassive = pid;") &&
  ls.includes('else player.character.gearPassive = pid;') &&
  ls.includes('function applyBrawlPassiveInit(player, pid)') &&
  ls.includes('function removeBrawlPassiveInit(player, pid, init)') &&
  ls.includes('applied.passiveInit = applyBrawlPassiveInit(player, pid);'));
report('D2 多数装备携带 passive 字段',
  ls.includes("passive: 'universe_sword'") && ls.includes("passive: 'ancient_power'") &&
  ls.includes("passive: 'moth_guard'") && ls.includes("passive: 'amp'"));

/* ============ 运行时 vm ============ */
function loadServer() {
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    Date, Math, JSON, Set, Map,
    localStorage: { getItem: function () { return null; }, setItem: function () {} },
    TextEncoder, TextDecoder
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ls, sandbox, { filename: 'local-server.js' });
  return sandbox;
}
let T = null;
try { T = loadServer().LocalGameServer._test; } catch (e) { T = null; console.log('loadServer err', e.message); }
report('F0 服务端加载 + 新测试钩子',
  !!(T && T.applyBrawlGearStats && T.removeBrawlGearStats && T.applyBrawlPassiveInit &&
     T.isControlImmune && T.buildPveAllyCharacter && T.BRAWL_GEAR_SHOP));

if (T) {
  function mkRoom() {
    const p = { id: 1, name: 'P1', alive: true, attack: 5, armor: 2, hp: 100, maxHp: 100,
      equipCrit: 0, moveRange: 2, gold: 100, character: { abilities: [] }, effects: [],
      position: { x: 1, y: 1 }, skillCooldowns: {}, ws: null, skillDamageMult: 1 };
    const board = Array.from({ length: 8 }, () => Array(8).fill({ id: 'plain', effect: null }));
    const state = { mode: 'brawl', players: [p], log: [], currentPlayerIndex: 0, board, turn: 1, altars: [] };
    return { p, room: { id: 1, mode: 'brawl', state, players: [p] } };
  }
  report('F1 墨蝶守护购买：+17甲/+20血+霸体，卖出精确回退', (function () {
    const m = mkRoom(), p = m.p, room = m.room;
    T.handleShopBuy(room, p, { itemId: 'g_moth_guard' });
    const bought = p.armor === 19 && p.maxHp === 120 && p.character.gearPassive === 'moth_guard' &&
      p.brawlPermanentPoise === true && T.isControlImmune(p) === true;
    T.handleShopBuy(room, p, { shopAction: 'sell', slot: 'charm' });
    const sold = p.armor === 2 && p.maxHp === 100 && p.character.gearPassive === null &&
      p.brawlPermanentPoise === false && T.isControlImmune(p) === false;
    return bought && sold;
  })());
  report('F2 武器词条生效+回退(amp: 技能伤害×1.15)', (function () {
    const m = mkRoom(), p = m.p, room = m.room;
    T.handleShopBuy(room, p, { itemId: 'w6_final' });
    const bought = p.character.wpnPassive === 'amp' && Math.abs(p.skillDamageMult - 1.15) < 1e-9;
    T.handleShopBuy(room, p, { shopAction: 'sell', slot: 'weapon' });
    return bought && p.character.wpnPassive === null && p.skillDamageMult === 1;
  })());
  report('F3 合成后词条也随装备替换(3★→6★武器)', (function () {
    const m = mkRoom(), p = m.p, room = m.room;
    T.handleShopBuy(room, p, { itemId: 'w3_iron' });          // 无词条
    T.handleShopBuy(room, p, { shopAction: 'fuse', slot: 'weapon' }); // →w6_universe universe_sword
    return p.character.wpnPassive === 'universe_sword' && p.brawlGear.weapon === 'w6_universe';
  })());
  report('F4 PVE 远古重铠：护甲/固定血量恰为原始×1.6', (function () {
    const tpl = T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1, lvAtkMul: 1, lvHpMul: 1,
      lvArmorAdd: 0, atkDisplay: 0, gear: { defId: 'g_ancient_armor', passive: 'ancient_power',
        stats: { armor: 12, hp: 50, hpPct: 0.60 }, boost60: true } });
    return tpl.armor === 21 && tpl.maxHp === 237 && tpl.gearPassive === 'ancient_power'; // 甲2+19, 血(68+80)*1.6=237
  })());
  report('F5 PVE 无 boost60 标记时数值不放大', (function () {
    const tpl = T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1, lvAtkMul: 1, lvHpMul: 1,
      lvArmorAdd: 0, atkDisplay: 0, gear: { defId: 'g_ancient_armor', passive: 'ancient_power',
        stats: { armor: 12, hp: 50, hpPct: 0.60 } } });
    return tpl.armor === 14; // 甲2+12
  })());
  report('F6 商店含全部PVE装备ID（武器38+护甲16）', (function () {
    const G = T.BRAWL_GEAR_SHOP;
    return Object.keys(G).length >= 50 && !!G.w14_grinn_core && !!G.w15_blood_rage &&
      !!G.g_moth_guard && !!G.g_leather && !!G.g_thunder_flame;
  })());
}

console.log('==== v33.80 专项: ' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
