/* v33.82 专项：
   A. 溺尸王三叉戟狂欢升级：自伤25%最大生命 + CD 3→2 + 自伤致死化身战神之刃
   B. 战神之刃形态：+50护盾/+20攻/距2/贴图/2回合/CD4/单局3次/退出回20%血
   C. 史蒂夫大招：连招18伤走 applyDamage 吃增伤 + 战神之刃释放后减所有技能CD1
   D. 唤魔者不死图腾：中央金字 + 绿粒子（服务端 fx_event + 前端演出 + CSS）
   E. 香蕉猫PVE普攻加成：ampSkip 拆分，武器/护腕词条不被 pveAmpPreapplied 误跳
   F. 版本 bump + 运行时形态探针 */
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
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/^\uFEFF/, '');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const preload = fs.readFileSync(path.join(WWW, 'js', 'battle-preload.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.82 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.247') &&
  html.includes('js/game.js?v=222') && html.includes('js/local-server.js?v=194') &&
  html.includes('css/board.css?v=117') && html.includes('js/pve.js?v=60') &&
  html.includes('v34.33 · 点击检查更新') &&
  pkg.version === '34.33.0' && cloudPkg.version === '34.33.0' &&
  gradle.includes('versionCode 3433') && gradle.includes('versionName "34.33"'));

/* ============ A. 三叉戟狂欢升级 ============ */
report('A1 三叉戟狂欢 CD 3→2 + 自伤25%文案',
  /ultimate: \{ id: 'trident_carnival', name: '三叉戟狂欢', cd: 2,/.test(ls) &&
  ls.includes('释放消耗自身25%最大生命') &&
  ls.includes('若因此阵亡则化身【战神之刃】'));
report('A2 技能内自伤 + 致死化身逻辑',
  ls.includes("const tcSelfCost = Math.max(1, Math.round((player.maxHp || player.hp || 1) * 0.25));") &&
  ls.includes('player.hp = (player.hp || 0) - tcSelfCost;') &&
  ls.includes('event: \'trident_carnival_cost\'') &&
  ls.includes('canWargod && enterDrownedWarGod(room, state, player)') &&
  ls.includes('checkDeath(room, state, player, null);'));
report('A3 checkDeath 兜底免死分支',
  ls.includes('target.warGodPending && !target.drownedWarGodForm') &&
  ls.includes('if (enterDrownedWarGod(room, state, target)) return;'));

/* ============ B. 战神之刃形态 ============ */
report('B1 形态配置：50盾/+20攻/距2/2回合/3次/CD4/回20%',
  ls.includes('const DROWNED_WARGOD = {') &&
  ls.includes("image: 'images/drowned_king_wargod.jpg'") &&
  ls.includes('shield: 50,') && ls.includes('attackBonus: 20,') &&
  ls.includes('attackRange: 2,') && ls.includes('turns: 2,') &&
  ls.includes('maxTriggers: 3,') && ls.includes('ultimateCd: 4,') &&
  ls.includes('reviveHpPct: 0.2'));
report('B2 进入形态：快照/免死/护盾/攻击/贴图/大招CD',
  ls.includes('function enterDrownedWarGod(room, state, player)') &&
  ls.includes('player.shield = (player.shield || 0) + DROWNED_WARGOD.shield;') &&
  ls.includes('player.attack = bk.attack + DROWNED_WARGOD.attackBonus;') &&
  ls.includes("player.skillCooldowns['trident_carnival'] = DROWNED_WARGOD.ultimateCd;") &&
  ls.includes("player.character.image = DROWNED_WARGOD.image;"));
report('B3 退出形态：还原数值 + 回复20%生命',
  ls.includes('function revertDrownedWarGod(room, state, player)') &&
  ls.includes('Math.round((player.maxHp || 1) * DROWNED_WARGOD.reviveHpPct)') &&
  ls.includes('player.drownedWarGodForm = false;'));
report('B4 贴图随形态切换 + 预加载',
  ls.includes('if (gp.drownedWarGodForm && gp.character && gp.character.id === \'drowned_king\') return DROWNED_WARGOD.image;') &&
  preload.includes('drowned_king_wargod.jpg') &&
  fs.existsSync(path.join(WWW, 'images', 'drowned_king_wargod.jpg')));
report('B5 形态字段进广播快照',
  (ls.match(/drownedWarGodForm: !!gp\.drownedWarGodForm, warGodTurnsLeft/g) || []).length >= 2);
report('B6 回合递减2回合',
  ls.includes('p.drownedWarGodForm && p.warGodTurnsLeft > 0') &&
  ls.includes('if (p.warGodTurnsLeft <= 0) revertDrownedWarGod(room, state, p);'));
report('B7 玩家实例初始化形态字段',
  ls.includes('warGodTriggered: 0, drownedWarGodForm: false, warGodTurnsLeft: 0'));

/* ============ C. 史蒂夫大招 ============ */
report('C1 连招18伤走 applyDamage 吃增伤',
  ls.includes("const swRes = applyDamage(target, swordDmg, state, player, { skillId: 'netherite_sword' });") &&
  ls.includes('// v33.82 连招18伤吃增伤'));
report('C2 战神之刃大招移除 noXxxAmp 禁用但仍无视护盾护甲',
  ls.includes('// v33.82 战神之刃大招吃增伤：移除 noXxxAmp 禁用') &&
  ls.includes('ignoreArmor: true, ignoreShield: true, ignoreDamageReduction: true') &&
  !ls.includes('noWpnSkillAmp: true, noLevelAmp: true, noPotionAmp: true, noPveAmp: true'));
report('C3 战神之刃释放后减所有技能CD 1',
  ls.includes('// v33.82 强化大招【战神之刃】释放后：减少所有技能CD 1回合') &&
  ls.includes('player.skillCooldowns[sk] = Math.max(0, player.skillCooldowns[sk] - 1)') &&
  ls.includes('所有技能冷却减少1回合'));

/* ============ D. 不死图腾中央金字+绿粒子 ============ */
report('D1 服务端 broadcastFx totem_awaken',
  ls.includes("broadcastFx(totemRoom, { event: 'totem_awaken', playerId: target.id, name: target.name });"));
report('D2 前端 fx_event 分发 + 中央金字演出函数',
  gj.includes('playTotemAwakenFx(msg.data);') &&
  gj.includes('function playTotemAwakenFx(d)') &&
  gj.includes("d.event !== 'totem_awaken'") &&
  gj.includes("overlay.className = 'totem-awaken-overlay'") &&
  gj.includes("createParticlesById(d.playerId, 'nature', 26)"));
report('D3 中央金字 CSS（金色字+绿粒子光晕）',
  boardCss.includes('.totem-awaken-overlay {') &&
  boardCss.includes('.totem-awaken-title {') &&
  boardCss.includes('color: #ffe36a;') &&
  boardCss.includes('.drowned-wargod-overlay'));
report('D4 前端分发包含战神之刃变身事件',
  gj.includes('playDrownedWarGodFx(msg.data);') &&
  gj.includes("d.event !== 'drowned_wargod_transform'"));

/* ============ E. 香蕉猫PVE普攻加成修复 ============ */
report('E1 ampSkip 拆分：护腕/星辉剑词条改 !pctNoAmp',
  ls.includes('// v33.82 香蕉猫PVE普攻修复：护腕词条未被前置') &&
  (ls.match(/if \(!pctNoAmp && damage > 0 && target && target\.character && target\.character\.gearPassive === 'wrist_guard'\)/g) || []).length === 1 &&
  ls.includes("if (!pctNoAmp && attacker.character && attacker.character.wpnSkillFlat)") &&
  ls.includes("if (damage > 0 && !pctNoAmp && attacker && attacker.character && attacker.character.wpnPassive === 'starlight_sword'"));
report('E2 等级/药水/技能倍率仍用 ampSkip 防重复',
  ls.includes('!opts.noLevelAmp && !opts.summonAttack && !ampSkip') &&
  ls.includes('!opts.noPotionAmp && !ampSkip') &&
  ls.includes('attacker.__skillDamageActive && !ampSkip'));

/* ============ F. 运行时形态探针 ============ */
{
  const sb = { console, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Set, Map,
    localStorage: { getItem: () => null, setItem: () => {} }, TextEncoder, TextDecoder };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb); vm.runInContext(ls, sb);
  const T = sb.LocalGameServer._test;
  const p = { id: 'p1', name: '溺尸王', characterId: 'drowned_king', alive: true, hp: 0, maxHp: 30, shield: 0,
    attack: 5, chargedAttack: 7, baseAttack: 5, attackRange: 2,
    character: { id: 'drowned_king', image: 'images/drowned_king.jpg', name: '溺尸王', attack: 5, attackRange: 2 },
    characterName: '溺尸王', skillCooldowns: {}, effects: [], warGodTriggered: 0 };
  const state = { turn: 1, players: [p], log: [], currentPlayerIndex: 0, board: [[{ x: 0, y: 0 }]] };
  const room = { players: [], state, broadcast: function () {} };
  const ok1 = T.enterDrownedWarGod(room, state, p);
  report('F1 进入形态：+50盾/+20攻/距2/CD4/计数1',
    ok1 && p.drownedWarGodForm && p.shield === 50 && p.attack === 25 && p.attackRange === 2 &&
    p.skillCooldowns.trident_carnival === 4 && p.warGodTriggered === 1,
    { shield: p.shield, attack: p.attack, range: p.attackRange, cd: p.skillCooldowns.trident_carnival });
  report('F2 形态贴图解析',
    T.resolveCharacterImage(p) === 'images/drowned_king_wargod.jpg');
  report('F3 重复进入被挡', T.enterDrownedWarGod(room, state, p) === false && p.warGodTriggered === 1);
  const hpBefore = p.hp;
  const ok2 = T.revertDrownedWarGod(room, state, p);
  report('F4 退出还原+回20%血',
    ok2 && !p.drownedWarGodForm && p.attack === 5 && p.attackRange === 2 &&
    p.hp === hpBefore + 6 && T.resolveCharacterImage(p) === 'images/drowned_king.jpg',
    { hp: p.hp, before: hpBefore, atk: p.attack });
  // 单局3次上限
  p.warGodTriggered = 3; p.drownedWarGodForm = false;
  report('F5 单局最多3次', T.enterDrownedWarGod(room, state, p) === false);
}

console.log('==== v33.82 专项: ' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
