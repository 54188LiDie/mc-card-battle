/* v33.97 专项：
 * ①李蝶一号 6★传说（rarity legendary / PVP 商店传说 / 勋章商店 6 勋章）
 * ②PVP 点券直购李蝶一号（60 点券；points.js 扣券写 mc_characters，服务端 points_buy_character 授予）
 * ③点券在 PVE 购买升级材料与经验（pveExp/pveMat 兑换项写入 PVE 存档 exp/mats）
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

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ps = fs.readFileSync(path.join(WWW, 'js', 'points.js'), 'utf8');
const ds = fs.readFileSync(path.join(WWW, 'js', 'daily.js'), 'utf8');

/* ===== A. 6★传说注册 ===== */
report('A1 lidie1 角色定义 rarity=legendary（6★传说）',
  /'lidie1': \{ id: 'lidie1', name: '李蝶一号分身', rarity: 'legendary'/.test(ls));
report('A2 PVP 商店列表含 lidie1 且为 legendary',
  /\{ id: 'lidie1', name: '李蝶一号分身', rarity: 'legendary', icon: '🥋', price: 888/.test(ls));
report('A3 勋章商店含 lidie1（cost 6, legendary）',
  /\{ kind: 'character', id: 'lidie1',\s*name: '李蝶一号分身',\s*icon: '🥋', cost: 6, legendary: true \}/.test(ds));
report('A4 PVP 商店卡片同时显示勋章兑换 + 点券购买按钮',
  gj.includes('window.PointsSystem.pvpCharPointPrice') &&
  gj.includes("onclick=\"PointsUI.doBuyPvpChar('${char.id}')\"") &&
  gj.includes('medalItem.cost} 勋章兑换'));

/* ===== B. 点券直购 PVP 角色（运行时沙箱） ===== */
function loadPointsSandbox(pveStub) {
  const store = { mc_characters: JSON.stringify(['steve']) };
  const sb = {
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    console: console, Date: Date, Math: Math, JSON: JSON,
    parseInt: parseInt, String: String, module: { exports: {} }, exports: {},
    CHARACTER_DEFINITIONS: { lidie1: { id: 'lidie1', name: '李蝶一号分身', rarity: 'legendary' } },
    PVE: pveStub,
    send: function () {}
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(ps, sb, { filename: 'points.js' });
  return { P: sb.PointsSystem, store, sb };
}
report('B1 PVP_CHAR_POINT_PRICE 定价 lidie1=60',
  ps.includes('var PVP_CHAR_POINT_PRICE = { lidie1: 60 }') &&
  ps.includes('function pvpCharPointPrice(charId)'));
report('B2 buyPvpCharacter/pvpCharPointPrice 已导出（含 _test）',
  (function () {
    const { P } = loadPointsSandbox(null);
    return typeof P.buyPvpCharacter === 'function' && typeof P.pvpCharPointPrice === 'function' &&
      typeof P._test.buyPvpCharacter === 'function' && P._test.PVP_CHAR_POINT_PRICE.lidie1 === 60;
  })());
report('B3 点券不足时购买失败且不写角色',
  (function () {
    const { P, store } = loadPointsSandbox(null);
    const r = P.buyPvpCharacter('lidie1'); // 默认余额 0
    return r.ok === false && store.mc_characters === JSON.stringify(['steve']);
  })());
report('B4 余额充足时扣 60 点券并写入 mc_characters',
  (function () {
    const { P, store } = loadPointsSandbox(null);
    // 走作者码/充值不易，直接用 _test.spend 反向补券：先 createOrder + redeem 走真实路径
    const ord = P.createOrder('p6'); // 6元=60点券订单
    P._test.writeData(Object.assign(P._test.readData(), {
      balance: 60, orders: [{ id: ord.id, points: 60, status: 'claimed' }]
    }));
    const r = P.buyPvpCharacter('lidie1');
    const owned = JSON.parse(store.mc_characters);
    return r.ok === true && r.price === 60 && r.balance === 0 &&
      owned.indexOf('lidie1') >= 0 && owned.indexOf('steve') >= 0;
  })());
report('B5 重复购买被拒绝',
  (function () {
    const { P, store } = loadPointsSandbox(null);
    store.mc_characters = JSON.stringify(['steve', 'lidie1']);
    const r = P.buyPvpCharacter('lidie1');
    return r.ok === false && /已拥有/.test(r.error);
  })());
report('B6 服务端 points_buy_character 消息接线',
  ls.includes("case 'points_buy_character':") &&
  ls.includes('function handlePointsBuyCharacter') &&
  /const def = CHARACTER_DEFINITIONS\[id\];[\s\S]{0,120}def\.rarity !== 'legendary'/.test(ls) &&
  ls.includes("send(ws, 'purchase_success', { characterId: id, gems: player.gems, viaPoints: true })"));

/* ===== C. 点券 PVE 购买经验/材料（运行时沙箱） ===== */
function makePveStub() {
  const st = { emeralds: 0, diamonds: 0, exp: 0, mats: { iron1: 0, iron2: 0, gold: 0, diamond: 0, tpl1: 0, tpl2: 0 } };
  let saved = 0;
  return {
    state: () => st,
    save: () => { saved++; },
    getsSaved: () => saved
  };
}
report('C1 EXCHANGES 含 pveExp×2 / pveMat×3 兑换项',
  (function () {
    const { P } = loadPointsSandbox(makePveStub());
    const ex = P._test.EXCHANGES;
    return ['exp500', 'exp2000', 'matIron2', 'matTpl2', 'matGold'].every(id => ex.some(e => e.id === id)) &&
      ex.find(e => e.id === 'exp500').target === 'pveExp' &&
      ex.find(e => e.id === 'matIron2').target === 'pveMat' &&
      ex.find(e => e.id === 'matIron2').matId === 'iron2';
  })());
report('C2 PVE 兑换页过滤包含经验/材料项',
  ps.includes("e.target === 'pveGem' || e.target === 'pveDia' || e.target === 'pveExp' || e.target === 'pveMat'"));
report('C3 exchange(pveExp) 写入 PVE 存档 exp 并 save',
  (function () {
    const pve = makePveStub();
    const { P } = loadPointsSandbox(pve);
    P._test.writeData(Object.assign(P._test.readData(), { balance: 100 }));
    const r = P.exchange('exp500');
    return r.ok === true && r.gain === 500 && pve.state().exp === 500 && pve.getsSaved() >= 1;
  })());
report('C4 exchange(pveMat) 写入 PVE 存档 mats[matId] 并 save',
  (function () {
    const pve = makePveStub();
    const { P } = loadPointsSandbox(pve);
    P._test.writeData(Object.assign(P._test.readData(), { balance: 100 }));
    const r = P.exchange('matIron2');
    return r.ok === true && r.target === 'pveMat' && r.matId === 'iron2' &&
      pve.state().mats.iron2 === 3 && pve.getsSaved() >= 1;
  })());
report('C5 点券不足时 PVE 兑换失败且不改存档',
  (function () {
    const pve = makePveStub();
    const { P } = loadPointsSandbox(pve);
    const r = P.exchange('exp2000'); // 余额 0
    return r.ok === false && pve.state().exp === 0 && pve.getsSaved() === 0;
  })());
report('C6 exchange 返回 result 含 matId（PVE 材料提示用）',
  ps.includes('return { ok: true, gain: gain, target: ex.target, matId: ex.matId, balance: paid.balance };') &&
  ps.includes('var MAT_LABEL =') && ps.includes('function doBuyPvpChar'));

console.log('\n==== v3397 专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
