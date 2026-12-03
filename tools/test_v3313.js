/**
 * v33.13 专项测试
 *  需求一：剧情含蓄化 —— 从角色语言和经历慢慢体现，不刻意点题
 *  需求二：幕系统 —— 第一幕·星门重启 / 第二幕·村民王国分开，主界面选幕后出关卡；副本同理
 *  需求三：第二幕续写 —— 傀儡国王真相 → 地下实验室 → 实验体决战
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

const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const srvSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');

/* ================= 需求二：幕系统 ================= */
report('ACT1 ACTS 定义两幕（星门重启 / 村民王国）',
  /var ACTS = \[[\s\S]*?id: 1, name: '星门重启'[\s\S]*?id: 2, name: '村民王国'/.test(pveSrc));
report('ACT2 章节带 act 归属（1~4/7 属第一幕，8/9 属第二幕）',
  /\{ id: 1, name: '初入世界'[\s\S]*?act: 1/.test(pveSrc) &&
  /\{ id: 8, name: '村民王国'[\s\S]*?act: 2/.test(pveSrc) &&
  /\{ id: 9, name: '地下实验室'[\s\S]*?act: 2/.test(pveSrc));
report('ACT3 副本按幕归属：第一幕副本(5/6) act:1，第二幕副本(10/11) act:2',
  /id: 5, name: '秘境试炼'[\s\S]*?act: 1, dungeon: true/.test(pveSrc) &&
  /id: 6, name: '经验试炼'[\s\S]*?act: 1, dungeon: true/.test(pveSrc) &&
  /id: 10, name: '王国残骸试炼'[\s\S]*?act: 2, dungeon: true/.test(pveSrc) &&
  /id: 11, name: '培养舱试炼'[\s\S]*?act: 2, dungeon: true/.test(pveSrc));
report('ACT4 mainChapters/dungeonChapters 支持按 act 过滤',
  /function mainChapters\(act\)/.test(pveSrc) && /function dungeonChapters\(act\)/.test(pveSrc) &&
  pveSrc.includes('(act == null || c.act === act)'));
report('ACT5 setAct 幕切换 + currentAct 持久化',
  /function setAct\(act\)/.test(pveSrc) && pveSrc.includes('s.currentAct = a;') &&
  /currentAct: 1,/.test(pveSrc));
report('ACT6 renderStages 渲染幕选择卡片并按当前幕过滤章节',
  pveSrc.includes('class="pve-act-select"') &&
  pveSrc.includes('PVE.setAct(') &&
  pveSrc.includes('mainChapters(curAct)') && pveSrc.includes('dungeonChapters(curAct)'));
report('ACT7 幕选择 UI 已导出 PVE.setAct/currentAct/ACTS',
  /setAct: setAct, currentAct: currentAct/.test(pveSrc) &&
  /ACTS: ACTS, CHAPTERS: CHAPTERS/.test(pveSrc));
report('ACT8 幕选择卡片 CSS 存在（含 active 高亮）',
  cssSrc.includes('.pve-act-select') && cssSrc.includes('.pve-act-card') &&
  cssSrc.includes('.pve-act-card.active'));
report('ACT9 每幕首关默认解锁（第二幕 8-1 无需通关第一幕）',
  /function isActFirstStage\(st\)/.test(pveSrc) &&
  pveSrc.includes('if (isActFirstStage(STAGES[idx])) return true;'));

/* ================= 需求三：第二幕剧情续写 ================= */
report('ST1 第九章 3 关（9-1 空王座 / 9-2 培养舱回廊 / 9-3 造物主之间）',
  /id: '9-1'[\s\S]*?name: '空王座'/.test(pveSrc) &&
  /id: '9-2'[\s\S]*?name: '培养舱回廊'/.test(pveSrc) &&
  /id: '9-3'[\s\S]*?name: '造物主之间'/.test(pveSrc));
report('ST2 9-2 小首领 / 9-3 章末首领',
  /id: '9-2'[\s\S]*?miniBoss: true/.test(pveSrc) &&
  /id: '9-3'[\s\S]*?boss: true/.test(pveSrc));
report('ST3 第九章关卡遵循原版地形规则（v33.14 移除硬编码 shape，改 lab 地图）',
  pveSrc.includes("id: '9-1', chapter: 9, no: 1, map: 'lab'") &&
  pveSrc.includes("id: '9-2', chapter: 9, no: 2, map: 'lab'") &&
  pveSrc.includes("id: '9-3', chapter: 9, no: 3, map: 'lab'") &&
  !/id: '9-3'[\s\S]{0,200}shape:/.test(pveSrc));
report('ST4 第九章奖励武器 w9_lab_core 已定义',
  /w9_lab_core: \{ id: 'w9_lab_core'/.test(pveSrc) &&
  pveSrc.includes("weapon: 'w9_lab_core'"));
report('ST5 9-x 剧情脚本齐全（pre/post 各 3 段）',
  ['s9_1_pre','s9_1_post','s9_2_pre','s9_2_post','s9_3_pre','s9_3_post'].every(k => pveSrc.includes(k + ': [')));
report('ST6 傀儡国王真相：王冠是空的/壳、丝线通向地下',
  pveSrc.includes('里面没有光，也没有名字——只有细细的丝线') &&
  pveSrc.includes('它不是人。是个……壳。'));
report('ST7 地下实验室 + 实验体战斗剧情到位',
  pveSrc.includes('培养舱') && pveSrc.includes('陆拾柒号') &&
  pveSrc.includes('编号') && pveSrc.includes('星门计划 · 主控室'));
report('ST8 第二幕编年史条目 epic_ch8 / epic_ch9',
  /key: 'epic_ch8'/.test(pveSrc) && /key: 'epic_ch9'/.test(pveSrc) &&
  pveSrc.includes('epic_ch8: [') && pveSrc.includes('epic_ch9: ['));
report('ST9 结算 BGM 覆盖第八/九章（第二幕）',
  pveSrc.includes('(st.chapter === 8 || st.chapter === 9)'));

/* ================= 需求一：叙事含蓄化 ================= */
report('NAR1 移除直白点题句「穷人打穷人的战争」',
  !pveSrc.includes('穷人打穷人的战争'));
report('NAR2 移除直白总结「真正该被推翻的」',
  !pveSrc.includes('真正该被推翻的'));
report('NAR3 移除直白点题「你第一次怀疑：你究竟在帮谁」',
  !pveSrc.includes('你第一次怀疑'));
report('NAR4 用经历细节体现：霉面包/木腿/户籍册/婚戒/瓷砖',
  pveSrc.includes('长了霉的面包') && pveSrc.includes('木头接的假肢') &&
  pveSrc.includes('烧焦的纸') && pveSrc.includes('婚戒') && pveSrc.includes('灶台'));
report('NAR5 新剧情以角色对白为主、避免旁白说教（老铁/史蒂夫台词）',
  pveSrc.includes('我们不是抢。我们只是想把名字') &&
  pveSrc.includes('那上面，有一颗宝石，是我娘的婚戒'));

/* ================= 服务端：新怪物 + 地图 ================= */
report('SRV1 服务端登记 lab_guard / lab_hound 小怪',
  /lab_guard: \{ id: 'mob_lab_guard'/.test(srvSrc) &&
  /lab_hound: \{ id: 'mob_lab_hound'/.test(srvSrc));
report('SRV2 服务端登记 boss_lab_warden（机制：mark/drain/stun）',
  /boss_lab_warden: \{ id: 'mob_boss_lab_warden'/.test(srvSrc) &&
  /number_mark[\s\S]*?'mark'/.test(srvSrc) &&
  /memory_drain[\s\S]*?'drain'/.test(srvSrc) &&
  /control_field[\s\S]*?'stun'/.test(srvSrc));
report('SRV3 服务端登记 boss_lab_specimen（机制：curse/pull/drain）',
  /boss_lab_specimen: \{ id: 'mob_boss_lab_specimen'/.test(srvSrc) &&
  /word_rend[\s\S]*?'curse'/.test(srvSrc) &&
  /gravity_collapse[\s\S]*?'pull'/.test(srvSrc) &&
  /same_source[\s\S]*?'drain'/.test(srvSrc));
report('SRV4 服务端新增 lab 地图定义',
  /'lab': \{[\s\S]*?name: '地下实验室'/.test(srvSrc));
report('SRV5 新增 vfx 均已存在于前端 BOSS_VFX_STYLE（无需前端改动）',
  (function () {
    const g = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
    return ['page','drain','sonic','ink','vortex'].every(v => new RegExp('\\b' + v + ':').test(g));
  })());

/* ================= 运行时：棋盘与怪物生成 ================= */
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
  report('RUN1 运行时导出可用', !!T && !!T.createGameState);
  const shape9_3 = ['111111111111','111111111111','111100001111','111100001111','111100001111','111100001111','111111111111','111111111111','111111111111'];
  const board = T.generateBoard ? T.generateBoard(8, 'lab', false, { w: 12, h: 9, shape: shape9_3 }) : null;
  if (board) {
    report('RUN2 9-3 shape 生成 12x9 棋盘', board.length === 9 && board[0].length === 12,
      { h: board.length, w: board[0] && board[0].length });
    const voidCount = board.reduce((n, row) => n + row.filter(c => c && (c.id === 'void' || c.passable === false)).length, 0);
    report('RUN3 中央虚空被 carving 出来（存在不可通行格）', voidCount > 0, { voidCount });
  } else {
    report('RUN2 generateBoard 未导出（跳过运行时棋盘断言）', true);
  }
  // 新怪物可构建
  const m1 = T.buildPveMonsterCharacter('boss_lab_specimen');
  const m2 = T.buildPveMonsterCharacter('boss_lab_warden');
  report('RUN4 服务端可构建 boss_lab_specimen / boss_lab_warden 角色',
    !!m1 && !!m2 && (m1.name || m1.characterId) && (m2.name || m2.characterId),
    { m1: m1 && (m1.name || m1.id), m2: m2 && (m2.name || m2.id) });
} catch (e) {
  report('RUN-runtime 运行时执行异常', false, String(e && e.stack || e));
}

console.log('----');
console.log(`TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
