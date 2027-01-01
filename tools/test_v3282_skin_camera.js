/**
 * v32.82 专项测试：罪烨新皮肤「下界领主」+ 手机版取消视角自动移动
 *
 * ① 皮肤：SKIN_DEFINITIONS 新增 skin-zuiye-netherlord（1200 绿宝石 / legendary 传说 / 罪烨专属），
 *    购买需先解锁罪烨，装备后棋子立绘替换为 images/zuiye_nether_lord.jpg。
 * ② 镜头：手机版（pointer:coarse）不再自动移动视角——己方棋子移动后不回中、大招运镜不推近/不回中；
 *    PC（pointer:fine）保持原有自动跟随。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');

/* ==================== 静态 ==================== */
report('S1 版本 bump（local-server v84 / game v95 / sw 1.3.25x）',
  htmlSrc.includes('local-server.js?v=201') && htmlSrc.includes('js/game.js?v=230') &&
  swSrc.includes('1.3.259'));

report('S2 罪烨皮肤定义：下界领主 / 传说 / 1200 绿宝石 / 罪烨专属',
  /id: 'skin-zuiye-netherlord', name: '下界领主', charId: 'zui_ye'/.test(serverSrc) &&
  /skin-zuiye-netherlord'[\s\S]{0,300}price: 1200/.test(serverSrc) &&
  /skin-zuiye-netherlord'[\s\S]{0,300}rarity: 'legendary'/.test(serverSrc) &&
  /skin-zuiye-netherlord'[\s\S]{0,300}image: 'images\/zuiye_nether_lord\.jpg'/.test(serverSrc));

report('S3 贴图文件存在（源 + PC 镜像 + Android assets）',
  fs.existsSync(path.join(ROOT, 'mobile-app/www/images/zuiye_nether_lord.jpg')) &&
  fs.existsSync(path.join(ROOT, 'desktop-app/www/images/zuiye_nether_lord.jpg')) &&
  fs.existsSync(path.join(ROOT, 'mobile-app/android/app/src/main/assets/public/images/zuiye_nether_lord.jpg')));

report('S4 皮肤 charId 必须等于罪烨角色 id（zui_ye），否则买不了/贴图不生效',
  /'zui_ye': \{ id: 'zui_ye', name: '罪烨'/.test(serverSrc) &&
  /skin-zuiye-netherlord', name: '下界领主', charId: 'zui_ye'/.test(serverSrc));

report('S5 前端品质映射 legendary→传说 + 商店按角色分组渲染',
  gameSrc.includes("legendary: '传说'") && gameSrc.includes('rarity-badge rarity-${skin.rarity}') &&
  gameSrc.includes('skin.price'));

report('S6 手机端判定函数 isTouchViewport（pointer: coarse）',
  /function isTouchViewport\(\) \{[\s\S]{0,320}matchMedia\('\(pointer: coarse\)'\)\.matches/.test(gameSrc));

report('S7 己方棋子移动后不再自动回中（recenterCameraIfIdle 触屏直接 return）',
  /function recenterCameraIfIdle\(zoomTo\) \{[\s\S]{0,120}if \(isTouchViewport\(\)\) return;/.test(gameSrc));

report('S8 大招运镜：瞬间切镜不回中（v33.30 修复特效偏移）',
  /if \(!isTouchViewport\(\)\) \{[\s\S]{0,200}centerCameraOnPiece\(el, Math\.max\(1\.25, z0 \* 1\.15\), false\);/.test(gameSrc) &&
  gameSrc.includes('State._ultCamActive = true;') &&
  !gameSrc.includes('centerCameraOnPiece(mine, 1, true);'));

report('S9 玩家手动找回视角的入口保留（重置按钮 + 双击 + 缩放）',
  htmlSrc.includes('onclick="resetZoom()"') && gameSrc.includes("boardContainer.addEventListener('dblclick'") &&
  gameSrc.includes('window.resetZoom = function()'));

/* ==================== 运行时 ==================== */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

function mkPlayer(opts) {
  return {
    name: '我', gems: opts.gems === undefined ? 3000 : opts.gems,
    ownedCharacters: opts.owned || [],
    ownedSkins: [], equippedSkin: null, equippedSkins: {},
    redeemedCodes: []
  };
}
function mkWs() {
  const msgs = [];
  return { msgs, ws: { readyState: 1, onmessage: e => msgs.push(JSON.parse(e.data)) } };
}

// U1 皮肤表里能查到罪烨皮肤，字段正确
{
  const s = T.SKIN_DEFINITIONS.find(x => x.id === 'skin-zuiye-netherlord');
  report('U1 罪烨皮肤在 SKIN_DEFINITIONS 中且字段正确',
    !!s && s.name === '下界领主' && s.charId === 'zui_ye' && s.price === 1200 &&
    s.rarity === 'legendary' && s.image === 'images/zuiye_nether_lord.jpg',
    s ? { name: s.name, price: s.price, rarity: s.rarity, charId: s.charId } : null);
}

// 服务端 send() 是 setTimeout(...,5) 异步投递，运行时用例需等一拍
const tick = () => new Promise(r => setTimeout(r, 40));

// U2 未解锁罪烨 → 购买被拒
(async () => {
{
  const p = mkPlayer({ owned: ['steve'], gems: 3000 });
  const { msgs, ws } = mkWs();
  T.handleBuySkin(ws, p, { skinId: 'skin-zuiye-netherlord' });
  await tick();
  const err = msgs.find(m => m.type === 'error');
  report('U2 未解锁罪烨时购买被拒（提示需先解锁角色）',
    !!err && p.gems === 3000 && p.ownedSkins.length === 0,
    { err: err && err.data && err.data.message, gems: p.gems });
}

// U3 已解锁罪烨 → 1200 绿宝石购买成功
{
  const p = mkPlayer({ owned: ['zui_ye'], gems: 1500 });
  const { msgs, ws } = mkWs();
  T.handleBuySkin(ws, p, { skinId: 'skin-zuiye-netherlord' });
  await tick();
  const ok = msgs.find(m => m.type === 'skin_purchase_success');
  report('U3 已解锁罪烨：1500 绿宝石买下 1200 皮肤，余额 300',
    !!ok && p.gems === 300 && p.ownedSkins.includes('skin-zuiye-netherlord'),
    { gems: p.gems, owned: p.ownedSkins });
}

// U4 绿宝石不足 → 拒绝
{
  const p = mkPlayer({ owned: ['zui_ye'], gems: 1199 });
  const { msgs, ws } = mkWs();
  T.handleBuySkin(ws, p, { skinId: 'skin-zuiye-netherlord' });
  await tick();
  const err = msgs.find(m => m.type === 'error');
  report('U4 绿宝石不足（1199 < 1200）购买被拒',
    !!err && p.ownedSkins.length === 0, { err: err && err.data && err.data.message });
}

// U5 装备后写入 equippedSkins['zui_ye']，商店标记为已装备
{
  const p = mkPlayer({ owned: ['zui_ye'], gems: 1500 });
  p.ownedSkins.push('skin-zuiye-netherlord');
  const { msgs, ws } = mkWs();
  T.handleEquipSkin(ws, p, { skinId: 'skin-zuiye-netherlord' });
  await tick();
  const shop = T.getSkinShopData(p);
  const item = shop.find(s => s.id === 'skin-zuiye-netherlord');
  report('U5 装备后 equippedSkins[zui_ye] 生效，商店显示已装备',
    p.equippedSkins && p.equippedSkins['zui_ye'] === 'skin-zuiye-netherlord' &&
    !!item && item.equipped === true && item.charUnlocked === true,
    { equippedSkins: p.equippedSkins, equipped: item && item.equipped });
}

// U6 装备后棋子立绘换成下界领主贴图（未装备时用角色默认贴图）
{
  const gp = { character: { id: 'zui_ye', image: 'images/zuiye.jpg' }, equippedSkin: 'skin-zuiye-netherlord' };
  const img = T.resolveCharacterImage(gp);
  const gp2 = { character: { id: 'zui_ye', image: 'images/zuiye.jpg' }, equippedSkin: null };
  report('U6 罪烨装备皮肤后立绘=下界领主贴图；未装备=默认贴图',
    img === 'images/zuiye_nether_lord.jpg' && T.resolveCharacterImage(gp2) === 'images/zuiye.jpg',
    { withSkin: img, without: T.resolveCharacterImage(gp2) });
}

// U7 存档清洗不会误删新皮肤（旧档兼容）
{
  const data = { ownedSkins: ['skin-zuiye-netherlord', 'skin-default'], equippedSkin: 'skin-zuiye-netherlord', equippedSkins: { zui_ye: 'skin-zuiye-netherlord' } };
  const out = T.sanitizeSkinData(data);
  report('U7 sanitizeSkinData 保留新皮肤、剔除已下架皮肤',
    out.ownedSkins.includes('skin-zuiye-netherlord') && !out.ownedSkins.includes('skin-default') &&
    out.equippedSkins.zui_ye === 'skin-zuiye-netherlord',
    out);
}

// U8 皮肤商店数据里罪烨分组可购买（解锁后）
{
  const p = mkPlayer({ owned: ['zui_ye'], gems: 3000 });
  const shop = T.getSkinShopData(p);
  const item = shop.find(s => s.id === 'skin-zuiye-netherlord');
  report('U8 商店条目：1200 价格 + 角色已解锁 + 未拥有',
    !!item && item.price === 1200 && item.charUnlocked === true && item.owned === false &&
    item.charName === '罪烨',
    item ? { price: item.price, charName: item.charName, owned: item.owned } : null);
}

const pass = results.filter(r => r.ok).length;
console.log('==== ' + pass + '/' + results.length + ' 通过 ====');
if (pass !== results.length) process.exit(1);
})();
