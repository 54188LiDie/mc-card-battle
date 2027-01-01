// v32.68 专项测试：A营暴击强化 / 皮肤精简清洗 / 抽卡前置动画+点屏跳过 / 三四章关卡 / 局内右侧效果面板 / 兑换码「李蝶牛逼」
// 用法: node tools/test_v3268.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/pve.js'), 'utf8');
const pveCssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/pve.css'), 'utf8');
const bv3Src = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/battle-v3.css'), 'utf8');
const styleSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/style.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');
const vidNormalOk = fs.existsSync(path.join(ROOT, 'mobile-app/www/videos/gacha_normal10.mp4'));
const vidSourceOk = fs.existsSync(path.join(ROOT, 'mobile-app/www/videos/gacha_source.mp4'));

// ============ S 系列：源码断言 ============
report('S1 版本号 bump（local-server v75 / game v86 / pve v11 / pve.css v11 / style v5 / battle-v3 v12 / sw 1.3.25x）',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('js/pve.js?v=61') && htmlSrc.includes('css/pve.css?v=44') &&
  htmlSrc.includes('css/style.css?v=27') && htmlSrc.includes('css/battle-v3.css?v=52') &&
  /1.3.2[5-9][0-9]/.test(swSrc));

report('S2 A营暴击强化：普攻 critRate+0.30 / 暴伤 2.0·心流4.0 / 召唤物路径同步',
  /let attackCritRate = 0\.10 \+ 0\.2 \* \(player\.chargeLevel \|\| 0\);[\s\S]{0,120}const aCampCrit = player\.characterId === 'a_camp';[\s\S]{0,60}if \(aCampCrit\) attackCritRate \+= 0\.30;/.test(serverSrc) &&
  serverSrc.includes("(player.flowStateActive && player.flowStateActive > 0) ? (aCampCrit ? 4.0 : 3.5) : (aCampCrit ? 2.0 : 1.5)") &&
  serverSrc.includes("(player.characterId === 'a_camp' ? 0.30 : 0)") &&
  serverSrc.includes("(aCampCritSummon ? 4.0 : 3.5) : (aCampCritSummon ? 2.0 : 1.5)") &&
  serverSrc.includes('暴击率+30%、暴击伤害+50%'));

report('S3 皮肤精简：SKIN_DEFINITIONS 只留三款贴图皮肤 + sanitizeSkinData 清洗 + loadPlayerData 接入',
  !serverSrc.includes("id: 'skin-default'") && !serverSrc.includes("id: 'skin-steve-diamond'") &&
  !serverSrc.includes("id: 'skin-golem-golden'") && !serverSrc.includes("id: 'skin-zombie'") &&
  /function sanitizeSkinData\(data\) \{[\s\S]{0,1500}return data;/.test(serverSrc) &&
  /return sanitizeSkinData\(\{[\s\S]{0,700}mc_redeemed_codes/.test(serverSrc) &&
  (serverSrc.match(/\{ id: 'skin-(?:enderdragon-mcwar|steve-angry|wither-mcwar)'/g) || []).length === 3);

report('S4 抽卡前置动画：GACHA_INTRO_VIDEOS + doPull/上线好礼接入 + 视频文件在包内',
  pveSrc.includes("normal10: 'videos/gacha_normal10.mp4'") && pveSrc.includes("source: 'videos/gacha_source.mp4'") &&
  // v1.0 自定义抽取：doPull 增加了批量抽取（>10）跳过前置视频的分支，窗口相应放宽；
  // 常规十连/本源共鸣仍走 playGachaIntroVideo → playGachaCinematic。
  /function doPull\(kind, n\) \{[\s\S]{0,1600}playGachaIntroVideo\(kind, n, function \(\) \{[\s\S]{0,200}playGachaCinematic/.test(pveSrc) &&
  /playGachaIntroVideo\('normal', 10, function \(\) \{[\s\S]{0,200}playGachaCinematic\(r\.results, 'normal', function \(\) \{[\s\S]{0,200}上线好礼 · 十连共鸣/.test(pveSrc) &&
  vidNormalOk && vidSourceOk);

report('S5 抽卡点屏跳过：视频遮罩任意位置跳过 + CG overlay 点击 finish（防重复触发）',
  pveSrc.includes("el.addEventListener('click', finish);") &&
  /var finished = false;[\s\S]{0,80}if \(finished\) return;/.test(pveSrc) &&
  (pveSrc.match(/el\.addEventListener\('click', finish\);/g) || []).length === 2 &&
  pveSrc.includes("if (!finished && video.paused && video.currentTime <= 0) finish();"));

report('S6 三四章关卡：CHAPTERS 4 章 + STAGES 20 关 + 三/四章怪物图鉴 11 新条目',
  /id: 3, name: '下界之门'/.test(pveSrc) && /id: 4, name: '末地穹顶'/.test(pveSrc) &&
  (pveSrc.match(/id: '[1-4]-[1-5]', chapter: [1-4], no: [1-5],/g) || []).length === 20 &&
  ['zombified_piglin', 'blaze', 'magma_cube', 'wither_skeleton', 'boss_ghast', 'boss_wither',
   'enderman', 'endermite', 'shulker', 'boss_shulker_titan', 'boss_enderdragon']
    .every(k => new RegExp("id: '" + k + "', name:").test(pveSrc)));

report('S7 三四章剧情：s3_1~s4_5 pre/post 全齐 + 章末/小首领 CG',
  ['s3_1_pre', 's3_1_post', 's3_2_pre', 's3_2_post', 's3_3_pre', 's3_3_post', 's3_4_pre', 's3_4_post',
   's3_5_pre', 's3_5_post', 's4_1_pre', 's4_1_post', 's4_2_pre', 's4_2_post', 's4_3_pre', 's4_3_post',
   's4_4_pre', 's4_4_post', 's4_5_pre', 's4_5_post'].every(k => pveSrc.includes(k + ':')) &&
  /id: '3-4'[\s\S]{0,400}miniBoss: true[\s\S]{0,400}cg: \{ name: '恶魂王'/.test(pveSrc) &&
  /id: '3-5'[\s\S]{0,400}boss: true[\s\S]{0,400}cg: \{ name: '凋灵'/.test(pveSrc) &&
  /id: '4-4'[\s\S]{0,400}miniBoss: true[\s\S]{0,400}cg: \{ name: '潜影泰坦'/.test(pveSrc) &&
  /id: '4-5'[\s\S]{0,400}boss: true[\s\S]{0,400}cg: \{ name: '末影龙·终焉'/.test(pveSrc));

report('S8 服务端新怪物：PVE_MONSTER_DEFS 11 新条目 + BOSS 技能走 nova/snipe 框架 + 狂暴/自愈',
  ['zombified_piglin', 'blaze', 'magma_cube', 'wither_skeleton', 'boss_ghast', 'boss_wither',
   'enderman', 'endermite', 'shulker', 'boss_shulker_titan', 'boss_enderdragon']
    .every(k => new RegExp("^  " + k + ":\\s*\\{ id: 'mob_" + k + "'", "m").test(serverSrc)) &&
  /boss_ghast:[\s\S]{0,1400}kind: 'snipe'[\s\S]{0,1400}kind: 'nova'[\s\S]{0,1000}enrage: \{ at: 0\.45/.test(serverSrc) &&
  /boss_wither:[\s\S]{0,1800}ignoreArmor: true[\s\S]{0,1400}regen: 10/.test(serverSrc) &&
  /boss_shulker_titan:[\s\S]{0,1400}regen: 6/.test(serverSrc) &&
  /boss_enderdragon:[\s\S]{0,2000}regen: 12[\s\S]{0,1400}enrage: \{ at: 0\.4, atkBonus: 8, heal: 120/.test(serverSrc));

report('S9 兑换码「李蝶牛逼」= 7891 绿宝石',
  serverSrc.includes("'李蝶牛逼': { reward: 7891, desc: '7891绿宝石' }"));

report('S10 局内效果面板右侧化：showCardInfoDock 渲染进 card-info-dock + 卡牌/技能详情改道 + CSS',
  gameSrc.includes('function showCardInfoDock(html, autoHideMs)') &&
  /function showCardDetail\(card, anchorEl\) \{[\s\S]{0,80}showCardInfoDock\(/.test(gameSrc) &&
  /function showSkillDetailPop\(info\) \{[\s\S]{0,80}showCardInfoDock\(/.test(gameSrc) &&
  gameSrc.includes("window.hideCardInfoDock") &&
  bv3Src.includes('#game-screen .card-info-body') && bv3Src.includes('.card-info-close') &&
  gameSrc.includes('function esc(s)'));

report('S11 角色商店贴图修复：.shop-avatar.piece-img 补 cover 填满',
  styleSrc.includes('.shop-avatar.piece-img') &&
  /shop-avatar\.piece-img \{[\s\S]{0,200}background-size: cover(?: !important)?;/.test(styleSrc));

// ============ U 系列：运行时 ============
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
// 固定种子 PRNG（套件铁律）
(function () {
  let s = 20261103;
  Math.random = function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
})();
eval(serverSrc);
const T = window.LocalGameServer._test;

// U1 loadPlayerData 清洗旧档：已删皮肤（owned/装备/全局）全部剔除
{
  global.localStorage = {
    store: {
      mc_gems: '500',
      mc_characters: '["steve","ender_dragon","wither"]',
      mc_skins: '["skin-default","skin-steve-diamond","skin-zombie","skin-steve-angry"]',
      mc_equipped_skin: 'skin-steve-diamond',
      mc_equipped_skins: '{"steve":"skin-golem-golden","wither":"skin-wither-mcwar"}'
    },
    getItem(k) { return this.store[k] || null; }, setItem() {}, removeItem() {}
  };
  const d = T.loadPlayerData();
  report('U1 存档清洗：ownedSkins 只留有效皮肤 / equippedSkin 失效置空 / equippedSkins 剔除非法项',
    JSON.stringify(d.ownedSkins) === '["skin-steve-angry"]' &&
    d.equippedSkin === null &&
    JSON.stringify(d.equippedSkins) === '{"wither":"skin-wither-mcwar"}' &&
    d.gems === 500,
    { owned: d.ownedSkins, eq: d.equippedSkin, map: d.equippedSkins });
}

// U2 SKIN_DEFINITIONS 精简后长度 3 + 贴图链路不受影响
{
  report('U2 皮肤定义 9 款（v34.06 新增水墨破阵）+ resolveCharacterImage 贴图链路正常',
    T.SKIN_DEFINITIONS.length === 9 && // v33.34 +4款（3击杀+Chara）；v34.06 新增水墨破阵=9款
    T.resolveCharacterImage({ equippedSkin: 'skin-steve-angry', character: { id: 'steve', image: 'images/steve.png' } }) === 'images/steve_angry.jpg' &&
    T.resolveCharacterImage({ equippedSkin: null, character: { id: 'steve', image: 'images/steve.png' } }) === 'images/steve.png');
}

// U3 新怪物服务端数值（含 v32.64 加强倍率：小怪×1.35攻+2 / BOSS×1.15攻+2）
{
  const zp = T.buildPveMonsterCharacter('zombified_piglin');
  const ghast = T.buildPveMonsterCharacter('boss_ghast');
  const dragon = T.buildPveMonsterCharacter('boss_enderdragon');
  report('U3 三四章怪物数值：僵尸猪灵115/11 · 恶魂王598/16 · 末影龙终焉1438/24',
    zp.hp === 115 && zp.attack === 11 &&
    ghast.hp === 598 && ghast.attack === 16 && ghast.class === '首领' &&
    dragon.hp === 1438 && dragon.attack === 24 && dragon.class === '首领',
    { zp: [zp.hp, zp.attack], ghast: [ghast.hp, ghast.attack, ghast.class], dragon: [dragon.hp, dragon.attack, dragon.class] });
}

// U4 兑换码「李蝶牛逼」+7891 绿宝石，重复兑换拒绝
{
  const ws = { readyState: 1, onmessage: () => {}, send: () => {} };
  const p1 = { gems: 0, redeemedCodes: [], ownedCharacters: ['steve'] };
  T.handleRedeemCode(ws, p1, { code: '李蝶牛逼' });
  const after1 = p1.gems;
  T.handleRedeemCode(ws, p1, { code: '李蝶牛逼' });
  report('U4 兑换码：李蝶牛逼 +7891 且防重复',
    after1 === 7891 && p1.gems === 7891 && p1.redeemedCodes.length === 1,
    { gems: p1.gems, codes: p1.redeemedCodes });
}

// U5 服务端怪物表覆盖三章四章全部敌方 kind（与客户端关卡表一致性）
{
  const kinds = ['zombified_piglin', 'blaze', 'magma_cube', 'wither_skeleton', 'boss_ghast', 'boss_wither',
    'enderman', 'endermite', 'shulker', 'boss_shulker_titan', 'boss_enderdragon'];
  const missing = kinds.filter(k => !T.PVE_MONSTER_DEFS[k]);
  report('U5 服务端怪物定义齐全（11/11）', missing.length === 0, missing);
}

console.log('----------------------------------------');
console.log('TOTAL: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail > 0 ? 1 : 0);
