/**
 * v33.20 专项测试：Sans 机制与特效再打磨
 *  1) MISS 窗口 0.5s / 审判 1s（服务端运行时 + 前端弹窗动态文案）
 *  2) 大招：无论有无标记都召唤一圈龙骨炮，下回合齐射（不再当场发射）
 *  3) 特效：视频同款白色手绘骷髅头 + 中心能量漩涡 + 粗激光内芯 + 召唤/发射两段
 *  4) 骨刺印记改为目标上方图层 + 骨刺移动滑行特效
 *  5) 去除玩家（自己方）角色周围红色高亮环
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
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.252', swSrc.includes('mc-card-battle-v1.3.260'));
report('VER local-server.js?v=201', idxSrc.includes('js/local-server.js?v=201'));
report('VER js/game.js?v=231', idxSrc.includes('js/game.js?v=231'));
report('VER board.css?v=124', idxSrc.includes('css/board.css?v=124'));
report('VER PC 1.0.0', /^1\.0(?:\.\d+)?$/.test(pkg.version));

/* ================= MISS 窗口 ================= */
report('MISS1 服务端普通窗口 300ms / 审判 1000ms (v33.34, v33.96 兼容李蝶一号格挡500ms)',
  /function sansMissWindowMs\(player\) \{\s*if \(!player\) return 300;[\s\S]{0,220}if \(player\.characterId === 'lidie1'\) return 500;[\s\S]{0,120}?(?:if \(player\.characterId === 'dread_lord'\) return 600;)?\s*return \(player\.judgementTurns > 0\) \? 1000 : 300;\s*\}/.test(srvSrc));
report('MISS2 MISS 技能描述同步 0.3 / 1 秒 (v33.34)',
  srvSrc.includes('受到攻击时有0.3秒窗口') && srvSrc.includes('闪避窗口延长至1秒'));
report('MISS3 前端弹窗文案随 windowMs 动态生成',
  gameSrc.includes('var winMs = (data && data.windowMs) || 500;') &&
  gameSrc.includes("(winMs / 1000).toFixed(1) + 's 闪避窗口'") &&
  !gameSrc.includes("'审判 · 0.5s'") && !gameSrc.includes("'0.2s 闪避窗口'"));

/* ================= 大招机制 ================= */
report('ULT1 大招无论标记与否都进入环绕召唤分支',
  srvSrc.includes('无论有无标记，均以此目标为圆心召唤6发龙骨炮') &&
  srvSrc.includes('state.pendingSansBlasters.push'));
report('ULT2 大招不再当场 sansFireBlaster 结算',
  !/case 'judgement':[\s\S]{0,2200}?sansFireBlaster\(state, player, blFrom, blTo/.test(srvSrc));
report('ULT3 召唤 fx 下发 center / blasters / marked',
  srvSrc.includes("event: 'sans_blaster_summon', center:") &&
  srvSrc.includes('blasters: jdBlasters, ownerId: player.id, marked: jdMarks >= 3'));
report('ULT4 击晕仍只依赖 ≥3 层标记',
  srvSrc.includes('if (jdMarks >= 3 && !isControlImmune(jdTarget))'));
report('ULT5 新回合齐射入口挂在 processSummonsAtTurnStart',
  /function processSummonsAtTurnStart\(room, state, player\) \{\s*\/\/ v(33\.(20|25)|1\.0\.3)[\s\S]{0,700}?processPendingSansBlasters\(room, state\);/.test(srvSrc));
report('ULT6 炮台朝向目标（朝内）且落点夹在棋盘内',
  srvSrc.includes('var jdFrom = { x: fx, y: fy };') &&
  srvSrc.includes('var jdTo = { x: cx, y: cy };'));
report('ULT7 测试钩子导出 processPendingSansBlasters',
  srvSrc.includes('processPendingSansBlasters: processPendingSansBlasters'));

/* ================= 骨刺移动特效 ================= */
report('SPIKE1 骨刺移动时下发 sans_bone_spike_move fx',
  srvSrc.includes("event: 'sans_bone_spike_move', summonId: summon.id") &&
  srvSrc.includes('from: spikeFrom, to: { x: nx, y: ny }'));
report('SPIKE2 前端消费 sans_bone_spike_move 分支',
  gameSrc.includes("if (ev === 'sans_bone_spike_move')"));
report('SPIKE3 骨刺印记改为目标上方图层（bm-cross，不再 bm-frame）',
  gameSrc.includes('<i class="bm-cross bm-cross-a">🦴</i>') &&
  gameSrc.includes('<i class="bm-cross bm-cross-b">🦴</i>') &&
  !gameSrc.includes('bm-frame') &&
  bcss.includes('.piece-bone-mark .bm-cross') &&
  /\.piece-bone-mark \{[\s\S]{0,140}?top: -15px/.test(bcss));

/* ================= 特效（视频同款） ================= */
report('FX1 统一骷髅头生成函数 gbSkullHtml（v33.21 贴图版）',
  gameSrc.includes('function gbSkullHtml()') &&
  gameSrc.includes('gb-skull-img') &&
  gameSrc.includes('images/sans_blaster_skull.png'));
report('FX2 前端消费 sans_blaster_summon 并环绕一圈',
  gameSrc.includes("if (ev === 'sans_blaster_summon')") &&
  (gameSrc.includes("gb.className = 'sans-gb-ghost gb-ring-member gb-charging';") ||
   gameSrc.includes("gb-ring-member gb-charging")) &&
  gameSrc.includes("ring.dataset.center = Math.round(d.center.x) + ',' + Math.round(d.center.y);"));
report('FX3 炮口朝内（--fxang 指向中心）',
  // v33.23 起大招改为围绕棋子屏幕坐标的旋转圆状：炮口沿 inward 指向圆心
  (gameSrc.includes('Math.atan2(center.y - c.y, center.x - c.x) * 180 / Math.PI') ||
   gameSrc.includes('var inward = Math.atan2(-py, -px) * 180 / Math.PI;')) &&
  (gameSrc.includes("gb.style.setProperty('--fxang', ang + 'deg');") ||
   gameSrc.includes("gb.style.setProperty('--fxang', inward + 'deg');")));
report('FX4 召唤→蓄能→激光两段式（170ms 延迟）',
  gameSrc.includes("orb.className = 'sans-energy-orb';") &&
  /\}, 170\);/.test(gameSrc) &&
  gameSrc.includes("core.className = 'sans-gb-beam-core';"));
report('FX5 齐射时清理同中心的一圈召唤炮台',
  gameSrc.includes('function clearSansBlasterRing(pos)') &&
  gameSrc.includes('clearSansBlasterRing(d.to);'));
report('FX6 地图高亮沿用大招同款骷髅水印',
  bcss.includes('.board-cell.sans-origin::after') &&
  bcss.includes("content: '💀'") &&
  bcss.includes('conic-gradient'));
report('FX7 CSS：骷髅炮头（v33.21 贴图）+ 能量漩涡 + 激光内芯',
  (bcss.includes('.gb-nose') || bcss.includes('.gb-skull-img')) &&
  (bcss.includes('.gb-snout b') || bcss.includes('sans_blaster_skull.png')) &&
  bcss.includes('.sans-energy-orb') && bcss.includes('sansOrbSpin') &&
  bcss.includes('.sans-gb-beam-core') && bcss.includes('gbRingFire'));
report('FX8 CSS：骨刺滑行 + 拖尾',
  bcss.includes('.sans-spike-move') && bcss.includes('spikeSlide') &&
  bcss.includes('--spike-dx'));
report('FX9 本轮新增方向特效统一走 --fxang',
  gameSrc.includes("gb.style.setProperty('--fxang', ang + 'deg');") &&
  gameSrc.includes("beam.style.setProperty('--fxang', ang + 'deg');") &&
  gameSrc.includes("core.style.setProperty('--fxang', ang + 'deg');") &&
  gameSrc.includes("el.style.setProperty('--fxang', ang + 'deg');") &&
  !/\.style\.transform = ['"`]rotate\(/.test(
    gameSrc.slice(gameSrc.indexOf('function playSansFx'), gameSrc.indexOf('function playSansFx') + 9000)));

/* ================= 去除玩家红色高亮环 ================= */
report('RED1 自己方棋子 targetable 红环被覆盖',
  bcss.includes('.piece.team-0.targetable .piece-body') &&
  bcss.includes('animation: none !important'));
report('RED2 敌方 targetable 红环保留',
  bcss.includes('.piece.demon-marked .piece-body') &&
  bcss.includes('@keyframes targetPulse2'));

/* ================= 运行时 ================= */
function evalServer() {
  const sandbox = {
    console, performance: { now: () => Date.now() },
    setTimeout, clearTimeout, setInterval, clearInterval, Math, JSON, Date, Array, Object, Number, String
  };
  global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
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

  report('RUN1 sansMissWindowMs 导出可用',
    typeof T.sansMissWindowMs === 'function');
  report('RUN2 普通玩家窗口 = 300ms (v33.34)',
    T.sansMissWindowMs({}) === 300, T.sansMissWindowMs({}));
  report('RUN3 审判形态窗口 = 1000ms',
    T.sansMissWindowMs({ judgementTurns: 3 }) === 1000,
    T.sansMissWindowMs({ judgementTurns: 3 }));

  report('RUN4 processPendingSansBlasters 导出可用',
    typeof T.processPendingSansBlasters === 'function');

  {
    const state = {
      players: [{ id: 'p1', alive: true, position: { x: 0, y: 0 }, effects: [], skillCooldowns: {} }],
      summons: [], board: [[{}, {}, {}, {}, {}, {}, {}, {}]], log: [], turnProgress: 1,
      pendingSansBlasters: [
        { ownerId: 'p1', from: { x: 5, y: 5 }, to: { x: 6, y: 6 }, hits: 5, baseDamage: 1, chargeTurn: 0 },
        { ownerId: 'p1', from: { x: 6, y: 5 }, to: { x: 6, y: 6 }, hits: 5, baseDamage: 1, chargeTurn: 0 }
      ]
    };
    const fired = T.processPendingSansBlasters(null, state);
    report('RUN5 齐射 2 发后队列清空',
      fired === 2 && state.pendingSansBlasters.length === 0,
      { fired: fired, left: state.pendingSansBlasters.length });
  }
  {
    const state = { players: [], summons: [], log: [], pendingSansBlasters: [] };
    report('RUN6 空队列无副作用', T.processPendingSansBlasters(null, state) === 0);
  }
} catch (e) {
  report('RUN 运行时加载失败', false, String(e && e.stack || e));
}

console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);
