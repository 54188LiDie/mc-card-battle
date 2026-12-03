/**
 * v32.36 服务器口令验证测试（纯 Node，走 attachRealSocket 真实路径）
 * 覆盖：
 *  1. 无口令 → 直发 welcome
 *  2. 有口令 → auth_required；未验证消息被拒（仅提示一次）
 *  3. 错误口令 → auth_failed（累计，5次断开）
 *  4. 正确口令 → welcome，后续消息正常处理
 */
'use strict';
const path = require('path');

// localStorage shim（在 require 之前）
const mem = {};
global.localStorage = {
  getItem: (k) => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = String(v); },
  removeItem: (k) => { delete mem[k]; },
  clear: () => { for (const k of Object.keys(mem)) delete mem[k]; }
};

const logic = require(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'local-server.js'));
const LS = logic.LocalGameServer;
if (!LS || !LS.attachRealSocket) { console.error('FATAL: attachRealSocket 未导出'); process.exit(1); }

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' | ' + detail : '')); }
}

// 模拟 ws 包的 raw socket
function makeRaw() {
  const raw = {
    readyState: 1,
    _handlers: {},
    _sent: [],
    on(ev, cb) { this._handlers[ev] = cb; },
    emit(ev, ...args) { if (this._handlers[ev]) this._handlers[ev](...args); },
    send(data) { this._sent.push(data); },
    close() { this.readyState = 3; if (this._handlers.close) this._handlers.close(); },
    terminate() { this.readyState = 3; if (this._handlers.close) this._handlers.close(); }
  };
  // 收到的服务端消息解析辅助
  raw.msgs = () => raw._sent.filter(d => d && d[0] === '{').map(d => { try { return JSON.parse(d); } catch (e) { return null; } });
  raw.clear = () => { raw._sent = []; };
  raw.sendToServer = (obj) => raw.emit('message', JSON.stringify(obj));
  return raw;
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function main() {
  // ---------- 1. 无口令 ----------
  mem['pkzs_server_password'] = '';
  let raw = makeRaw();
  LS.attachRealSocket(raw);
  await sleep(60);
  let msgs = raw.msgs();
  report('A1 无口令直发welcome', msgs.some(m => m.type === 'welcome'), JSON.stringify(msgs.map(m => m.type)));

  // ---------- 2. 有口令：auth_required + 未验证消息被拒 ----------
  mem['pkzs_server_password'] = '测试口令123';
  raw = makeRaw();
  LS.attachRealSocket(raw);
  await sleep(60);
  msgs = raw.msgs();
  report('B1 有口令先收auth_required（无welcome）', msgs.some(m => m.type === 'auth_required') && !msgs.some(m => m.type === 'welcome'), JSON.stringify(msgs.map(m => m.type)));

  raw.clear();
  raw.sendToServer({ type: 'set_name', data: { name: '入侵者' } });
  await sleep(30);
  let m2 = raw.msgs();
  report('B2 未验证set_name被拒（提示auth_required）', m2.some(x => x.type === 'auth_required') && !m2.some(x => x.type === 'name_set'), JSON.stringify(m2.map(x => x.type)));

  raw.clear();
  raw.sendToServer({ type: 'matchmaking', data: { mode: '1v1' } });
  await sleep(30);
  m2 = raw.msgs();
  report('B3 二次被拒不再重复提示（防刷屏）', m2.length === 0, JSON.stringify(m2.map(x => x.type)));

  // ---------- 3. 错误口令 ----------
  raw.clear();
  raw.sendToServer({ type: 'verify_password', data: { password: '错误的' } });
  await sleep(30);
  m2 = raw.msgs();
  report('C1 错误口令收auth_failed(fails=1)', m2.some(x => x.type === 'auth_failed' && x.data && x.data.fails === 1), JSON.stringify(m2));
  report('C2 错误口令后仍未验证', !raw.msgs().some(x => x.type === 'welcome'), '');

  // ---------- 4. 正确口令 ----------
  raw.clear();
  raw.sendToServer({ type: 'verify_password', data: { password: '测试口令123' } });
  await sleep(30);
  m2 = raw.msgs();
  report('D1 正确口令收welcome', m2.some(x => x.type === 'welcome'), JSON.stringify(m2.map(x => x.type)));

  raw.clear();
  raw.sendToServer({ type: 'set_name', data: { name: '正版玩家' } });
  await sleep(30);
  m2 = raw.msgs();
  report('D2 验证后set_name正常', m2.some(x => x.type === 'name_set' && x.data && x.data.name === '正版玩家'), JSON.stringify(m2));

  // ---------- 5. 5次错误断开 ----------
  raw = makeRaw();
  LS.attachRealSocket(raw);
  await sleep(40);
  for (let i = 0; i < 5; i++) {
    raw.sendToServer({ type: 'verify_password', data: { password: 'nope' + i } });
    await sleep(10);
  }
  report('E1 连错5次后连接被关闭', raw.readyState === 3, 'readyState=' + raw.readyState);

  // ---------- 6. 关闭口令后恢复 ----------
  mem['pkzs_server_password'] = '';
  raw = makeRaw();
  LS.attachRealSocket(raw);
  await sleep(40);
  report('F1 关闭口令恢复welcome直发', raw.msgs().some(m => m.type === 'welcome'), JSON.stringify(raw.msgs().map(m => m.type)));

  console.log('========');
  console.log('PASS=' + pass + ' FAIL=' + fail);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
