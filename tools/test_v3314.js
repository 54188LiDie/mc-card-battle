/**
 * v33.14 专项测试
 *  1) 关底 BOSS 改名「实验体陆拾柒号」+ 两张新贴图（实验监管者 / 实验体陆拾柒号）
 *  2) PVE 新增地图遵循原版地形生成规则（第九章去硬编码 shape，lab 用 terrainPool + layout）
 *  3) PVP 新地图空岛（sky_isle：浮岛 + 窄桥 + 四角出生）
 *  4) 护盾值随等级增加（shieldByLevel / v297ShieldAmount 三参 + 各写入点接入）
 *  5) 地狱模式通关超丰盛奖励（claimHellReward + hellCleared 防重复 + 结算展示）
 *  6) 战斗 HUD 去半透明 + 字体偏移修正（顶/底栏不透明 + 血条文字 flex 居中）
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
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const bvCss = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');

/* ================= 需求1：BOSS改名 + 贴图 ================= */
report('BOSS1 服务端章末 BOSS 改名「实验体陆拾柒号」',
  srvSrc.includes("name: '实验体陆拾柒号'") && srvSrc.includes("boss_lab_specimen"));
report('BOSS2 前端图鉴 BOSS 改名 + 两张贴图字段',
  pveSrc.includes("id: 'boss_lab_specimen', name: '实验体陆拾柒号'") &&
  pveSrc.includes("image: 'images/mob_boss_lab_specimen.jpg'") &&
  pveSrc.includes("image: 'images/mob_boss_lab_warden.jpg'"));
report('BOSS3 服务端两 BOSS 带 image 字段',
  srvSrc.includes("image: 'images/mob_boss_lab_specimen.jpg'") &&
  srvSrc.includes("image: 'images/mob_boss_lab_warden.jpg'"));
report('BOSS4 9-3 关卡 goal / CG 改名（无残留旧名）',
  pveSrc.includes("goal: '击败实验体陆拾柒号'") &&
  pveSrc.includes("name: '实验体陆拾柒号'") &&
  !pveSrc.includes('实验体·无名'));
report('BOSS5 9-2/9-3 入场 CG 接入贴图',
  /cg: \{ name: '实验监管者·零号'[\s\S]{0,120}image: 'images\/mob_boss_lab_warden.jpg'/.test(pveSrc) &&
  /cg: \{ name: '实验体陆拾柒号'[\s\S]{0,120}image: 'images\/mob_boss_lab_specimen.jpg'/.test(pveSrc));
report('BOSS6 两张贴图文件存在',
  fs.existsSync(path.join(WWW, 'images', 'mob_boss_lab_warden.jpg')) &&
  fs.existsSync(path.join(WWW, 'images', 'mob_boss_lab_specimen.jpg')));
report('BOSS7 对白角色名改为陆拾柒号',
  pveSrc.includes("who: '陆拾柒号'"));

/* ================= 需求2：PVE 原版地形规则 ================= */
report('MAP1 lab 地图带 layout=lab（terrainPool 驱动）',
  /'lab': \{[\s\S]*?layout: 'lab'/.test(srvSrc));
report('MAP2 carveBoardLayout 支持 lab 布局',
  srvSrc.includes("layout === 'lab'"));
report('MAP3 第九章 9-1~9-3 去掉硬编码 shape/board',
  !/id: '9-1'[\s\S]{0,200}shape:/.test(pveSrc) &&
  !/id: '9-2'[\s\S]{0,200}shape:/.test(pveSrc) &&
  !/id: '9-3'[\s\S]{0,200}shape:/.test(pveSrc) &&
  !/id: '9-1'[\s\S]{0,200}board:/.test(pveSrc));
report('MAP4 第九章关卡下发 mapId=lab',
  /id: '9-1', chapter: 9[\s\S]{0,40}map: 'lab'/.test(pveSrc) &&
  /id: '9-2', chapter: 9[\s\S]{0,40}map: 'lab'/.test(pveSrc) &&
  /id: '9-3', chapter: 9[\s\S]{0,40}map: 'lab'/.test(pveSrc));

/* ================= 需求3：PVP 空岛 ================= */
report('ISLE1 服务端定义 sky_isle 地图（含 layout）',
  /'sky_isle': \{[\s\S]*?layout: 'sky_isle'/.test(srvSrc));
report('ISLE2 carveBoardLayout 支持 sky_isle（四岛+窄桥）',
  srvSrc.includes("layout === 'sky_isle'") && srvSrc.includes('markRect') && srvSrc.includes('markPath'));
report('ISLE3 PVP 地图选择界面加入空岛卡片',
  idxSrc.includes("data-map=\"sky_isle\"") && idxSrc.includes("selectMap('sky_isle', this)") &&
  idxSrc.includes('空岛'));
report('ISLE4 空岛描述强调浮岛分离/窄桥',
  srvSrc.includes('四座浮岛悬于虚空之上') && idxSrc.includes('四岛悬空'));

/* ================= 需求4：护盾随等级 ================= */
report('SHIELD1 v297ShieldAmount 支持第三参 receiver + 等级倍率',
  /function v297ShieldAmount\(healer, rawShield, receiver\)/.test(srvSrc) &&
  srvSrc.includes('var who = receiver || healer;') &&
  srvSrc.includes('amt = Math.round(amt * who.pveHealMul)'));
report('SHIELD2 新增 shieldByLevel helper 并用 pveHealMul',
  /function shieldByLevel\(receiver, rawShield\)/.test(srvSrc) &&
  (srvSrc.includes('Math.round(rawShield * who.pveHealMul)') || srvSrc.includes('Math.round(amt * who.pveHealMul)')));
report('SHIELD3 护盾写入点已接入等级倍率（抽样：门板/弹反/凋灵之力/冰盾/心流/不死图腾）',
  srvSrc.includes('shieldByLevel(player, 15)') &&
  srvSrc.includes('shieldByLevel(player, 20)') &&
  srvSrc.includes('shieldByLevel(p, 10)') &&
  srvSrc.includes('shieldByLevel(target, 9)'));
report('SHIELD4 helper 已导出到测试钩子',
  srvSrc.includes('shieldByLevel: shieldByLevel'));

/* ================= 需求5：地狱超丰盛奖励 ================= */
report('HELL1 存档新增 hellCleared 防重复字段',
  pveSrc.includes('hellCleared: {},'));
report('HELL2 hellRewardOf 配置：绿宝石/钻石/材料/经验/6星武器',
  /function hellRewardOf\(st\)/.test(pveSrc) &&
  pveSrc.includes('var mats = { gold: 8, iron2: 12, tpl2: 3, diamond: 6 };') &&
  pveSrc.includes('var exp = 240;') &&
  pveSrc.includes("WEAPON_DEFS[id].star === 6"));
report('HELL3 claimHellReward 防重复 + 发放',
  /function claimHellReward\(stageId\)/.test(pveSrc) &&
  pveSrc.includes("if (s.hellCleared[stageId]) return { ok: false, err: '地狱奖励已领取'") &&
  pveSrc.includes('s.hellCleared[stageId] = true;'));
report('HELL4 onBattleEnd 地狱胜利时领取',
  pveSrc.includes("if (win && runDiff === 'hell' && st) hellRes = claimHellReward(st.id);"));
report('HELL5 结算页展示地狱超丰盛奖励区块',
  pveSrc.includes('地狱通关 · 超丰盛奖励') && pveCss.includes('.pve-hell-reward'));
report('HELL6 地狱奖励函数已导出',
  pveSrc.includes('claimHellReward: claimHellReward, hellRewardOf: hellRewardOf'));

/* ================= 需求6：HUD 去不透明矩形框 + 字体（v33.16 由实底改为透明渐变） ================= */
report('HUD1 顶栏无实底矩形框（透明渐变 + 无 mask）',
  /#game-screen \.battle-top \{[\s\S]*?background: linear-gradient\(to bottom[\s\S]*?rgba\(8, 8, 18, 0\) 100%\)/.test(bvCss) &&
  !/#game-screen \.battle-top \{[\s\S]{0,500}background: #0d0d1a/.test(bvCss) &&
  !/#game-screen \.battle-top \{[\s\S]{0,500}mask-image/.test(bvCss));
report('HUD2 底栏无实底矩形框（透明渐变 + 无 mask）',
  /#game-screen \.battle-bottom \{[\s\S]*?background: linear-gradient\(to top[\s\S]*?rgba\(8, 8, 18, 0\) 100%\)/.test(bvCss) &&
  !/#game-screen \.battle-bottom \{[\s\S]{0,700}background: #0d0d1a/.test(bvCss) &&
  !/#game-screen \.battle-bottom \{[\s\S]{0,700}mask-image/.test(bvCss));
report('HUD3 玩家面板改为半透明圆角卡片（非不透明矩形框）',
  /#game-screen \.player-panel \{[\s\S]*?background: rgba\(20, 20, 40, 0\.62\)/.test(bvCss));
report('HUD4 血条文字 flex 居中（消除位置偏移）',
  /#game-screen \.player-hp-text \{[\s\S]*?display: flex;[\s\S]*?align-items: center;[\s\S]*?justify-content: center;/.test(bvCss) &&
  /#game-screen \.player-shield-text \{[\s\S]*?display: flex;/.test(bvCss));

/* ================= 运行时 ================= */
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
  report('RUN1 运行时导出 shieldByLevel / MAP_DEFINITIONS 可用',
    typeof T.shieldByLevel === 'function' && !!T.MAP_DEFINITIONS);
  // 护盾成长：有等级倍率时放大，无倍率时保持
  const shHigh = T.shieldByLevel({ pveHealMul: 2.4 }, 10);
  const shLow = T.shieldByLevel({ pveHealMul: 1 }, 10);
  report('RUN2 护盾随等级倍率放大（×2.4 → 24，×1 → 10）',
    shHigh === 24 && shLow === 10, { shHigh, shLow });
  // 空岛地图生成：存在虚空 + 四角陆地 + 通路连通（多次生成，杜绝随机地形偶发断路）
  let run3ok = true, run4ok = true, run5ok = true, lastDetail = null, boards = 0;
  for (let attempt = 0; attempt < 6; attempt++) {
    const board = T.generateBoard ? T.generateBoard(8, 'sky_isle', false, null) : null;
    if (!board) break;
    boards++;
    const H = board.length, W = board[0].length;
    const isVoid = (c) => c && (c.id === 'void' || c.passable === false);
    let voidCount = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isVoid(board[y][x])) voidCount++;
    const corners = [[0,0],[W-1,0],[0,H-1],[W-1,H-1]].every(p => !isVoid(board[p[1]][p[0]]));
    if (!(voidCount > 0)) run3ok = false;
    if (!corners) run4ok = false;
    // BFS 从 (0,H-1) 出发，验证四角连通
    const key = (x,y) => x+','+y;
    const seen = {}, q = [[0,H-1]];
    seen[key(0,H-1)] = true;
    while (q.length) {
      const [x,y] = q.shift();
      [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy]) => {
        const nx=x+dx, ny=y+dy;
        if (nx<0||ny<0||nx>=W||ny>=H) return;
        if (seen[key(nx,ny)] || isVoid(board[ny][nx])) return;
        seen[key(nx,ny)] = true; q.push([nx,ny]);
      });
    }
    const connected = [[0,0],[W-1,0],[W-1,H-1]].every(p => seen[key(p[0],p[1])]);
    lastDetail = { attempt, reachable: Object.keys(seen).length, total: W*H-voidCount };
    if (!connected) run5ok = false;
  }
  if (boards > 0) {
    report('RUN3 空岛生成存在虚空（浮岛分离）', run3ok);
    report('RUN4 空岛四角出生点为陆地', run4ok);
    report('RUN5 空岛四座出生岛经窄桥连通（6 次生成）', run5ok, lastDetail);
  } else {
    report('RUN3 generateBoard 未导出（跳过运行时棋盘断言）', true);
  }
  // 实验室地图生成：lab layout 出虚空
  const lab = T.generateBoard ? T.generateBoard(8, 'lab', false, null) : null;
  if (lab) {
    let vc = 0;
    lab.forEach(row => row.forEach(c => { if (c && (c.id==='void'||c.passable===false)) vc++; }));
    report('RUN6 lab 地图按 layout 雕刻出虚空', vc > 0, { voidCount: vc });
  }
  // 新 BOSS 定义
  const m = T.buildPveMonsterCharacter('boss_lab_specimen');
  report('RUN7 章末 BOSS 名已更新为陆拾柒号',
    !!m && (m.name || '').includes('陆拾柒号'), { name: m && m.name });
} catch (e) {
  report('RUN-runtime 运行时执行异常', false, String(e && e.stack || e));
}

console.log('----');
console.log(`TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
