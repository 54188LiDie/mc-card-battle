/* v33.81 专项：
   A. 霸体明确免疫眩晕(stun)与冰冻(frozen)：免控纯判定 + 移动/回合/AI/施加端全链路
   B. PVE BOSS 抗连晕：同一目标被眩晕后短回合内不再被 BOSS 眩晕（双相神官不再每回合晕玩家）
   C. 无极限武器购买/合成显示修复：前端 owned 用精确装备ID，合成=消耗低级+少量金锭买高级
   D. 商店卡片紧凑：4 列网格，一屏放得下 8 件
   E. 河豚乔基础血量 40→65（PVP/PVE 共用定义）
   F. 版本 bump 与运行时探针 */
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
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.81 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.252') &&
  html.includes('js/game.js?v=225') && html.includes('js/local-server.js?v=196') &&
  html.includes('js/pve.js?v=60') && /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (100|101)/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ A. 霸体免疫眩晕/冰冻 ============ */
report('A1 hasPoise 纯判定覆盖各类霸体来源',
  ls.includes('function hasPoise(target)') &&
  ls.includes("target.character.gearPassive === 'moth_guard'") &&
  ls.includes('target.brawlPermanentPoise') &&
  ls.includes("e.type === 'control_immune' || e.type === 'nether_star' || e.type === 'tvPoise'"));
report('A2 移动拦截给霸体豁免 stun/frozen',
  /var _poise = hasPoise\(player\);[\s\S]{0,200}!_poise && player\.effects[\s\S]{0,200}!_poise && player\.effects/.test(ls));
report('A3 回合开始霸体清除 stun/frozen 不跳过行动',
  /if \(hasPoise\(nextPlayer\)\) \{[\s\S]{0,220}\(e\.type === 'stun' \|\| e\.type === 'frozen'\)/.test(ls));
report('A4 BOSS 眩晕施加端 + 寒侵冰冻施加端霸体免疫',
  ls.includes("if (hasPoise(target)) {\n      addLog(state, `🛡️ ${target.name} 霸体护身，免疫了【${sk.name}】的眩晕`)") &&
  ls.includes("if (hasPoise(target)) {\n              addLog(state, `🛡️ ${target.name} 霸体护身，免疫了【寒侵】冰冻`)"));
report('A5 AI 移动锁与幻术师自动行动霸体豁免',
  /!hasPoise\(aiPlayer\) && eff\.some\(e => e\.type === 'stun' \|\| e\.type === 'frozen'\)/.test(ls) &&
  ls.includes("!hasPoise(mp) && mp.effects && mp.effects.some(e => e.type === 'stun')"));
report('A6 测试钩子 hasPoise / pveBossMechanic 暴露',
  ls.includes('hasPoise: hasPoise,') && ls.includes('pveBossMechanic: pveBossMechanic,'));

/* ============ B. BOSS 抗连晕 ============ */
report('B1 BOSS 眩晕施加端含抗连控（stunGap 默认2回合）',
  ls.includes('var stunGap = (cfg.stunGap != null ? cfg.stunGap : 2);') &&
  ls.includes('target._pveLastBossStunTurn') &&
  ls.includes('(stunTurn - lastStun) < stunGap'));
report('B2 双相神官 phase_flip 仍为 stun 机制（抗连控在函数层统一生效）',
  /boss_dual_priest[\s\S]{0,600}phase_flip[\s\S]{0,200}mechanic: \{ type: 'stun'/.test(ls));

/* ============ C. 无极限购买/合成显示修复 ============ */
report('C1 前端 owned 用精确装备ID（不再用槽位占用误判）',
  ls.length > 0 &&
  /const equippedId = isBrawl \? gearOwned\[item\.slot\] : null;/.test(gj) &&
  /const owned = isBrawl \? \(equippedId === item\.id\)/.test(gj) &&
  (/const slotBusy = isBrawl && !!equippedId && equippedId !== item\.id/.test(gj) ||
    /const slotBusy = isBrawl && !owned && \(item\.slot === 'weapon'/.test(gj)) &&
  !/const owned = isBrawl \? !!gearOwned\[item\.slot\]/.test(gj));
report('C2 合成规则：消耗清除低级 + 少量金锭购买高级',
  ls.includes('v33.81 无极限乱斗：合成高级武器＝消耗清除背包内该件低级武器') &&
  ls.includes('消耗低级【${cur.name}】并花费${cost}金锭') &&
  ls.includes('player.evolutionBought = (player.evolutionBought || []).filter(function (id) { return id !== itemId; });\n    player.evolutionBought.push(cur.fuseTo);'));
report('C3 低星装备合成链路完整（18件低星均有 fuseTo）', (function () {
  const sb = { console, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Set, Map,
    localStorage: { getItem: () => null, setItem: () => {} }, TextEncoder, TextDecoder };
  sb.window = sb; sb.globalThis = sb; vm.createContext(sb); vm.runInContext(ls, sb);
  const G = sb.LocalGameServer._test.BRAWL_GEAR_SHOP;
  const low = Object.keys(G).filter(k => G[k].star < 6);
  return low.length >= 10 && low.every(k => G[k].fuseTo && G[G[k].fuseTo]);
})());

/* ============ D. 商店卡片紧凑 ============ */
report('D1 装备区 4 列紧凑网格 + 卡片字号缩小',
  /grid-template-columns:repeat\(4,1fr\);gap:6px/.test(gj) &&
  /font-size:12px;font-weight:bold;white-space:nowrap/.test(gj) &&
  /height:26px;overflow:hidden/.test(gj) &&
  gj.includes('max-width:560px'));

/* ============ E. 河豚血量 ============ */
report('E1 河豚乔定义血量 65（PVP/PVE 共用）',
  /'puffer_joe': \{[\s\S]{0,220}hp: 65, maxHp: 65/.test(ls) &&
  ls.includes('攻2甲5血65距1'));

/* ============ F. 运行时探针 ============ */
const sb = { console, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Set, Map,
  localStorage: { getItem: () => null, setItem: () => {} }, TextEncoder, TextDecoder };
sb.window = sb; sb.globalThis = sb; vm.createContext(sb); vm.runInContext(ls, sb);
const T = sb.LocalGameServer._test;
report('F0 服务端加载 + 新测试钩子可用',
  typeof T.hasPoise === 'function' && typeof T.pveBossMechanic === 'function');
report('F1 霸体判定：墨蝶/无极限霸体/TV抱摔 true，普通 false',
  T.hasPoise({ character: { gearPassive: 'moth_guard' } }) === true &&
  T.hasPoise({ brawlPermanentPoise: true }) === true &&
  T.hasPoise({ effects: [{ type: 'tvPoise' }] }) === true &&
  T.hasPoise({ effects: [] }) === false);

(function () {
  const caster = { id: 'boss', name: '双相神官', position: { x: 0, y: 0 } };
  const sk = { id: 'phase_flip', name: '明暗转换', mechanic: { type: 'stun', turns: 1 }, vfx: 'sonic' };
  const target = { id: 'p', name: '玩家', position: { x: 0, y: 0 }, effects: [], alive: true };
  const room = { pve: { mobScale: { skillMul: 1 } }, state: { turn: 1, board: [], log: [] } };
  const stuns = () => target.effects.filter(e => e.type === 'stun').length;
  try {
    T.pveBossMechanic(room, room.state, caster, target, sk, 0);
    var first = stuns() === 1;
    T.pveBossMechanic(room, room.state, caster, target, sk, 0);
    var blocked = stuns() === 1;
    room.state.turn = 4;
    T.pveBossMechanic(room, room.state, caster, target, sk, 0);
    var gapOk = stuns() === 2;
    report('F2 BOSS 抗连晕：首晕生效→同回合挡下→间隔≥2再晕', first && blocked && gapOk,
      { first, blocked, gapOk, count: stuns() });
  } catch (e) { report('F2 BOSS 抗连晕探针', false, e.message); }

  try {
    const poise = { id: 'q', name: '霸体', position: { x: 0, y: 0 }, effects: [], alive: true, character: { gearPassive: 'moth_guard' } };
    room.state.turn = 10;
    T.pveBossMechanic(room, room.state, caster, poise, sk, 0);
    report('F3 霸体目标免疫 BOSS 眩晕', !poise.effects.some(e => e.type === 'stun'));
  } catch (e) { report('F3 霸体免疫探针', false, e.message); }
})();

console.log('==== v33.81 专项: ' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
