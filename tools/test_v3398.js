/* v33.98 回归专项：修复 PVP 选李蝶一号开局报 "state is not defined"
 * 根因：startGame(room) 内 game_start 快照序列化用了裸 state.ld1Charges /
 *       genesisLiveStacks(gp, state)，但 startGame 只有 room.state 无局部 state。
 *       仅当玩家角色为 lidie1（或 corrode 武器）时该三元分支才求值 → 触发 ReferenceError，
 *       startGame catch 把 e.message 通过 'error' 消息发给前端 showToast 显示。
 * 修复：两处改为 room.state。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');

/* ===== A. 静态接线 ===== */
report('A1 startGame game_start 快照的 lidie1Charging 用 room.state（非裸 state）',
  /lidie1Charging: gp\.characterId === 'lidie1' \? \(\(\(room\.state && room\.state\.ld1Charges\) \|\| \[\]\)/.test(ls));
report('A2 startGame game_start 快照的 genesisStacks 用 room.state（非裸 state）',
  /genesisStacks: gp\.character && gp\.character\.wpnPassive === 'corrode' \? genesisLiveStacks\(gp, room\.state\) : 0/.test(ls));
report('A3 startGame 函数体内无裸 state（room.state 之外）',
  (() => {
    const s = ls.indexOf('function startGame(room) {');
    const e = ls.indexOf('\nfunction ', s + 10);
    const body = ls.slice(s, e > 0 ? e : s + 12000);
    return !/[^.\w]state\./.test(body.replace(/room\.state/g, '').replace(/lobby\.state/g, ''));
  })());

/* ===== B. 运行时：真实调用 startGame，捕获 error 消息 ===== */
function loadSandbox() {
  const mem = {};
  const sb = {
    console: { log() {}, warn() {}, info() {}, error() { sb.__errors.push(Array.prototype.join.call(arguments, ' ')); } },
    Date: Date, Math: Math, JSON: JSON, RegExp: RegExp, Error: Error,
    parseInt: parseInt, parseFloat: parseFloat, String: String, Number: Number,
    Array: Array, Object: Object, Set: Set, Map: Map, Boolean: Boolean,
    isNaN: isNaN, setTimeout: (f) => { try { f(); } catch (e) {} return 0; }, clearTimeout: () => {},
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null),
      setItem: (k, v) => { mem[k] = String(v); },
      removeItem: k => { delete mem[k]; }, clear: () => {}
    },
    module: { exports: {} }, exports: {},
    __errors: [], __msgs: []
  };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb);
  vm.runInContext(ls, sb);
  return sb;
}

function makeWs(id, sb) {
  return {
    id: id, readyState: 1,
    onmessage: null,
    send() {},
    emit(type, data) {
      if (this.onmessage) this.onmessage({ data: JSON.stringify({ type: type, data: data }) });
    }
  };
}

function runStartGame(charId) {
  const sb = loadSandbox();
  const T = sb.LocalGameServer._test;
  const ws1 = makeWs('p1', sb);
  const ws2 = makeWs('p2', sb);
  // 捕获 error 消息：send() 用 onmessage 回调
  const seen = [];
  ws1.onmessage = (ev) => { try { const m = JSON.parse(ev.data); if (m.type === 'error') seen.push(m.data.message); } catch (e) {} };
  const room = {
    id: 'r1', mode: '1v1', mapId: 'random',
    players: [
      { id: 'p1', name: '真人', character: charId, ws: ws1 },
      { id: 'p2', name: 'AI', character: 'alex', isAI: true, ws: ws2 }
    ]
  };
  let threw = null;
  try { T.startGame(room); } catch (e) { threw = e.message; }
  return { threw: threw, errors: seen, consoleErrors: sb.__errors.slice(), state: room.state };
}

const r1 = runStartGame('lidie1');
report('B1 选李蝶一号开局不抛异常（原 state is not defined）', r1.threw === null, { threw: r1.threw });
report('B2 选李蝶一号开局无 error 消息下发', r1.errors.length === 0, { errors: r1.errors });
report('B3 选李蝶一号开局服务端无 startGame ERROR 日志',
  r1.consoleErrors.filter(x => x.indexOf('startGame ERROR') >= 0).length === 0, { consoleErrors: r1.consoleErrors });
report('B4 开局状态正确生成且含 lidie1 玩家',
  !!r1.state && Array.isArray(r1.state.players) && r1.state.players.some(p => p.characterId === 'lidie1'),
  { players: r1.state && r1.state.players && r1.state.players.map(p => p.characterId) });

const r2 = runStartGame('alex');
report('B5 普通角色开局回归正常（无 error）', r2.threw === null && r2.errors.length === 0, { threw: r2.threw, errors: r2.errors });

console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
