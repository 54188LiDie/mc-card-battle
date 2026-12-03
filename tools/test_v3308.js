/**
 * v33.08 专项测试：
 *   1. PVE 地狱/副本等旧功能防回退
 *   2. 护甲加入神兵池（25% 变体）
 *   3. 装备 UI 字体缩小
 *   4. 第二幕村民王国剧情（章节/关卡/对话/怪物/地图/武器）
 *   5. 非方形自然地图（VOID 地形 + ring/isles/crown 雕刻）
 *   6. 5v5 双方交错回合（_turnOrder）
 *   7. 名字按敌我着色（feRelation + CSS）
 *   8. 闪避判定 2 秒（DODGE_WINDOW_MS）
 *   9. 三叉戟狂欢节伤害重做（基础2 × 2^三叉戟数）
 *   10. 每日任务重置 bug 修复 + 横屏 UI + 结算音乐
 * 用法: node tools/test_v3308.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const dailySrc = fs.readFileSync(path.join(WWW, 'js', 'daily.js'), 'utf8');
const audioSrc = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const styleCss = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ==================== 静态断言 ==================== */
report('V1 版本 bump',
  htmlSrc.includes('game.js?v=158') && htmlSrc.includes('local-server.js?v=144') &&
  htmlSrc.includes('js/pve.js?v=43') && htmlSrc.includes('pve.css?v=33') &&
  htmlSrc.includes('board.css?v=98') && htmlSrc.includes('style.css?v=11') &&
  htmlSrc.includes('audio.js?v=24') && htmlSrc.includes('daily.js?v=3') &&
  swSrc.includes('1.3.167'));

// --- 护甲入神兵池 ---
report('A1 神兵池 25% 护甲变体',
  pveSrc.includes("if (!pityWeapon && Math.random() < 0.25 && (GEAR_POOL[star] || GEAR_POOL[3])) return grantGear(star);") &&
  pveSrc.includes('v33.08 起护甲也加入神兵池') &&
  pveSrc.includes('独立神兵池 · 武器+护甲'));

// --- 装备 UI 字体 ---
report('F1 装备字号缩小',
  pveCss.includes('.pve-char-detail-stats b { font-size: 14px') &&
  pveCss.includes('.pve-opt-icon { font-size: 14px'));

// --- 第二幕剧情 ---
report('CH1 第八章章节定义',
  pveSrc.includes("id: 8, name: '村民王国'") &&
  pveSrc.includes('第二幕 · 星门彼端'));
report('CH2 五关卡 8-1~8-5 + 非方形地图映射',
  ['8-1','8-2','8-3','8-4','8-5'].every(id => pveSrc.includes("id: '" + id + "'")) &&
  pveSrc.includes("map: 'village_isles'") && pveSrc.includes("map: 'village_ring'") && pveSrc.includes("map: 'village_crown'"));
report('CH3 十段对话（s8_*_pre/post）',
  ['s8_1_pre','s8_1_post','s8_2_pre','s8_2_post','s8_3_pre','s8_3_post','s8_4_pre','s8_4_post','s8_5_pre','s8_5_post']
    .every(k => pveSrc.includes(k + ': [')));
report('CH4 阶级讽刺剧情（v33.13 改为含蓄：以经历细节与角色对白体现）',
  pveSrc.includes('无籍之人，也配谈“我们的”') &&
  pveSrc.includes('木头接的假肢') && pveSrc.includes('婚戒') &&
  pveSrc.includes('交不上“保护税”') &&
  // 直白的主题点题句已移除
  !pveSrc.includes('穷人打穷人的战争') && !pveSrc.includes('决定谁配活着的账'));
report('CH5 章末武器 w8_crown_shard',
  pveSrc.includes('w8_crown_shard:') &&
  (pveSrc.includes("'w8_crown_shard']") || pveSrc.includes("'w8_crown_shard', 'w6_butcher']")) &&
  pveSrc.includes("weapon: 'w8_crown_shard'"));
report('CH6 剧情场景 scene-village',
  pveCss.includes('.gos-dlg.scene-village .gos-dlg-atmos'));

// --- 非方形地图 ---
report('M1 VOID 地形定义',
  lsSrc.includes("VOID: { id: 'void', name: '虚空', passable: false") &&
  gjSrc.includes("'altar', 'void']"));
report('M2 三张非方形地图定义',
  lsSrc.includes("id: 'village_isles'") && lsSrc.includes("layout: 'isles'") &&
  lsSrc.includes("id: 'village_ring'") && lsSrc.includes("layout: 'ring'") &&
  lsSrc.includes("id: 'village_crown'") && lsSrc.includes("layout: 'crown'"));
report('M3 形状雕刻函数接入 generateBoard',
  lsSrc.includes('function carveBoardLayout(board, layout, w, h)') &&
  lsSrc.includes('if (!shapeRows && mapDef && mapDef.layout) carveBoardLayout(board, mapDef.layout, W, H);'));
report('M4 void CSS 深渊样式',
  boardCss.includes('.board-cell.void'));

// --- 5v5 交错 ---
report('T1 buildTurnOrder + _turnOrder',
  lsSrc.includes('function buildTurnOrder(players, mode)') &&
  lsSrc.includes('_turnOrder: buildTurnOrder(players, room.mode)') &&
  lsSrc.includes('state._turnOrderPos = pos;'));

// --- 名字着色 ---
report('N1 feRelation 判定函数 + 各渲染点',
  gjSrc.includes('function feRelation(playerId, team)') &&
  gjSrc.includes('class="piece-nickname name-${feRelation(p.id, p.team)}"') &&
  gjSrc.includes('class="player-name-mini name-${feRelation(p.id, p.team)}"'));
report('N2 三色 CSS',
  boardCss.includes('.name-self') && boardCss.includes('.name-ally') && boardCss.includes('.name-enemy'));
report('N3 结算 results 带 team',
  lsSrc.includes('team: p.team,        // v33.08'));

// --- 闪避 2 秒 ---
report('D1 DODGE_WINDOW_MS 常量 + 六处替换',
  lsSrc.includes('const DODGE_WINDOW_MS = 2000;') &&
  (lsSrc.match(/timeout: DODGE_WINDOW_MS/g) || []).length === 3 &&
  (lsSrc.match(/}, DODGE_WINDOW_MS\);/g) || []).length === 3 &&
  gjSrc.includes('(data.timeout || 2000)'));

// --- 三叉戟狂欢节 ---
report('TR1 三叉戟伤害重做（v33.55 每把18点）',
  (lsSrc.includes('const blastBase = 18;') && lsSrc.includes('每层导电+20%')) &&
  lsSrc.includes('applySummonDamage(room, state, sm, blastBase, player)') &&
  (lsSrc.includes('基础2，每把三叉戟×2') || lsSrc.includes('每把固定18点电磁伤害') || lsSrc.includes('每把18伤')));

// --- 每日任务/横屏/结算音乐 ---
report('DF1 每日任务重置修复',
  dailySrc.includes('var s = S || load();') &&
  dailySrc.includes('v33.08 修复退出重进进度重置'));
report('U1 横屏选角弹窗兜底',
  styleCss.includes('.modal-overlay-v2 {') && styleCss.includes('v33.08 全局兜底'));
report('U2 横屏结算压缩',
  pveCss.includes('v33.08 横屏结算专项') && pveCss.includes('.pve-win-actions {') &&
  styleCss.includes('#victory-screen {'));
report('BGM1 第二幕结算音乐',
  audioSrc.includes("ch8_result: 'music/bgm_ch8_result.mp3'") &&
  /playBgm\(\s*resultBgm|playBgm\('ch8_result'/.test(pveSrc) &&
  pveSrc.includes('function stopResultBgm()') &&
  fs.existsSync(path.join(WWW, 'music', 'bgm_ch8_result.mp3')));

/* ==================== 运行时断言 ==================== */
// 加载 local-server 的 _test 钩子
global.window = global;
try {
  require(path.join(WWW, 'js', 'local-server.js'));
} catch (e) { /* IIFE 可能不抛错 */ }

const T = global.LocalGameServer && global.LocalGameServer._test;
report('RT0 _test 钩子可用', !!T && typeof T.generateBoard === 'function');

if (T) {
  // 环形：中央 2x2 为 void
  const ring = T.generateBoard(8, 'village_ring', false);
  const ringHoles = [[3,3],[3,4],[4,3],[4,4]];
  report('RT1 环形地图中央空洞为 void 且不可通行',
    ringHoles.every(([x,y]) => ring[y][x].id === 'void' && ring[y][x].passable === false));
  report('RT2 环形地图出生行不被 void 占用',
    [0,1,7].every(y => ring[y].every(c => c.id !== 'void')));

  // 群岛/王座：内圈有 void，出生行没有
  ['village_isles','village_crown'].forEach((mid, i) => {
    const b = T.generateBoard(8, mid, false);
    let innerVoid = 0;
    for (let y = 2; y <= 5; y++) for (let x = 0; x < 8; x++) if (b[y][x].id === 'void') innerVoid++;
    let birthVoid = 0;
    [0,1,7].forEach(y => b[y].forEach(c => { if (c.id === 'void') birthVoid++; }));
    report('RT' + (3+i) + ' ' + mid + ' 内圈有void且出生行安全', innerVoid > 0 && birthVoid === 0, { innerVoid, birthVoid });
  });

  // 连通性：从底排出生点 BFS 能否到达顶排（绕开 void + mountain）
  const b = T.generateBoard(8, 'village_ring', false);
  const passable = (x,y) => x>=0&&x<8&&y>=0&&y<8&&b[y][x].passable!==false;
  const seen = new Set(); const q = [[3,7]]; seen.add('3,7');
  while (q.length) {
    const [x,y] = q.shift();
    [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy]) => {
      const nx=x+dx, ny=y+dy, k=nx+','+ny;
      if (passable(nx,ny) && !seen.has(k)) { seen.add(k); q.push([nx,ny]); }
    });
  }
  report('RT5 环形地图底排可达顶排（未被 void 完全隔断）',
    [0,1,2,3,4,5,6,7].some(x => seen.has(x + ',0')));

  // 5v5 交错顺序
  const players = Array.from({length:10}, (_,i) => ({ id:i, team: i<5?0:1 }));
  const order = T.buildTurnOrder(players, '5v5');
  report('RT6 5v5 交错顺序 [0,5,1,6,2,7,3,8,4,9]',
    JSON.stringify(order) === JSON.stringify([0,5,1,6,2,7,3,8,4,9]), order);
  const orderPve = T.buildTurnOrder(players.slice(0,2), 'pve');
  report('RT7 非5v5 恒等映射', JSON.stringify(orderPve) === JSON.stringify([0,1]), orderPve);
}

console.log('----');
console.log('TOTAL ' + (pass+fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
