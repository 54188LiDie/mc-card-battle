/**
 * v33.45 第三幕守卫专项：数值强化 / 守卫长军令落空修复 / 国王御前守卫召唤 / 单次施法只召一次
 */
const fs = require('fs');
const path = require('path');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const srv = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const pve = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/pve.js'), 'utf8');

report('S1 服务端守卫数值强化',
  srv.includes('hp: 460, attack: 54, attackRange: 2, moveRange: 2, armor: 28') &&
  srv.includes('hp: 1300, attack: 35, attackRange: 2, moveRange: 2, armor: 16') &&
  srv.includes('hp: 2500, attack: 38, attackRange: 2, moveRange: 1, armor: 14'));
report('S2 前端图鉴数值同步',
  pve.includes('hp: 460, atk: 54, range: 2, armor: 28') &&
  pve.includes('hp: 1300, atk: 35, range: 2, armor: 16') &&
  pve.includes('hp: 2500, atk: 38, range: 2, armor: 14'));
report('S3 国王【御前守卫】召唤技能已配置',
  /id: 'royal_guard_call'[^\n]*mechanic: \{ type: 'summon', mob: 'king_guard', count: 1 \}/.test(srv) &&
  pve.includes('【御前守卫】召来守卫护驾'));
report('S4 召唤兵种缺位时按定义现造 + 单次施法只召一次',
  srv.includes('var summonKey = (sk.id || \'summon\') + \'@\' + (state.turn || 0);') &&
  srv.includes('caster._pveLastSummonKey === summonKey') &&
  srv.includes('if (!base && mobDef) {') &&
  srv.includes('base.pveDormantGuard = false;'));

/* ================= 运行时 ================= */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
(function () {
  let s = 20261101 >>> 0;
  Math.random = function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
eval(srv);
const T = window.LocalGameServer._test;

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++) {
    for (let x = 0; x < state.board[y].length; x++) {
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
    }
  }
}
function mkRoster(kinds) {
  const players = kinds.map(function (k, i) {
    if (typeof k === 'string' && T.PVE_MONSTER_DEFS[k]) {
      return { name: T.PVE_MONSTER_DEFS[k].name, character: T.buildPveMonsterCharacter(k) };
    }
    return { name: '英雄' + i, character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) };
  });
  const room = { id: 345, mode: 'pve', players, ready: {}, spectators: [], pve: { stageId: '12-3', mobScale: T.pveDifficultyScale('normal', 1) } };
  const state = T.createGameState(room);
  room.state = state;
  state.players.forEach(function (p, i) { p.id = 'p' + i; p.team = i === 0 ? 0 : 1; p.isAI = i > 0; });
  room.players.forEach(function (p, i) { p.id = state.players[i].id; });
  plainBoard(state);
  state.players.forEach(function (p) { p.hp = p.maxHp; p.shield = 0; p.effects = []; });
  return { room, state, hero: state.players[0], mobs: state.players.slice(1) };
}

/* R1：场上没有长矛兵时，守卫长【军令】仍能召来长矛兵 */
{
  const { room, state, mobs } = mkRoster(['hero', 'boss_silver_guard', 'silver_shield']);
  const boss = mobs[0];
  boss.position = { x: 4, y: 4 };
  mobs[1].position = { x: 7, y: 0 };
  const before = state.players.length;
  T.pveBossMechanic(room, state, boss, boss, {
    id: 'call_reinforce', name: '军令', vfx: 'summon',
    mechanic: { type: 'summon', mob: 'silver_spearman', count: 1 }
  }, 0);
  const added = state.players.slice(before);
  report('R1 场上无长矛兵也能现造援军',
    added.length === 1 && added[0].characterId === 'mob_silver_spearman' &&
    added[0].team === 1 && /援1$/.test(added[0].name),
    { before, after: state.players.length, added: added.map(p => ({ id: p.characterId, name: p.name, team: p.team })) });
  const def = T.PVE_MONSTER_DEFS.silver_spearman;
  const expectHp = Math.max(1, Math.round(def.hp * 1.35));
  report('R2 现造援军按怪物定义继承数值', added[0].maxHp === expectHp && added[0].attack >= def.attack + 2 && added[0].attackRange === 4,
    { hp: added[0].maxHp, expectHp, atk: added[0].attack, range: added[0].attackRange });
}

/* R3：国王召来守卫，召来即参战（不潜行） */
{
  const { room, state, mobs } = mkRoster(['hero', 'boss_silver_ii', 'silver_archer']);
  const king = mobs[0];
  king.position = { x: 4, y: 4 };
  mobs[1].position = { x: 7, y: 0 };
  const before = state.players.length;
  T.pveBossMechanic(room, state, king, king, {
    id: 'royal_guard_call', name: '御前守卫', vfx: 'summon',
    mechanic: { type: 'summon', mob: 'king_guard', count: 1 }
  }, 0);
  const added = state.players.slice(before);
  report('R3 国王召来国王守卫（非潜行、属敌方）',
    added.length === 1 && added[0].characterId === 'mob_king_guard_patrol' &&
    added[0].pveDormantGuard === false && added[0].team === 1,
    { added: added.map(p => ({ id: p.characterId, dormant: p.pveDormantGuard, team: p.team })) });
  const guardDef = T.PVE_MONSTER_DEFS.king_guard;
  const expectHp = Math.max(1, Math.round(guardDef.hp * 1.35));
  report('R4 召来守卫继承强化后数值', added[0].maxHp === expectHp && added[0].attack >= guardDef.attack + 2 && added[0].armor === guardDef.armor,
    { hp: added[0].maxHp, expectHp, atk: added[0].attack, armor: added[0].armor });
}

/* R5：nova 多目标命中只召一次 */
{
  const { room, state, mobs } = mkRoster(['hero', 'boss_silver_guard', 'silver_shield']);
  const boss = mobs[0];
  boss.position = { x: 4, y: 4 };
  mobs[1].position = { x: 7, y: 0 };
  const sk = {
    id: 'call_reinforce', name: '军令', vfx: 'summon',
    mechanic: { type: 'summon', mob: 'silver_spearman', count: 1 }
  };
  const before = state.players.length;
  T.pveBossMechanic(room, state, boss, boss, sk, 0);
  T.pveBossMechanic(room, state, boss, state.players[0], sk, 0);
  T.pveBossMechanic(room, state, boss, mobs[1], sk, 0);
  report('R5 同一技能同一回合只召一次', state.players.length === before + 1,
    { before, after: state.players.length });
}

/* 前端图鉴展示 */
(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 420, height: 820 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const shown = await page.evaluate(() => ({
    hasState: typeof window.__getState === 'function',
    title: document.title
  }));
  report('E1 页面无 JS 错误', errs.length === 0, errs.slice(0, 3));
  report('E2 页面可加载', shown.hasState && shown.title.indexOf('破晓之战') >= 0, shown);
  await browser.close();
  console.log('===== v33.45 第三幕守卫专项: ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
