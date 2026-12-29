/**
 * v32.79 专项测试：村民国王「传承 / 权杖」友方目标技能 bug 修复
 *
 * 根因（v32.75 引入，v32.79 修复）：
 *  1) game.js useSkill 没有把 royal_scepter / heritage 放进任何选目标分支，
 *     直接走「其他技能直接使用」发出不带 targetId 的 use_skill；
 *     服务端 case 'heritage' 查不到目标 → 回「请选择一个友方单位」→ 技能放不出去。
 *  2) checkSkillPieceTarget 无条件拒绝自己 / 队友，即使进入选目标态也选不中合法目标。
 *  3) highlightSkillTargets 没有为友方棋子加 targetable（棋子层 pointer-events:none），手机触屏点不到。
 *  4) handleSkillUsedEvent 的 default 分支把增益目标当伤害目标，弹出「-undefined」+ 红色伤害光束。
 *  5) 服务端重复施放会把已累积的层数 / 不足 5 点的零头清零；客户端也拿不到层数，看不到传承在生效。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const b3CssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/battle-v3.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');

/* ==================== S 系列：静态链路 ==================== */
report('S1 版本 bump（local-server v81 / game v92 / battle-v3 v17 / sw 1.3.250）',
  htmlSrc.includes('local-server.js?v=195') && htmlSrc.includes('js/game.js?v=224') &&
  htmlSrc.includes('battle-v3.css?v=50') && swSrc.includes('1.3.250'));

report('S2 useSkill 增加友方目标分支且位于「直接释放」之前',
  gameSrc.includes('function isFriendlyTargetSkill(skillId)') &&
  gameSrc.includes("return skillId === 'royal_scepter' || skillId === 'heritage';") &&
  gameSrc.includes('if (isFriendlyTargetSkill(skillId)) {') &&
  gameSrc.indexOf('if (isFriendlyTargetSkill(skillId)) {') > 0 &&
  gameSrc.indexOf('if (isFriendlyTargetSkill(skillId)) {') < gameSrc.indexOf('// 其他技能直接使用') &&
  gameSrc.includes("State.actionMode = 'skill_target_piece';") &&
  gameSrc.includes('📜【传承】点击绿色高亮的友方单位（可点自己）'));

report('S3 checkSkillPieceTarget 允许友方/自身、拒绝敌方',
  gameSrc.includes('if (isFriendlyTargetSkill(State.skillTargetId)) {') &&
  gameSrc.includes("if (t.id !== me.id && !feSameTeam(t, me)) return { ok: false, reason: '⚔️ 请选择友方单位（可点自己）' };"));

report('S4 highlightSkillTargets 高亮自己与全部友军并补 targetable',
  gameSrc.includes('cellEl.classList.add(\'skill-range-ally\')') &&
  gameSrc.includes("piece.classList.add('ally-target')") &&
  gameSrc.includes("panel.classList.add('ally-target')") &&
  gameSrc.indexOf('if (isFriendlyTargetSkill(skillId)) {') < gameSrc.indexOf("if (isFriendlyTargetSkill(skillId)) {", gameSrc.indexOf('function highlightSkillTargets')) + 1);

report('S5 clearHighlights 清理新增高亮类',
  gameSrc.includes("'skill-range-danger', 'skill-range-ally'") &&
  gameSrc.includes("p.classList.remove('targetable', 'highlight', 'skill-target', 'ally-target')"));

report('S6 触屏坐标兜底与召唤物误点拦截',
  gameSrc.includes('请点击绿色高亮的友方棋子（可点自己）选择目标') &&
  gameSrc.includes('📜 该技能只能指定友方角色（可点自己）') &&
  gameSrc.includes('if (cellPiece) { onPieceClick(cellPiece.id); return; }'));

report('S7 增益技能不再走 default 伤害演出（无 -undefined）',
  gameSrc.includes("case 'heritage':") &&
  gameSrc.includes("showSkillFloatText(t.id, '📜传承·生效', 'heal')") &&
  gameSrc.includes("case 'royal_scepter':") &&
  gameSrc.includes("case 'emerald_splash':") &&
  gameSrc.includes("case 'kingdom':") &&
  gameSrc.indexOf("showSkillFloatText(t.id, '📜传承·生效', 'heal')") < gameSrc.indexOf('// 通用处理'));

report('S8 前端传承状态常显 + 叠层反馈',
  gameSrc.includes("case 'heritage_stack':") &&
  gameSrc.includes("icon: '📜', text: '传承'") &&
  gameSrc.includes('p.heritageActive || (p.heritageStacks || 0) > 0') &&
  gameSrc.includes('📜传承 '));

report('S9 服务端漏传 targetId 兜底选自身 + 重复施放保留层数',
  serverSrc.includes('const hgWant =') && serverSrc.includes('const rsWant =') &&
  serverSrc.includes('const hgWasActive = !!hgT._heritageActive;') &&
  serverSrc.includes('if (!hgWasActive) {') &&
  serverSrc.includes('保留原有'));

report('S10 服务端叠层不再要求 attacker 存在 + 广播 heritage_stack',
  serverSrc.includes('target._heritageActive && attacker !== target') &&
  serverSrc.includes("event: 'heritage_stack'") &&
  serverSrc.includes('const hgGain ='));

report('S11 broadcastGameState 两处快照下发 heritageActive / heritageStacks',
  (serverSrc.match(/heritageActive: !!gp\._heritageActive/g) || []).length === 2 &&
  (serverSrc.match(/heritageStacks: gp\._heritageStacks \|\| 0/g) || []).length === 2);

report('S12 battle-v3.css 友方绿色高亮样式',
  b3CssSrc.includes('.board-cell.skill-range-ally') &&
  b3CssSrc.includes('.piece.ally-target.targetable .piece-body') &&
  b3CssSrc.includes('@keyframes allyTargetPulse') &&
  b3CssSrc.includes('.player-panel.ally-target'));

report('S13 releaseSkillNow 的 piece 分支携带 targetId',
  gameSrc.includes('targetId: target.targetId,'));

/* ==================== U 系列：运行时 ==================== */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

function mkRoom() {
  const room = { id: 'r1', mode: '2v2', players: [{ name: '国王', characterId: 'villager_king' }, { name: '友', characterId: 'alex' }, { name: '敌', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], ally = state.players[1], foe = state.players[2];
  me.id = 1; ally.id = 2; foe.id = 3;
  me.characterId = 'villager_king'; me.character = T.createCharacterTemplate('villager_king');
  ally.characterId = 'alex'; ally.character = T.createCharacterTemplate('alex');
  foe.characterId = 'steve'; foe.character = T.createCharacterTemplate('steve');
  ally.isAI = true;
  me.team = 0; ally.team = 0; foe.team = 1;
  me.position = { x: 3, y: 3 };
  ally.position = { x: 4, y: 3 };
  foe.position = { x: 5, y: 3 };
  me.hp = me.maxHp; ally.hp = ally.maxHp; foe.hp = foe.maxHp;
  state.currentPlayerIndex = 0;
  return { room, state, me, foe, ally };
}

// 同步捕获 broadcastGameState / send 的消息（send 内部用 setTimeout，临时同步化）
function captureDuring(room, state, fn) {
  const msgs = [];
  const ws = { readyState: 1, onmessage: function (e) { try { msgs.push(JSON.parse(e.data)); } catch (_) {} } };
  room.players.forEach(function (p, i) { p.id = state.players[i].id; p.ws = ws; });
  const realST = global.setTimeout;
  global.setTimeout = function (f) { try { f(); } catch (_) {} return 0; };
  try { fn(); } finally { global.setTimeout = realST; }
  return msgs;
}

// U1 传承漏传 targetId → 兜底施加给自己
{
  const { room, state, me } = mkRoom();
  me._heritageActive = false;
  T.handleUseSkill(room, me, { skillId: 'heritage' });
  report('U1 传承不带 targetId → 默认施加给国王自己', me._heritageActive === true && (me._heritageStacks || 0) === 0,
    { active: me._heritageActive, stacks: me._heritageStacks });
}

// U2 重复施放不清空已有层数与零头
{
  const { room, state, me, ally } = mkRoom();
  T.handleUseSkill(room, me, { skillId: 'heritage', targetId: ally.id });
  ally._heritageStacks = 7; ally._heritagePool = 3; ally.damageAmp = 0.07;
  me.skillCooldowns.heritage = 0;
  T.handleUseSkill(room, me, { skillId: 'heritage', targetId: ally.id });
  report('U2 重申传承保留 7 层 / 3 点零头',
    ally._heritageActive === true && ally._heritageStacks === 7 && ally._heritagePool === 3 && Math.abs(ally.damageAmp - 0.07) < 1e-9,
    { stacks: ally._heritageStacks, pool: ally._heritagePool, amp: ally.damageAmp });
}

// U3 权杖漏传 targetId → 兜底治疗自己（不再报错）
{
  const { room, state, me } = mkRoom();
  me.hp = 10;
  const expect = 10 + Math.round(me.maxHp * 0.07);
  T.handleUseSkill(room, me, { skillId: 'royal_scepter' });
  report('U3 权杖不带 targetId → 默认治疗自己', me.hp === Math.min(me.maxHp, 10 + expect),
    { hp: me.hp, expectHeal: expect });
}

// U4 无来源伤害（地形 / DOT）也能叠传承
{
  const { room, state, ally } = mkRoom();
  ally._heritageActive = true; ally._heritageStacks = 0; ally._heritagePool = 0;
  ally.damageAmp = 0; ally.armor = 0; ally.defense = 0; ally.shield = 0;
  T.applyDamage(ally, 7, state, null, { room: room });
  report('U4 attacker=null 受7伤仍叠 1 层（+1% 增伤）',
    (ally._heritageStacks || 0) === 1 && Math.abs((ally.damageAmp || 0) - 0.01) < 1e-9,
    { stacks: ally._heritageStacks, amp: ally.damageAmp });
}

// U5 叠层时广播 heritage_stack，U6 快照带传承字段
{
  const { room, state, me, ally, foe } = mkRoom();
  T.handleUseSkill(room, me, { skillId: 'heritage', targetId: ally.id });
  ally.armor = 0; ally.defense = 0; ally.shield = 0;
  const msgs = captureDuring(room, state, function () {
    T.applyDamage(ally, 10, state, foe, { room: room });
  });
  // 注意协议层级：send 包装一层 → msg.data = { event, data: 共享快照 + 事件字段 }
  const stackEvt = msgs.find(m => m.type === 'game_update' && m.data && m.data.data && m.data.data.event === 'heritage_stack');
  const stackPayload = stackEvt ? stackEvt.data.data : null;
  report('U5 叠层广播 heritage_stack（gained / stacks / damageAmp）',
    !!stackPayload && stackPayload.gained === 2 && stackPayload.stacks === 2,
    stackPayload ? { gained: stackPayload.gained, stacks: stackPayload.stacks, amp: stackPayload.damageAmp } : { msgs: msgs.length });

  // v32.89：game_update 改为增量快照，只有首帧（或成员变化）才带完整 players。
  // 这里验证的是「快照字段定义」，重置缓存取全量基线即可（差分裁剪由 test_v3289_perf 覆盖）。
  room._ssCache = null;
  const snapMsgs = captureDuring(room, state, function () {
    T.broadcastGameState(room, { event: 'state_update' });
  });
  const snap = snapMsgs.find(m => m.type === 'game_update');
  const snapPayload = snap && snap.data && snap.data.data;
  const allySnap = snapPayload && (snapPayload.players || []).find(p => p.id === ally.id);
  report('U6 game_update 快照含 heritageActive / heritageStacks',
    !!allySnap && allySnap.heritageActive === true && allySnap.heritageStacks === 2,
    allySnap ? { active: allySnap.heritageActive, stacks: allySnap.heritageStacks } : null);
}

// U7 / U8 敌方目标必须被拒绝
{
  const { room, state, me, foe } = mkRoom();
  T.handleUseSkill(room, me, { skillId: 'heritage', targetId: foe.id });
  report('U7 传承指定敌人 → 不生效且不进冷却',
    !foe._heritageActive && !me.skillCooldowns.heritage, { foeActive: !!foe._heritageActive, cd: me.skillCooldowns.heritage || 0 });
}
{
  const { room, state, me, foe } = mkRoom();
  T.handleUseSkill(room, me, { skillId: 'royal_scepter', targetId: foe.id });
  report('U8 权杖指定敌人 → 不进冷却', !me.skillCooldowns.royal_scepter,
    { cd: me.skillCooldowns.royal_scepter || 0 });
}

/* ==================== 汇总 ==================== */
const pass = results.filter(r => r.ok).length;
console.log('\n==== ' + pass + '/' + results.length + ' 通过 ====');
if (pass !== results.length) {
  console.log('FAILED: ' + results.filter(r => !r.ok).map(r => r.name).join(' | '));
  process.exit(1);
}
