/* v1.0 专项：PVP 点券兑换战令勋章
   10 点券 = 1 枚战令勋章（50 点券 = 5 枚批量），仅 PVP 点券兑换页展示，
   勋章进入 DailyQuest.medals 存档，可用于战令商店兑换传说角色 / 皮肤。
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const dailySrc = fs.readFileSync(path.join(WWW, 'js', 'daily.js'), 'utf8');
const pointsSrc = fs.readFileSync(path.join(WWW, 'js', 'points.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'hotupdate', 'manifest.json'), 'utf8'));

function loadSandbox(balance) {
  const store = { mc_points_v1: JSON.stringify({ balance: balance || 0, lifetime: 0, orders: [], logs: [], newbieUsed: true, claimedCodes: [] }) };
  const sb = {
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; },
      clear: () => { Object.keys(store).forEach(k => delete store[k]); }
    },
    console, Date, Math, JSON, parseInt, String,
    module: { exports: {} }, exports: {}
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(dailySrc, sb, { filename: 'daily.js' });
  vm.runInContext(pointsSrc, sb, { filename: 'points.js' });
  return { sb, P: sb.PointsSystem, D: sb.DailyQuest, store };
}

/* ---------- 结构与版本 ---------- */
report('S1 资源版本串 daily.js?v=7 / points.js?v=10 / sw 1.3.252',
  html.includes('js/daily.js?v=7') && html.includes('js/points.js?v=10') && sw.includes('mc-card-battle-v1.3.255'));
report('S2 五端镜像一致',
  ['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].every(m =>
    fs.readFileSync(path.join(ROOT, m, 'js/daily.js'), 'utf8') === dailySrc &&
    fs.readFileSync(path.join(ROOT, m, 'js/points.js'), 'utf8') === pointsSrc &&
    fs.readFileSync(path.join(ROOT, m, 'index.html'), 'utf8') === html &&
    fs.readFileSync(path.join(ROOT, m, 'sw.js'), 'utf8') === sw));
report('S3 热更新清单已包含变更资源',
  /^1\.0(?:\.\d+)?$/.test(manifest.version) && manifest.native === 2 && manifest.files['js/daily.js'] && manifest.files['js/points.js']);
report('S4 DailyQuest 正式导出 grantMedals',
  typeof loadSandbox(0).D.grantMedals === 'function' &&
  dailySrc.includes('_grantMedals: grantMedals'));
report('S5 EXCHANGES 含 PVP 勋章兑换两档',
  pointsSrc.includes("id: 'pvp_medal1', points: 10, gain: 1, target: 'pvpMedal'") &&
  pointsSrc.includes("id: 'pvp_medal5', points: 50, gain: 5, target: 'pvpMedal'"));
report('S6 UI 仅 PVP 展示勋章 + 战令跳转',
  pointsSrc.includes("e.target === 'pvpGem' || e.target === 'pvpMedal'") &&
  pointsSrc.includes('gotoPvpPass') && pointsSrc.includes('>前往 PVP 战令</button>') &&
  pointsSrc.includes("r.target === 'pvpMedal' ? '战令勋章'"));

/* ---------- 行为 ---------- */
{
  const c = loadSandbox(100);
  const bad = c.D.grantMedals(0).ok === false && c.D.grantMedals(-3).ok === false && c.D.grantMedals('x').ok === false;
  report('B1 grantMedals 仅接受正整数', bad && c.D.getSummary().medals === 0);
}
{
  const c = loadSandbox(100);
  const r = c.P.exchange('pvp_medal1');
  report('B2 10 点券兑换 1 枚勋章',
    r.ok && r.target === 'pvpMedal' && r.gain === 1 && r.balance === 90 &&
    c.D.getSummary().medals === 1 && c.P.balance() === 90, r);
}
{
  const c = loadSandbox(100);
  const r = c.P.exchange('pvp_medal5');
  report('B3 50 点券批量兑换 5 枚勋章',
    r.ok && r.gain === 5 && r.balance === 50 && c.D.getSummary().medals === 5, r);
}
{
  const c = loadSandbox(5);
  const r = c.P.exchange('pvp_medal1');
  report('B4 点券不足不扣费不发勋章',
    !r.ok && c.P.balance() === 5 && c.D.getSummary().medals === 0, r);
}
{
  const c = loadSandbox(60);
  c.P.exchange('pvp_medal5');
  const item = c.D.SHOP.find(it => it.cost <= c.D.getSummary().medals);
  const r = c.D.redeem(item.kind, item.id);
  report('B5 兑换所得勋章可用于战令商店',
    !!item && r.ok && c.D.getSummary().medals === 5 - item.cost, { item: item && item.id, r });
}
{
  const c = loadSandbox(50);
  c.P.exchange('pvp50');
  report('B6 原 PVP 绿宝石兑换未受影响',
    c.P.balance() === 0 && c.store.mc_gems === '5000' && c.D.getSummary().medals === 0);
}

console.log('==== v1.0 战令勋章兑换专项 ' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
