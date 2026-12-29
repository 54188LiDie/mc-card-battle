/* v33.76 专项：PVE BOSS挑战（凋灵风暴/执行之龙 12000血强化）+ 血怒/护腕新装备 */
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

const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/^\uFEFF/, '');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.76 全端版本一致',
  sw.includes('mc-card-battle-v1.3.249') &&
  idx.includes('js/game.js?v=224') && idx.includes('js/local-server.js?v=195') &&
  idx.includes('v1.0 · 点击检查更新') && /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode 100/.test(gradle) && /versionName "(34\.3[0-9]|1\.0)"|versionName "1\.0"/.test(gradle));

/* ============ PVE 入口 ============ */
report('S1 第十四章 BOSS挑战副本入口',
  pv.includes("id: 14, name: 'BOSS挑战'") &&
  pv.includes("id: '14-1', chapter: 14") && pv.includes("id: '14-2', chapter: 14") &&
  pv.includes("bossChallenge: 'storm'") && pv.includes("bossChallenge: 'dragon'") &&
  pv.includes('bossChallenge: st.bossChallenge || null'));
report('S2 原挑战角色保留为 PVE 怪物的图鉴条目',
  pv.includes('boss_storm_pve:') && pv.includes('boss_dragon_pve:') &&
  ls.includes('boss_storm_pve:') && ls.includes('boss_dragon_pve:') &&
  /hp: 12000/.test(pv));
report('S3 前端透传 bossChallenge 并显示 BOSS 血条/龙鳞光环',
  gj.includes('bossChallenge: cfg.bossChallenge || null') &&
  gj.includes('g.pveBossChallenge') && gj.includes('State.game.pveBossChallenge') &&
  gj.includes('gm.pveBossChallenge'));

/* ============ 12000 血与强化 ============ */
report('S4 服务端三阶段/两阶段合计约12000血',
  ls.includes('const PVE_BOSS_CHALLENGE_PHASES = {') &&
  /hp: 4000, attack: 36/.test(ls) && /hp: 4000, attack: 48/.test(ls) && /hp: 4000, attack: 60/.test(ls) &&
  /hp: 5000, attack: 45/.test(ls) && /hp: 7000, attack: 76/.test(ls) &&
  ls.includes('const PVE_BOSS_CHALLENGE_SKILL_MUL = 4'));
report('S5 技能/召唤物/吞噬回血按4倍强化',
  ls.includes('bossScaled(state, 10)') && ls.includes('bossScaled(state, 15)') &&
  ls.includes('bossScaled(state, 22)') && ls.includes('bossScaled(state, 70)') &&
  ls.includes('bossScaled(state, 50)') && ls.includes('source: \'pve_boss_challenge_regen\''));
report('S6 PVP 原 BOSS 挑战保持原值分支',
  /isPveBossChallengeState\(state\)[\s\S]{0,220}hp: 540, attack: 22/.test(ls) &&
  /state\.mode === 'boss'/.test(ls) && ls.includes("bossPhase: isBossMode ? 1 : undefined"));

/* ============ 新装备 ============ */
report('G1 血怒6★武器定义与破甲/力量药水',
  pv.includes('w15_blood_rage:') && pv.includes("id: 'blood_rage'") &&
  pv.includes('stats: { atk: 10, armorPiercePct: 0.20 }') &&
  pv.includes('每5个大回合获得1张【力量药水】') &&
  pv.includes("'w6_butcher', 'w15_blood_rage'"));
report('G2 护腕6★防具定义与TV专属效果',
  pv.includes('g_wrist_guard:') && pv.includes("id: 'wrist_guard'") &&
  pv.includes('stats: { armor: 2 }') && pv.includes('+20%韧性') &&
  pv.includes('血量越低伤害越高（最高200%）') && pv.includes('蓄意轰拳献祭50%当前血量换取67%增伤') &&
  pv.includes("'g_beast_guard', 'g_wrist_guard'"));
report('G3 服务端接入血怒/护腕结算',
  ls.includes("gp.wpnPassive === 'blood_rage'") && ls.includes('strength_potion') &&
  ls.includes("gearPassive === 'wrist_guard'") && ls.includes('function wristGuardShieldConvert') &&
  ls.includes('wgTvBonus = 0.67') && ls.includes('damage * (2 - wgHpRatio)'));
report('G4 远古重铠6★防具定义与远古力量',
  pv.includes('g_ancient_armor:') && pv.includes("id: 'ancient_power'") &&
  pv.includes('stats: { armor: 12, hp: 50, hpPct: 0.60 }') &&
  pv.includes('+60%生命上限；每回合回复10%最大生命') &&
  pv.includes("'g_wrist_guard', 'g_ancient_armor'") &&
  ls.includes("gearStats.hp) { tpl.hp") && ls.includes("gp.gearPassive === 'ancient_power'") &&
  ls.includes("source: 'ancient_power'"));

/* ============ 运行时 ============ */
function loadServer() {
  const sandbox = {
    console: console, setTimeout: setTimeout, clearTimeout: clearTimeout,
    setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, Math: Math, JSON: JSON, Set: Set, Map: Map,
    localStorage: { getItem: function () { return null; }, setItem: function () {} },
    TextEncoder: TextEncoder, TextDecoder: TextDecoder
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ls, sandbox, { filename: 'local-server.js' });
  return sandbox;
}
let T = null;
try { T = loadServer().LocalGameServer._test; } catch (e) { T = null; }
report('F0 服务端可加载且新钩子齐全', !!(T && T.PVE_BOSS_CHALLENGE_PHASES && T.bossScaled && T.wristGuardShieldConvert));

if (T) {
  const phasesStorm = [1, 2, 3].map(p => T.pveBossPhaseStats('storm', p));
  const phasesDragon = [1, 2].map(p => T.pveBossPhaseStats('dragon', p));
  report('F1 阶段血量合计12000',
    phasesStorm.reduce((a, s) => a + s.hp, 0) === 12000 &&
    phasesDragon.reduce((a, s) => a + s.hp, 0) === 12000,
    { storm: phasesStorm.map(s => s.hp), dragon: phasesDragon.map(s => s.hp) });
  report('F2 bossScaled 仅 PVE 挑战放大4倍',
    T.bossScaled({ pveBossChallenge: true }, 10) === 40 &&
    T.bossScaled({ mode: 'boss' }, 10) === 10 &&
    T.bossScaled({}, 22) === 22);
  report('F3 状态识别：PVE挑战/PVP挑战/普通PVE隔离',
    T.isBossChallengeState({ mode: 'boss' }) === true &&
    T.isBossChallengeState({ pveBossChallenge: true, mode: 'pve' }) === true &&
    T.isPveBossChallengeState({ pveBossChallenge: true }) === true &&
    T.isPveBossChallengeState({ mode: 'pve' }) === false);

  function mkPveBossRoom(type) {
    const bossTpl = JSON.parse(JSON.stringify(type === 'dragon'
      ? T.CHARACTER_DEFINITIONS.execution_dragon
      : T.CHARACTER_DEFINITIONS.wither_storm_boss));
    T.boostPveBossCharacter(bossTpl, type);
    const ally = T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 });
    const room = {
      id: 77, mode: 'pve', bossType: type,
      pve: { bossChallenge: type, allyCount: 1, stageId: type === 'dragon' ? '14-2' : '14-1' },
      players: [
        { id: 1, name: '我', character: ally, ws: null, isAI: false },
        { id: 2, name: type === 'dragon' ? '执行之龙' : '凋灵风暴', character: bossTpl, ws: null, isAI: true, isBoss: true }
      ]
    };
    room.state = T.createGameState(room);
    return room;
  }
  report('F4 PVE BOSS房间：BOSS 4000/5000血、team1、中心出生',
    (function () {
      const r = mkPveBossRoom('storm');
      const boss = r.state.players.find(p => p.isBoss);
      return !!boss && r.state.pveBossChallenge === true && boss.maxHp === 4000 &&
        boss.team === 1 && boss.position.x === 3 && boss.position.y === 3 &&
        r.state.players[0].team === 0;
    })());
  report('F5 执行之龙PVE房间满血5000且阶段2为7000',
    (function () {
      const r = mkPveBossRoom('dragon');
      const boss = r.state.players.find(p => p.isBoss);
      return !!boss && boss.maxHp === 5000 && T.pveBossPhaseStats('dragon', 2).hp === 7000;
    })());

  function mkGearRoom() {
    const board = Array.from({ length: 8 }, function () { return Array(8).fill({ id: 'plain', effect: null }); });
    const me = { id: 1, name: 'TV', characterId: 'tv_yi', team: 0, alive: true, hp: 50, maxHp: 100,
      armor: 2, position: { x: 2, y: 2 }, effects: [],
      character: { id: 'tv_yi', gearPassive: 'wrist_guard', wpnPassive: 'blood_rage' }, hand: [], deck: [] };
    const foe = { id: 2, name: '敌', team: 1, alive: true, hp: 200, maxHp: 200, armor: 0,
      position: { x: 3, y: 2 }, effects: [] };
    return { id: 99, mode: 'pvp', players: [me, foe], state: { mode: 'pvp', turn: 1, started: true,
      currentPlayerIndex: 0, board: board, players: [me, foe], log: [], turnProgress: 5, summons: [] } };
  }
  report('F6 护腕：满血1倍、残血2倍、受伤减20%', (function () {
    const r = mkGearRoom();
    const me = r.state.players[0], foe = r.state.players[1];
    me.hp = me.maxHp; // 满血基准（夹具默认半血供 F8 使用，此处单独补满）
    const full = T.applyDamage(foe, 10, r.state, me, { noFloat: true }).totalDamage;
    me.hp = 1; foe.hp = 200;
    const low = T.applyDamage(foe, 10, r.state, me, { noFloat: true }).totalDamage;
    me.hp = me.maxHp; // 受伤减伤基准回到满血，避免低血增伤干扰
    const incoming = T.applyDamage(me, 10, r.state, null, { noFloat: true }).totalDamage;
    return full === 10 && low === 20 && incoming === 8;
  })(), (function () {
    const r = mkGearRoom();
    const me = r.state.players[0], foe = r.state.players[1];
    me.hp = me.maxHp;
    const full = T.applyDamage(foe, 10, r.state, me, { noFloat: true }).totalDamage;
    me.hp = 1; foe.hp = 200;
    const low = T.applyDamage(foe, 10, r.state, me, { noFloat: true }).totalDamage;
    me.hp = me.maxHp;
    const incoming = T.applyDamage(me, 10, r.state, null, { noFloat: true }).totalDamage;
    return { full, low, incoming };
  })());
  report('F7 血怒：第5大回合补1张力量药水（同回合不重复）', (function () {
    const r = mkGearRoom();
    const me = r.state.players[0];
    T.tickEquipTurnStart(r, r.state, me);
    const once = me.hand.filter(c => c && c.id === 'strength_potion').length;
    T.tickEquipTurnStart(r, r.state, me);
    const twice = me.hand.filter(c => c && c.id === 'strength_potion').length;
    return once === 1 && twice === 1;
  })());
  report('F8 护腕TV专属：护盾>300转血量并提升上限', (function () {
    const r = mkGearRoom();
    const me = r.state.players[0];
    me.shield = 320;
    const converted = T.wristGuardShieldConvert(r, r.state, me);
    return converted === 320 && me.shield === 0 && me.maxHp === 420 && me.hp === 370;
  })());
  report('F9 远古重铠·远古力量：每回合回复10%最大生命', (function () {
    const r = mkGearRoom();
    const me = r.state.players[0];
    me.character.gearPassive = 'ancient_power';
    me.character.wpnPassive = null; // 排除血怒干扰
    me.maxHp = 200; me.hp = 50;
    T.tickEquipTurnStart(r, r.state, me);
    // 回血 20（10%×200），且不超过上限
    const healed = me.hp;
    me.hp = 195;
    T.tickEquipTurnStart(r, r.state, me);
    return healed === 70 && me.hp === 200;
  })(), null);
  report('F10 远古重铠面板：+50固定血量后×1.6上限、+12护甲', (function () {
    const base = T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 });
    const geared = T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1,
      gear: { id: 'g_ancient_armor', defId: 'g_ancient_armor', passive: 'ancient_power',
        stats: { armor: 12, hp: 50, hpPct: 0.60 } } });
    // hp: (base.hp+50)*1.6 ; armor: base.armor+12
    const expectHp = Math.round((base.hp + 50) * 1.6);
    return geared.maxHp === expectHp && geared.armor === (base.armor + 12) &&
      geared.gearPassive === 'ancient_power';
  })(), null);

  console.log('==== v33.76 专项: ' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail ? 1 : 0);
} else {
  console.log('==== v33.76 专项: ' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail ? 1 : 0);
}
