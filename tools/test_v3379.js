/* v33.79 专项：
   A. PVE 每关任务说明（怎么赢/特殊机制/失败条件）+ 任务特殊地块保护 + 主城市巷要点半径占领
   B. PVP 无极限乱斗（古城九祭坛/6格PVE装备仅属性/血量×3/3条命/金锭经济/升级/AI/五种规模）
   C. 德鲁伊精灵射手3只且可被攻击
   D. 蝶三 PVE满潜核弹10燃烧5侵蚀 + 黑洞2回合爆炸
   E. 蝶二 强化普攻剑气受攻击力加成 + 释放当回合刷新CD */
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
const pcss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const scss = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.79 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.252') &&
  html.includes('js/game.js?v=225') && html.includes('js/local-server.js?v=196') &&
  html.includes('js/pve.js?v=60') && html.includes('css/board.css?v=118') &&
  html.includes('css/pve.css?v=44') && html.includes('css/style.css?v=27') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (100|101)/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ A. PVE 任务说明 ============ */
report('A1 每关任务说明生成器 + 三段落渲染',
  pv.includes('function buildStageTaskBrief(st)') &&
  pv.includes('function renderStageTaskBrief(st)') &&
  pv.includes('✅ 怎么赢') && pv.includes('🔧 特殊机制') && pv.includes('⚠️ 失败条件') &&
  pv.includes('renderStageTaskBrief(st) +'));
report('A2 八关机制说明齐全（含主城市巷 city）',
  pv.includes('var ISLAND_TASK_BRIEF = {') &&
  ['tide','jungle','fort','swamp','mountain','city','temple','throne'].every(k => pv.includes(k + ':')) &&
  /city:\s*\{[^}]*要点/.test(pv));
report('A3 舰队五关 + BOSS挑战 说明',
  pv.includes('var FLEET_TASK_BRIEF = {') &&
  ["'12-6'","'12-7'","'12-8'","'12-9'","'12-10'"].every(k => pv.includes(k + ':')) &&
  pv.includes("st.bossChallenge === 'storm'") && pv.includes("st.bossChallenge === 'dragon'"));
report('A4 任务说明导出 + 下发战斗 + CSS',
  pv.includes('buildStageTaskBrief: buildStageTaskBrief') &&
  pv.includes('taskBrief: buildStageTaskBrief(st)') &&
  gj.includes('State._pveTaskBrief = cfg.taskBrief') &&
  gj.includes('🎯 \' + (_tb.how') &&
  pcss.includes('.pve-task-brief') && scss.includes('white-space: pre-line'));

/* ============ A. 任务特殊地块保护 ============ */
report('A5 terrainHit 阻止 mech 地块被属性替换',
  ls.includes('if (cell && cell.mech && !(opts && opts.allowMissionOverwrite)) return null;') &&
  ls.includes('const keptMech = (opts && opts.allowMissionOverwrite) ? null : cell.mech;'));
report('A6 主城市巷火巷跳过特殊点 + 要点半径持续占领',
  ls.includes('!(lc.mech && /^(point_|altar|rune|flag)/.test(lc.mech))') &&
  ls.includes('pointControl: {},') &&
  ls.includes('Math.max(Math.abs(p.position.x - o.x), Math.abs(p.position.y - o.y)) <= captureRadius') &&
  ls.includes('ib.allyPoints = allyPoints;'));

/* ============ B. 无极限乱斗 ============ */
report('B1 五种子模式人数 + 六格装备位',
  ls.includes("const BRAWL_MODE_SIZES = { '1v1': 2, '2v2': 4, '5v5': 10, 'ffa4': 4, 'ffa8': 8 }") &&
  (ls.match(/\{ id: '(weapon|helmet|armor|bracer|boots|charm)'/g) || []).length === 6);
report('B2 古城地图九祭坛 + mech 保护',
  ls.includes("'ancient_city': {") && ls.includes("layout: 'ancient_city'") &&
  ls.includes("mech: 'brawl_altar'") && ls.includes('board._altars = placedAltars'));
report('B3 PVE装备词条真实生效（v33.80起 passive 挂载战斗层）',
  ls.includes('function applyBrawlGearStats(player, def)') &&
  ls.includes("if (def.slot === 'weapon') player.character.wpnPassive = pid;") &&
  ls.includes('else player.character.gearPassive = pid;') &&
  /BRAWL_GEAR_SHOP[\s\S]{0,3000}passive:/.test(ls));
report('B4 3条命 + 血量×3 + 满血复活 + 淘汰',
  ls.includes('lives: isBrawl ? 3 : undefined') &&
  ls.includes('charData.hp = Math.max(3, Math.round((charData.hp || 100) * 3));') &&
  ls.includes('hp: charData.hp || 100,') &&
  ls.includes('target.hp = target.maxHp;') &&
  ls.includes("event: 'brawl_eliminated'"));
report('B5 金锭经济：每回合+1 / 击杀+3 / 祭坛+1',
  ls.includes("awardBrawlGold(room, player, 1, 'turn');") &&
  ls.includes("awardBrawlGold(room, killer, 3, 'kill');") &&
  ls.includes("awardBrawlGold(room, player, 1, 'altar');"));
report('B6 复用终极进化升级（5金锭/级）+ AI购物',
  ls.includes('const EVOLUTION_UPGRADE_COST = 5') &&
  ls.includes('function aiBrawlShop(room, aiPlayer)') &&
  ls.includes('if (isBrawlState(state)) aiBrawlShop(room, aiPlayer);'));
report('B7 乱斗胜负：FFA剩1人 / 组队剩1阵营',
  ls.includes("var isFfa = state.brawlMode === 'ffa4' || state.brawlMode === 'ffa8';") &&
  ls.includes('if (teams.length <= 1) state.winner = teams.length ? teams[0] : null;'));
report('B8 前端入口：模式卡 + 规模选择 + 商店/命数UI',
  html.includes('data-mode="brawl"') && html.includes('id="brawl-mode-select"') &&
  (html.match(/selectBrawlMode\('/g) || []).length >= 5 &&
  gj.includes('window.selectBrawlMode = function') &&
  gj.includes('BRAWL_GEAR_SHOP_CLIENT') && gj.includes('brawl-lives'));

/* ============ C. 德鲁伊 ============ */
report('C1 精灵射手固定3只',
  ls.includes('const SPIRIT_CAP = 3;') &&
  !ls.includes('SPIRIT_CAP = 2') &&
  ls.includes('最多3个离自己最近的森林地块'));
report('C2 精灵射手/芥末傀儡可被普攻/技能选中',
  gj.includes("s.type !== 'spirit_archer' && s.type !== 'mustard_puppet'") &&
  gj.includes("summon.type === 'spirit_archer' || summon.type === 'creeper_clone' || summon.type === 'mustard_puppet'"));

/* ============ D. 蝶三 ============ */
report('D1 黑洞2回合爆炸',
  ls.includes('var LD3_BLACKHOLE_TURNS = 2;') &&
  !ls.includes('LD3_BLACKHOLE_TURNS = 3'));
report('D2 PVE满潜核弹附加10燃烧5侵蚀 + 燃烧无5层上限',
  ls.includes('var nukePot = !!(state.mode === \'pve\' && attacker && attacker.potentialMax);') &&
  ls.includes('burnStacks: nukePot ? 10 : 0') &&
  ls.includes('corrosionStacks: nukePot ? 5 : 0') &&
  ls.includes("effect.source === 'lidie3_nuke'") &&
  ls.includes('opts.burnStacks') && ls.includes('opts.corrosionStacks'));

/* ============ E. 蝶二 ============ */
report('E1 强化普攻剑气伤害受攻击力加成（辅助函数）',
  ls.includes('function lidie2AuraWaveDamage(player)') &&
  ls.includes('return Math.max(1, 9 + atk);') &&
  ls.includes('const auraDmg = lidie2AuraWaveDamage(player);') &&
  ls.includes('damage: auraDmg,'));
report('E2 强化普攻释放当回合刷新CD',
  (function () {
    var i = ls.indexOf('function handleLidie2AuraSlash');
    var seg = i >= 0 ? ls.slice(i, i + 1600) : '';
    return seg.indexOf('lidie2RandomCdReduce(player, room, state)') >= 0 &&
      ls.includes('lidie2AuraWaveDamage: lidie2AuraWaveDamage');
  })());

/* ============ 运行时（vm） ============ */
function loadServer() {
  const sandbox = {
    console: console, setTimeout: setTimeout, clearTimeout: clearTimeout,
    setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, Math: Math, JSON: JSON, Set: Set, Map: Map,
    localStorage: { getItem: function () { return null; }, setItem: function () {} },
    TextEncoder: TextEncoder, TextDecoder: TextDecoder
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ls, sandbox, { filename: 'local-server.js' });
  return sandbox;
}
let T = null;
try { T = loadServer().LocalGameServer._test; } catch (e) { T = null; console.log('loadServer err', e.message); }
report('F0 服务端可加载且新测试钩子齐全',
  !!(T && T.handleLidie2AuraSlash && T.lidie2AuraWaveDamage && T.createGameState &&
     T.applyBrawlGearStats && T.generateBoard && T.BRAWL_MODE_SIZES));

if (T) {
  // 蝶二伤害公式
  report('F1 蝶二剑气伤害=9+攻击力', (function () {
    return T.lidie2AuraWaveDamage({ attack: 4 }) === 13 &&
           T.lidie2AuraWaveDamage({ attack: 20 }) === 29 &&
           T.lidie2AuraWaveDamage({}) === 9;
  })());

  // 古城地图九祭坛
  report('F2 古城12x12生成9座祭坛（mech=brawl_altar）', (function () {
    const b = T.generateBoard(12, 'ancient_city', false, { w: 12, h: 12 });
    const altars = (b._altars || []).length;
    const mechCount = b.flat().filter(function (c) { return c && c.mech === 'brawl_altar'; }).length;
    return altars === 9 && mechCount === 9;
  })());

  // 任务地块保护：带 mech 的格子不被属性替换
  report('F3 terrainHit 不覆盖带 mech 的机制地块', (function () {
    const board = Array.from({ length: 8 }, function () { return Array(8).fill({ id: 'plain', effect: null }); });
    board[3][3] = { id: 'altar', x: 3, y: 3, mech: 'brawl_altar' };
    const state = { mode: 'brawl', board: board, players: [], log: [] };
    const before = board[3][3].id;
    T.terrainHit(null, state, 3, 3, 'fire', null, 'test');
    return board[3][3].id === before && board[3][3].mech === 'brawl_altar';
  })());

  // 乱斗状态：血量×3 + 3条命（对比非乱斗房间同角色血量，验证恰好3倍，避免重复乘）
  report('F4 乱斗房间：血量恰为普通3倍 + 3条命 + 九祭坛状态', (function () {
    const mkRoom = function (mode) {
      return { id: 1, mode: mode, brawlMode: mode === 'brawl' ? '1v1' : null, mapId: 'ancient_city',
        players: [
          { id: 1, name: 'P1', character: 'steve', isAI: false, ws: null },
          { id: 2, name: 'P2', character: 'alex', isAI: false, ws: null }
        ] };
    };
    const brawlSt = T.createGameState(mkRoom('brawl'));
    const normalSt = T.createGameState(mkRoom('1v1'));
    const p1 = brawlSt.players[0];
    const baseHp = normalSt.players[0].maxHp;
    return brawlSt.mode === 'brawl' && brawlSt.brawlMode === '1v1' &&
      p1.lives === 3 && p1.maxHp === baseHp * 3 && p1.hp === baseHp * 3 &&
      Array.isArray(brawlSt.altars) && brawlSt.altars.length === 9;
  })());

  // 装备加属性 + 词条挂载（v33.81起词条生效）
  report('F5 乱斗装备加属性并挂载词条', (function () {
    const p = { attack: 4, armor: 2, hp: 100, maxHp: 100, skillDamageMult: 1, character: { gearPassive: 'x', wpnPassive: 'y', abilities: [] } };
    T.applyBrawlGearStats(p, { slot: 'weapon', atk: 3, armor: 2, hp: 10, passive: 'amp' });
    return p.attack === 7 && p.armor === 4 && p.hp === 110 && p.maxHp === 110 &&
      p.character.wpnPassive === 'amp' && Math.abs(p.skillDamageMult - 1.15) < 1e-9;
  })());

  // 构造最小合法 state（broadcastGameState 需要 currentPlayerIndex / board）
  function mkState(players) {
    const board = Array.from({ length: 8 }, function () { return Array(8).fill({ id: 'plain', effect: null }); });
    return { mode: 'brawl', players: players, log: [], currentPlayerIndex: 0, board: board, turn: 1 };
  }
  // 金锭经济
  report('F6 金锭：回合+1 / 击杀+3 / 祭坛+1', (function () {
    const p = { id: 1, gold: 0, effects: [], position: { x: 1, y: 1 } };
    const state = mkState([p]);
    const room = { id: 2, mode: 'brawl', state: state, players: new Map([[1, { ws: null }]]) };
    T.awardBrawlGold(room, p, 1, 'turn');
    T.awardBrawlGold(room, p, 3, 'kill');
    T.awardBrawlGold(room, p, 1, 'altar');
    return p.gold === 5;
  })());

  // 祭坛占领
  report('F7 站上祭坛即占领，重复占领不误判', (function () {
    const p = { id: 1, name: 'P1', alive: true, position: { x: 2, y: 2 }, effects: [] };
    const state = mkState([p]);
    state.altars = [{ x: 2, y: 2, holderId: null, holderName: null }];
    const room = { id: 3, mode: 'brawl', state: state, players: new Map([[1, { ws: null }]]) };
    T.captureBrawlAltars(room, state, p);
    const ok1 = state.altars[0].holderId === 1 && state.altars[0].holderName === 'P1';
    T.captureBrawlAltars(room, state, p);
    return ok1 && state.altars[0].holderId === 1;
  })());

  // 五种规模的出生点数量
  report('F8 五种规模出生点数量正确', (function () {
    const sizes = T.BRAWL_MODE_SIZES;
    return ['1v1','2v2','5v5','ffa4','ffa8'].every(function (m) {
      return sizes[m] && T.brawlSpawnPositions(m, 12, 12, sizes[m]).length === sizes[m];
    });
  })());

  // 蝶三黑洞2回合常量
  report('F9 黑洞存活2回合后爆炸', function () {
    return /LD3_BLACKHOLE_TURNS = 2/.test(ls);
  }());

  // ===== v33.80 无极限乱斗：装备星级 / 卖出 / 合成 =====
  function mkBrawlRoom() {
    const p = { id: 1, name: 'P1', alive: true, attack: 5, armor: 2, hp: 100, maxHp: 100,
      equipCrit: 0, moveRange: 2, gold: 20, character: { abilities: [] }, effects: [],
      position: { x: 1, y: 1 }, skillCooldowns: {}, ws: null };
    const board = Array.from({ length: 8 }, function () { return Array(8).fill({ id: 'plain', effect: null }); });
    const state = { mode: 'brawl', players: [p], log: [], currentPlayerIndex: 0, board: board, turn: 1, altars: [] };
    return { p: p, room: { id: 1, mode: 'brawl', state: state, players: [p] } };
  }
  // G1 每件装备有星级，低端有fuseTo，6★无fuseTo
  report('G1 装备星级完整：3/4/5★有合成目标，6★封顶', (function () {
    const G = T.BRAWL_GEAR_SHOP;
    var stars = {}; var ok = true;
    Object.keys(G).forEach(function (id) {
      var g = G[id]; stars[g.star] = true;
      if (g.star < 6) { var t = G[g.fuseTo]; if (!t || t.slot !== g.slot || t.star !== 6) ok = false; }
      else if (g.fuseTo) ok = false;
    });
    return ok && stars[3] && stars[4] && stars[5] && stars[6] && T.BRAWL_SLOTS.length === 6;
  })());
  // G2 合成花费按星级 3=5/4=4/5=3；卖出返还成本一半(最低1)
  report('G2 合成花费与卖出返还数值正确', (function () {
    return T.brawlFuseCost({ star: 3 }) === 5 && T.brawlFuseCost({ star: 4 }) === 4 &&
      T.brawlFuseCost({ star: 5 }) === 3 &&
      T.brawlSellRefund(T.BRAWL_GEAR_SHOP.w3_iron) === 1 &&
      T.brawlSellRefund(T.BRAWL_GEAR_SHOP.w6_universe) === 4;
  })());
  // G3 买3★→合成6★→卖出，属性精确回退、金锭正确
  report('G3 买3★武器→合成6★→卖出：属性回退+金锭结算', (function () {
    var m = mkBrawlRoom(), p = m.p, room = m.room;
    T.handleShopBuy(room, p, { itemId: 'w3_iron' });           // atk 5→8, gold 20→18
    var buyOk = p.attack === 8 && p.gold === 18 && p.brawlGear.weapon === 'w3_iron';
    T.handleShopBuy(room, p, { shopAction: 'fuse', slot: 'weapon' }); // atk 8-3+20=25, crit .1, gold 18-5=13
    var fuseOk = p.attack === 25 && Math.abs(p.equipCrit - 0.1) < 1e-9 && p.gold === 13 && p.brawlGear.weapon === 'w6_universe';
    T.handleShopBuy(room, p, { shopAction: 'sell', slot: 'weapon' });  // atk 25-20=5, crit 0, gold 13+4=17
    var sellOk = p.attack === 5 && p.equipCrit === 0 && p.gold === 17 &&
      !p.brawlGear.weapon && !p.brawlGearApplied.weapon &&
      p.evolutionBought.indexOf('w6_universe') === -1;
    return buyOk && fuseOk && sellOk;
  })());
  // G4 5★护符合成后生命/护甲按差值精确替换
  report('G4 买5★护符→合成6★：生命护甲按差值替换', (function () {
    var m = mkBrawlRoom(), p = m.p, room = m.room;
    T.handleShopBuy(room, p, { itemId: 'g_sea_god' }); // armor 2+5=7, hp 100+25=125, gold 20-6=14
    var buyOk = p.armor === 7 && p.maxHp === 125 && p.gold === 14;
    T.handleShopBuy(room, p, { shopAction: 'fuse', slot: 'charm' }); // armor 7-5+6=8, hp 125-25+30=130, gold 14-3=11
    return buyOk && p.armor === 8 && p.maxHp === 130 && p.hp === 130 && p.gold === 11 && p.brawlGear.charm === 'g_beast_guard';
  })());
  // G5 卖出后该栏可再次购买（evolutionBought 已清除）
  report('G5 卖出后装备栏可重新购买', (function () {
    var m = mkBrawlRoom(), p = m.p, room = m.room;
    T.handleShopBuy(room, p, { itemId: 'g_iron' });   // helmet 3★
    T.handleShopBuy(room, p, { shopAction: 'sell', slot: 'helmet' });
    var goldAfterSell = p.gold; // 20-2+1=19
    T.handleShopBuy(room, p, { itemId: 'g_iron' });   // 应可再买：armor +2, hp +10
    return goldAfterSell === 19 && p.armor === 4 && p.maxHp === 110 && p.brawlGear.helmet === 'g_iron';
  })());
  // G6 空栏卖出/6★合成/金锭不足 都被拒绝且不改状态
  report('G6 非法卖出/合成被拒绝', (function () {
    var m = mkBrawlRoom(), p = m.p, room = m.room;
    T.handleShopBuy(room, p, { shopAction: 'sell', slot: 'weapon' }); // 空栏
    var ok1 = p.gold === 20;
    T.handleShopBuy(room, p, { itemId: 'w6_universe' }); // 直接买6★ gold 20-8=12
    T.handleShopBuy(room, p, { shopAction: 'fuse', slot: 'weapon' }); // 6★不可合成
    var ok2 = p.gold === 12 && p.brawlGear.weapon === 'w6_universe';
    var m2 = mkBrawlRoom(), p2 = m2.p, room2 = m2.room;
    p2.gold = 1;
    T.handleShopBuy(room2, p2, { itemId: 'w3_iron' }); // 金锭不足买
    var ok3 = p2.gold === 1 && !p2.brawlGear.weapon;
    return ok1 && ok2 && ok3;
  })());
  // G7 v34.14 无极限大改：只能装备 1 武器 + 1 装备，超出被拒
  report('G7 装备上限（v34.14 起 1武器+1装备）', (function () {
    var m = mkBrawlRoom(), p = m.p, room = m.room;
    p.gold = 100;
    ['w3_iron','g_iron','g_diamond','g_wrist_guard','g_swift_boots','g_sea_god'].forEach(function (id) {
      T.handleShopBuy(room, p, { itemId: id });
    });
    var count = Object.keys(p.brawlGear).length;
    // 第7次购买（第二把武器）应被拒
    T.handleShopBuy(room, p, { itemId: 'w6_universe' });
    return count === 2 && p.brawlGear.weapon === 'w3_iron' && p.brawlGear.helmet === 'g_iron' &&
      Object.keys(p.brawlGear).length === 2;
  })());
  // G8 客户端与服务端装备表一致（星级/fuseTo）
  report('G8 前后端装备星级/合成配置一致', (function () {
    return gj.includes('BRAWL_FUSE_COST_CLIENT = { 3: 5, 4: 4, 5: 3 }') &&
      gj.includes("fuseTo: 'w6_universe'") && gj.includes("shopAction: 'sell'") &&
      gj.includes("shopAction: 'fuse'") && gj.includes('evo-gear-fuse') &&
      ls.includes("data.shopAction === 'sell'") && ls.includes("data.shopAction === 'fuse'");
  })());
}

console.log('==== v33.79 专项: ' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
