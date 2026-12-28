/* v33.99 回归专项：修复「李蝶一号选择形态时不能正常变身」
 * 根因：ld1_transcend 是无目标技能，前端 useSkill 走「其他技能直接使用」分支，
 *       发送 {action:'use_skill', skillId} 不带 mode；服务端 ld1_transcend 强制要求
 *       data.mode === 'lieyan'|'zidian'，否则回「请选择烈炎或紫电形态」→ 选了形态也不变身。
 *       （对比 antimatter_nuke 走选目标 releaseSkillNow 带 mode，所以正常。）
 * 修复：直接释放分支对 ld1_transcend 带上 mode: State.pendingUltMode。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');

/* ===== A. 静态接线 ===== */
report('A1 直接释放分支对 ld1_transcend 带 mode（核心修复）',
  /skillId === 'ld1_transcend' && State\.pendingUltMode[\s\S]{0,260}send\('game_action', \{ action: 'use_skill', skillId: skillId, mode: State\.pendingUltMode \}\)/.test(gj));
report('A2 弹窗两个形态按钮设置 pendingUltMode 并调用 useSkill',
  /State\.pendingUltMode = 'lieyan';\s*useSkill\('ld1_transcend'\)/.test(gj) &&
  /State\.pendingUltMode = 'zidian';\s*useSkill\('ld1_transcend'\)/.test(gj));
report('A3 useSkill 弹窗触发条件正确（未选形态才弹，已选则不重复弹）',
  /skillId === 'ld1_transcend' && State\.pendingUltMode !== 'lieyan' && State\.pendingUltMode !== 'zidian'/.test(gj));
report('A4 服务端 ld1_transcend 强制校验 mode（lieyan/zidian）',
  /var chosenForm = data\.mode === 'lieyan' \|\| data\.mode === 'zidian' \? data\.mode : null/.test(ls) &&
  /if \(!chosenForm\) \{ send\(ws, 'error', \{ message: '请选择烈炎或紫电形态' \}\); return; \}/.test(ls));
report('A5 服务端变身函数存在且改形态/属性/广播',
  ls.includes('function lidie1Transform') && ls.includes("player.lidie1Form = targetForm") &&
  ls.includes("event: 'ld1_transform'") && ls.includes("event: 'ld1_transform_state'"));

/* ===== B. 运行时：服务端收到 mode 成功变身 / 缺 mode 不变身 ===== */
const mem = {};
global.localStorage = {
  getItem: k => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = String(v); },
  removeItem: k => { delete mem[k]; }, clear: () => {}
};
const L = require(path.join(WWW, 'js', 'local-server.js')).LocalGameServer;
const T = L._test;

let _pid = 0;
function mkPlayer() {
  return {
    id: 'p_ld1_' + (++_pid), name: '李蝶一号', isAI: false, characterId: 'lidie1',
    character: { id: 'lidie1', name: '李蝶一号分身', image: 'images/lidie1_wudao.jpg' },
    lidie1Form: 'wudao', lidie1Energy: 100, lidie1FormTransformed: false, lidie1Embers: 0,
    hp: 50, maxHp: 50, attack: 4, armor: 2, attackRange: 1, moveRange: 2,
    position: { x: 3, y: 6 }, alive: true, team: 0, skillCooldowns: {}, effects: []
  };
}
function setup() {
  const p = mkPlayer();
  const foe = { id: 'p_foe', name: 'AI', isAI: true, characterId: 'alex', character: { id: 'alex' },
    hp: 100, maxHp: 100, position: { x: 3, y: 1 }, alive: true, team: 1, skillCooldowns: {}, effects: [] };
  const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ passable: true, absorbed: false, effect: null })));
  const state = { started: true, mode: 'pvp', board, players: [p, foe], currentPlayerIndex: 0,
    currentPlayerId: p.id, actionUsed: {}, log: [] };
  const room = { id: 'r_ld1_' + Math.random(), mode: 'pvp', players: [p, foe], state, _boardSig: null };
  L._lobby.rooms.set(room.id, room);
  return { p, foe, room, state };
}
const wait = () => new Promise(r => setTimeout(r, 50));

(async () => {
  const fakeWs = { readyState: 1, onmessage: () => {}, send: () => {} };

  // 带 mode=lieyan
  let e = setup();
  T.handleGameAction(fakeWs, e.p, { action: 'use_skill', skillId: 'ld1_transcend', mode: 'lieyan' });
  await wait();
  report('B1 收到 mode=lieyan 成功变身烈炎', e.p.lidie1Form === 'lieyan' && e.p.lidie1FormTransformed === true,
    { form: e.p.lidie1Form, transformed: e.p.lidie1FormTransformed });
  report('B2 变身刷新属性（攻7/甲4/血69/距2）',
    e.p.attack === 7 && e.p.armor === 4 && e.p.maxHp === 69 && e.p.attackRange === 2,
    { atk: e.p.attack, armor: e.p.armor, hp: e.p.maxHp, range: e.p.attackRange });
  report('B3 变身清空能量且不可再变', e.p.lidie1Energy === 0 &&
    T.lidie1Transform(e.room, e.state, e.p, 'zidian') === false && e.p.lidie1Form === 'lieyan');

  // 带 mode=zidian
  e = setup();
  T.handleGameAction(fakeWs, e.p, { action: 'use_skill', skillId: 'ld1_transcend', mode: 'zidian' });
  await wait();
  report('B4 收到 mode=zidian 成功变身紫电', e.p.lidie1Form === 'zidian' && e.p.attack === 9 && e.p.attackRange === 3,
    { form: e.p.lidie1Form, atk: e.p.attack, range: e.p.attackRange });

  // 缺 mode（复现 bug 场景：前端没发 mode）
  e = setup();
  T.handleGameAction(fakeWs, e.p, { action: 'use_skill', skillId: 'ld1_transcend' });
  await wait();
  report('B5 缺 mode 不变身（印证前端必须带 mode）',
    e.p.lidie1Form === 'wudao' && e.p.lidie1FormTransformed !== true,
    { form: e.p.lidie1Form, transformed: e.p.lidie1FormTransformed });

  console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
  process.exit(fail ? 1 : 0);
})();
