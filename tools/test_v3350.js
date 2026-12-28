/**
 * v33.52 专项测试：
 *  A. 战令勋章兑换传说角色
 *  B. 排位打人机计分 + PVP AI 全属性 +50%
 *  C. 删除旧 NPC banana_cat_gos + 新增兑换码 GOS是最强的工会
 *  D. 八段时间系统 + 香蕉猫普攻/午夜斩击伤害
 *  E. 寂夜护甲削减 + 星辰领域范围/星辰突刺方向位移 + 目标头顶层数
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const srv = read('mobile-app/www/js/local-server.js');
const game = read('mobile-app/www/js/game.js');
const daily = read('mobile-app/www/js/daily.js');
const pve = read('mobile-app/www/js/pve.js');
const html = read('mobile-app/www/index.html');
const boardCss = read('mobile-app/www/css/board.css');
const battleCss = read('mobile-app/www/css/battle-v3.css');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + JSON.stringify(detail) : '')); }
}

/* ---------- 静态源码断言 ---------- */
report('A1 战令商店含 Sans/Chara/香蕉猫传说兑换',
  daily.includes("id: 'sans',           name: 'Sans',         icon: '💀', cost: 6, legendary: true") &&
  daily.includes("id: 'chara',          name: 'Chara',        icon: '🗡️', cost: 6, legendary: true") &&
  daily.includes("id: 'banana_cat',     name: 'GOS会长香蕉猫', icon: '🐱', cost: 6, legendary: true"));
report('A2 主商店传说角色显示勋章兑换入口 + 每日商店标注传说',
  game.includes('medal-buy') &&
  game.includes("DailyQuestUI.open('pvp')") &&
  game.includes("it.legendary ? '传说·' : ''"));

report('B1 人机房沿用排位选择（前端发包 + 服务端房间 + match_found）',
  (game.match(/queueType: State\.pvpQueueType === 'ranked' \? 'ranked' : 'casual'/g) || []).length >= 2 &&
  srv.includes("queueType: data.queueType === 'ranked' ? 'ranked' : 'casual'") &&
  /send\(ws, 'match_found', \{ roomId, mode, (brawlMode: room\.brawlMode \|\| null, )?isAI: true, queueType: room\.queueType \}\);/.test(srv));
report('B2 AI 全属性 +50% 常量与单点注入（不碰 PVE/BOSS）',
  srv.includes('const AI_PVP_STAT_MULT = 1.5;') &&
  srv.includes('if (p.isAI && !isPve && !isBossMode && !p.isBoss)') &&
  srv.includes('charData.attackRange = Math.max(1, Math.round((charData.attackRange || 1) * AI_PVP_STAT_MULT));') &&
  srv.includes('charData.moveRange = Math.max(1, Math.round((charData.moveRange || 2) * AI_PVP_STAT_MULT));'));

report('C1 旧 NPC banana_cat_gos 已删除（贴图保留）',
  !srv.includes("'banana_cat_gos': { id: 'banana_cat_gos'") &&
  srv.includes("image: 'images/banana_cat_gos.jpg'") &&
  fs.existsSync(path.join(ROOT, 'mobile-app/www/images/banana_cat_gos.jpg')));
report('C2 剧情对话改用新角色名',
  pve.includes("who: 'GOS会长香蕉猫'") && !pve.includes("who: '香蕉猫GOS会长'"));
report('C3 GOS 兑换码存在且保留大写匹配',
  srv.includes("'GOS是最强的工会': { reward: 0, desc: 'GOS会长香蕉猫角色', character: 'banana_cat'") &&
  srv.includes('var codeKey = REDEEM_CODES[rawCode] ? rawCode : code;') &&
  game.includes("var code = $('redeem-input').value.trim();"));

report('D1 八时段定义与前端展示',
  ['早晨', '上午', '中午', '下午', '黄昏', '子夜', '午夜', '黎明'].every(n => srv.includes("name: '" + n + "'")) &&
  srv.includes('const DAY_NIGHT_CYCLE = TIME_PHASES.length;') &&
  html.includes('data-phase="morning"') &&
  battleCss.includes('[data-phase="midnight"]'));
report('D2 香蕉猫八时段普攻 5→15 + 午夜斩击每段2伤',
  srv.includes('function bcBasicAttackDamage(state)') &&
  srv.includes('if (state && state.mode === \'pve\') {') && srv.includes('return base;') &&
  srv.includes('var msDmg = msLast ? 3 : 2;'));
report('E1 寂夜每层护甲-5%',
  srv.includes('var bcSnStacksForArmor = bcSilentNightStacks(target);') &&
  srv.includes('effArmor * (1 - bcSnStacksForArmor * 0.05)'));
report('E2 星辰领域6格 + 星辰突刺方向位移（每层寂夜追加）',
  srv.includes('radius: 6, turnsLeft: bcDomainTurns') &&
  srv.includes("message: '请选择星辰突刺的位移方向（点击3格内落点）'") &&
  srv.includes('var stHits = 1 + stStacks;') &&
  game.includes("hintText = '✨【星辰突刺】点击3格内落点向指定方向位移"));
report('E3 寂夜层数头顶显示（服务端下发 + 前端模板/CSS）',
  srv.includes('silentNightStacks: bcSilentNightStacks(gp),') &&
  game.includes('function silentNightMarkHtml(stacks)') &&
  game.includes('piece-silent-night') &&
  boardCss.includes('.piece-silent-night'));

/* ---------- 运行时验证 ---------- */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global;
global.self = global;
(function () {
  let s = 20261130;
  Math.random = function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
})();
eval(srv);
const T = global.LocalGameServer._test;

report('R1 八时段顺序与香蕉猫普攻伤害',
  T.TIME_PHASES.map(p => p.name).join(',') === '早晨,上午,中午,下午,黄昏,子夜,午夜,黎明' &&
  T.dayNightAt(1) === 'morning' && T.dayNightAt(7) === 'midnight' && T.dayNightAt(9) === 'morning' &&
  T.bcBasicAttackDamage({ dayNight: { id: 'morning' } }) === 5 &&
  T.bcBasicAttackDamage({ dayNight: { id: 'midnight' } }) === 15 &&
  T.bcBasicAttackDamage({ dayNight: { id: 'dawn' } }) === 10);

// PVP AI 全属性 +50%（史蒂夫：血68→102、攻3→5、甲2→3、距3→5、移2→3）
{
  const room = {
    id: 'r-ai',
    mode: '1v1',
    players: [
      { id: 1, name: '真人', character: 'steve', isAI: false },
      { id: 2, name: '电脑', character: 'steve', isAI: true }
    ],
    ready: {}, spectators: []
  };
  const state = T.createGameState(room);
  const human = state.players.find(p => !p.isAI);
  const ai = state.players.find(p => p.isAI);
  report('R2 PVP AI 全属性 +50%',
    T.AI_PVP_STAT_MULT === 1.5 && !!human && !!ai &&
    human.maxHp === 68 && ai.maxHp === 102 &&
    human.attack === 3 && ai.attack === 5 &&
    human.armor === 2 && ai.armor === 3 &&
    human.attackRange === 3 && ai.attackRange === 5 &&
    human.moveRange === 2 && ai.moveRange === 3,
    { human: human && [human.maxHp, human.attack, human.armor, human.attackRange, human.moveRange],
      ai: ai && [ai.maxHp, ai.attack, ai.armor, ai.attackRange, ai.moveRange] });
}

// GOS 大写兑换码
{
  const ws = {};
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
  T.handleRedeemCode(ws, player, { code: 'GOS是最强的工会' });
  report('R3 GOS兑换码解锁香蕉猫且登记原样码',
    player.ownedCharacters.includes('banana_cat') &&
    player.redeemedCodes.includes('GOS是最强的工会'));
}

report('R4 旧 NPC 定义已移除，新角色保留',
  !T.CHARACTER_DEFINITIONS.banana_cat_gos && !!T.CHARACTER_DEFINITIONS.banana_cat &&
  T.CHARACTER_DEFINITIONS.banana_cat.rarity === 'legendary');

// 战令勋章兑换传说角色（独立沙箱加载 daily.js）
{
  const store = {};
  const sandbox = {
    console, Math, Date,
    localStorage: {
      getItem(k) { return store[k] !== undefined ? store[k] : null; },
      setItem(k, v) { store[k] = String(v); },
      removeItem(k) { delete store[k]; }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(daily, sandbox, { filename: 'daily.js' });
  const DQ = sandbox.DailyQuest;
  DQ.resetSave();
  DQ._test._grantMedals(10);
  const r = DQ.redeem('character', 'sans');
  const sum = DQ.getSummary();
  report('R5 战令勋章兑换 Sans 扣6枚并防重复',
    r.ok === true && sum.medals === 4 &&
    sum.redeemed.includes('character:sans') && DQ.redeem('character', 'sans').ok === false,
    { r, sum });
}

console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
