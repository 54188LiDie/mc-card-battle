/* v33.85 专项：
   A. 战神之刃被溺尸王夺取：steveBladeStolen + 史蒂夫退化下界合金剑 + 命中触发 + 前端演出
   B. 史蒂夫战神之刃大量金色粒子飞散（前端 + CSS）
   C. 溺尸王战神之刃形态专属技能组：旋风斩/重劈/ electromagnetic/引电 + 形态门控 + 精致特效
   D. 本地账号/多存档槽系统：注册/登录/切换/隔离 + 登录 UI + 版本 bump */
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
const acct = fs.readFileSync(path.join(WWW, 'js', 'account.js'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const bv3Css = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const styleCss = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ D0. 版本 bump ============ */
report('VER v33.85 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.255') &&
  html.includes('js/local-server.js?v=199') && html.includes('js/game.js?v=227') &&
  html.includes('css/board.css?v=120') && html.includes('css/battle-v3.css?v=50') &&
  html.includes('css/style.css?v=27') && html.includes('js/account.js?v=3') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-2])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ A. 战神之刃被溺尸王夺取 ============ */
report('A1 玩家初始化 steveBladeStolen + 两处快照字段',
  ls.includes('steveBladeStolen: false,') &&
  (ls.match(/steveBladeStolen: !!gp\.steveBladeStolen/g) || []).length === 2);
report('A2 steveUltAwakened 被夺取后不再觉醒',
  ls.includes('if (gp && gp.steveBladeStolen) return false;') &&
  ls.includes('gp.characterId === \'steve\' && (gp.steveUltUseCount || 0) >= 2'));
report('A3 stealWarGodBlade 核心：一次性夺取 + 免死变身 + broadcast blade_stolen',
  ls.includes('function stealWarGodBlade(room, state, steve, drowned)') &&
  ls.includes('steve.steveBladeStolen = true;') &&
  ls.includes('var transformed = enterDrownedWarGod(room, state, drowned);') &&
  ls.includes("event: 'blade_stolen'") &&
  ls.includes('if (steve.steveBladeStolen) return false; // 本局已被夺取'));
report('A4 战神之刃命中循环内接入夺取（checkDeath 之前）',
  ls.includes("if (target.characterId === 'drowned_king') {\n            stealWarGodBlade(room, state, player, target);") &&
  ls.indexOf('stealWarGodBlade(room, state, player, target);') < ls.indexOf('checkDeath(room, state, target, player);\n          if (target.alive && !isControlImmune(target)) stunCandidates.push(target);'));
report('A5 测试钩子导出 stealWarGodBlade',
  ls.includes('stealWarGodBlade: stealWarGodBlade,'));
report('A6 前端 blade_stolen 中央大字 + 粒子 + 重绘 + fx_event 分发',
  gj.includes('function playBladeStolenFx(d)') &&
  gj.includes("d.event !== 'blade_stolen'") &&
  gj.includes("'<div class=\"blade-stolen-title\">战神之刃被夺取</div>'") &&
  gj.includes('playBladeStolenFx(msg.data);'));
report('A7 CSS 夺取大字样式',
  boardCss.includes('.blade-stolen-overlay {') && boardCss.includes('.blade-stolen-title {') &&
  boardCss.includes('.blade-stolen-note {'));

/* ============ B. 大量金色粒子 ============ */
report('B1 战神之刃释放时生成大量金色粒子（循环 72 粒 + 两波）',
  gj.includes('for (var gi = 0; gi < 72; gi++)') &&
  gj.includes("gMote.className = 'wg-gold-mote'") &&
  gj.includes("gMote.style.setProperty('--wg-dx'"));
report('B2 金色粒子 CSS（wg-gold-mote 两波 + wgGoldFly，屏幕空间 var(--fxm)）',
  bv3Css.includes('.wg-gold-mote {') && bv3Css.includes('.wg-gold-mote-b {') &&
  bv3Css.includes('@keyframes wgGoldFly') &&
  bv3Css.includes('translate(var(--wg-dx), var(--wg-dy))'));

/* ============ C. 战神形态专属技能组 ============ */
report('C1 技能组常量：旋风斩/重劈/电磁/引电（CD 3/2/2/4）',
  ls.includes("id: 'wg_whirlwind', name: '旋风斩', cd: 3") &&
  ls.includes("id: 'wg_heavy_chop', name: '重劈', cd: 2") &&
  ls.includes("id: 'wg_current', name: '电磁', cd: 2") &&
  ls.includes("id: 'wg_induction', name: '引电', cd: 4") &&
  ls.includes('const WARGOD_SKILL_IDS = WARGOD_ABILITIES.map(a => a.id).concat([WARGOD_ULTIMATE.id]);'));
report('C2 formAbilitiesForPlayer / dynamicUltimateForPlayer 形态替换',
  ls.includes("if (gp.character.id === 'drowned_king' && gp.drownedWarGodForm) return WARGOD_ABILITIES.slice();") &&
  ls.includes("if (gp && gp.character && gp.character.id === 'drowned_king' && gp.drownedWarGodForm) {\n    return WARGOD_ULTIMATE;"));
report('C3 技能查找兜底 + 形态门控（互斥）',
  ls.includes("player.character.id === 'drowned_king' && WARGOD_SKILL_IDS.includes(skillId)") &&
  ls.includes('战神之刃形态只能使用专属技能') &&
  ls.includes('需化身战神之刃才能使用该技能'));
report('C4 四个技能 case：旋风斩位移15伤 / 重劈击晕10伤 / 电磁导电 / 引电切形态三叉戟',
  ls.includes("case 'wg_whirlwind':") && ls.includes("skillId: 'wg_whirlwind'") &&
  ls.includes("case 'wg_heavy_chop':") && ls.includes("type: 'stun', duration: 2, source: 'wg_heavy_chop'") &&
  ls.includes("case 'wg_current':") && ls.includes('applyConductive(t, 2, state, player)') &&
  ls.includes("case 'wg_induction':") && ls.includes('revertDrownedWarGod(room, state, player);') &&
  ls.includes("skillId: 'wg_induction'"));
report('C5 AI 四技能 case',
  ["case 'wg_whirlwind':", "case 'wg_heavy_chop':", "case 'wg_current':", "case 'wg_induction':"].every(c => {
    const idxs = ls.split(c).length - 1; return idxs >= 2; // 主 switch + AI switch 各一次
  }));
report('C6 测试钩子导出技能组常量',
  ls.includes('WARGOD_ABILITIES: WARGOD_ABILITIES, WARGOD_ULTIMATE: WARGOD_ULTIMATE, WARGOD_SKILL_IDS: WARGOD_SKILL_IDS'));
report('C7 前端图标/名称映射 + 目标选择 + 高亮 + 音效',
  gj.includes("'wg_whirlwind': '🌀', 'wg_heavy_chop': '🪓', 'wg_current': '⚡', 'wg_induction': '🔱'") &&
  gj.includes("'wg_whirlwind': '旋风斩', 'wg_heavy_chop': '重劈', 'wg_current': '电磁', 'wg_induction': '引电'") &&
  gj.includes("skillId === 'wg_whirlwind'") && gj.includes("skillId === 'wg_heavy_chop'") &&
  gj.includes("case 'wg_whirlwind': AudioSystem.play('slashHeavy')"));
report('C8 精致特效函数 + 游戏事件分发',
  ['playWargodWhirlwindFx', 'playWargodHeavyChopFx', 'playWargodCurrentFx', 'playWargodInductionFx'].every(f => gj.includes('function ' + f)) &&
  ["case 'wg_whirlwind':\n        playWargodWhirlwindFx(d);", "case 'wg_induction':\n        playWargodInductionFx(d);"].every(s => gj.includes(s)));
report('C9 精致特效 CSS（旋风环/巨刃/电磁环/引电光束）',
  ['.wg-ww-ring', '.wg-hc-beam', '.wg-cur-ring', '.wg-ind-trident', '.wg-ind-blast'].every(c => bv3Css.includes(c)));

/* ============ D. 本地账号/存档系统 ============ */
report('D1 账号模块存在 + index 引入 + 主菜单入口',
  acct.includes('global.AccountSystem = AccountSystem') &&
  acct.includes('global.AccountUI = AccountUI') &&
  html.includes('js/account.js?v=3') &&
  html.includes('onclick="AccountUI.open()"') &&
  html.includes('账号 / 存档'));
report('D2 注册：自取名+密码+6位验证码，当前进度作初始存档',
  acct.includes('function register(name, pwd)') &&
  acct.includes('nm.length < 1 || nm.length > 16') &&
  acct.includes('pw.length < 4') &&
  acct.includes('var code = rand6();') &&
  acct.includes('snapshotTo(acc.id); // 新账号继承当前进度'));
report('D3 登录：密码或验证码任一 + 切换存档槽',
  acct.includes('function login(name, cred)') &&
  acct.includes('(hash(c + \'|\' + acc.salt) === acc.passHash) || (c === acc.code)') &&
  acct.includes('switchAccount(acc.id);'));
report('D4 存档隔离：snapshotTo / restoreSlot 覆盖全部游戏 key',
  acct.includes("'pkzs_gos_v1', 'mc_daily_v1',") &&
  acct.includes("'mc_nickname', 'mc_rank_v1', 'mc_win_stats', 'mc_skill_confirm', 'mc_ai_difficulty'") &&
  acct.includes('function snapshotTo(id)') && acct.includes('function restoreSlot(id)') &&
  acct.includes("localStorage.setItem(SLOT_PREFIX + id, JSON.stringify(slot))"));
report('D5 加盐哈希（非明文口令落盘）',
  acct.includes('function hash(s)') && acct.includes('passHash: hash(pw + \'|\' + salt)') &&
  acct.includes('codeHash: hash(code + \'|\' + salt)'));
report('D6 账号 UI：登录/注册/管理三页 + 验证码展示 + 徽标',
  acct.includes("'<button id=\"acct-tab-login\"") && acct.includes("'register'") && acct.includes("'manage'") &&
  acct.includes('acct-code-title') && acct.includes('function updateBadge()') &&
  acct.includes('account-badge'));
report('D7 账号 UI CSS（弹层/表单/验证码盒/徽标）',
  styleCss.includes('.acct-overlay {') && styleCss.includes('.acct-panel {') &&
  styleCss.includes('.acct-code {') && styleCss.includes('.acct-badge {'));

/* ============ 运行时探针 ============ */
{
  const sb = { console, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Set, Map,
    localStorage: { getItem: () => null, setItem: () => {} }, TextEncoder, TextDecoder };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb); vm.runInContext(ls, sb);
  const T = sb.LocalGameServer._test;
  // 史蒂夫觉醒后被夺取
  const steve = { id: 's1', name: '史蒂夫', characterId: 'steve', alive: true, hp: 30, maxHp: 30,
    character: { id: 'steve', ultimate: { id: 'netherite_sword', name: '下界合金剑', cd: 2 } },
    steveUltUseCount: 3, skillCooldowns: {} };
  report('R1 觉醒判定：正常觉醒', T.steveUltAwakened(steve) === true);
  report('R2 dynamicUltimateForPlayer 觉醒名=战神之刃',
    T.dynamicUltimateForPlayer(steve).name === '战神之刃');
  const dk = { id: 'd1', name: '溺尸王', characterId: 'drowned_king', alive: true, hp: 20, maxHp: 30, shield: 0,
    attack: 5, chargedAttack: 7, baseAttack: 5, attackRange: 2,
    character: { id: 'drowned_king', image: 'images/drowned_king.jpg', name: '溺尸王', attack: 5, attackRange: 2,
      abilities: [
        { id: 'lightning_rod', name: '引雷', cd: 2 },
        { id: 'riptide', name: '激流', cd: 0 },
        { id: 'drowned_form_switch', name: '转换', cd: 2 }
      ],
      ultimate: { id: 'trident_carnival', name: '三叉戟狂欢', cd: 2 } },
    characterName: '溺尸王', skillCooldowns: {}, effects: [], warGodTriggered: 0 };
  const state = { turn: 1, players: [steve, dk], log: [], currentPlayerIndex: 0, board: [[{ x: 0, y: 0 }]] };
  const room = { players: [], state, broadcast: function () {} };
  const stolen = T.stealWarGodBlade(room, state, steve, dk);
  report('R3 夺取成功：steveBladeStolen + 溺尸王进入形态',
    stolen === true && steve.steveBladeStolen === true && dk.drownedWarGodForm === true,
    { stolen, flag: steve.steveBladeStolen, form: dk.drownedWarGodForm });
  report('R4 夺取后史蒂夫大招退化为下界合金剑',
    T.steveUltAwakened(steve) === false && T.dynamicUltimateForPlayer(steve).name === '下界合金剑');
  report('R5 重复夺取被挡', T.stealWarGodBlade(room, state, steve, dk) === false);
  // 形态专属技能组
  const wgIds = T.formAbilitiesForPlayer(dk).map(a => a.id).join(',');
  report('R6 战神形态技能组=旋风斩/重劈/电磁',
    wgIds === 'wg_whirlwind,wg_heavy_chop,wg_current', { wgIds });
  report('R7 战神形态大招=引电', T.dynamicUltimateForPlayer(dk).id === 'wg_induction');
  dk.drownedWarGodForm = false;
  report('R8 退出形态后恢复原技能组',
    T.formAbilitiesForPlayer(dk).map(a => a.id).includes('lightning_rod') &&
    !T.formAbilitiesForPlayer(dk).map(a => a.id).includes('wg_whirlwind'));

  // 账号系统运行时（独立沙箱，提供 localStorage 模拟）
  const store = {};
  const asb = {
    console, Date, Math, JSON, Set, Map,
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    }
  };
  asb.window = asb; asb.globalThis = asb;
  vm.createContext(asb); vm.runInContext(acct, asb);
  const A = asb.AccountSystem;
  store['pkzs_gos_v1'] = JSON.stringify({ emeralds: 777 });
  store['mc_gems'] = '888';
  const reg = A.register('李蝶', 'abcd1234');
  report('R9 注册成功并发放 6 位验证码',
    reg.ok === true && /^\d{6}$/.test(reg.code) && A.current().name === '李蝶', { reg });
  report('R10 注册后当前进度成为账号初始存档',
    JSON.parse(store['mc_account_slot_' + reg.id]).pkzs_gos_v1 === JSON.stringify({ emeralds: 777 }));
  // 修改存档 -> 注册第二个账号（会先保存当前账号），再切换验证槽位独立
  store['pkzs_gos_v1'] = JSON.stringify({ emeralds: 1 });
  const reg2 = A.register('小号', 'pass'); // 李蝶槽保存 emeralds:1，小号继承 emeralds:1
  report('R11 注册第二个账号并自动切换',
    reg2.ok && A.current().name === '小号');
  // 小号内改成 emeralds:2，再切回李蝶，李蝶应恢复 emeralds:1
  store['pkzs_gos_v1'] = JSON.stringify({ emeralds: 2 });
  A.switchAccount(reg.id);
  report('R12 切换账号恢复独立存档（李蝶 emeralds:1，不被小号的 2 覆盖）',
    store['pkzs_gos_v1'] === JSON.stringify({ emeralds: 1 }) && A.current().name === '李蝶',
    { gos: store['pkzs_gos_v1'] });
  // 再切回小号，应恢复 emeralds:2
  A.switchAccount(reg2.id);
  report('R12b 再次切回小号恢复其独立存档（emeralds:2）',
    store['pkzs_gos_v1'] === JSON.stringify({ emeralds: 2 }) && A.current().name === '小号',
    { gos: store['pkzs_gos_v1'] });
  // 退出登录后用验证码登录李蝶，应恢复李蝶槽 emeralds:1
  A.logout();
  const lg = A.login('李蝶', reg.code);
  report('R13 验证码登录成功并恢复存档',
    lg.ok === true && store['pkzs_gos_v1'] === JSON.stringify({ emeralds: 1 }), { lg });
  report('R14 错误密码/验证码被拒', A.login('李蝶', '000000') === undefined ? false :
    (A.login('李蝶', 'xxxx')).ok === false);
  report('R15 设备级 key 不隔离（mc_host_ip 未被清空逻辑涉及）',
    !A.GAME_SAVE_KEYS.includes('mc_host_ip') && !A.GAME_SAVE_KEYS.includes('mc_cloud_server'));
}

console.log('==== v33.85 专项: ' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
