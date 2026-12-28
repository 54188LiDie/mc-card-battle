/**
 * v33.46 专项：
 *  A. 对局结束/退出即关房——不再依赖 3 秒延迟回调（手机后台节流残留根因）
 *  B. Chara 大招剑气中心 = 触发时目标当前位置（跟随目标），非使用时坐标
 *  C. 程序化 BGM 扩充与场景接入
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
function jpegSize(buf) {
  let i = 2;
  const sof = [0xC0,0xC1,0xC2,0xC3,0xC5,0xC6,0xC7,0xC9,0xCA,0xCB,0xCD,0xCE,0xCF];
  while (i < buf.length - 9) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const m = buf[i + 1];
    if (m === 0xD8 || m === 0xD9 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (sof.indexOf(m) >= 0) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  return null;
}
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + JSON.stringify(detail) : '')); }
}

const srv = read('mobile-app/www/js/local-server.js');
const online = read('server.js');
const gm = read('mobile-app/www/js/game.js');
const audio = read('mobile-app/www/js/audio.js');
const pve = read('mobile-app/www/js/pve.js');

/* ---------- A. 关房 ---------- */
report('A1 服务端新增 closeGameRoom 统一关停',
  /function closeGameRoom\(room\) \{/.test(srv) &&
  srv.includes('clearTrackedTimers(state);') &&
  srv.includes("['sansMissTimeout', 'dodgeTimeout', 'cardDodgeTimeout', 'bossDodgeTimeout', '_timerAutoResume', 'pendingUltVideoTimer']") &&
  srv.includes('try { lobby.rooms.delete(room.id); } catch (e) {}'));

report('A2 handleGameOver 结算即关房（无 3 秒 setTimeout 回收）',
  !/setTimeout\(function \(\) \{[\s\S]{0,260}lobby\.rooms\.delete\(room\.id\)[\s\S]{0,60}\}, 3000\)/.test(srv) &&
  /房间生命周期[\s\S]{0,280}closeGameRoom\(room\)/.test(srv));

report('A3 新增 close_room 消息与 handleCloseRoom',
  srv.includes("case 'close_room':") &&
  /function handleCloseRoom\(ws, player, data\) \{/.test(srv) &&
  srv.includes("send(ws, 'room_closed', { roomId: roomId, closed: true });"));

report('A4 前端退出/结算返回主动关房',
  gm.includes("send('close_room', { roomId: (State.game && State.game.roomId) || null })") &&
  gm.includes("case 'room_closed':"));

report('A5 历史房间生命周期断言仍兼容',
  srv.includes('// v33.31 房间生命周期') &&
  srv.includes('lobby.rooms.delete(room.id);') &&
  srv.includes('clearTrackedTimers(state); // v33.31'));

report('A6 在线服务端同样结算即关房',
  /function closeGameRoom\(room\) \{/.test(online) &&
  /function handleGameOver\(room\) \{[\s\S]{0,1200}closeGameRoom\(room\);/.test(online) &&
  online.includes("['sansMissTimeout', 'dodgeTimeout', 'cardDodgeTimeout', 'bossDodgeTimeout', '_timerAutoResume']"));

report('A7 在线服务端支持显式 close_room',
  online.includes("case 'close_room':") &&
  /function handleCloseRoom\(ws, player, data\) \{/.test(online) &&
  online.includes("send(ws, 'room_closed', { roomId: roomId, closed: true });"));

/* ---------- B. Chara 跟随目标 ---------- */
report('B1 使用时记录标记目标 id',
  /state\.pendingCharaGenocide = \{[\s\S]{0,260}targetId: genMarkedTarget \? genMarkedTarget\.id : null/.test(srv));

report('B2 触发时按 id 重读目标当前位置',
  /if \(entry\.targetId != null\) \{[\s\S]{0,320}p\.id === entry\.targetId/.test(srv) &&
  srv.includes('var fireX = victim && victim.position ? victim.position.x : entry.x;') &&
  srv.includes('var fireY = victim && victim.position ? victim.position.y : entry.y;'));

report('B3 无目标 id 时回退标记地块查找',
  /if \(!victim\) \{[\s\S]{0,320}p\.position\.x === entry\.x [\s\S]{0,60}p\.position\.y === entry\.y/.test(srv));

report('B4 落斩广播下发 targetId + 实时坐标',
  /event: 'chara_ult_fire', ownerId: owner\.id, x: fireX, y: fireY,[\s\S]{0,120}targetId: victim/.test(srv) &&
  gm.includes('var ctr = (d.targetId && l2PieceCenter(d.targetId)) ||'));

/* ---------- C. BGM ---------- */
const tracks = ['pve_hub', 'pve_battle', 'silver_city', 'dungeon', 'ranked', 'victory', 'defeat', 'story'];
report('C1 新增 8 首程序化 BGM 曲目定义',
  /const SYNTH_TRACKS = \{/.test(audio) &&
  tracks.every(t => new RegExp('\\b' + t + ': \\{').test(audio)) &&
  /function renderSynthBgm\(name\)/.test(audio));

report('C2 BGM_LIB 接入合成曲目 + loadMusic 离线渲染分流',
  tracks.every(t => new RegExp(t + ':\\s+\\{ synth: ').test(audio)) &&
  audio.includes("if (libItem && typeof libItem === 'object' && libItem.synth)") &&
  audio.includes('renderSynthBgm(libItem.synth)'));

report('C3 合成器含和弦/旋律/贝斯/鼓四声部',
  audio.includes('和弦铺底') && audio.includes('主旋律') &&
  audio.includes('贝斯') && audio.includes('鼓组') &&
  audio.includes('_midiFreq(') && audio.includes('exponentialRampToValueAtTime'));

report('C4 场景化 BGM：PVE大厅/地牢/白银城/排位',
  gm.includes("AudioSystem.playBgm('pve_hub')") &&
  gm.includes("/^12-2/.test(stageId) ? 'dungeon' : (/^12-/.test(stageId) ? 'silver_city' : 'pve_battle')") &&
  gm.includes("State.pvpQueueType === 'ranked') AudioSystem.playBgm('ranked')"));

report('C5 PVE 结算按章节选曲（胜利/失败）',
  pve.includes("(st && (st.chapter === 8 || st.chapter === 9)) ? 'ch8_result' : 'victory'") &&
  pve.includes("AudioSystem.playBgm('defeat'"));

report('C6 音乐诊断暴露合成曲目列表',
  audio.includes('synth: Object.keys(SYNTH_TRACKS)'));

/* ---------- D. TV-壹新贴图 ---------- */
const tvImg = fs.readFileSync(path.join(ROOT, 'mobile-app/www/images/tv_yi.jpg'));
const tvSize = jpegSize(tvImg);
report('D1 TV-壹贴图已换为新方形素材',
  tvImg.length > 100000 && !!tvSize && Math.abs(tvSize.w - tvSize.h) <= 2,
  { bytes: tvImg.length, size: tvSize });

/* ---------- 运行时：真实关房 ---------- */
let pw;
try { pw = require(path.join(ROOT, 'node_modules', 'playwright-core')); }
catch (e) { try { pw = require('playwright-core'); } catch (e2) {} }
if (!pw) {
  report('C7 浏览器可运行', false, 'playwright-core 未安装');
} else {
  const fs2 = require('fs');
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
  ];
  const chrome = candidates.find(p => fs2.existsSync(p));
  (async () => {
    const browser = await pw.chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const r = await page.evaluate(() => new Promise(resolve => {
      const L = window.LocalGameServer;
      const ws = L.createWebSocket();
      let playerId = null;
      ws.onmessage = function (ev) {
        let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (msg.type === 'welcome') {
          playerId = msg.data.playerId;
          ws.send(JSON.stringify({ type: 'create_ai_game', data: { mode: '1v1', character: 'steve' } }));
        } else if (msg.type === 'match_found' && playerId != null) {
          setTimeout(() => {
            const rooms = [];
            L._lobby.rooms.forEach(room => rooms.push(room));
            const room = rooms[rooms.length - 1];
            if (!room) { resolve({ err: 'no room' }); return; }
            const before = L._lobby.rooms.size;
            const timerCount = room.state.aiTimerIds ? room.state.aiTimerIds.length : 0;
            // 触发结算
            L._test.handleGameOver(room);
            const after = L._lobby.rooms.size;
            const closedFlag = room._closed === true;
            // 显式关房再次调用应幂等
            ws.send(JSON.stringify({ type: 'close_room', data: { roomId: room.id } }));
            setTimeout(() => resolve({ before, after, closedFlag, timerCount, errs: [] }), 120);
          }, 200);
        }
      };
    }));
    report('C7 运行时：结算后房间立即摘除（不等 3 秒）',
      !r.err && r.before >= 1 && r.after === r.before - 1 && r.closedFlag, r);
    report('C8 页面无 JS 错误', errs.length === 0 && (!r.errs || r.errs.length === 0), errs.slice(0, 3));
    await browser.close();
  })().catch(e => {
    report('C7 运行时关房', false, String(e));
  });
}

setTimeout(() => {
  console.log('TOTAL ' + pass + ' PASS / ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
}, pw ? 12000 : 100);
