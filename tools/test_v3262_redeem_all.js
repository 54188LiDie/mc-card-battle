// v32.62 全角色兑换码「李蝶是最帅的」专项测试
// 用法: node tools/test_v3262_redeem_all.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail || null)); }
}

// ---------- 静态断言 ----------
const indexHtml = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');

report('S1 版本三联（local-server?v=71 / game?v=84 / sw 1.3.25x）',
  indexHtml.includes('local-server.js?v=199') && indexHtml.includes('js/game.js?v=227') &&
  swJs.includes("CACHE_NAME = 'mc-card-battle-v1.3.255'"),
  {});

report('S2 兑换码定义：李蝶是最帅的 → allCharacters: true',
  lsSrc.includes("'李蝶是最帅的': { reward: 0, desc: '全角色解锁', allCharacters: true }"),
  {});

report('S3 服务端处理：allCharacters 解锁商店全部角色（getShopCharacters 派生）',
  lsSrc.includes('if (codeInfo.allCharacters)') &&
  lsSrc.includes('getShopCharacters({ ownedCharacters: [] }).map(c => c.id)'),
  {});

report('S4 服务端回包：ownedCharacters 全量下发',
  lsSrc.includes('ownedCharacters: player.ownedCharacters.slice()'),
  {});

report('S5 前端分支：allCharacters 直接接管 State.ownedCharacters',
  gjSrc.includes('msg.data.allCharacters && Array.isArray(msg.data.ownedCharacters)'),
  {});

// ---------- 运行时断言 ----------
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global;

eval(lsSrc);
const T = window.LocalGameServer._test;

function mkWs() { return { sent: [] }; }
function send(ws, type, data) { ws.sent.push({ type, data }); }

// U1 全量解锁：空角色库 → 商店全部角色入库（离线模式 send 不落 ws 桩 → 按玩家状态断言，v32.60 U8 同款坑）
{
  const ws = mkWs();
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
  T.handleRedeemCode(ws, player, { code: '李蝶是最帅的' });
  const shopIds = T.getShopCharacters({ ownedCharacters: [] }).map(c => c.id);
  const hasAll = shopIds.every(id => player.ownedCharacters.includes(id));
  const noDup = new Set(player.ownedCharacters).size === player.ownedCharacters.length;
  const redeemed = player.redeemedCodes.includes('李蝶是最帅的');
  report('U1 全角色解锁：商店 ' + shopIds.length + ' 角色全部入库且无重复、码已登记',
    hasAll && noDup && redeemed && player.ownedCharacters.length === shopIds.length,
    { owned: player.ownedCharacters.length, shop: shopIds.length, redeemed });
}

// U2 状态断言：解锁后角色库与商店派生列表完全一致
{
  const ws = mkWs();
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: [] };
  T.handleRedeemCode(ws, player, { code: '李蝶是最帅的' });
  const shopIds = T.getShopCharacters({ ownedCharacters: [] }).map(c => c.id).sort();
  report('U2 角色库与商店列表完全一致（含末影龙/实体303/罪烨等）',
    JSON.stringify(player.ownedCharacters.slice().sort()) === JSON.stringify(shopIds) &&
    player.ownedCharacters.includes('ender_dragon') && player.ownedCharacters.includes('entity303'),
    { owned: player.ownedCharacters.length, shop: shopIds.length });
}

// U3 全角色码不重复兑换
{
  const ws = mkWs();
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: [] };
  T.handleRedeemCode(ws, player, { code: '李蝶是最帅的' });
  const ownedAfter1 = player.ownedCharacters.length;
  T.handleRedeemCode(ws, player, { code: '李蝶是最帅的' });
  report('U3 重复兑换被拒（ redeemedCodes 去重，角色库不二次追加）',
    player.redeemedCodes.filter(c => c === '李蝶是最帅的').length === 1 &&
    player.ownedCharacters.length === ownedAfter1,
    { redeemedTimes: player.redeemedCodes.filter(c => c === '李蝶是最帅的').length, owned: player.ownedCharacters.length });
}

// U4 已拥有全部角色 → 不重复追加
{
  const ws = mkWs();
  const shopIds = T.getShopCharacters({ ownedCharacters: [] }).map(c => c.id);
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: shopIds.slice() };
  T.handleRedeemCode(ws, player, { code: '李蝶是最帅的' });
  report('U4 全库已拥有 → 不重复追加（数量不变）',
    player.ownedCharacters.length === shopIds.length &&
    new Set(player.ownedCharacters).size === shopIds.length,
    { owned: player.ownedCharacters.length, shop: shopIds.length });
}

// U5 旧码不回归：ld7891 → +1000 绿宝石
{
  const ws = mkWs();
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: [] };
  T.handleRedeemCode(ws, player, { code: 'ld7891' });
  report('U5 旧码回归：ld7891 → +1000 绿宝石',
    player.gems === 1000 && player.redeemedCodes.includes('ld7891'),
    { gems: player.gems });
}

console.log('\n========== v32.62 全角色兑换码 专项: ' + pass + ' PASS / ' + fail + ' FAIL ==========');
process.exit(fail > 0 ? 1 : 0);
