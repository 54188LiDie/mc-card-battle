/** v32.2 电脑端（host-server 真实WebSocket路径）联机匹配测试
 *  覆盖：boss/village 真人匹配（含不足人数AI补齐、阵营分配、BOSS恒AI） */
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
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function mkClient(name) {
  const ws = await connect();
  ws.send(JSON.stringify({ type: 'set_user_data', data: { nickname: name, gems: 500, characters: ['steve', 'alex', 'lidie4', 'evoker'] } }));
  await sleep(350);
  return ws;
}

(async () => {
  // ---------- D. BOSS 联机匹配：4真人 ----------
  const bossClients = [];
  for (let i = 0; i < 4; i++) bossClients.push(await mkClient('PC_B' + i));
  bossClients.forEach((ws, i) => {
    ws.send(JSON.stringify({ type: 'matchmaking', data: { mode: 'boss', character: ['steve', 'alex', 'evoker', 'lidie4'][i], mapId: 'random' } }));
  });
  const bg = await waitFor(bossClients[0], m => m.type === 'game_start' && m.data && m.data.mode === 'boss', 20000);
  report('PC真实WS：4真人匹配 boss → 收到 game_start', !!bg);
  if (bg) {
    const ps = bg.data.players || [];
    const boss = ps.find(p => p.isBoss);
    const hunters = ps.filter(p => !p.isBoss);
    report('PC真实WS：boss 联机 = 5人参战（4猎人+凋灵风暴）', ps.length === 5 && hunters.length === 4, 'total=' + ps.length);
    report('PC真实WS：4名猎人全部为真人（无AI补齐）', hunters.every(p => !p.isAI), hunters.map(p => p.isAI).join(','));
    report('PC真实WS：凋灵风暴为BOSS且为AI', !!boss && boss.isBoss === true && boss.isAI === true, JSON.stringify(boss ? { hp: boss.hp, isAI: boss.isAI } : null));
    const mf = await waitFor(bossClients[3], m => m.type === 'match_found', 3000);
    report('PC真实WS：末位真人（触发匹配者）收到 match_found', !!mf && mf.data.mode === 'boss', mf ? JSON.stringify(mf.data) : null);
  }
  bossClients.forEach(w => w.close());
  await sleep(600);

  // ---------- D2. BOSS 不足4人 force_start → AI补齐 ----------
  const b2 = [];
  for (let i = 0; i < 2; i++) b2.push(await mkClient('PC_BF' + i));
  b2.forEach((ws, i) => ws.send(JSON.stringify({ type: 'matchmaking', data: { mode: 'boss', character: i === 0 ? 'steve' : 'alex', mapId: 'random' } })));
  await sleep(700);
  b2[0].send(JSON.stringify({ type: 'force_start', data: { mode: 'boss' } }));
  const bf = await waitFor(b2[0], m => m.type === 'game_start' && m.data && m.data.mode === 'boss', 20000);
  if (bf) {
    const psAll = bf.data.players || [];
    const boss = psAll.find(p => p.isBoss);
    const hunters = psAll.filter(p => !p.isBoss);
    report('PC真实WS：boss 2真人 force_start → 2真人+2AI补齐', hunters.length === 4 && hunters.filter(p => !p.isAI).length === 2 && hunters.filter(p => p.isAI).length === 2,
      hunters.map(p => (p.isAI ? 'AI' : 'P')).join(','));
    report('PC真实WS：boss 2真人 force_start → 快照含凋灵风暴BOSS（isBoss/isAI/血量）', !!boss && boss.isAI === true && boss.hp > 0, JSON.stringify(boss ? { id: boss.id, hp: boss.hp, isAI: boss.isAI, charId: boss.characterId } : null));
    report('PC真实WS：boss 2真人 force_start → bossType=storm', bf.data.bossType === 'storm', 'bossType=' + bf.data.bossType);
  } else report('PC真实WS：boss 2真人 force_start → 2真人+2AI补齐', false, 'no game_start');
  b2.forEach(w => w.close());
  await sleep(600);

  // ---------- E. 村庄联机匹配 ----------
  const atk = await mkClient('PC_ATK');
  const def = await mkClient('PC_DEF');
  atk.send(JSON.stringify({ type: 'matchmaking', data: { mode: 'village', character: 'steve', side: 'attack' } }));
  def.send(JSON.stringify({ type: 'matchmaking', data: { mode: 'village', character: 'alex', side: 'defend' } }));
  await sleep(800);
  atk.send(JSON.stringify({ type: 'force_start', data: { mode: 'village' } }));
  const vg = await waitFor(atk, m => m.type === 'game_start' && m.data && m.data.mode === 'village', 20000);
  report('PC真实WS：村庄联机 force_start → 收到 game_start', !!vg);
  if (vg) {
    const ps = vg.data.players || [];
    const atks = ps.filter(p => p.team === 0);
    const defs = ps.filter(p => p.team === 1);
    report('PC真实WS：村庄 = 6人参战（3攻3守）', ps.length === 6 && atks.length === 3 && defs.length === 3, 'total=' + ps.length + ' atk=' + atks.length + ' def=' + defs.length);
    const meAtk = ps.find(p => !p.isAI);
    report('PC真实WS：真人按所选阵营落位（攻方team0）', !!meAtk && meAtk.team === 0, JSON.stringify(meAtk ? { name: meAtk.name, team: meAtk.team, pos: meAtk.position } : null));
    report('PC真实WS：村庄建筑随快照下发（一塔/二塔/核心）',
      Array.isArray(vg.data.villageBuildings) && vg.data.villageBuildings.length === 3 &&
      vg.data.villageBuildings.map(b => b.id).join(',') === 'b_tower1,b_tower2,b_core',
      vg.data.villageBuildings ? vg.data.villageBuildings.map(b => b.name).join('/') : 'null');
  }
  atk.close(); def.close();

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  process.exit(0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
