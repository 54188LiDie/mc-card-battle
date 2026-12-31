/**
 * v33.09 专项：BOSS 技能机制差异化
 *   1. 14 个 BOSS 全部拥有 mechanic + vfx，覆盖 8 种机制
 *   2. 凋灵锁链牵制 / 末影龙俯冲击飞 / 振翼牵引 等重点招式
 *   3. 服务端位移、牵制、诅咒、印记、吸取、护盾运行时验证
 *   4. 前端按 vfx 分发的专属特效 + 状态 chip + 事件监听
 * 用法: node tools/test_v3309.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ================= 静态 ================= */
report('V1 版本 bump',
  htmlSrc.includes('js/game.js?v=227') && htmlSrc.includes('local-server.js?v=199') &&
  htmlSrc.includes('pve.js?v=61') && htmlSrc.includes('pve.css?v=44') &&
  swSrc.includes('1.3.255'));

report('B1 BOSS 机制引擎函数落地',
  lsSrc.includes('function pveForceDisplace(') && lsSrc.includes('function pveBossMechanic(') &&
  lsSrc.includes("event: 'pve_boss_mechanic'") && lsSrc.includes('vfx: ready.vfx'));

const mechTypes = ['root', 'knockback', 'pull', 'stun', 'curse', 'mark', 'drain', 'shield'];
report('B2 八种机制全部分发实现',
  mechTypes.every(t => lsSrc.includes("if (type === '" + t + "'") || lsSrc.includes("type === '" + t + "'")));

report('B3 新状态倒计时/拦截已接入',
  lsSrc.includes("e.type === 'pve_root'") && lsSrc.includes("e.type === 'pve_curse'") &&
  lsSrc.includes("e.type === 'pve_bomb_mark'") &&
  lsSrc.includes("player.effects.some(e => e.type === 'pve_root')") &&
  lsSrc.includes("eff.some(e => e.type === 'pve_root')"));

report('B4 凋灵：三头锁链牵制 + 侵蚀诅咒 + 万灵吞噬',
  lsSrc.includes("id: 'skull_volley'") && lsSrc.includes("vfx: 'chain'") &&
  lsSrc.includes("type: 'root', turns: 2") && lsSrc.includes("id: 'wither_drain'") &&
  lsSrc.includes("type: 'drain', ratio: 0.6"));

report('B5 末影龙：俯冲击飞3格 + 振翼牵引 + 龙息残焰',
  lsSrc.includes("id: 'swoop'") && lsSrc.includes("type: 'knockback', cells: 3, fallDamage: 14") &&
  lsSrc.includes("id: 'wing_blast'") && lsSrc.includes("type: 'pull', cells: 2") &&
  lsSrc.includes("id: 'dragon_breath'") && lsSrc.includes("type: 'mark', delay: 2, damage: 26"));

report('B6 监守者震晕 / 恶魂火球引信 / 金冠护盾',
  lsSrc.includes("id: 'sonic_boom'") && lsSrc.includes("type: 'stun', turns: 1") &&
  lsSrc.includes("id: 'fireball'") && lsSrc.includes("type: 'mark', delay: 1") &&
  lsSrc.includes("id: 'divine_right'") && lsSrc.includes("type: 'shield', amount: 120"));

report('B7 图鉴文案写明机制',
  pveSrc.includes('凋零锁链牵制2回合') && pveSrc.includes('击飞3格+砸地重创') &&
  pveSrc.includes('把所有人拽向它'));

report('F1 前端 vfx 分发表 + 机制事件监听',
  gjSrc.includes('var BOSS_VFX_STYLE = {') && gjSrc.includes('function pveBossMechanicFx(') &&
  gjSrc.includes("case 'pve_boss_mechanic':") && gjSrc.includes("case 'pve_mark_explode':") &&
  gjSrc.includes("case 'pve_curse_tick':") && gjSrc.includes("case 'shield_gain':"));

report('F2 状态 chip 元数据',
  gjSrc.includes("'pve_root':") && gjSrc.includes("'pve_curse':") && gjSrc.includes("'pve_bomb_mark':"));

report('F3 九套专属 CSS 动画',
  ['boss-fx-chain','boss-fx-launch','boss-fx-pull','boss-fx-stun',
   'boss-fx-shield','boss-fx-drain','boss-fx-mark','boss-fx-mark-boom','boss-fx-curse-tick']
    .every(c => cssSrc.includes('.' + c + ' ')));

/* ================= 运行时 ================= */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(lsSrc);
const T = window.LocalGameServer._test;

function mkBoard() {
  const b = [];
  for (let y = 0; y < 8; y++) {
    const row = [];
    for (let x = 0; x < 8; x++) row.push({ id: 'plain', passable: true, x, y });
    b.push(row);
  }
  return b;
}
function mkCtx() {
  const caster = { id: 1, name: 'BOSS', position: { x: 2, y: 2 }, hp: 100, maxHp: 200, effects: [], shield: 0, alive: true };
  const target = { id: 2, name: '玩家', position: { x: 5, y: 2 }, hp: 100, maxHp: 100, effects: [], alive: true, team: 1 };
  const state = { mode: 'pve', turn: 1, board: mkBoard(), players: [caster, target], summons: [], log: [] };
  const room = { id: 1, mode: 'pve', state, pve: { mobScale: { skillMul: 1 } } };
  return { caster, target, state, room };
}

// 16 个 BOSS 覆盖率（v33.13 第九章新增 2 个 BOSS，从真实数据表读取）
let defs = T.PVE_MONSTER_DEFS || {};
// v33.76 PVE BOSS挑战复刻条目走服务端 PVE_BOSS_CHALLENGE 独立机制，不计入常规 bossSkills 覆盖
let bossIds = Object.keys(defs).filter(k => defs[k].boss && k !== 'boss_storm_pve' && k !== 'boss_dragon_pve');
let withMech = bossIds.filter(k => (defs[k].bossSkills || []).some(s => s.mechanic && s.vfx));
report('B8 全部 BOSS 均有专属机制', bossIds.length === 29 && withMech.length === 29,
  { boss: bossIds.length, withMech: withMech.length, missing: bossIds.filter(k => withMech.indexOf(k) < 0) });

const allSkills = bossIds.reduce((a, k) => a.concat(defs[k].bossSkills || []), []);
const usedTypes = new Set(allSkills.map(s => typeof s.mechanic === 'string' ? s.mechanic : (s.mechanic && s.mechanic.type)).filter(Boolean));
report('B9 八种机制在真实数据中全部出现', mechTypes.every(t => usedTypes.has(t)), Array.from(usedTypes).sort());
report('B10 每个带机制技能都有 vfx', allSkills.filter(s => s.mechanic).every(s => !!s.vfx));

// 位移：向右3格，边界内应走到 x=7
{
  const { state, target } = mkCtx();
  const r = T.pveForceDisplace(state, target, 1, 0, 3);
  report('D1 击飞位移按格推进（撞边界即停）', r.steps === 2 && target.position.x === 7, r);
}
// 位移：被其他单位挡住时提前停下
{
  const { state, target, caster } = mkCtx();
  caster.position = { x: 6, y: 2 };
  const r = T.pveForceDisplace(state, target, 1, 0, 3);
  report('D2 占位阻挡时停在障碍前', r.steps === 0 && target.position.x === 5, r);
}
// root
{
  const c = mkCtx();
  T.pveBossMechanic(c.room, c.state, c.caster, c.target, { id:'t', name:'锁链', mechanic:{type:'root',turns:2}, vfx:'chain' }, 0);
  report('M1 牵制写入 pve_root 状态', c.target.effects.some(e => e.type === 'pve_root' && e.duration === 2), c.target.effects);
}
// knockback + 落地伤害
{
  const c = mkCtx();
  const hp0 = c.target.hp;
  T.pveBossMechanic(c.room, c.state, c.caster, c.target,
    { id:'t', name:'击飞', mechanic:{type:'knockback',cells:2,fallDamage:10}, vfx:'launch' }, 20);
  report('M2 击飞改变位置且造成落地伤害', c.target.position.x === 7 && c.target.hp < hp0,
    { pos: c.target.position, hp: c.target.hp });
}
// pull
{
  const c = mkCtx();
  T.pveBossMechanic(c.room, c.state, c.caster, c.target,
    { id:'t', name:'牵引', mechanic:{type:'pull',cells:2}, vfx:'vortex' }, 0);
  report('M3 牵引把目标拉向 BOSS', c.target.position.x === 3, c.target.position);
}
// curse + mark + shield + drain
{
  const c = mkCtx();
  T.pveBossMechanic(c.room, c.state, c.caster, c.target,
    { id:'t', name:'诅咒', mechanic:{type:'curse',turns:3,damage:5}, vfx:'ink' }, 0);
  report('M4 诅咒写入持续伤害状态', c.target.effects.some(e => e.type === 'pve_curse' && e.damage === 5));
}
{
  const c = mkCtx();
  T.pveBossMechanic(c.room, c.state, c.caster, c.target,
    { id:'t', name:'印记', mechanic:{type:'mark',delay:2,damage:20}, vfx:'mark' }, 0);
  const mk = c.target.effects.find(e => e.type === 'pve_bomb_mark');
  report('M5 印记记录到期回合与伤害', !!mk && mk.turn === 3 && mk.damage === 20, mk);
}
{
  const c = mkCtx();
  T.pveBossMechanic(c.room, c.state, c.caster, c.target,
    { id:'t', name:'护盾', mechanic:{type:'shield',amount:60}, vfx:'shield' }, 0);
  report('M6 护盾加到 BOSS 自身', c.caster.shield === 60, c.caster.shield);
}
{
  const c = mkCtx();
  c.caster.hp = 100;
  T.pveBossMechanic(c.room, c.state, c.caster, c.target,
    { id:'t', name:'吞噬', mechanic:{type:'drain',ratio:0.5}, vfx:'drain' }, 40);
  report('M7 吸取按实际伤害回血', c.caster.hp === 120, c.caster.hp);
}
{
  const c = mkCtx();
  T.pveBossMechanic(c.room, c.state, c.caster, c.target,
    { id:'t', name:'震晕', mechanic:{type:'stun',turns:1}, vfx:'sonic' }, 0);
  report('M8 眩晕写入 stun', c.target.effects.some(e => e.type === 'stun'));
}

// 完整链路：真实 BOSS 回合调用 pveMobTurnHook，凋灵之首应给玩家挂上牵制
{
  const room = {
    id: 'bossprobe', mode: 'pve', isAI: true,
    mapId: 'random',
    pve: { stageId: 'probe', allyCount: 1, enemyCount: 1, ownerId: 1, controllerId: 1, controlledIds: [1], humanUnitId: 1, autoAlly: true, mobScale: { skillMul: 1, scale: 1, hpMul: 1, atkMul: 1, armorAdd: 0 } },
    players: [
      { id: 1, name: '玩家', ws: null, isAI: false,
        character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) },
      { id: 2, name: '凋灵', ws: null, isAI: true,
        character: T.buildPveMonsterCharacter('boss_wither', { hpMul: 1, atkMul: 1, armorAdd: 0, scale: 1 }) }
    ],
    ready: {}, spectators: []
  };
  const st = T.createGameState(room);
  room.state = st;
  // 真实流程里 AI 回合传入的是 state.players 中的单位（带 characterId）
  const boss = st.players[1];
  boss._pveSkillCd = { skull_volley: 0, wither_field: 99, wither_drain: 99 };
  const used = T.pveMobTurnHook(room, boss);
  const ally = st.players[0];
  report('E1 凋灵真实回合触发专属技能链', used === true, { used, allyEffects: ally.effects });
  report('E2 凋灵之首把玩家牵制住', (ally.effects || []).some(e => e.type === 'pve_root'),
    { allyEffects: ally.effects });
}

console.log('----');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
