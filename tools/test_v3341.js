/**
 * v33.41 专项测试：新角色 TV-壹（战士/坦克）
 *   A) 角色定义 / 商店 / AI 池 / 贴图 / 血量特例
 *   B) 四技能服务端机制：强化 / 吸掌 / 蓄意轰拳 / 抱摔
 *   C) 前端：选人、图标/名称/类型/音效、拳击普攻音、拳风 CSS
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

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const audio = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER local-server.js?v=196', idx.includes('js/local-server.js?v=196'));
report('VER js/game.js?v=225', idx.includes('js/game.js?v=225'));
report('VER board.css?v=118', idx.includes('css/board.css?v=118'));
report('VER sw 1.3.251', sw.includes('mc-card-battle-v1.3.251'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. 角色定义与注册 ============ */
report('A1 角色定义：TV-壹 战士/坦克 攻4血50甲2距2',
  srv.includes("'tv_yi': { id: 'tv_yi', name: 'TV-壹'") &&
  srv.includes("class: '战士/坦克', image: 'images/tv_yi.jpg', hp: 50, maxHp: 50, attack: 4") &&
  srv.includes('attackRange: 2, moveRange: 2, armor: 2'));
report('A2 四技能定义与 CD（强化2/吸掌2/轰拳3/抱摔4）',
  srv.includes("{ id: 'tv_empower', name: '强化', cd: 2") &&
  srv.includes("{ id: 'tv_grab', name: '吸掌', cd: 2") &&
  srv.includes("{ id: 'tv_charged_fist', name: '蓄意轰拳', cd: 3") &&
  srv.includes("ultimate: { id: 'tv_suplex', name: '抱摔', cd: 4"));
report('A3 血量特例：定义 50 即实战 50（不吃 1.5 倍率，v33.96 含 lidie1）',
  /def\.id === 'chara' \|\| def\.id === 'tv_yi'( \|\| def\.id === 'banana_cat')?( \|\| def\.id === 'puffer_joe')?( \|\| def\.id === 'mustard')?( \|\| def\.id === 'snake_him')?( \|\| def\.id === 'ssr')?( \|\| def\.id === 'lidie3')?( \|\| def\.id === 'lidie1')?( \|\| def\.id === 'null_lord')?( \|\| def\.id === 'dread_lord')?( \|\| def\.id === 'time_traveler')?( \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT/.test(srv));
report('A4 商店与 AI 池注册',
  srv.includes("id: 'tv_yi', name: 'TV-壹', rarity: 'epic', icon: '🥊', price: 250") &&
  /AI_CHAR_POOL = \[[^\]]*'tv_yi'/.test(srv));
report('A5 贴图文件已入库', fs.existsSync(path.join(WWW, 'images', 'tv_yi.jpg')));

/* ============ B. 服务端机制 ============ */
report('B1 四技能 case 存在',
  ["case 'tv_empower':", "case 'tv_grab':", "case 'tv_charged_fist':", "case 'tv_suplex':"].every(s => srv.includes(s)));
report('B2 强化：刷新普攻 + 下一次必暴',
  /case 'tv_empower':[\s\S]{0,220}state\.actionUsed\.attack = false;[\s\S]{0,120}player\.guaranteedCrit = true;/.test(srv));
report('B3 吸掌：正反两方向扫描 + 超2人击晕',
  srv.includes('[1, -1].forEach(function (side)') &&
  /if \(pulled\.length > 2\) \{[\s\S]{0,400}type: 'stun'/.test(srv));
report('B4 蓄意轰拳：15×/5×上回合受击次数 + 50%伤害转护盾',
  srv.includes('const hitTimes = Math.max(1, player.tvHitsTakenLastTurn || 0);') &&
  /const frontDmg = Math\.round\(15 \* hitTimes( \* \(1 \+ wgTvBonus\))?\)/.test(srv) &&
  /const sideDmg = Math\.round\(5 \* hitTimes( \* \(1 \+ wgTvBonus\))?\)/.test(srv) &&
  /shieldByLevel\(player, Math\.round\(totalDealt \* 0\.5\)\)/.test(srv));
report('B5 抱摔：位移3格 + 30%易伤 + 击晕 + 必暴 + 40盾 + 10%免伤',
  srv.includes('if (sDist < 1 || sDist > tvSlamReach)') &&
  srv.includes("type: 'vulnerable', duration: 2, ampPct: 0.3, source: 'tv_suplex'") &&
  /player\.guaranteedCrit = true;\s*const sShield = shieldByLevel\(player, 40\)/.test(srv) &&
  srv.includes("{ type: 'tvGuard', duration: 5, source: 'tv_suplex'"));
report('B6 受击次数统计 + 回合结转 + 快照',
  /tvHitsTakenThisTurn \+= 1;/.test(srv) &&
  srv.includes('nextPlayer.tvHitsTakenLastTurn = nextPlayer.tvHitsTakenThisTurn || 0;') &&
  (srv.match(/tvHitsTakenLastTurn: gp\.tvHitsTakenLastTurn \|\| 0/g) || []).length >= 2);
report('B7 免伤 effect 在 applyDamage 中真实结算',
  /type === 'tvGuard'[\s\S]{0,220}hpDamage \* 0\.9/.test(srv));
report('B8 AI 射程/优先级/主动释放分支',
  srv.includes("'tv_empower': 0, 'tv_grab': 4, 'tv_charged_fist': 3, 'tv_suplex': 3") &&
  srv.includes("'tv_charged_fist': 1, 'tv_suplex': 1, 'tv_grab': 2, 'tv_empower': 2") &&
  ["case 'tv_empower':", "case 'tv_grab':", "case 'tv_charged_fist':", "case 'tv_suplex':"].filter(s => (srv.match(new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length >= 2).length === 4);

/* ============ C. 前端表现 ============ */
report('C1 图标/名称/类型白名单',
  gm.includes("'tv_empower': '💪', 'tv_grab': '🌀', 'tv_charged_fist': '👊', 'tv_suplex': '🤼'") &&
  gm.includes("'tv_empower': '强化', 'tv_grab': '吸掌', 'tv_charged_fist': '蓄意轰拳', 'tv_suplex': '抱摔'") &&
  /isUltimate = \[[^\]]*'tv_suplex'[^\]]*\]/.test(gm) &&
  /isAOE = \[[^\]]*'tv_suplex'[^\]]*\]/.test(gm));
report('C2 三个选点技能进入目标选择流程并给出提示',
  /skillId === 'tv_grab' \|\| skillId === 'tv_charged_fist' \|\| skillId === 'tv_suplex'/.test(gm) &&
  gm.includes("skillId === 'tv_grab') hintText = '🌀【吸掌】") &&
  gm.includes("skillId === 'tv_charged_fist') hintText = '👊【蓄意轰拳】") &&
  gm.includes("skillId === 'tv_suplex') hintText = '🤼【抱摔】"));
report('C3 技能/普攻拳击音效已注册',
  gm.includes("case 'tv_charged_fist': AudioSystem.play('punch');") &&
  audio.includes("punch: 'sounds/punch.wav'") &&
  fs.existsSync(path.join(WWW, 'sounds', 'punch.wav')));
report('C4 TV-壹普攻改用拳音，不再播刀剑挥砍',
  gm.includes("_tvPuncher = !!(State.game && State.game.players") &&
  /if \(_tvPuncher\) \{\s*AudioSystem\.play\('punch'\);/.test(gm) &&
  /p\.characterId === 'tv_yi'/.test(gm));
report('C5 拳风/冲击环 CSS 与屏幕空间白名单',
  css.includes('.skill-beam.punch {') &&
  /@keyframes skillBeamPunch[\s\S]{0,300}scaleX\(0\) scaleY\(\.5\)/.test(css) &&
  css.includes('.skill-aoe-burst.punch {') &&
  /#effects-layer > \.skill-aoe-burst,/.test(css));

/* ================= 运行时 ================= */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
(function () {
  let s = 20261101 >>> 0;
  Math.random = function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
eval(srv);
const T = window.LocalGameServer._test;

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++) {
    for (let x = 0; x < state.board[y].length; x++) {
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
    }
  }
}
function mkFight(nFoes) {
  const players = [{ name: 'TV', characterId: 'tv_yi', character: T.buildPveAllyCharacter({ id: 'tv_yi', star: 3, potential: 0, level: 1 }) }];
  for (let i = 0; i < (nFoes || 1); i++) {
    players.push({ name: '敌' + i, characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) });
  }
  const room = { id: 'rv341', mode: 'pve', players, ready: {}, spectators: [], pve: { stageId: 't' } };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0];
  me.id = 'p0'; me.team = 0; me.isAI = false;
  state.players.slice(1).forEach((p, i) => { p.id = 'f' + i; p.team = 1; p.isAI = true; });
  room.players.forEach((p, i) => { p.id = state.players[i].id; });
  plainBoard(state);
  state.players.forEach(p => { p.hp = p.maxHp; });
  state.players.slice(1).forEach(p => { p.armor = 0; });
  state.currentPlayerIndex = 0;
  state.currentPlayerId = me.id;
  state.actionUsed = { move: false, attack: true, card: false, charge: false };
  return { room, state, me, foes: state.players.slice(1) };
}

/* R1：角色数值不被 1.5 倍率放大 */
{
  const { me } = mkFight(1);
  report('R1 TV-壹 PVE坦克血量翻倍 120血(v34.32坦克+20%)/4攻/2甲/距2',
    me.maxHp === 120 && me.hp === 120 && me.attack === 4 && me.armor === 2 && me.attackRange === 2,
    { hp: me.maxHp, atk: me.attack, armor: me.armor, range: me.attackRange });
}

/* R2：强化刷新普攻 + 必暴 */
{
  const { room, state, me } = mkFight(1);
  me.position = { x: 2, y: 2 };
  T.handleUseSkill(room, me, { skillId: 'tv_empower' });
  report('R2 强化立即刷新普攻并标记必暴',
    state.actionUsed.attack === false && me.guaranteedCrit === true,
    { attackUsed: state.actionUsed.attack, crit: me.guaranteedCrit });
}

/* R3：蓄意轰拳按上回合受击次数放大，并转护盾 */
{
  const { room, state, me, foes } = mkFight(2);
  me.position = { x: 2, y: 2 };
  foes[0].position = { x: 4, y: 2 };   // 正方向路径
  foes[1].position = { x: 4, y: 1 };   // 周围格
  me.tvHitsTakenLastTurn = 3;
  const shield0 = me.shield || 0;
  const hpFront0 = foes[0].hp, hpSide0 = foes[1].hp;
  T.handleUseSkill(room, me, { skillId: 'tv_charged_fist', targetX: 5, targetY: 2 });
  const dFront = hpFront0 - foes[0].hp;
  const dSide = hpSide0 - foes[1].hp;
  const shieldGain = (me.shield || 0) - shield0;
  report('R3 正面45伤/周围15伤 + 50%护盾',
    dFront === 45 && dSide === 15 && shieldGain === Math.round((45 + 15) * 0.5),
    { dFront, dSide, shieldGain });
}

/* R4：抱摔位移 + 易伤击晕 + 必暴 + 护盾 + 免伤 */
{
  const { room, state, me, foes } = mkFight(2);
  me.position = { x: 2, y: 2 };
  foes[0].position = { x: 4, y: 2 };
  foes[1].position = { x: 4, y: 4 };
  T.handleUseSkill(room, me, { skillId: 'tv_suplex', targetX: 3, targetY: 2 });
  const slammed = foes.filter(f => f.effects.some(e => e.type === 'vulnerable' && e.ampPct === 0.3) && f.effects.some(e => e.type === 'stun'));
  report('R4 抱摔位移3格 + 落点周2格易伤击晕',
    me.position.x === 3 && me.position.y === 2 && slammed.length === 1,
    { pos: me.position, slammed: slammed.map(f => f.id) });
  report('R5 抱摔后必暴 + 40盾 + 10%免伤5回合',
    me.guaranteedCrit === true && (me.shield || 0) >= 40 &&
    me.effects.some(e => e.type === 'tvGuard' && e.duration === 5),
    { crit: me.guaranteedCrit, shield: me.shield, guard: me.effects.filter(e => e.type === 'tvGuard') });
}

/* R6：吸掌拉回正反两方向目标，超过2个击晕 */
{
  const { room, state, me, foes } = mkFight(3);
  me.position = { x: 3, y: 3 };
  foes[0].position = { x: 5, y: 3 };  // 正方向
  foes[1].position = { x: 1, y: 3 };  // 反方向
  foes[2].position = { x: 6, y: 3 };
  T.handleUseSkill(room, me, { skillId: 'tv_grab', targetX: 5, targetY: 3 });
  const pulled = foes.filter(f => Math.abs(f.position.x - 3) + Math.abs(f.position.y - 3) === 1);
  const stunned = foes.filter(f => f.effects.some(e => e.type === 'stun' && e.source === 'tv_grab'));
  report('R6 吸掌拉回正反方向目标并击晕（>2）',
    pulled.length >= 2 && stunned.length === pulled.length,
    { pulled: pulled.map(f => f.position), stunned: stunned.length });
}

/* R7：免伤 effect 真实减伤 */
{
  const { room, state, me, foes } = mkFight(1);
  me.position = { x: 2, y: 2 }; foes[0].position = { x: 3, y: 2 };
  me.armor = 0; // 排除护甲干扰，单独验证 10% 免伤
  me.pveAllyDodgeRate = 0; // v34.25：关闭 PVE 我方 10% 闪避，避免精确伤害偶发
  me.effects.push({ type: 'tvGuard', duration: 5, source: 'test', label: 'test' });
  const hp0 = me.hp;
  T.applyDamage(me, 10, state, foes[0]);
  report('R7 10%免伤把10点伤害压到9点', hp0 - me.hp === 9, { lost: hp0 - me.hp });
}

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
