// v32.95 专项测试：阎魔刀替换原技能组 + 固定快捷键 1/2/3/R/T/Y/U/I + 每回合各限1次 + 防具改名 + 技力显示
// 用法: node tools/test_v3295_yamato_slot.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');

/* ==================== 静态：版本 bump ==================== */
report('S1 版本号 bump（local-server 95 / game 109 / pve 21 / sw 1.3.251）',
  htmlSrc.includes('js/local-server.js?v=196') && htmlSrc.includes('js/game.js?v=225') &&
  htmlSrc.includes('js/pve.js?v=60') && htmlSrc.includes('css/pve.css?v=44') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.251'"), {});

/* ==================== 静态：技能定义顺序 1/2/3=斩挑刺 ==================== */
report('S2 基础技能顺序为 斩→挑→刺（对应 1/2/3）',
  /id: 'yamato_slash',\s+name: '斩', cd: 0/.test(lsSrc) &&
  lsSrc.indexOf("id: 'yamato_slash'") < lsSrc.indexOf("id: 'yamato_lift'") &&
  lsSrc.indexOf("id: 'yamato_lift'") < lsSrc.indexOf("id: 'yamato_thrust'"), {});

report('S3 固定 8 技能组常量 + 快捷键映射表',
  lsSrc.includes('const YAMATO_ALL_ABILITIES = [...YAMATO_BASE_ABILITIES, ...YAMATO_SPECIAL_ABILITIES];') &&
  lsSrc.includes('const YAMATO_ALL_IDS = YAMATO_ALL_ABILITIES.map(a => a.id);') &&
  /Digit1: 'yamato_slash', Digit2: 'yamato_lift', Digit3: 'yamato_thrust'/.test(lsSrc) &&
  /KeyR: 'void_blade', KeyT: 'samidare', KeyY: 'phantom_blade'/.test(lsSrc) &&
  /KeyU: 'dimensional_slash', KeyI: 'dimensional_slash_max'/.test(lsSrc), {});

/* ==================== 静态：替换技能组 + 隐藏大招 ==================== */
report('S4 formAbilitiesForPlayer 阎魔刀：基础3技能常驻 + 已解锁衍生技（v32.96 连招解锁）',
  lsSrc.includes("return YAMATO_BASE_ABILITIES.concat(YAMATO_SPECIAL_ABILITIES.filter(a => ready[a.id]));") &&
  lsSrc.includes("const ready = gp.yamatoComboReady || {};"), {});

report('S5 阎魔刀原大招被禁用（bossUltimateForPlayer 返回 null）',
  lsSrc.includes("if (gp.character.wpnPassive === 'yamato') return null;"), {});

report('S6 服务端拦截非 8 技能组技能（原技能无法使用）',
  lsSrc.includes("if (!YAMATO_ALL_IDS.includes(skillId)) {") &&
  lsSrc.includes('阎魔刀已替换原有技能，该技能无法使用'), {});

/* ==================== 静态：每回合一次 ==================== */
report('S7 每回合各限1次：字段/校验/标记/重置 齐全',
  lsSrc.includes('yamatoUsedThisTurn: charData.wpnPassive === \'yamato\' ? {} : null') &&
  lsSrc.includes('if (player.yamatoUsedThisTurn[skillId]) {') &&
  lsSrc.includes('player.yamatoUsedThisTurn[skillId] = true;') &&
  lsSrc.includes('player.yamatoUsedThisTurn = {};') &&
  (lsSrc.match(/yamatoUsedThisTurn: gp\.yamatoUsedThisTurn \|\| null/g) || []).length >= 2, {});

report('S8 阎魔刀技能 CD 归零（改由每回合一次控制）',
  lsSrc.includes("YAMATO_ALL_IDS.includes(skillId)) cd = 0;"), {});

report('S9 衍生招式连招解锁门控（v32.96 恢复）',
  lsSrc.includes('YAMATO_SPECIAL_IDS.includes(skillId)') &&
  lsSrc.includes('尚未解锁，请先打出对应连招'), {});

/* ==================== 静态：前端快捷键 / 角标 / 置灰 / 技力显示 ==================== */
report('S10 前端键盘：阎魔刀分支早于通用 R 大招逻辑',
  gjSrc.includes("var ymap = {") &&
  /Digit1: 'yamato_slash', Digit2: 'yamato_lift', Digit3: 'yamato_thrust'/.test(gjSrc) &&
  gjSrc.indexOf('var isYamato = abilities.some') < gjSrc.indexOf("if (code === 'KeyR')"), {});

report('S11 前端技能栏角标按技能 id 固定映射（动态解锁不错位）',
  gjSrc.includes('const yamatoKeyById = {') &&
  gjSrc.includes("void_blade: 'R', samidare: 'T', phantom_blade: 'Y',") &&
  gjSrc.includes('yamatoKeyById[ability.id]'), {});

report('S12 本回合已用：置灰 + 已用标记 + 前置拦截',
  gjSrc.includes('使用\' : \'on-cooldown\'') === false && // 没有这种错误写法即可
  gjSrc.includes("'<span class=\"skill-cd\">已用</span>'") &&
  gjSrc.includes('const usedThisTurn = isYamatoSkill &&') &&
  gjSrc.includes('本回合已使用过'), {});

report('S13 技力层数徽章：右侧栏 DOM + CSS + 实时刷新',
  gjSrc.includes('class="yamato-tp-badge"') &&
  gjSrc.includes('yamato-tp-num') &&
  gjSrc.includes("#ult-slot .yamato-tp-num") &&
  cssSrc.includes('.yamato-tp-badge') &&
  gjSrc.includes("'技力' + (p.techniquePower || 0)"), {});

/* ==================== 静态：防具改名 ==================== */
report('S14 防具改名：雷炎 / 崅炎重铠',
  pveSrc.includes("g_thunder_flame: { id: 'g_thunder_flame', name: '雷炎'") &&
  pveSrc.includes("g_lava: { id: 'g_lava', name: '崅炎重铠'") &&
  !pveSrc.includes("name: '雷炎铠'") && !pveSrc.includes("name: '熔岩重铠'"), {});

/* ==================== 运行时环境 ==================== */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
(function () {
  let s = 20261101 >>> 0;
  Math.random = function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
eval(lsSrc);
eval(pveSrc);
const T = window.LocalGameServer._test;

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++)
    for (let x = 0; x < state.board[y].length; x++)
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
}
function mkDuel(entry) {
  const mk = (e) => T.buildPveAllyCharacter(e);
  const room = {
    id: 'r95', mode: 'pve',
    players: [
      { name: '我', characterId: entry.id, character: mk(entry) },
      { name: '敌', characterId: 'steve', character: mk({ id: 'steve', star: 3, level: 1 }) }
    ],
    ready: {}, spectators: [], pve: { stageId: 't' }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 'p0'; foe.id = 'p1';
  me.team = 0; foe.team = 1;
  me.isAI = false; foe.isAI = true;
  room.players.forEach((p, i) => { p.id = state.players[i].id; });
  plainBoard(state);
  me.position = { x: 2, y: 2 }; foe.position = { x: 3, y: 2 };
  me.hp = me.maxHp; foe.hp = foe.maxHp;
  me.armor = 0; foe.armor = 0;
  state.currentPlayerIndex = 0; state.currentPlayerId = me.id;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  return { room, state, me, foe };
}

/* ---------- U1 技能组替换：装备阎魔刀后 8 技能 + 无大招 ---------- */
{
  const abs = T.formAbilitiesForPlayer({ character: { id: 'steve', wpnPassive: 'yamato', abilities: [{ id: 'netherite_sword' }], ultimate: { id: 'x' } } });
  const ids = abs.map(a => a.id);
  report('U1 阎魔刀技能组=基础3技能常驻（衍生技需连招解锁）',
    ids.length === 3 &&
    ids.join(',') === 'yamato_slash,yamato_lift,yamato_thrust' &&
    !ids.includes('netherite_sword'), { ids });
  const ult = T.bossUltimateForPlayer({ character: { id: 'steve', wpnPassive: 'yamato', ultimate: { id: 'x' } } });
  report('U2 阎魔刀原大招不可用（null）', ult === null, { ult });
}

/* ---------- U3 每回合一次：释放后标记，重复释放被拒 ---------- */
{
  const { room, state, me, foe } = mkDuel({ id: 'steve', star: 6, level: 1,
    wpn: { passive: 'yamato', defId: 'w6_yamato', stats: { atkPct: 0.20 }, suitMatch: false } });
  const hasYamato = me.character && me.character.wpnPassive === 'yamato';
  report('U3 PVE 角色注入阎魔刀 wpnPassive', hasYamato, { wpnPassive: me.character && me.character.wpnPassive });
  if (hasYamato) {
    const abs = T.formAbilitiesForPlayer(me);
    report('U4 玩家运行时技能组=基础3技能（衍生技锁定）', abs.length === 3 && abs[0].id === 'yamato_slash', { n: abs.length, ids: abs.map(a=>a.id) });
    // 斩（self 技能，无需目标）
    me.skillCooldowns = {};
    me.yamatoUsedThisTurn = {};
    const hp0 = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'yamato_slash', targetX: foe.position.x, targetY: foe.position.y });
    report('U5 首次释放【斩】成功并标记已用', me.yamatoUsedThisTurn.yamato_slash === true, { used: me.yamatoUsedThisTurn });
    // 再次释放同一技能：应被拒（used 标记仍在）
    const hpBefore2 = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'yamato_slash', targetX: foe.position.x, targetY: foe.position.y });
    report('U6 同回合再次释放【斩】被拒（血量不再变化）', foe.hp === hpBefore2, { hp0, hpBefore2, hpNow: foe.hp });
    // CD 应为 0
    report('U7 阎魔刀技能 CD 归零', (me.skillCooldowns.yamato_slash || 0) === 0, { cd: me.skillCooldowns.yamato_slash });
    // 回合开始重置
    T.tickEquipTurnStart(room, state, me);
    report('U8 回合开始重置已用记录', Object.keys(me.yamatoUsedThisTurn || {}).length === 0, { used: me.yamatoUsedThisTurn });
  }
}

/* ---------- U9 快捷键映射表完整性 ---------- */
{
  const km = T.YAMATO_KEY_MAP;
  report('U9 服务端快捷键映射 8 键齐全',
    km && km.Digit1 === 'yamato_slash' && km.Digit2 === 'yamato_lift' && km.Digit3 === 'yamato_thrust' &&
    km.KeyR === 'void_blade' && km.KeyT === 'samidare' && km.KeyY === 'phantom_blade' &&
    km.KeyU === 'dimensional_slash' && km.KeyI === 'dimensional_slash_max', { km });
}

console.log('----');
console.log(`v32.95 TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
