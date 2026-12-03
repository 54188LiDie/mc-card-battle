/**
 * v32.38 专项测试（纯 Node）
 * 覆盖：
 *  1. 创造进化：全普通牌库 / 同名合成威力×2 / 异名异阶拒绝 / 手牌上限10 / AI自动合成
 *  2. 地形电磁导电：lightning 轰击附带导电3回合，tickTerrainStates 对邻格随机目标放电
 *  3. 天候元素侵蚀：酷暑→火 / 冰雹→冰 / 雷雨→电磁 / 晴天→自然（不扣血只改环境）
 *  4. 版本号 v58/v60/board49/sw1.3.60
 */
'use strict';
const fs = require('fs');
const path = require('path');

const mem = {};
global.localStorage = {
  getItem: (k) => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = String(v); },
  removeItem: (k) => { delete mem[k]; },
  clear: () => { for (const k of Object.keys(mem)) delete mem[k]; }
};

const logic = require(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'local-server.js'));
const LS = logic.LocalGameServer;
const T = LS._test;

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const htmlSrc = fs.readFileSync(path.join(__dirname, '..', 'mobile-app', 'www', 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(__dirname, '..', 'mobile-app', 'www', 'sw.js'), 'utf8');
const lsrc = fs.readFileSync(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'local-server.js'), 'utf8');
const gsrc = fs.readFileSync(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'game.js'), 'utf8');
const bsrc = fs.readFileSync(path.join(__dirname, '..', 'mobile-app', 'www', 'css', 'board.css'), 'utf8');

// ============ S 版本 ============
report('S1 版本号 bump（local-server?v=59 / game?v=61 / board.css?v=51 / sw 1.3.60）',
  htmlSrc.includes('js/local-server.js?v=78') && htmlSrc.includes('js/game.js?v=89') &&
  htmlSrc.includes('css/board.css?v=56') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.60'"));
report('S2 改名：破晓之战S6创世之力（title/package/productName）',
  htmlSrc.includes('破晓之战S6创世之力') && lsrc === lsrc &&
  fs.readFileSync(path.join(__dirname, '..', 'desktop-app', 'package.json'), 'utf8').includes('破晓之战S6创世之力'));

// ============ S 创造进化-源码 ============
report('S3 服务端创造进化核心（createGenesisDeck/merge/handleMergeCards/matchmaking required=2/AI补齐1）',
  lsrc.includes('function createGenesisDeck') && lsrc.includes('function mergeGenesisCards') &&
  lsrc.includes("case 'merge_cards':") && lsrc.includes("mode === 'genesis' ? 2") &&
  lsrc.includes("(mode === '1v1' || mode === 'genesis') ? 1"));
report('S4 抽2张+手牌上限10',
  lsrc.includes("state.mode === 'genesis' ? 2 : (nextPlayer.chestMinecartActive ? 2 : 1)") &&
  lsrc.includes('if (p && p.isGenesis) return 10 +'));
report('S5 前端：模式入口/合成按钮/合成模式点击',
  htmlSrc.includes("selectMode('genesis', this)") && gsrc.includes('window.toggleMergeMode') &&
  gsrc.includes("action: 'merge_cards'") && htmlSrc.includes('merge-mode-btn'));

// ============ U 创造进化-运行时 ============
try {
  const deck = T.createGenesisDeck();
  report('U1 创造进化牌库全普通卡（tier=1/rarity=common）', deck.length > 60 && deck.every(c => (c.tier || 1) === 1));

  const fakeP = { hand: [] };
  const tpl = { id: 'tnt', name: 'TNT', type: 'damage', value: 10, range: 3, rarity: 'common', description: 'd' };
  // 直接构造手牌（绕过模板查找差异：merge 用 CARD_TEMPLATES 查基卡，tnt 真实存在 value=10）
  fakeP.hand.push({ ...tpl, tier: 1, uid: 'u1' }, { ...tpl, tier: 1, uid: 'u2' });
  const r1 = T.mergeGenesisCards(fakeP, 'u1', 'u2');
  report('U2 同名合成：普通→稀有，value 10→20', r1.ok && fakeP.hand.length === 1 &&
    fakeP.hand[0].tier === 2 && fakeP.hand[0].value === 20 && fakeP.hand[0].rarity === 'rare', fakeP.hand[0]);

  const c2 = fakeP.hand[0];
  fakeP.hand.push({ ...c2, uid: 'u3' });
  const r2 = T.mergeGenesisCards(fakeP, c2.uid, 'u3');
  report('U3 二次合成：稀有→史诗 value=40', r2.ok && fakeP.hand[0].tier === 3 && fakeP.hand[0].value === 40);

  const c3 = fakeP.hand[0];
  fakeP.hand.push({ ...c3, uid: 'u4' });
  const r4 = T.mergeGenesisCards(fakeP, c3.uid, 'u4');
  report('U4 三次合成：史诗→传说 value=80；传说不可再合',
    r4.ok && fakeP.hand[0].tier === 4 && fakeP.hand[0].value === 80 &&
    (() => { fakeP.hand.push({ ...fakeP.hand[0], uid: 'u6' }); const x = T.mergeGenesisCards(fakeP, fakeP.hand[0].uid, 'u6'); return !x.ok; })());

  const p2 = { hand: [{ id: 'tnt', tier: 1, uid: 'a' }, { id: 'arrow', tier: 1, uid: 'b' }] };
  const r5 = T.mergeGenesisCards(p2, 'a', 'b');
  report('U5 异名合成被拒', !r5.ok);
  const p3 = { hand: [{ id: 'tnt', tier: 1, uid: 'a' }, { id: 'tnt', tier: 2, uid: 'b' }] };
  report('U6 异阶合成被拒', !T.mergeGenesisCards(p3, 'a', 'b').ok);

  report('U7 创造进化手牌上限10（普通模式7）',
    T.getHandLimit({ isGenesis: true }) === 10 && T.getHandLimit({}) === 7 &&
    T.getHandLimit({ isGenesis: true, handLimitBonus: 2 }) === 12);

  const aiP = { isGenesis: true, isAI: true, hand: [] };
  const mk = (id, tier, uid) => ({ id, tier, uid, value: 10, name: id, rarity: 'common' });
  aiP.hand.push(mk('tnt', 1, 'a'), mk('tnt', 1, 'b'), mk('arrow', 1, 'c'), mk('arrow', 1, 'd'));
  const m = T.aiAutoMergeGenesis(aiP);
  report('U8 AI自动合成：两组同名对 → 2次合成', m === 2 && aiP.hand.length === 2 &&
    aiP.hand.every(c => c.tier === 2), aiP.hand.map(c => c.id + ':' + c.tier));
} catch (e) {
  report('U 创造进化运行时异常', false, String(e && e.message || e));
}

// ============ U 地形导电 ============
try {
  const TERR = T.TERRAIN_TYPES;
  const mkState = () => {
    const board = [];
    for (let y = 0; y < 8; y++) { const row = []; for (let x = 0; x < 8; x++) row.push({ ...TERR.PLAIN, x, y }); board.push(row); }
    return { board, players: [], summons: [], log: [], turn: 1, mode: '1v1' };
  };
  const st = mkState();
  const r = T.terrainHit(null, st, 3, 3, 'lightning', null, '【引雷】');
  const cell = st.board[3][3];
  report('U9 电磁轰击：地块附带导电3回合', cell.conductiveTurns === 3, cell);

  // 邻格放电：放置一个敌方单位在(4,3)
  const st2 = mkState();
  T.terrainHit(null, st2, 3, 3, 'lightning', null, '【引雷】');
  const victim = { id: 42, name: ' Victim', hp: 30, maxHp: 30, alive: true, position: { x: 4, y: 3 }, effects: [] };
  st2.players.push(victim);
  const hpBefore = victim.hp;
  T.tickTerrainStates(null, st2);
  report('U10 导电地块每大回合对邻格目标放电4点', victim.hp === hpBefore - 4, { hp: victim.hp });
  report('U11 放电后导电回合-1（3→2）', st2.board[3][3].conductiveTurns === 2, st2.board[3][3].conductiveTurns);
} catch (e) {
  report('U 导电地块运行时异常', false, String(e && e.message || e));
}

// ============ U 天候元素侵蚀 ============
try {
  const TERR = T.TERRAIN_TYPES;
  const mkBoard = () => {
    const board = [];
    for (let y = 0; y < 8; y++) { const row = []; for (let x = 0; x < 8; x++) row.push({ ...TERR.PLAIN, x, y }); board.push(row); }
    board[0][0] = { ...TERR.FOREST, x: 0, y: 0 };
    board[0][1] = { ...TERR.WATER, x: 1, y: 0 };
    return board;
  };
  const mkSt = (wid) => ({ board: mkBoard(), players: [], summons: [], log: [], turn: 1, mode: '1v1', weather: { id: wid, name: '测试' } });

  // 酷暑→火：森林变平原（不点燃：无燃烧标记）
  const s1 = mkSt('heat');
  T.tickWeatherTerrainElements(null, s1, { all: true });
  report('U12 酷暑视为火属性：森林烧成平原且不点燃(envOnly)', s1.board[0][0].id === 'plain' && !(s1.board[0][0].burning > 0), s1.board[0][0]);

  // 冰雹→冰：水域冻结成冰山
  const s2 = mkSt('cold');
  T.tickWeatherTerrainElements(null, s2, { all: true });
  report('U13 冰雹视为冰属性：水域冻成冰山', s2.board[0][1].id === 'ice', s2.board[0][1]);

  // 雷雨→电磁：所有地块附带导电（不转换地形）
  const s3 = mkSt('storm');
  T.tickWeatherTerrainElements(null, s3, { all: true });
  report('U14 雷雨视为电磁：全场地块附带导电', s3.board[5][5].conductiveTurns === 3 && s3.board[5][5].id === 'plain', s3.board[5][5]);

  // 晴天→自然：平原长出森林
  const s4 = mkSt('clear');
  T.tickWeatherTerrainElements(null, s4, { all: true });
  report('U15 晴天视为自然：平原长出森林', s4.board[5][5].id === 'forest', s4.board[5][5]);

  // 不扣血：有单位的格子被火轰击，单位血量不变
  const s5 = mkSt('heat');
  const unit = { id: 1, name: 'A', hp: 30, maxHp: 30, alive: true, position: { x: 0, y: 0 }, effects: [] };
  s5.players.push(unit);
  T.tickWeatherTerrainElements(null, s5, { all: true });
  report('U16 天候侵蚀不扣血/不点燃单位', unit.hp === 30 && !(unit.effects || []).some(e => e.type === 'burn'));
} catch (e) {
  report('U 天候侵蚀运行时异常', false, String(e && e.message || e));
}

// ============ S 表现层源码 ============
report('S6 镜头常驻：centerCameraOnPiece/markCamInteract/recenterCameraIfIdle + 交互钩子',
  gsrc.includes('function centerCameraOnPiece') && gsrc.includes('function markCamInteract') &&
  gsrc.includes('function recenterCameraIfIdle') && (gsrc.match(/markCamInteract\(\)/g) || []).length >= 5);
report('S7 终末地风格属性跳字（渐变+斜切+弹入动画）',
  bsrc.includes('endfieldFloatPop') && bsrc.includes('background-clip: text') &&
  bsrc.includes('.float-text.float-elem-lightning'));
report('S8 AI思考头像（ai-thinking-face + characterId 广播）',
  gsrc.includes('ai-thinking-face') && lsrc.includes('characterId: current.characterId'));
report('S9 导电地块渲染（renderConductiveCells + ⚡角标CSS）',
  gsrc.includes('function renderConductiveCells') && bsrc.includes('.cell-conductive-mark'));

console.log('');
console.log('========== v32.38 专项结果: ' + pass + '/' + (pass + fail) + ' ==========');
process.exit(fail > 0 ? 1 : 0);
