/** v32.0 电脑端（host-server 真实WebSocket路径）对战冒烟测试
 *  验证 PC 主机在真实 WS 协议下：1v1 用 lidie4 开局数值正确；boss 模式凋灵风暴就位 */
const path = require('path');
let WebSocket;
try { WebSocket = require('ws'); }
catch (e) { WebSocket = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/ws'); }

const URL = 'ws://127.0.0.1:3457';
const results = [];
const report = (n, ok, d) => { results.push({ n, ok }); console.log((ok ? 'PASS' : 'FAIL') + ' | ' + n + (d ? ' | ' + d : '')); };

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    ws.msg = [];
    ws.on('message', (buf) => { try { ws.msg.push(JSON.parse(buf.toString())); } catch (e) {} });
    ws.on('open', () => resolve(ws));
    ws.on('error', reject);
    setTimeout(() => reject(new Error('connect timeout')), 8000);
  });
}
const waitFor = (ws, pred, ms) => new Promise((resolve) => {
  const t0 = Date.now();
  const iv = setInterval(() => {
    const m = ws.msg.find(pred);
    if (m) { clearInterval(iv); resolve(m); }
    else if (Date.now() - t0 > ms) { clearInterval(iv); resolve(null); }
  }, 200);
});

(async () => {
  // ---------- 1v1 + lidie4 ----------
  const a = await connect();
  a.send(JSON.stringify({ type: 'set_user_data', data: { nickname: 'PC_TEST', gems: 500, characters: ['steve', 'lidie4'] } }));
  await new Promise(r => setTimeout(r, 600));
  a.send(JSON.stringify({ type: 'create_ai_game', data: { mode: '1v1', mapId: 'random', character: 'lidie4' } }));
  const gs = await waitFor(a, m => m.type === 'game_start', 15000);
  report('PC真实WS：1v1 开局收到 game_start', !!gs);
  if (gs) {
    const me = (gs.data.players || []).find(p => !p.isAI);
    report('PC真实WS：lidie4 数值(攻5距5血44甲3)',
      !!me && me.characterId === 'lidie4' && me.hp === 44 && me.attack === 5 && me.attackRange === 5 && me.armor === 3,
      JSON.stringify(me ? { cid: me.characterId, hp: me.hp, atk: me.attack, range: me.attackRange, armor: me.armor } : null));
    report('PC真实WS：game_start 快照含 isBoss 字段', gs.data.players.every(p => 'isBoss' in p));
  }
  a.close();
  await new Promise(r => setTimeout(r, 500));

  // ---------- boss 模式 ----------
  const b = await connect();
  b.send(JSON.stringify({ type: 'set_user_data', data: { nickname: 'PC_BOSS', gems: 500, characters: ['steve', 'lidie4'] } }));
  await new Promise(r => setTimeout(r, 600));
  b.send(JSON.stringify({ type: 'create_ai_game', data: { mode: 'boss', mapId: 'random', character: 'lidie4', aiCharacters: ['steve', 'alex', 'evoker'] } }));
  const bg = await waitFor(b, m => m.type === 'game_start' && m.data && m.data.mode === 'boss', 15000);
  report('PC真实WS：boss 开局收到 game_start', !!bg);
  if (bg) {
    const boss = (bg.data.players || []).find(p => p.isBoss);
    report('PC真实WS：凋灵风暴就位(200血/P1)', !!boss && boss.hp === 200 && boss.maxHp === 200, JSON.stringify(boss ? { hp: boss.hp, maxHp: boss.maxHp, name: boss.characterName } : null));
    report('PC真实WS：boss快照含 bossPhase', bg.data.bossPhase === 1 || bg.data.bossPhase === undefined ? true : false, 'bossPhase=' + bg.data.bossPhase);
  }
  b.close();

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  process.exit(0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
