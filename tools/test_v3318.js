/**
 * v33.18 专项测试：Sans 专属兑换码 + 已拥有折算不污染共享码表
 *  1) 版本三联同步
 *  2) 离线版 / 联机版码表都含 sans666 → character:'sans'
 *  3) 运行时：新玩家兑换直接入库 Sans、不重复、无效码拒绝
 *  4) 关键回归：已拥有玩家兑换只折算 200 绿宝石，且共享码表 reward 不被改写
 *  5) 关键回归：被"已拥有"兑换过的码，后续新玩家仍能正常领到角色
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
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const netSrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.250', swSrc.includes('mc-card-battle-v1.3.250'));
report('VER local-server?v=111', idxSrc.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224（未改动，保持不变）', idxSrc.includes('js/game.js?v=224'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 静态：码表与发放链路 ================= */
report('S1 离线版码表含 sans666（character:sans / charName:Sans）',
  /'sans666': \{ reward: 0, desc: 'Sans角色', character: 'sans', charName: 'Sans' \}/.test(srvSrc));
report('S2 联机版码表含 sans666',
  /'sans666': \{ reward: 0, desc: 'Sans角色', character: 'sans', charName: 'Sans' \}/.test(netSrc));
report('S3 离线版发放用局部变量 giveReward，不再改写共享码表',
  srvSrc.includes('let giveReward = codeInfo.reward || 0;') &&
  srvSrc.includes('player.gems += giveReward;') &&
  !/codeInfo\.reward = 200/.test(srvSrc));
report('S4 文案动态化，不再硬编码"实体303已拥有"',
  srvSrc.includes('${codeInfo.charName || codeInfo.character}已拥有') &&
  !srvSrc.includes('实体303已拥有'));
report('S5 联机版同样用 giveReward + 支持 character 发放',
  netSrc.includes('var giveReward = codeInfo.reward || 0;') &&
  netSrc.includes("if (codeInfo.character)") &&
  netSrc.includes("character: codeInfo.character || null"));
report('S6 前端消费 redeem_success 的 character 字段',
  gjSrc.includes("} else if (msg.data.character) {") &&
  gjSrc.includes("State.ownedCharacters.indexOf(msg.data.character)"));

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
  const CODES = T.REDEEM_CODES;

  report('RUN1 导出 handleRedeemCode / REDEEM_CODES 可用',
    typeof T.handleRedeemCode === 'function' && CODES && typeof CODES === 'object');

  report('RUN2 码表 sans666 配置正确',
    CODES.sans666 && CODES.sans666.character === 'sans' &&
    CODES.sans666.reward === 0 && CODES.sans666.charName === 'Sans', CODES.sans666);

  // U1 新玩家兑换 → 入库 Sans
  {
    const p = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
    T.handleRedeemCode({}, p, { code: 'sans666' });
    report('U1 新玩家兑换 sans666 → 获得 sans，绿宝石不变，码已登记',
      p.ownedCharacters.includes('sans') && p.gems === 0 &&
      p.redeemedCodes.includes('sans666'),
      { owned: p.ownedCharacters, gems: p.gems, redeemed: p.redeemedCodes });
  }

  // U2 重复兑换 → 状态不变
  {
    const p = { gems: 0, redeemedCodes: ['sans666'], ownedCharacters: ['steve'] };
    T.handleRedeemCode({}, p, { code: 'sans666' });
    report('U2 已兑换过的玩家重复兑换 → 不重复发放',
      !p.ownedCharacters.includes('sans') && p.gems === 0,
      { owned: p.ownedCharacters, gems: p.gems });
  }

  // U3 无效码 → 无副作用
  {
    const p = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
    T.handleRedeemCode({}, p, { code: 'not_a_real_code' });
    report('U3 无效码 → 不发角色、不加绿宝石、不登记',
      !p.ownedCharacters.includes('sans') && p.gems === 0 && p.redeemedCodes.length === 0,
      { owned: p.ownedCharacters, gems: p.gems, redeemed: p.redeemedCodes });
  }

  // U4 关键：已拥有 → 折算 200，且共享码表 reward 仍为 0
  {
    const rewardBefore = CODES.sans666.reward;
    const p = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve', 'sans'] };
    T.handleRedeemCode({}, p, { code: 'sans666' });
    report('U4 已拥有 sans 的玩家兑换 → 得 200 绿宝石，共享码表 reward 未被改写',
      p.gems === 200 && CODES.sans666.reward === rewardBefore && CODES.sans666.reward === 0,
      { gems: p.gems, codeReward: CODES.sans666.reward });
  }

  // U5 关键：被"已拥有"兑换过的码，后续新玩家仍能领到 sans
  {
    const p = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
    T.handleRedeemCode({}, p, { code: 'sans666' });
    report('U5 码未被污染：后续新玩家仍能从 sans666 领到 sans',
      p.ownedCharacters.includes('sans') && p.gems === 0,
      { owned: p.ownedCharacters, gems: p.gems });
  }

  // U6 历史码回归：实体303 已拥有时同样不污染码表
  {
    const rewardBefore = CODES.ld0925.reward;
    const p = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve', 'entity303'] };
    T.handleRedeemCode({}, p, { code: 'ld0925' });
    report('U6 历史码 ld0925 已拥有折算同样不污染码表',
      p.gems === 200 && CODES.ld0925.reward === rewardBefore && CODES.ld0925.reward === 0,
      { gems: p.gems, codeReward: CODES.ld0925.reward });
  }

  // U7 大小写归一
  {
    const p = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
    T.handleRedeemCode({}, p, { code: '  SANS666  ' });
    report('U7 兑换码 trim + 转小写后仍可识别',
      p.ownedCharacters.includes('sans'), { owned: p.ownedCharacters });
  }
} catch (e) {
  report('RUN 运行时断言执行异常', false, String(e && e.stack || e));
}

console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
