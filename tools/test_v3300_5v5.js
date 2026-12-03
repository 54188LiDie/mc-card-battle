// v33.00 专项测试：PVP 5v5 团战（自选站位 + AI队友）
// 用法: node tools/test_v3300_5v5.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ===== 服务端 ===== */
report('S1 5v5 匹配队列 + 10人',
  ls.includes("'2v2': [], '5v5': []") && ls.includes("mode === '5v5' ? 10"), {});
report('S2 5v5 AI数量=9（1真人+4队友+5敌）',
  ls.includes("const is5v5 = mode === '5v5'") && ls.includes("is5v5 ? 9 :"), {});
report('S3 5v5 自选AI队友（前4队友）',
  ls.includes('forcedAllies') && ls.includes('data.aiAllies') && ls.includes('i < forcedAllies.length'), {});
report('S4 5v5 出生点（双方各5格）',
  ls.includes("room.mode === '5v5'") && ls.includes('{x: 6, y: 7}, {x: 3, y: 6}'), {});
report('S5 5v5 队伍分配（i<5 team0）',
  ls.includes("room.mode === '5v5' ? (i < 5 ? 0 : 1)"), {});
report('S6 5v5 阵营判定 isSameTeam',
  ls.includes("state.mode === '2v2' || state.mode === '5v5'"), {});
report('S7 5v5 胜利判定（team制）',
  (ls.match(/state.mode === '2v2' \|\| state.mode === '5v5'/g) || []).length >= 2, {});
report('S8 5v5 全队站位服务端接收',
  ls.includes("teamSpawnPos: is5v5") && ls.includes("is5v5Mode && i < 5"), {});
report('S9 5v5 buff队友判定',
  (ls.match(/state.mode === '2v2' \|\| state.mode === '5v5'/g) || []).length >= 4, {});

/* ===== 客户端 ===== */
report('C1 5v5 模式卡片',
  html.includes("data-mode=\"5v5\"") && html.includes("selectMode('5v5'"), {});
report('C2 modeName 映射',
  gj.includes("'5v5': '5v5 团战'"), {});
report('C3 5v5 确认角色走队伍配置',
  gj.includes("State.selectedMode === '5v5'") && gj.includes('show5v5TeamModal()'), {});
report('C4 5v5 队伍弹窗（选4队友+站位+开始）',
  gj.includes('function show5v5TeamModal') && gj.includes("team5v5-start") && gj.includes("team5v5-deploy"), {});
report('C5 5v5 开局发送 aiAllies + teamSpawnPos',
  gj.includes("State.team5v5AITeam || []") && gj.includes("State.selectedMode === '5v5' && State.deployTeamPos"), {});
report('C6 5v5 部署面板5人',
  gj.includes('Math.min(5, names.length)') && gj.includes("State._deployFor5v5"), {});
report('C7 前端阵营判定含5v5',
  gj.includes("m === '2v2' || m === '5v5'"), {});
report('C8 5槽站位数组',
  (gj.match(/\[null, null, null, null, null\]/g) || []).length >= 2, {});

console.log('----');
console.log(`v33.00-5v5 TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
