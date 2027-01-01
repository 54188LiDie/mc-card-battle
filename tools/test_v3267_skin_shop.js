// v32.67 皮肤商店系统 专项测试：源码断言(S) + 运行时(U，纯Node + _test钩子)
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8').replace(/\r\n/g, '\n');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8').replace(/\r\n/g, '\n');
const pveSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/pve.js'), 'utf8').replace(/\r\n/g, '\n');
const cssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/battle-v3.css'), 'utf8');
const styleSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/style.css'), 'utf8');
const pveCssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/pve.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8').replace(/\r\n/g, '\n');
const steveAngryOk = fs.existsSync(path.join(ROOT, 'mobile-app/www/images/steve_angry.jpg'));
const witherMcwarOk = fs.existsSync(path.join(ROOT, 'mobile-app/www/images/wither_mcwar.jpg'));

// ============ S 系列：源码 ============
report('S1 版本号 bump（local-server?v=74 / game?v=85 / pve v10 / style v4 / battle-v3 v11 / sw 1.3.25x）+ 主界面「皮肤商店」',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('js/pve.js?v=61') && htmlSrc.includes('css/pve.css?v=44') &&
  htmlSrc.includes('css/style.css?v=27') && htmlSrc.includes('css/battle-v3.css?v=52') &&
  /1.3.2[5-9][0-9]/.test(swSrc) && htmlSrc.includes("showSkinShop('pvp')") &&
  htmlSrc.includes('<h2 class="screen-title"><span class="screen-title-icon">🎨</span>PVP 皮肤商店</h2>'));

report('S2 新皮肤定义：愤怒的史蒂夫(史诗300, steve_angry.jpg) / 凋灵MC战纪(传说800, wither_mcwar.jpg) / 龙MC战纪带fx',
  serverSrc.includes("{ id: 'skin-steve-angry', name: '愤怒的史蒂夫', charId: 'steve', icon: '😤', price: 300, rarity: 'epic', image: 'images/steve_angry.jpg', fx: '大招蓝色剑气 · 矿车拉拽粒子' }") &&
  serverSrc.includes("{ id: 'skin-wither-mcwar', name: 'MC战纪', charId: 'wither', icon: '⚔️', price: 800, rarity: 'legendary', image: 'images/wither_mcwar.jpg', fx: '大招蓝色风暴 · 凋灵之首爆炸特效' }") &&
  /id: 'skin-enderdragon-mcwar'[\s\S]{0,200}fx: '龙息敌人环绕粒子 · 吞噬爆血粒子'/.test(serverSrc) &&
  steveAngryOk && witherMcwarOk);

report('S3 每角色装备表：loadPlayerData 读 mc_equipped_skins + 旧档迁移 + savePlayerData 持久化（v32.68 清洗后不再有 skin-default 分支）',
  serverSrc.includes("localStorage.getItem('mc_equipped_skins')") &&
  /if \(!Object\.keys\(equippedSkins\)\.length && equippedSkin\) \{/.test(serverSrc) &&
  serverSrc.includes("if (data.equippedSkins) localStorage.setItem('mc_equipped_skins', JSON.stringify(data.equippedSkins));"));

report('S4 equip_skin：角色皮肤写入 equippedSkins[charId]，全局 equippedSkin 保留（大厅图标）',
  /if \(!player\.ownedSkins\.includes\(skin\.id\)\) \{[\s\S]{0,80}未拥有该皮肤[\s\S]{0,200}player\.equippedSkins\[skin\.charId\] = skin\.id;/.test(serverSrc) &&
  /player\.equippedSkins = player\.equippedSkins \|\| \{\};[\s\S]{0,120}player\.equippedSkin = skin\.id;/.test(serverSrc));

report('S5 createGameState：PVE pveSkin 优先 + equippedSkins[charId] 查询 + skinIcon 随之解析',
  /if \(isPve && p\.pveSkin\) \{[\s\S]{0,120}equippedSkin = p\.pveSkin;/ .test(serverSrc) &&
  /const skinMap = lobbyPlayer\.equippedSkins \|\| \{\};[\s\S]{0,140}equippedSkin = \(charData\.id && skinMap\[charData\.id\]\) \|\| lobbyPlayer\.equippedSkin \|\| null;/.test(serverSrc) &&
  serverSrc.includes('const skinIcon = getSkinIconById(equippedSkin);'));

report('S6 广播白名单：equippedSkin（game_start + 增量两处）',
  (serverSrc.match(/equippedSkin: gp\.equippedSkin \|\| null,/g) || []).length >= 2);

report('S7 皮肤商店 UI：按角色分组（skin-group-head/avatar）+ 装配按钮 + 特效标签',
  gameSrc.includes("groupMap[key] = { charId: skin.charId, skins: [] };") &&
  gameSrc.includes("skin-group-avatar piece-img") &&
  gameSrc.includes("onclick=\\\"equipSkin('") === false && // onclick 用单引号拼接，防误配
  gameSrc.includes(">装配</button>") &&
  gameSrc.includes("skin-fx-tag") && styleSrc.includes('.skin-group-head') && styleSrc.includes('.skin-fx-tag'));

report('S8 角色详情弹窗：openCharInfo/renderCharInfoModal + 信息区 + 技能速览 + 皮肤购买/装配',
  gameSrc.includes("window.openCharInfo = function(charId)") &&
  gameSrc.includes("function renderCharInfoModal(charId, skins)") &&
  gameSrc.includes("charinfo-hero") && gameSrc.includes("charinfo-skins") &&
  gameSrc.includes("send('get_skin_shop', {})") &&
  styleSrc.includes('.charinfo-skin-item'));

report('S9 角色商店：贴图头像（shop-avatar piece-img）+ 已拥有角色「详情 / 皮肤」按钮',
  gameSrc.includes("shop-avatar piece-img") &&
  gameSrc.includes("详情 / 皮肤</button>"));

report('S10 PVE 皮肤配置：buildStagePayload 带 skin / equippedSkinFor 校验拥有 / openChar 皮肤栏 / equipSkin 共享写档',
  pveSrc.includes("skin: equippedSkinFor(id)") &&
  /function equippedSkinFor\(cid\) \{[\s\S]{0,400}mc_skins[\s\S]{0,300}mc_equipped_skins[\s\S]{0,300}sk\.charId === cid/.test(pveSrc) &&
  pveSrc.includes("🎨 皮肤") && pveSrc.includes("PVE.equipSkin('") &&
  pveSrc.includes("localStorage.setItem('mc_equipped_skins'") &&
  pveSrc.includes("equipSkin: equipSkin") && pveCssSrc.includes('.pve-skin-thumb'));

report('S11 PVE 链路：createPveGame 传 pveSkin（本人+AI队友）',
  /players\.push\(\{[\s\S]{0,220}pveSkin: team\[0\]\.skin \|\| null,/.test(serverSrc) &&
  /character: buildPveAllyCharacter\(team\[i\]\),[\s\S]{0,80}pveSkin: team\[i\]\.skin \|\| null,/.test(serverSrc));

report('S12 皮肤特效钩子：casterSkinOf + 末影龙(龙息环绕/吞噬爆血) + 史蒂夫(矿车拉拽/大招蓝) + 凋灵(凋灵之首爆炸/风暴蓝)',
  gameSrc.includes("function casterSkinOf(playerId)") &&
  (gameSrc.includes("if (d.skinId === 'skin-enderdragon-mcwar' && Array.isArray(d.hitIds))") || gameSrc.includes("var edSkin = d.skinId === 'skin-enderdragon-mcwar'")) &&
  (gameSrc.includes("if (d.skinId === 'skin-enderdragon-mcwar' && d.targetId)") || gameSrc.includes("var dvSkin = d.skinId === 'skin-enderdragon-mcwar'")) &&
  gameSrc.includes("spawnSkinPullFx(t.id)") &&
  gameSrc.includes("createSteveUltimateFx(d.playerId, targets, casterSkinOf(d.playerId) === 'skin-steve-angry')") &&
  (gameSrc.includes("if (witherSkinBlue) spawnSkinBlueExplosion(t.id);") || gameSrc.includes("if (witherSkinBlue) {\n              spawnSkinBlueExplosion(t.id);")) &&
  (gameSrc.includes("createParticlesById(t.id, witherStormSkin ? 'spark' : 'ice', 12);") || gameSrc.includes("createParticlesById(t.id, 'spark', 12);")) &&
  serverSrc.includes("event: 'ender_breath_cast', casterId: player.id, x: ebX, y: ebY, turnsLeft: 3, skinId: player.equippedSkin || null, hitIds: targets.map(t => t.id)") &&
  serverSrc.includes("event: 'devour_start', dragonId: player.id, targetId: dvTarget.id, turnsLeft: 5, skinId: player.equippedSkin || null"));

report('S13 特效函数与 CSS：spawnSkinOrbitFx/spawnSkinBloodFx/spawnSkinBlueExplosion + 样式类齐全',
  gameSrc.includes("function spawnSkinOrbitFx(targetId, cls, dots)") &&
  gameSrc.includes("function spawnSkinBloodFx(targetId)") &&
  gameSrc.includes("function spawnSkinBlueExplosion(targetId)") &&
  cssSrc.includes('.skin-orbit') && cssSrc.includes('.vfx-particle.vfx-blood') &&
  cssSrc.includes('.vfx-particle.vfx-blue') && cssSrc.includes('.skin-pull') &&
  cssSrc.includes('.sk-blue-core') && cssSrc.includes('.sk-blue-wave') &&
  cssSrc.includes('.ultimate-screen-flash-blue') && cssSrc.includes('.skill-beam.ultimate-blue'));

report('S14 史蒂夫大招蓝色变体贯穿：flash/shockwave/ring/sword/beam 全链 blue 参数',
  gameSrc.includes("function createSteveUltimateFx(playerId, targets, blue)") &&
  gameSrc.includes("createUltimateScreenFlash(blue);") &&
  gameSrc.includes("createPurpleShockwave(playerId, blue);") &&
  gameSrc.includes("createPurpleRingSwirl(playerId, blue);") &&
  gameSrc.includes("createUltimateSwordSwirl(playerId, blue);") &&
  gameSrc.includes("function createPurpleUltimateBeam(attackerId, targetId, blue)") &&
  gameSrc.includes("burst.className = 'skill-aoe-burst ' + (blue ? 'ultimate-blue' : 'ultimate-purple');") &&
  gameSrc.includes("'skill-ultimate-blue' : 'skill-ultimate-purple'"));

report('S15 皮肤图标表：新皮肤 id 进 getSkinIcon（大厅图标）',
  gameSrc.includes("'skin-enderdragon-mcwar': '🦇', 'skin-steve-angry': '😤', 'skin-wither-mcwar': '⚔️'"));

// ============ U 系列：运行时 ============
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
// 固定种子 PRNG（套件铁律）
(function () {
  let s = 20261101;
  Math.random = function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
})();
eval(serverSrc);
const T = window.LocalGameServer._test;

function mkWsCapture() {
  const out = [];
  return { ws: { readyState: 1, onmessage: () => {}, send: () => {} }, out };
}

// U1 getSkinShopData：每角色 equipped 判定 + charName + charUnlocked（v32.82 起 4 款：新增罪烨「下界领主」）
{
  const player = {
    gems: 1000,
    ownedCharacters: ['steve', 'ender_dragon'],
    ownedSkins: ['skin-enderdragon-mcwar', 'skin-steve-angry'],
    equippedSkin: 'skin-steve-angry',
    equippedSkins: { ender_dragon: 'skin-enderdragon-mcwar', steve: 'skin-steve-angry' }
  };
  const skins = T.getSkinShopData(player);
  const dragon = skins.find(s => s.id === 'skin-enderdragon-mcwar');
  const angry = skins.find(s => s.id === 'skin-steve-angry');
  const wither = skins.find(s => s.id === 'skin-wither-mcwar');
  const legacy = skins.find(s => s.id === 'skin-steve-diamond' || s.id === 'skin-default' || s.id === 'skin-zombie');
  report('U1 getSkinShopData：每角色 equipped 独立判定 + charName + 未拥有角色门禁 + 旧皮肤已删除',
    dragon.equipped === true && dragon.charName === '末影龙' &&
    angry.equipped === true && angry.charName === '史蒂夫' &&
    wither.charUnlocked === false && wither.equipped === false &&
    skins.length === 9 && !legacy, // v33.34 原有4款+4款（3击杀+Chara）；v34.06 新增水墨破阵=9款
    { dragon: dragon.equipped, angry: angry.equipped, witherUnlock: wither.charUnlocked, count: skins.length });
}

// U2 handleEquipSkin：装备龙皮肤 → equippedSkins.ender_dragon 更新、steve 皮肤不受影响
{
  const player = {
    gems: 1000,
    ownedCharacters: ['steve', 'ender_dragon', 'wither'],
    ownedSkins: ['skin-enderdragon-mcwar', 'skin-steve-angry', 'skin-wither-mcwar'],
    equippedSkin: 'skin-steve-angry',
    equippedSkins: { steve: 'skin-steve-angry' }
  };
  const { ws } = mkWsCapture();
  T.handleEquipSkin(ws, player, { skinId: 'skin-wither-mcwar' });
  T.handleEquipSkin(ws, player, { skinId: 'skin-enderdragon-mcwar' });
  report('U2 handleEquipSkin：charId 写入映射 + 全局 equippedSkin 跟随 + 互不干扰',
    player.equippedSkins.wither === 'skin-wither-mcwar' &&
    player.equippedSkins.ender_dragon === 'skin-enderdragon-mcwar' &&
    player.equippedSkins.steve === 'skin-steve-angry' &&
    player.equippedSkin === 'skin-enderdragon-mcwar',
    player.equippedSkins);
}

// U3 resolveCharacterImage：皮肤 charId 匹配才换贴图
{
  const gpDragon = { equippedSkin: 'skin-enderdragon-mcwar', character: { id: 'ender_dragon', image: 'images/ender_dragon.jpg' } };
  const gpMismatch = { equippedSkin: 'skin-enderdragon-mcwar', character: { id: 'steve', image: 'images/steve.png' } };
  const gpWither = { equippedSkin: 'skin-wither-mcwar', character: { id: 'wither', image: 'images/wither.jpg' } };
  const gpAngry = { equippedSkin: 'skin-steve-angry', character: { id: 'steve', image: 'images/steve.png' } };
  report('U3 resolveCharacterImage：龙/凋灵/愤怒史蒂夫换肤 + 角色不匹配回退原贴图',
    T.resolveCharacterImage(gpDragon) === 'images/ender_dragon_mcwar.jpg' &&
    T.resolveCharacterImage(gpMismatch) === 'images/steve.png' &&
    T.resolveCharacterImage(gpWither) === 'images/wither_mcwar.jpg' &&
    T.resolveCharacterImage(gpAngry) === 'images/steve_angry.jpg',
    { d: T.resolveCharacterImage(gpDragon), w: T.resolveCharacterImage(gpWither), a: T.resolveCharacterImage(gpAngry) });
}

// U4 SKIN_DEFINITIONS 完整性：新皮肤字段 + 图片文件
{
  const angry = T.SKIN_DEFINITIONS.find(s => s.id === 'skin-steve-angry');
  const wmc = T.SKIN_DEFINITIONS.find(s => s.id === 'skin-wither-mcwar');
  report('U4 SKIN_DEFINITIONS：愤怒的史蒂夫史诗/300 + 凋灵MC战纪传说/800 + fx 标签',
    angry && angry.rarity === 'epic' && angry.price === 300 && angry.charId === 'steve' && !!angry.fx &&
    wmc && wmc.rarity === 'legendary' && wmc.price === 800 && wmc.charId === 'wither' && !!wmc.fx,
    { angry: !!angry, wmc: !!wmc });
}

console.log('----------------------------------------');
console.log('TOTAL: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail > 0 ? 1 : 0);
