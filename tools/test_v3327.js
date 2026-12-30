/**
 * v33.27 专项测试：Chara 专属兑换码 chara666
 *  - 静态：码表项 / 版本三联 / PC 版本
 *  - 动态：解锁 Chara、重复兑换拒绝、已拥有折算 200 绿宝石、大小写不敏感、不改写共享码表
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
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 & 资源 ================= */
report('VER SW v1.3.251', swSrc.includes('mc-card-battle-v1.3.251'));
report('VER local-server.js?v=196', idxSrc.includes('js/local-server.js?v=196'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 静态：码表 ================= */
report('S1 码表新增 chara666 → 角色 Chara',
  srvSrc.includes("'chara666': { reward: 0, desc: 'Chara角色', character: 'chara', charName: 'Chara' }"));
report('S2 sans666 仍在且加逗号（码表结构合法）',
  srvSrc.includes("'sans666': { reward: 0, desc: 'Sans角色', character: 'sans', charName: 'Sans' },"));
report('S3 发放使用局部变量、不改写共享码表',
  srvSrc.includes('let giveReward = codeInfo.reward || 0;') &&
  srvSrc.includes('giveReward = 200;') &&
  !srvSrc.includes('codeInfo.reward = '));

/* ================= 运行时 ================= */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global;
eval(srvSrc);
const T = window.LocalGameServer._test;

function mkWs() { return { sent: [] }; }
function send(ws, type, data) { ws.sent.push({ type, data }); }

// U1 首次兑换：解锁 Chara，reward 0，码已登记
{
  const ws = mkWs();
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
  T.handleRedeemCode(ws, player, { code: 'chara666' });
  report('U1 首次兑换：解锁 Chara、reward=0、码已登记',
    player.ownedCharacters.includes('chara') && player.gems === 0 &&
    player.redeemedCodes.includes('chara666'),
    { owned: player.ownedCharacters, gems: player.gems });
}

// U2 大小写不敏感：CHARA666 亦可用
{
  const ws = mkWs();
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
  T.handleRedeemCode(ws, player, { code: 'CHARA666' });
  report('U2 大小写不敏感：CHARA666 解锁 Chara',
    player.ownedCharacters.includes('chara') && player.redeemedCodes.includes('chara666'),
    { owned: player.ownedCharacters });
}

// U3 重复兑换被拒
{
  const ws = mkWs();
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
  T.handleRedeemCode(ws, player, { code: 'chara666' });
  const ownedLen = player.ownedCharacters.length;
  T.handleRedeemCode(ws, player, { code: 'chara666' });
  report('U3 重复兑换被拒（只登记一次、角色不重复）',
    player.redeemedCodes.filter(c => c === 'chara666').length === 1 &&
    player.ownedCharacters.length === ownedLen,
    { times: player.redeemedCodes.filter(c => c === 'chara666').length });
}

// U4 已拥有 Chara → 折算 200 绿宝石，且不改写码表
{
  const ws = mkWs();
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve', 'chara'] };
  const rewardBefore = T.REDEEM_CODES['chara666'].reward;
  T.handleRedeemCode(ws, player, { code: 'chara666' });
  report('U4 已拥有 → 折算 200 绿宝石、共享码表未被改写',
    player.gems === 200 && T.REDEEM_CODES['chara666'].reward === rewardBefore && rewardBefore === 0,
    { gems: player.gems, tableReward: T.REDEEM_CODES['chara666'].reward });
}

// U5 不影响其他角色码：sans666 仍正常
{
  const ws = mkWs();
  const player = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
  T.handleRedeemCode(ws, player, { code: 'sans666' });
  report('U5 回归：sans666 仍能解锁 Sans',
    player.ownedCharacters.includes('sans') && player.gems === 0,
    { owned: player.ownedCharacters });
}

console.log('\n========== v33.27 Chara兑换码 专项: ' + pass + ' PASS / ' + fail + ' FAIL ==========');
process.exit(fail > 0 ? 1 : 0);
