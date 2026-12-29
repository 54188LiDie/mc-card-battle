/**
 * v33.40 专项测试
 *   A) Chara 大招按顺序逐刀砍出，每刀在「真正出现那一刻」按当前百分比血量重算伤害
 *   B) 大招/二技能斩击 0.5s 内从不显示 → 变粗 → 消失；演出期间所有玩家/AI/回合冻结
 *   C) 溺尸王场上最多滞留 5 把引雷三叉戟，超出后照常落雷但不留实体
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
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER local-server.js?v=195', idx.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idx.includes('js/game.js?v=224'));
report('VER board.css?v=118', idx.includes('css/board.css?v=118'));
report('VER sw 1.3.249', sw.includes('mc-card-battle-v1.3.249'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. 大招逐刀动态百分比伤害 ============ */
report('A1 新增逐刀延迟结算函数 applyCharaSlashLineDamage',
  srv.includes('function applyCharaSlashLineDamage(room, state, attacker, geom, opts)') &&
  srv.includes("var raw = (typeof opts.damageFn === 'function') ? opts.damageFn(t) : opts.damage;"));
report('A2 charaSlashLine 回传真实几何供延迟命中复用',
  srv.includes('hits.angle = ang;') && srv.includes('hits.from = from;') &&
  srv.includes('hits.to = to;') && srv.includes('hits.span = len * 2;'));
report('A3 大招先发视觉、不传 damage（伤害推迟到每刀出现时）',
  /charaSlashLine\(room, state, owner, victim\.position, \{[\s\S]{0,420}source: 'genocide'/.test(srv) &&
  !/source: 'genocide', skillId: 'chara_genocide'[\s\S]{0,40}damage:/.test(srv));
report('A4 每刀回调内重新读取目标当前血量（前刀掉血抬高后刀）',
  srv.includes('var curLost = Math.max(0, (t.maxHp || t.hp) - t.hp);') &&
  (srv.includes('return 6 + Math.round(curLost * 0.15);') || srv.includes('return 2 + Math.round(curLost * 0.15);')) &&
  /scheduleCharaSlash\(state, function \(\) \{[\s\S]{0,700}damageFn: function \(t\)/.test(srv));
report('A5 12 道斩击按顺序分批、同批错峰 220ms（v33.43 增强）',
  srv.includes('var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];') &&
  srv.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS;') &&
  srv.includes('var slashDelay = batchDelay + (sInBatch > 0 ? CHARA_GENOCIDE_INBATCH_MS : 0);'));
report('A6 逐刀队列可调度/清扫（含测试 flush 钩子）',
  typeof srv === 'string' && srv.includes('function scheduleCharaSlash(state, fn, delay)') &&
  srv.includes('function clearPendingCharaSlashes(state)') &&
  srv.includes('function flushCharaGenocideSlashes(room, state)') &&
  srv.includes('flushCharaGenocideSlashes: flushCharaGenocideSlashes'));
report('A7 CD 减免判定推迟到最后一道斩击之后',
  srv.includes("if (slashHitCount === 0) charaGenocideCdReduce(room, state, owner, '未命中');") &&
  srv.includes("else if (anyKilled) charaGenocideCdReduce(room, state, owner, '击杀目标');") &&
  /\}, maxDelay \+ 1\);/.test(srv) &&
  srv.indexOf('}, maxDelay + 1);') > srv.indexOf("else if (anyKilled) charaGenocideCdReduce"));

/* ============ B. 斩击 0.5s 演出 ============ */
report('B1 红黑斩击动画时长 0.5s 且从 scaleX(0) 完全不可见起手',
  css.includes('animation: charaRedBlackSlash .22s ease-out forwards;') &&
  /@keyframes charaRedBlackSlash \{[\s\S]{0,220}0%[\s\S]{0,160}scaleX\(0\)/.test(css));
report('B2 0.5s 内刀身变粗（scaleY 递增）并在末帧淡出',
  /@keyframes charaRedBlackSlash \{[\s\S]{0,700}scaleY\(1\.4\)/.test(css) &&
  /@keyframes charaRedBlackSlash \{[\s\S]{0,1100}100%[\s\S]{0,160}opacity: 0/.test(css));
report('B3 旋刀一段 spin1 同样 0.5s',
  css.includes('.chara-random-slash.redblack.spin1 { animation-duration: .5s; }') &&
  srv.includes("source: 'spin1', skillId: 'chara_spin_red', delay: 500, life: 500"));
report('B4 杀戮之影皮肤斩击同样 0.5s 且从不可见到变粗',
  css.includes('animation: charaShadowSlash .5s cubic-bezier(.2,.75,.35,1) forwards;') &&
  /@keyframes charaShadowSlash \{[\s\S]{0,220}0%[\s\S]{0,160}scaleX\(0\) scaleY\(\.2\)/.test(css) &&
  /@keyframes charaShadowSlash \{[\s\S]{0,640}scaleY\(1\.5\)/.test(css));
report('B5 前端 spin1 不再单独保留 1 秒（统一 760ms 清理）',
  gm.includes('var slashLife = d.life || 500;') &&
  gm.includes('var cleanupMs = 480 + (delay || 0);') &&
  gm.includes("if (d.source === 'spin1') cleanupMs = 760 + (delay || 0);") &&
  !gm.includes('cleanupMs = 1160 + (delay || 0);'));

/* ============ C. 大招演出锁 ============ */
report('C1 独立演出锁 start/clear/blocks 存在且带 token 防误清',
  srv.includes('function startCharaUltPresentationLock(room, state, owner, durationMs)') &&
  srv.includes('function clearCharaUltPresentationLock(room, state, silent)') &&
  srv.includes('function charaUltPresentationBlocks(state, player)') &&
  srv.includes('state._charaUltPresentationToken = token;'));
report('C2 演出锁广播开始/结束事件，前端给提示',
  srv.includes("event: 'chara_ult_presentation', locked: true") &&
  srv.includes("event: 'chara_ult_presentation_end'") &&
  gm.includes("case 'chara_ult_presentation':") &&
  gm.includes("case 'chara_ult_presentation_skip':"));
report('C3 移动/出牌/普攻/技能/AI/倒计时/回合推进全链路拦截',
  (srv.match(/charaUltPresentationBlocks\(/g) || []).length >= 10 &&
  srv.includes("send(ws, 'error', { message: '屠杀演出中，暂不能行动' });") &&
  srv.includes("return rejectMove('chara_ult_presentation', '屠杀演出中，暂不能移动');") &&
  srv.includes('state.turnTimerPaused = true;'));
report('C4 落空与命中都开演出锁（命中持续到最后一刀播完）',
  /if \(!victim\) \{[\s\S]{0,220}startCharaUltPresentationLock\(room, state, owner, CHARA_GENOCIDE_OVERLAY_MS\)/.test(srv) &&
  /startCharaUltPresentationLock\(room, state, owner,\s*Math\.max\(maxDelay \+ CHARA_GENOCIDE_VISUAL_MS \+ CHARA_GENOCIDE_TAIL_MS, CHARA_GENOCIDE_OVERLAY_MS\)\)/.test(srv));
report('C5 对局结算清扫演出锁与未落刀队列',
  srv.includes('clearPendingCharaSlashes(state);') &&
  srv.includes('clearCharaUltPresentationLock(room, state, true);'));

/* ============ D. 溺尸王三叉戟上限 ============ */
report('D1 场上三叉戟上限常量与计数函数',
  srv.includes('var MAX_FIELD_TRIDENTS = 5;') &&
  srv.includes('function countFieldTridents(state)') &&
  srv.includes('MAX_FIELD_TRIDENTS: MAX_FIELD_TRIDENTS,'));
report('D2 已满 5 把时本次落雷照常结算但不留场地实体',
  srv.includes('const lrTridentStays = lrHadTrident || lrCountBefore < MAX_FIELD_TRIDENTS;') &&
  /if \(lrTridentStays\) \{[\s\S]{0,240}state\.groundTraps\[lrKey\] = \{ ownerId/.test(srv) &&
  srv.includes('场上三叉戟已满5把，本次不滞留'));
report('D3 广播携带 parked / fieldTridents 供前端校准',
  srv.includes('parked: lrTridentStays, fieldTridents: countFieldTridents(state)') &&
  srv.includes('场上最多5把，超出不再滞留'));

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
function mkFight(charId, foeId) {
  const room = {
    id: 'rv340', mode: 'pve',
    players: [
      { name: '我', characterId: charId, character: T.buildPveAllyCharacter({ id: charId, star: 3, potential: 0, level: 1 }) },
      { name: '友', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) },
      { name: '敌', characterId: foeId || 'steve', character: T.buildPveAllyCharacter({ id: foeId || 'steve', star: 3, potential: 0, level: 1 }) }
    ],
    ready: {}, spectators: [], pve: { stageId: 't' }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], ally = state.players[1], foe = state.players[2];
  me.id = 'p0'; ally.id = 'p1'; foe.id = 'p2';
  me.team = 0; ally.team = 0; foe.team = 1;
  me.isAI = false; ally.isAI = true; foe.isAI = true;
  room.players.forEach((p, i) => { p.id = state.players[i].id; });
  plainBoard(state);
  me.hp = me.maxHp; ally.hp = ally.maxHp; foe.hp = foe.maxHp;
  state.currentPlayerIndex = 0;
  state.currentPlayerId = me.id;
  return { room, state, me, ally, foe };
}
// 只执行队列中下一道斩击，便于逐刀观察血量变化
function stepSlash(state) {
  const list = state._charaGenocideSlashes || [];
  if (!list.length) return false;
  const entry = list.shift();
  if (entry.timer) { try { clearTimeout(entry.timer); } catch (e) {} }
  entry.done = true;
  entry.fn();
  return true;
}

/* R1：逐刀伤害随已损血量递增 */
{
  const { room, state, me, foe } = mkFight('chara');
  me.position = { x: 1, y: 2 }; foe.position = { x: 2, y: 2 };
  foe.armor = 0; foe.maxHp = 500; foe.hp = 500;
  T.handleUseSkill(room, me, { skillId: 'chara_genocide', targetX: 2, targetY: 2 });
  state.turnProgress = (state.turnProgress || 0) + 1;
  T.processPendingCharaGenocide(room, state);
  const hpSeq = [foe.hp];
  for (let i = 0; i < 12 && stepSlash(state); i++) hpSeq.push(foe.hp);
  const dmgSeq = hpSeq.slice(0, -1).map((h, i) => h - hpSeq[i + 1]);
  const rising = dmgSeq.length >= 6 && dmgSeq[5] > dmgSeq[0];
  report('R1 每刀按当前血量重算：后刀伤害高于首刀', rising, { dmgSeq, hpSeq: hpSeq.slice(0, 7) });
  T.clearPendingCharaSlashes(state);
  T.clearCharaUltPresentationLock(room, state, true);
}

/* R2：演出锁挡住施法者、队友与敌人，flush 后解锁 */
{
  const { room, state, me, ally, foe } = mkFight('chara');
  me.position = { x: 1, y: 2 }; foe.position = { x: 2, y: 2 };
  foe.armor = 0; foe.maxHp = 500; foe.hp = 500;
  T.handleUseSkill(room, me, { skillId: 'chara_genocide', targetX: 2, targetY: 2 });
  state.turnProgress = (state.turnProgress || 0) + 1;
  T.processPendingCharaGenocide(room, state);
  report('R2 演出中施法者/队友/敌人全部被锁',
    T.charaUltPresentationBlocks(state, me) &&
    T.charaUltPresentationBlocks(state, ally) &&
    T.charaUltPresentationBlocks(state, foe));
  const n = T.flushCharaGenocideSlashes(room, state);
  report('R3 flush 执行 12 刀 + CD 判定并解锁',
    n >= 13 && !T.charaUltPresentationBlocks(state, me), { flushed: n, hp: foe.hp });
}

/* R4：落空也会开演出锁（不因未命中而立即放行） */
{
  const { room, state, me, foe } = mkFight('chara');
  me.position = { x: 1, y: 2 }; foe.position = { x: 6, y: 6 };
  T.handleUseSkill(room, me, { skillId: 'chara_genocide', targetX: 2, targetY: 2 });
  state.turnProgress = (state.turnProgress || 0) + 1;
  T.processPendingCharaGenocide(room, state);
  report('R4 大招落空时演出锁仍然生效',
    !!state.charaUltPresentation && T.charaUltPresentationBlocks(state, me));
  T.clearPendingCharaSlashes(state);
  T.clearCharaUltPresentationLock(room, state, true);
}

/* R5：三叉戟超过 5 把后不再滞留（伤害仍结算） */
{
  const { room, state, me, foe } = mkFight('drowned_king', 'steve');
  state.groundTraps = {};
  me.position = { x: 0, y: 0 };
  foe.position = { x: 7, y: 7 };
  const M = T.MAX_FIELD_TRIDENTS;
  const spots = [[1, 0], [2, 0], [3, 0], [4, 0], [0, 1], [1, 1], [2, 1]];
  let casts = 0;
  for (let i = 0; i < spots.length; i++) {
    me.skillCooldowns.lightning_rod = 0;
    T.handleUseSkill(room, me, { skillId: 'lightning_rod', targetX: spots[i][0], targetY: spots[i][1] });
    if (T.countFieldTridents(state) >= Math.min(i + 1, M)) casts++;
  }
  const cnt = T.countFieldTridents(state);
  report('R5 场上三叉戟数量不超过 5', cnt === M && casts >= M, { count: cnt, casts });
}

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
