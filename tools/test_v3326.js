/**
 * v33.26 专项测试：Chara（传说之下联动·刺客）
 *  - 角色三处注册、技能/大招/被动、红白标记、随机角度全路径斩击
 *  - 大招蓄力一个大回合、禁锢12段、刷新一二技能CD
 *  - 视频同款圆形技能UI与特效、版本断言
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
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const vcss = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const img = path.join(WWW, 'images', 'chara.jpg');

/* ================= 版本 & 资源 ================= */
report('VER SW v1.3.251', swSrc.includes('mc-card-battle-v1.3.251'));
report('VER local-server.js?v=196', idxSrc.includes('js/local-server.js?v=196'));
report('VER js/game.js?v=225', idxSrc.includes('js/game.js?v=225'));
report('VER board.css?v=118 / battle-v3.css?v=50',
  idxSrc.includes('css/board.css?v=118') && idxSrc.includes('css/battle-v3.css?v=50'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));
report('RES Chara 贴图已导入', fs.existsSync(img) && fs.statSync(img).size > 20000);

/* ================= 服务端注册 ================= */
report('SRV1 角色定义：攻5血45甲1距2',
  /'chara': \{ id: 'chara'/.test(srvSrc) && srvSrc.includes('hp: 45, maxHp: 45, attack: 5') &&
  srvSrc.includes('armor: 1, skill: \'真刀\''));
report('SRV2 三处注册（AI池+商店）',
  /'villager_king', 'sans', 'chara'(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(srvSrc) &&
  srvSrc.includes("{ id: 'chara', name: 'Chara', rarity: 'legendary', icon: '🗡️', price: 888"));
report('SRV3 四技能ID与阶段/CD',
  ["case 'chara_true_blade'", "case 'chara_spin_blade'", "case 'chara_slash_combo'", "case 'chara_genocide'"].every(s => srvSrc.includes(s)) &&
  srvSrc.includes("cd = (player.charaBladeStage === 2) ? 1 : 2") &&
  srvSrc.includes("cd = (player.charaSpinStage === 2) ? 1 : 2"));
report('SRV4 红白刀标记与被动分支',
  srvSrc.includes('function charaMarkCount') && srvSrc.includes('function charaConsumeMark') &&
  srvSrc.includes('charaSplitQi') && srvSrc.includes('6段斩击吸取') &&
  srvSrc.includes('全图随机角度直线斩击') && srvSrc.includes('下回合将其拉到身前'));
report('SRV5 普攻吃红白标记',
  srvSrc.includes("player.characterId === 'chara' && target && target.alive") &&
  srvSrc.includes('Math.round(player.attack * 0.2)') && srvSrc.includes("charaHeal(room, state, player, 5"));
report('SRV6 屠杀蓄力/禁锢/12段/刷新CD',
  srvSrc.includes('function processPendingCharaGenocide') &&
  srvSrc.includes("type: 'root', duration: 2, source: 'chara_genocide'") &&
  srvSrc.includes('for (var i = 0; i < 12; i++)') &&
  srvSrc.includes("player.skillCooldowns['chara_true_blade'] = 0") &&
  srvSrc.includes("player.skillCooldowns['chara_spin_blade'] = 0"));
report('SRV7 斩击路径角度随机且命中全路径',
  srvSrc.includes('Math.random() * Math.PI * 2') &&
  srvSrc.includes('pointSegmentDistance(t.position.x, t.position.y, from.x, from.y, to.x, to.y)'));

/* ================= 前端 UI / 特效 ================= */
report('FE1 视频同款圆形技能UI',
  gameSrc.includes("bar.classList.toggle('chara-ui'") &&
  vcss.includes('#game-screen .skills-bar.chara-ui .skill-btn') &&
  vcss.includes('border-radius: 50%') && vcss.includes('radial-gradient(circle at 50% 34%'));
// v33.28 起：双段由点按/长按决定，按钮固定标注「点①长②」，不再随回合翻转①/②
report('FE2 双段按钮点①长②标注',
  gameSrc.includes("if (isCharaDual) shownName += '·点①长②'") &&
  gameSrc.includes("btn.onclick = () => useSkill(ability.id, isCharaDual ? 1 : undefined)"));
report('FE3 角色主题为血红',
  gameSrc.includes("chara:          { main:'#ff3b46'") && gameSrc.includes("family:'chara'"));
// v33.28 起：旋刀选点按本次 stage 判定，提示标注「点按/长按」
report('FE4 技能选点/高亮/提示',
  gameSrc.includes("skillId === 'chara_spin_blade' && (State.charaCastStage || 1) === 2") &&
  gameSrc.includes('【真刀·一段｜点按】点击棋盘') && gameSrc.includes('【屠杀】点击自身1格内'));
report('FE5 全部 Chara FX 事件接入',
  gameSrc.includes('playCharaFx(msg.data)') &&
  ['chara_blade_qi','chara_split_qi','chara_spin_burst','chara_spin_throw','chara_combo','chara_slash','chara_mark_hit','chara_pull','chara_ult_charge','chara_ult_fire']
    .every(e => gameSrc.includes("case '" + e + "'")));
report('FE6 屠杀红色背景与随机斩击样式',
  bcss.includes('.chara-ult-overlay') && bcss.includes('repeating-linear-gradient') &&
  bcss.includes('.chara-random-slash') && bcss.includes('@keyframes charaRandomSlash'));

/* ================= 动态验证 ================= */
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
  try {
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
    const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ passable: true })));
    const chara = mkPlayer('c1', 1, 1, 0);
    const foe = mkPlayer('f1', 2, 1, 1);
    foe.armor = 0;
    const st = { started: true, board: board, players: [chara, foe], summons: [], log: [],
      turn: 1, turnProgress: 4, currentPlayerIndex: 0, currentPlayerId: chara.id,
      actionUsed: {}, pendingSansMiss: null };
    const room = { id: 'r_chara', players: [chara, foe], state: st };
    chara.ws = { send: function () {} };

    // 1段：v33.95 6伤害（原5）+ 红刀标记 + 阶段切换
    T.handleUseSkill(room, chara, { skillId: 'chara_true_blade', targetX: 4, targetY: 1 });
    report('RUN1 真刀一段6伤+红刀+CD1',
      foe.hp === 39 && T.charaMarkCount(foe, 'red') === 1 &&
      chara.charaBladeStage === 2 && chara.skillCooldowns.chara_true_blade === 1,
      { hp: foe.hp, red: T.charaMarkCount(foe, 'red'), cd: chara.skillCooldowns.chara_true_blade });

    // 2段吃到白刀：v33.95 9伤（原8）+ 6段3%上限吸血（45*3%=1，共6）
    chara.skillCooldowns.chara_true_blade = 0;
    chara.hp = 30;
    foe.charaWhiteMarks = 1;
    const hpBefore2 = foe.hp;
    T.handleUseSkill(room, chara, { skillId: 'chara_true_blade', targetX: 4, targetY: 1 });
    report('RUN2 真刀二段9+6段白刀斩并吸血',
      foe.hp === hpBefore2 - 15 && chara.hp > 30 && chara.charaBladeStage === 1 &&
      chara.skillCooldowns.chara_true_blade === 2,
      { foeHp: foe.hp, healed: chara.hp - 30, stage: chara.charaBladeStage, cd: chara.skillCooldowns.chara_true_blade });

    // 旋刀1段：v33.95 7伤（原6）+ 白刀；命中红刀触发全图随机斩击
    // v33.95：数值提升后 RUN5 拉回可能提前击杀 foe，后续用例须显式复活，避免状态连锁
    foe.alive = true;
    chara.hp = 45; foe.hp = 40; foe.charaRedMarks = 1;
    T.handleUseSkill(room, chara, { skillId: 'chara_spin_blade', targetX: 2, targetY: 1 });
    report('RUN3 旋刀一段6伤+白刀并消耗红刀',
      foe.hp <= 34 && T.charaMarkCount(foe, 'white') === 1 && T.charaMarkCount(foe, 'red') === 0 &&
      chara.charaSpinStage === 2 && chara.skillCooldowns.chara_spin_blade === 1,
      { hp: foe.hp, white: T.charaMarkCount(foe, 'white'), red: T.charaMarkCount(foe, 'red') });

    // 旋刀2段红刀：排队下回合拉回
    chara.skillCooldowns.chara_spin_blade = 0;
    foe.position = { x: 4, y: 1 }; foe.charaRedMarks = 1; chara.position = { x: 1, y: 1 };
    T.handleUseSkill(room, chara, { skillId: 'chara_spin_blade', targetX: 4, targetY: 1 });
    report('RUN4 旋刀二段红刀排队拉回',
      !!st.pendingCharaPulls && st.pendingCharaPulls.length === 1 && chara.charaSpinStage === 1);
    const pullHp = foe.hp;
    st.turnProgress = 5;
    T.processCharaPulls(room, st);
    report('RUN5 下回合拉回身前并按格数×2伤害',
      foe.position.x === 2 && foe.position.y === 1 && foe.hp < pullHp,
      { pos: foe.position, hp: foe.hp, before: pullHp });

    // 连砍：2伤 + 击退1格
    // v33.95：数值提升后 RUN5 拉回会提前打死唯一 foe 并触发 handleGameOver，
    // 这里显式重置战斗存活状态，避免 _gameOver/started=false 让后续技能演出跳过伤害结算。
    foe.alive = true; foe.effects = [];
    st._gameOver = false; st.started = true; st.winner = null;
    foe.position = { x: 2, y: 1 }; foe.hp = 40;
    T.handleUseSkill(room, chara, { skillId: 'chara_slash_combo' });
    report('RUN6 连砍2伤并击退1格',
      foe.hp === 38 && foe.position.x === 3, { hp: foe.hp, x: foe.position.x });

    // 大招：标记地块 + 蓄力 + 刷新1、2技能
    chara.skillCooldowns.chara_true_blade = 2;
    chara.skillCooldowns.chara_spin_blade = 2;
    foe.position = { x: 2, y: 1 }; foe.hp = 40; st.turnProgress = 4;
    T.handleUseSkill(room, chara, { skillId: 'chara_genocide', targetX: 2, targetY: 1 });
    report('RUN7 屠杀标记+蓄力+刷新CD',
      !!st.pendingCharaGenocide && st.pendingCharaGenocide.chargeTurn === 4 &&
      chara.skillCooldowns.chara_true_blade === 0 && chara.skillCooldowns.chara_spin_blade === 0 &&
      chara.skillCooldowns.chara_genocide === 7);
    report('RUN8 同一大回合不结算',
      T.processPendingCharaGenocide(room, st) === false && !!st.pendingCharaGenocide);
    st.turnProgress = 5;
    const gdHp = foe.hp;
    T.processPendingCharaGenocide(room, st);
    T.flushCharaGenocideSlashes(room, st); // v33.40：逐刀延迟结算
    report('RUN9 大回合推进后12段斩击+禁锢',
      st.pendingCharaGenocide === null && foe.hp < gdHp &&
      foe.effects.some(e => e.type === 'root'), { hp: foe.hp, before: gdHp, effects: foe.effects });

    // 随机角度直线斩击覆盖路径上全部目标
    const p2 = mkPlayer('f2', 3, 3, 1), p3 = mkPlayer('f3', 5, 3, 1);
    p2.armor = 0; p3.armor = 0; p2.hp = 40; p3.hp = 40;
    st.players.push(p2, p3);
    T.charaSlashLine(room, st, chara, { x: 4, y: 3 }, { angle: 0, damage: 5 });
    report('RUN10 随机角度直线斩击命中路径上全部目标',
      p2.hp === 35 && p3.hp === 35, { p2: p2.hp, p3: p3.hp });
  } catch (e) {
    report('RUN0 动态测试执行异常', false, String(e && e.stack || e));
  }
  console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
  process.exit(fail ? 1 : 0);
})();
