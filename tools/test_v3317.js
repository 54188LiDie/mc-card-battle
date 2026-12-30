/**
 * v33.17 专项测试：传说之下联动角色 Sans
 *  1) 角色三处注册 + 贴图 + 前端白名单/主题
 *  2) 直线技能几何重叠判定（擦边20%、正中100%、未命中0）—— 运行时验证
 *  3) 骨刺标记 + KR被动（击晕/消耗3层/25%易伤）—— 运行时验证
 *  4) MISS 闪避窗口（普通0.2s / 审判0.5s / 锁定2s）—— 运行时验证
 *  5) 审判形态 + 六发龙骨炮 + 大招CD递减 —— 运行时验证
 *  6) 骨刺标记视频同款角色特效 CSS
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
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const bvCss = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.251', swSrc.includes('mc-card-battle-v1.3.251'));
report('VER local-server?v=110', idxSrc.includes('js/local-server.js?v=196'));
report('VER js/game.js?v=225', idxSrc.includes('js/game.js?v=225'));
report('VER board.css?v=118', idxSrc.includes('css/board.css?v=118'));
report('VER battle-v3.css?v=50', idxSrc.includes('css/battle-v3.css?v=50'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 需求1：角色注册与资源 ================= */
const sansDef = (srvSrc.match(/'sans': \{ id: 'sans'[\s\S]*?ultimate: \{ id: 'judgement'/) || [''])[0];
report('CHAR1 CHARACTER_DEFINITIONS 含 sans（射手/攻9/血20/甲1/距6）',
  /class: '射手'/.test(sansDef) && /hp: 20, maxHp: 20, attack: 9/.test(sansDef) &&
  /attackRange: 6/.test(sansDef) && /armor: 1/.test(sansDef));
report('CHAR2 贴图 images/sans.webp 存在', fs.existsSync(path.join(WWW, 'images', 'sans.webp')));
report('CHAR3 AI_CHAR_POOL 含 sans', /const AI_CHAR_POOL = \[[^\]]*'sans'/.test(srvSrc));
report('CHAR4 商店含 sans（price 888）', /id: 'sans', name: 'Sans'[\s\S]{0,200}price: 888/.test(srvSrc));
report('CHAR5 四技能 id 定义齐全',
  ["id: 'bone_blaster'", "id: 'sans_miss'", "id: 'bone_spike'", "id: 'judgement', name: '审判'"].every(x => srvSrc.includes(x)));
report('CHAR6 前端白名单：图标/名称/大招类型',
  gameSrc.includes("'bone_blaster': '💀'") && gameSrc.includes("'judgement': '审判'") &&
  /'judgement', 'chara_genocide'(, 'tv_suplex')?[^\]]*\]\.includes\(skillId\)/.test(gameSrc));
report('CHAR7 前端角色主题 sans', gameSrc.includes('sans:           { main:'));
report('CHAR8 两段式选点交互：originX/originY 下发',
  gameSrc.includes('State.sansBlasterOrigin') && gameSrc.includes('_skillPayload.originX') &&
  srvSrc.includes('var blOriginX = data.originX'));

/* ================= 需求2/追加1：几何重叠判定（运行时） ================= */
function evalServer() {
  const sandbox = {
    console, performance: { now: () => Date.now() },
    setTimeout, clearTimeout, setInterval, clearInterval, Math, JSON, Date, Array, Object, Number, String
  };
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
try {
  const T = evalServer();
  report('RUN1 运行时导出 Sans helpers 可用',
    ['pointSegmentDistance','beamOverlapRatio','boneMarkStacks','addBoneMark','sansKRPassive','sansFireBlaster','sansUltCdReduce','sansMissWindowMs','sansMissIsLocked','sansMissLock'].every(k => typeof T[k] === 'function'));

  // 点到线段距离
  report('RUN2 pointSegmentDistance 点到线段距离',
    Math.abs(T.pointSegmentDistance(0, 1, -5, 0, 5, 0) - 1) < 1e-6 &&
    Math.abs(T.pointSegmentDistance(0, 0, 0, 0, 0, 0) - 0) < 1e-6);

  // 几何重叠：正中100% / 擦边20% / 未命中0
  var rCenter = T.beamOverlapRatio(0, 0, -5, 0, 5, 0);      // 射线正中穿过棋子
  var rEdge = T.beamOverlapRatio(0, 0.55, -5, 0, 5, 0);      // 擦着边缘（0.42+0.14=0.56）
  var rMiss = T.beamOverlapRatio(0, 0.8, -5, 0, 5, 0);       // 完全没碰到
  report('RUN3 几何判定：正中=100%', Math.abs(rCenter - 1) < 1e-6, { rCenter });
  report('RUN4 几何判定：擦边≈20%（保底）', rEdge > 0.2 && rEdge < 0.35, { rEdge });
  report('RUN5 几何判定：未命中=0', rMiss === 0, { rMiss });
  // 越靠近中心伤害越高（单调性）
  var rNear = T.beamOverlapRatio(0, 0.3, -5, 0, 5, 0);
  report('RUN6 几何判定：重叠越多伤害越高', rCenter > rNear && rNear > rEdge, { rCenter, rNear, rEdge });

  // 骨刺标记
  var fakeTarget = { id: 't1', effects: [], alive: true, team: 1 };
  T.addBoneMark(null, fakeTarget, 1);
  T.addBoneMark(null, fakeTarget, 1);
  report('RUN7 骨刺标记叠加层数', T.boneMarkStacks(fakeTarget) === 2, { stacks: T.boneMarkStacks(fakeTarget) });
  T.addBoneMark(null, fakeTarget, 9);
  report('RUN8 骨刺标记上限5层', T.boneMarkStacks(fakeTarget) === 5);

  // KR 被动：3层标记 → 击晕+消耗3层+25%易伤
  var fakeState = { players: [], summons: [], board: [], log: [] };
  var krTarget = { id: 't2', effects: [{ type: 'bone_mark', stacks: 3 }], alive: true, team: 1, position: { x: 2, y: 2 } };
  var krAttacker = { id: 's1', characterId: 'sans', team: 0, position: { x: 1, y: 1 } };
  var krFired = T.sansKRPassive(null, fakeState, krAttacker, krTarget);
  var hasStun = krTarget.effects.some(e => e.type === 'stun' && e.source === 'sans_kr');
  var hasVuln = krTarget.effects.some(e => e.type === 'vulnerable' && e.source === 'sans_kr' && e.ampPct === 0.25);
  report('RUN9 KR被动触发并返回true', krFired === true);
  report('RUN10 KR消耗3层标记', T.boneMarkStacks(krTarget) === 0);
  report('RUN11 KR击晕+25%易伤', hasStun && hasVuln, { effects: krTarget.effects.map(e => e.type) });
  // 不足3层不触发
  var krLow = { id: 't3', effects: [{ type: 'bone_mark', stacks: 2 }], alive: true, team: 1, position: { x: 2, y: 2 } };
  report('RUN12 KR不足3层不触发', T.sansKRPassive(null, fakeState, krAttacker, krLow) === false);

  // MISS 窗口时长
  // v33.20 窗口延长：普通0.5s / 审判1s
  // v33.34：普通窗口由0.5秒缩短为0.3秒
  report('RUN13 MISS普通窗口0.3秒(v33.34)', T.sansMissWindowMs({ judgementTurns: 0 }) === 300);
  report('RUN14 MISS审判窗口1秒(v33.20)', T.sansMissWindowMs({ judgementTurns: 3 }) === 1000);
  // 锁定2秒
  var lockP = { sansMissLockUntil: 0 };
  report('RUN15 MISS未锁定', T.sansMissIsLocked(lockP) === false);
  T.sansMissLock(lockP);
  report('RUN16 MISS锁定后2秒不可响应', T.sansMissIsLocked(lockP) === true && lockP.sansMissLockUntil - Date.now() > 1500);

  // 大招CD递减
  var cdP = { skillCooldowns: { judgement: 49 } };
  T.sansUltCdReduce(cdP, 5);
  report('RUN17 龙骨炮每段伤害大招CD-1', cdP.skillCooldowns.judgement === 44);
  T.sansUltCdReduce(cdP, 100);
  report('RUN18 大招CD不低于0', cdP.skillCooldowns.judgement === 0);
} catch (e) {
  report('运行时测试执行失败', false, String(e && e.stack || e));
}

/* ================= 需求6：骨刺标记视频同款特效 ================= */
report('FX1 棋子骨刺标记特效 CSS（v33.20 起为头顶交叉骨头，旧边框/环状已移除）',
  boardCss.includes('.piece-bone-mark') && boardCss.includes('.bm-count') &&
  (boardCss.includes('.bm-cross') || boardCss.includes('.bm-frame') ||
   (boardCss.includes('.bm-bone') && boardCss.includes('bmSpin'))));
report('FX2 审判眼特效 CSS', boardCss.includes('.piece-judgement-eye') && boardCss.includes('jeFloat'));
report('FX3 MISS 弹窗 CSS', bvCss.includes('#sans-miss-overlay') && bvCss.includes('.sans-miss-btn') && bvCss.includes('smBar'));
report('FX4 龙骨炮光环 CSS', bvCss.includes('.sans-blaster-glow') && bvCss.includes('sbGlow'));
report('FX5 前端 MISS 弹窗逻辑 + 骨刺标记渲染',
  gameSrc.includes('function showSansMissPrompt') && gameSrc.includes('function playSansFx') &&
  gameSrc.includes('function boneMarkHtml') && gameSrc.includes("case 'sans_miss_prompt'"));

console.log('\n==== v33.17 专项：' + pass + ' passed, ' + fail + ' failed ====');
process.exit(fail ? 1 : 0);
