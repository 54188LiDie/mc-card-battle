/* v33.80 生成器：把 pve.js 的全部武器/护甲定义展开为无极限乱斗商店条目。
   仅在开发时执行，产出 /tmp 片段供 bump/Edit 使用；不参与游戏运行时。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let s = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/pve.js'), 'utf8');
const sb = { console, Math, JSON, Date, setTimeout, localStorage: { getItem: () => null, setItem: () => {} } };
sb.window = sb; sb.globalThis = sb; vm.createContext(sb); vm.runInContext(s, sb);
const P = sb.PVE;
const COST = { 3: 2, 4: 4, 5: 6, 6: 8 };
// 原有 12 件保留原样（含 slot/star/cost/stats），避免破坏历史断言
const existing = {
  w3_iron: 1, w6_universe: 1, g_iron: 1, g_nether: 1, g_diamond: 1, g_ancient_armor: 1,
  g_wrist_guard: 1, g_zhaoyang: 1, g_swift_boots: 1, g_aurora: 1, g_sea_god: 1, g_beast_guard: 1
};
const gearSlots = ['helmet', 'armor', 'bracer', 'boots', 'charm'];
const slotFuse = { helmet: 'g_nether', armor: 'g_ancient_armor', bracer: 'g_zhaoyang', boots: 'g_aurora', charm: 'g_beast_guard' };
function statParts(def, isWpn) {
  const st = def.stats || {}, p = [];
  const atk = st.atk != null ? st.atk : (isWpn ? (def.atk || 0) : 0);
  if (atk) p.push({ k: 'atk', v: atk });
  const armor = st.armor != null ? st.armor : (!isWpn ? (def.armor || 0) : 0);
  if (armor) p.push({ k: 'armor', v: armor });
  const hp = st.hp != null ? st.hp : (def.hp || 0);
  if (hp) p.push({ k: 'hp', v: hp });
  if (st.crit) p.push({ k: 'crit', v: st.crit });
  if (st.move) p.push({ k: 'move', v: st.move });
  return p;
}
function descOf(def, isWpn) {
  const st = def.stats || {}, p = [];
  const atk = st.atk != null ? st.atk : (isWpn ? (def.atk || 0) : 0);
  if (atk) p.push('攻击+' + atk);
  const armor = st.armor != null ? st.armor : (!isWpn ? (def.armor || 0) : 0);
  if (armor) p.push('护甲+' + armor);
  const hp = st.hp != null ? st.hp : (def.hp || 0);
  if (hp) p.push('生命+' + hp);
  if (st.crit) p.push('暴击+' + Math.round(st.crit * 100) + '%');
  if (st.move) p.push('移动+' + st.move);
  let d = p.join('、');
  if (def.passive && def.passive.name) d += '；词条·' + def.passive.name;
  return d;
}
function makeEntry(id, def, isWpn, slot) {
  const star = def.star || 3;
  const e = { id, name: def.name, icon: def.icon, slot, star, cost: COST[star] || 2 };
  statParts(def, isWpn).forEach(x => { e[x.k] = x.v; });
  e.desc = descOf(def, isWpn);
  if (def.passive) e.passive = def.passive.id;
  if (star < 6) e.fuseTo = isWpn ? 'w6_universe' : slotFuse[slot];
  return e;
}
const all = [];
// v33.80 要求“所有 PVE 武器装备”：以 WEAPON_DEFS 全量为准，而非投放池 WEAPON_POOL
Object.keys(P.WEAPON_DEFS).forEach(id => {
  if (!existing[id]) all.push(makeEntry(id, P.WEAPON_DEFS[id], true, 'weapon'));
});
let gi = 0;
Object.keys(P.GEAR_POOL).forEach(st => P.GEAR_POOL[st].forEach(id => {
  if (!existing[id]) {
    const slot = id === 'g_moth_guard' ? 'charm' : gearSlots[gi++ % gearSlots.length];
    all.push(makeEntry(id, P.GEAR_DEFS[id], false, slot));
  }
}));

function fmt(e, indent) {
  const order = ['name', 'icon', 'slot', 'star', 'cost', 'atk', 'armor', 'hp', 'crit', 'move', 'passive', 'desc', 'fuseTo'];
  const parts = [];
  order.forEach(k => {
    if (e[k] == null) return;
    if (typeof e[k] === 'number') parts.push(k + ': ' + e[k]);
    else parts.push(k + ": '" + String(e[k]).replace(/'/g, "\\'") + "'");
  });
  return indent + e.id + ': { ' + parts.join(', ') + ' }';
}
const serverLines = all.map(e => fmt(e, '  ')).join(',\n');
const clientLines = all.map(e => {
  const order = ['icon', 'name', 'slot', 'star', 'cost', 'desc', 'fuseTo'];
  const parts = [];
  order.forEach(k => {
    if (e[k] == null) return;
    if (typeof e[k] === 'number') parts.push(k + ': ' + e[k]);
    else parts.push(k + ": '" + String(e[k]).replace(/'/g, "\\'") + "'");
  });
  return "    { id: '" + e.id + "', " + parts.join(', ') + " }";
}).join(',\n');
fs.writeFileSync(path.join(ROOT, '_brawl_server_extra.txt'), serverLines);
fs.writeFileSync(path.join(ROOT, '_brawl_client_extra.txt'), clientLines);
console.log('generated entries:', all.length);
console.log('ids:', all.map(e => e.id).join(','));
