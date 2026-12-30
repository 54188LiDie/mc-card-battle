/**
 * v33.28 专项测试：Chara 双段改为「点按=一段 / 长按=二段」
 *  - 服务端按 data.stage 判定真刀/旋刀段数，不再依赖回合内点击次数翻转
 *  - 无 stage 时回退到翻转状态（AI / 旧调用兼容）
 *  - CD 按实际释放段数（一段1 / 二段2）
 *  - 前端：按钮点按传 stage1、长按传 stage2，选点/高亮/提示/发包贯穿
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

const srvSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.251', swSrc.includes('mc-card-battle-v1.3.251'));
report('VER local-server.js?v=196', idxSrc.includes('js/local-server.js?v=196'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 静态：服务端 stage 优先 ================= */
report('S1 真刀按 data.stage 判定（含回退）',
  srvSrc.includes("var cbStage = (data.stage === 1 || data.stage === 2) ? data.stage : (player.charaBladeStage || 1)"));
report('S2 旋刀按 data.stage 判定（含回退）',
  srvSrc.includes("var csStage = (data.stage === 1 || data.stage === 2) ? data.stage : (player.charaSpinStage || 1)"));
report('S3 CD 仍按翻转后阶段（一段1/二段2）',
  srvSrc.includes("cd = (player.charaBladeStage === 2) ? 1 : 2") &&
  srvSrc.includes("cd = (player.charaSpinStage === 2) ? 1 : 2"));

/* ================= 静态：前端点按/长按绑定 ================= */
report('F1 useSkill 接收 stage 并记录 charaCastStage',
  gameSrc.includes('function useSkill(skillId, stage)') &&
  gameSrc.includes("State.charaCastStage = (skillId === 'chara_true_blade' || skillId === 'chara_spin_blade')"));
report('F2 点按传一段 / 长按传二段',
  gameSrc.includes("btn.onclick = () => useSkill(ability.id, isCharaDual ? 1 : undefined)") &&
  /isCharaDual \? \(function\(\) \{ (?:vibrateDevice\(18\); )?useSkill\(ability\.id, 2\); \}\)/.test(gameSrc));
report('F3 按钮固定标注点①长②',
  gameSrc.includes("if (isCharaDual) shownName += '·点①长②'"));
report('F4 选点白名单旋刀按本次 stage 判定',
  gameSrc.includes("skillId === 'chara_spin_blade' && (State.charaCastStage || 1) === 2"));
report('F5 选点发包携带 stage',
  gameSrc.includes('_skillPayload.stage = State.charaCastStage'));
report('F6 旋刀一段直接释放也携带 stage',
  gameSrc.includes("if (skillId === 'chara_spin_blade' && State.charaCastStage)"));
report('F7 真刀提示标注点按/长按',
  gameSrc.includes('【真刀·一段｜点按】点击棋盘') && gameSrc.includes('【真刀·二段｜长按】点击棋盘'));
report('F8 高亮距离按本次 stage（二段5格）',
  gameSrc.includes("skillId === 'chara_true_blade' && (State.charaCastStage || 1) === 2 ? 5 : 4"));

/* ================= 静态：大招斩击分批节奏 ================= */
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
report('F9 屠杀斩击分批 plan（每批2/1道，共12道）',
  srvSrc.includes('var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]') &&
  srvSrc.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS')); // v33.34: 300→500
report('F10 斩击动画缩短以匹配0.3秒批间隔',
  bcss.includes('.chara-random-slash {') && bcss.includes('animation: charaRandomSlash .28s'));

/* ================= 运行时 ================= */
function evalServer() {
  global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
  global.window = global; global.self = global;
  global.document = {
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
    addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
  };
  eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
  return window.LocalGameServer._test;
}

(async function () {
  const T = evalServer();
  const defs = global.window.LocalGameServer._test.CHARACTER_DEFINITIONS ||
    (global.window.CHARACTER_DEFINITIONS || {});
  const def = defs.chara;
  const mkPlayer = function (id, x, y, team) {
    return {
      id: id, name: id, characterId: 'chara', character: def, alive: true,
      hp: 45, maxHp: 45, armor: 1, attack: 5, team: team || 0,
      skillCooldowns: {}, effects: [], position: { x: x, y: y },
      damageDealt: 0, isAI: false, level: 1, hand: [], deck: [], discardPile: [], gold: 0,
      __noSkillCrit: true // v34.04 关闭技能暴击，保持精确伤害断言
    };
  };
  function makeRoom() {
    const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ passable: true })));
    const chara = mkPlayer('c1', 1, 1, 0);
    const foe = mkPlayer('f1', 2, 1, 1);
    foe.armor = 0;
    const st = { started: true, board: board, players: [chara, foe], summons: [], log: [],
      turn: 1, turnProgress: 4, currentPlayerIndex: 0, currentPlayerId: chara.id,
      actionUsed: {}, pendingSansMiss: null };
    const room = { id: 'r_chara328', players: [chara, foe], state: st };
    const wsStub = { readyState: 1, sent: [] };
    wsStub.onmessage = function (ev) {
      try { wsStub.sent.push(JSON.parse(ev.data)); } catch (e) {}
    };
    chara.ws = wsStub;
    return { room, chara, foe };
  }

  // U1 点按一段：显式 stage=1，即便内部 stage 被人为设成 2 也按一段放（5伤、红刀、CD1）
  {
    const { room, chara, foe } = makeRoom();
    chara.charaBladeStage = 2; // 故意制造与输入冲突的翻转状态
    T.handleUseSkill(room, chara, { skillId: 'chara_true_blade', targetX: 4, targetY: 1, stage: 1 });
    report('U1 点按 stage=1 覆盖翻转状态→一段6伤红刀CD1（v33.95 5→6）',
      foe.hp === 39 && T.charaMarkCount(foe, 'red') === 1 && chara.skillCooldowns.chara_true_blade === 1,
      { hp: foe.hp, red: T.charaMarkCount(foe, 'red'), cd: chara.skillCooldowns.chara_true_blade });
  }

  // U2 长按二段：显式 stage=2，即便内部 stage=1 也按二段放（8伤+红刀/落点前方，CD2）
  // 注：chara(1,1)→foe(2,1) 相邻，二段位移被敌人阻挡停在原地，但伤害与CD按二段结算
  {
    const { room, chara, foe } = makeRoom();
    chara.charaBladeStage = 1;
    T.handleUseSkill(room, chara, { skillId: 'chara_true_blade', targetX: 4, targetY: 1, stage: 2 });
    report('U2 长按 stage=2 覆盖翻转状态→二段9伤CD2（v33.95 8→9）',
      foe.hp === 36 && T.charaMarkCount(foe, 'red') === 1 && chara.skillCooldowns.chara_true_blade === 2,
      { hp: foe.hp, red: T.charaMarkCount(foe, 'red'), cd: chara.skillCooldowns.chara_true_blade });
  }

  // U3 旋刀点按一段：stage=1 直接身边AOE（6伤白刀），无需 targetX/Y
  {
    const { room, chara, foe } = makeRoom();
    chara.charaSpinStage = 2; // 故意冲突
    T.handleUseSkill(room, chara, { skillId: 'chara_spin_blade', stage: 1 });
    report('U3 旋刀 stage=1 → 一段7伤白刀CD1（v33.95 6→7，无需选点参数）',
      foe.hp === 38 && T.charaMarkCount(foe, 'white') === 1 && chara.skillCooldowns.chara_spin_blade === 1,
      { hp: foe.hp, white: T.charaMarkCount(foe, 'white'), cd: chara.skillCooldowns.chara_spin_blade });
  }

  // U4 旋刀长按二段：stage=2 走投掷判定（需 targetX/Y，2×距离伤害）
  {
    const { room, chara, foe } = makeRoom();
    chara.charaSpinStage = 1;
    T.handleUseSkill(room, chara, { skillId: 'chara_spin_blade', targetX: 4, targetY: 1, stage: 2 });
    report('U4 旋刀 stage=2 → 二段投掷（2×距离=2伤）CD2',
      foe.hp === 43 && chara.skillCooldowns.chara_spin_blade === 2,
      { hp: foe.hp, cd: chara.skillCooldowns.chara_spin_blade });
  }

  // U5 回退兼容：无 stage 时按 charaBladeStage 翻转（AI/旧调用）
  {
    const { room, chara, foe } = makeRoom();
    chara.charaBladeStage = 2;
    T.handleUseSkill(room, chara, { skillId: 'chara_true_blade', targetX: 4, targetY: 1 });
    report('U5 无stage回退→按charaBladeStage=2放二段（v33.95 8→9）',
      foe.hp === 36 && chara.skillCooldowns.chara_true_blade === 2,
      { hp: foe.hp, cd: chara.skillCooldowns.chara_true_blade });
  }

  // U6 大招斩击分批：标记→蓄力→推进回合，捕获12道斩击的 delay 序列
  {
    const { room, chara, foe } = makeRoom();
    foe.position = { x: 2, y: 1 }; foe.hp = 60; foe.maxHp = 60; room.state.turnProgress = 4;
    T.handleUseSkill(room, chara, { skillId: 'chara_genocide', targetX: 2, targetY: 1 });
    chara.ws.sent.length = 0; // 清空释放阶段事件，只抓结算时的斩击
    room.state.turnProgress = 5;
    T.processPendingCharaGenocide(room, room.state);
    await new Promise(r => setTimeout(r, 30)); // send 走 onmessage 的 5ms setTimeout 异步分发
    const delays = chara.ws.sent
      .filter(e => e.type === 'fx_event' && e.data && e.data.event === 'chara_slash' && e.data.source === 'genocide')
      .map(e => e.data.delay);
    // v33.69 大招提速：12 道严格逐段，每 200ms 一道，每道只显示一次特效
    const expected = [0, 200, 400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200];
    report('U6 大招12道斩击逐段delay（v33.69 0.2秒间隔、每次一道）',
      JSON.stringify(delays) === JSON.stringify(expected) &&
      foe.effects.some(e => e.type === 'root'),
      { delays, hp: foe.hp, root: foe.effects.some(e => e.type === 'root') });
  }

  console.log('\n========== v33.28 点按/长按+斩击分批 专项: ' + pass + ' PASS / ' + fail + ' FAIL ==========');
  process.exit(fail > 0 ? 1 : 0);
})();
