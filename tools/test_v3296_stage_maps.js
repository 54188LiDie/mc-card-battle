// v32.96 专项测试：不同关卡不同主题地图
// 用法: node tools/test_v3296_stage_maps.js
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
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');

/* ==================== 静态 ==================== */
report('S1 服务端新增 5 个主题地图定义',
  ["'mine'","'deep'","'nether'","'end'","'ancient'"].every(id => lsSrc.includes("  " + id + ": {")), {});
report('S2 buildStagePayload 下发 mapId', pveSrc.includes("mapId: st.map || 'random'"), {});
report('S3 game.js 使用 cfg.mapId', gjSrc.includes("mapId: cfg.mapId || 'random'"), {});
report('S4 服务端 room.mapId 链路（PVE 创建地图）',
  lsSrc.includes("mapId: data.mapId || 'random'") && lsSrc.includes('generateBoard(8, mapId'), {});

/* ==================== 运行时 ==================== */
global.localStorage = {
  _d: {}, getItem(k){return this._d[k]!==undefined?this._d[k]:null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];}
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style:{}, classList:{add(){},remove(){},contains:()=>false}, addEventListener(){}, appendChild(){}, remove(){}, querySelector:()=>null, setAttribute(){} }),
  addEventListener(){}, body:{ classList:{add(){},remove(){},contains:()=>false}, appendChild(){} }
};
(function(){let s=20261101>>>0;Math.random=function(){s|=0;s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};})();
eval(lsSrc);
eval(pveSrc);
const PVE = window.PVE;
const T = window.LocalGameServer._test;

/* ---------- U1 全部关卡都带 map（v33.04 第七章扩至 32 关） ---------- */
{
  const missing = PVE.STAGES.filter(st => !st.map);
  report('U1 64 个关卡全部配置主题地图（含格灵岛反攻+BOSS挑战，v33.76）', PVE.STAGES.length === 64 && missing.length === 0,
    { total: PVE.STAGES.length, missing: missing.map(s=>s.id) });
}
/* ---------- U2 章节主题映射正确 ---------- */
{
  const byId = {};
  PVE.STAGES.forEach(st => byId[st.id] = st.map);
  const expect = {
    '1-1':'mine','1-4':'mine','1-5':'nether',
    '2-1':'deep','2-5':'deep','3-1':'nether','3-5':'nether',
    '4-1':'end','4-5':'end','5-1':'ancient','6-1':'ancient',
    '7-1':'archive','7-5':'archive'
  };
  let ok = true, bad = {};
  Object.keys(expect).forEach(id => { if (byId[id] !== expect[id]) { ok=false; bad[id]=byId[id]; } });
  report('U2 各章主题映射正确（矿洞/深岩/下界/末地/遗迹/灰烬圣所）', ok, bad);
}
/* ---------- U3 buildStagePayload 透传 mapId ---------- */
{
  const st = PVE.STAGES.find(s => s.id === '1-5');
  const payload = PVE._debug.buildStagePayload(st);
  report('U3 岩心熔炉(1-5) payload 带 nether 地图', payload.mapId === 'nether', { mapId: payload.mapId });
}
/* ---------- U4 不同地图生成不同地形分布 ---------- */
{
  function distribution(mapId) {
    // v34.25：固定本地种子，避免牌库随机化改变全局 Math.random 序列导致地形统计抖动
    let _s = 20261226;
    const _origRandom = Math.random;
    Math.random = function () { _s = (Math.imul(1664525, _s) + 1013904223) >>> 0; return _s / 4294967296; };
    try {
    const mk = (e) => T.buildPveAllyCharacter(e);
    const room = {
      id: 'rM', mode: '1v1', mapId,
      players: [
        { id:'a', name:'a', character: mk({id:'steve',star:3,level:1}), isAI:false },
        { id:'b', name:'b', character: mk({id:'alex',star:3,level:1}), isAI:true }
      ], ready:{}, spectators:[]
    };
    const state = T.createGameState(room);
    const cnt = {};
    state.board.forEach(row => row.forEach(c => cnt[c.id] = (cnt[c.id]||0)+1));
    return cnt;
    } finally { Math.random = _origRandom; }
  }
  const lava = distribution('nether');
  const mine = distribution('mine');
  const end = distribution('end');
  report('U4 下界地图岩浆格 > 矿洞地图岩浆格', (lava.lava||0) > (mine.lava||0), { lava:lava.lava||0, mineMine:mine.lava||0 });
  report('U5 矿洞地图高山格 > 下界地图高山格', (mine.mountain||0) > (lava.mountain||0), { mine:mine.mountain||0, nether:lava.mountain||0 });
  report('U6 末地地图迷雾格 > 下界地图迷雾格', (end.fog||0) > (lava.fog||0), { end:end.fog||0, nether:lava.fog||0 });
}

console.log('----');
console.log(`v32.96 STAGE-MAP TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
