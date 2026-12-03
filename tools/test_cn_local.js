/**
 * 国内部署本地演练：启动 cloud/server.js（随机端口），验证
 *  1. /api/health 返回正确 JSON
 *  2. WebSocket 握手成功、分配 playerId
 *  3. 两个客户端发 matchmaking → 双方 match_found 且 roomId 相同、isAI:false
 *  4. 静态页面可访问
 */
const { spawn } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');
const WebSocket = require('ws');

const ROOT = path.resolve(__dirname, '..');
const PORT = 39123;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'pxzs-cn-'));

const child = spawn(process.execPath, [path.join(ROOT, 'cloud', 'server.js')], {
  cwd: path.join(ROOT, 'cloud'),
  env: { ...process.env, PORT: String(PORT), PKZS_HOST_DATA: DATA },
  stdio: ['ignore', 'pipe', 'pipe']
});
let serverLog = '';
child.stdout.on('data', d => { serverLog += d.toString(); });
child.stderr.on('data', d => { serverLog += d.toString(); });

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + JSON.stringify(detail) : '')); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

function connect(label) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
    const msgs = [];
    ws.on('message', raw => {
      let m; try { m = JSON.parse(raw.toString()); } catch (e) { return; }
      msgs.push(m);
    });
    ws.on('open', () => resolve({ ws, msgs, label }));
    ws.on('error', reject);
  });
}
function waitFor(msgs, pred, timeout = 4000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      const hit = msgs.find(pred);
      if (hit) { clearInterval(iv); resolve(hit); }
      else if (Date.now() - t0 > timeout) { clearInterval(iv); reject(new Error('wait timeout')); }
    }, 30);
  });
}

(async () => {
  try {
    await sleep(1200);
    // 1. health
    const health = await new Promise((resolve, reject) => {
      require('http').get(`http://127.0.0.1:${PORT}/api/health`, res => {
        let b = ''; res.on('data', d => b += d); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { reject(e); } });
      }).on('error', reject);
    });
    report('CN1 /api/health 正常', health.ok === true && health.game === 'poxiaozhans5', health);

    // 4. 静态首页
    const html = await new Promise((resolve, reject) => {
      require('http').get(`http://127.0.0.1:${PORT}/`, res => {
        let b = ''; res.on('data', d => b += d); res.on('end', () => resolve(b));
      }).on('error', reject);
    });
    report('CN4 静态首页含游戏名', html.includes('破晓之战S7执行者'));

    // 2. WS 握手
    const a = await connect('A');
    const b = await connect('B');
    await sleep(300);
    const welcomeA = await waitFor(a.msgs, m => m.type === 'welcome');
    const welcomeB = await waitFor(b.msgs, m => m.type === 'welcome');
    report('CN2 两客户端握手各得 playerId',
      !!welcomeA.data && !!welcomeA.data.playerId && !!welcomeB.data && !!welcomeB.data.playerId,
      { a: welcomeA.data && welcomeA.data.playerId, b: welcomeB.data && welcomeB.data.playerId });

    // 3. 匹配
    a.ws.send(JSON.stringify({ type: 'matchmaking', data: { mode: '1v1', queueType: 'casual' } }));
    b.ws.send(JSON.stringify({ type: 'matchmaking', data: { mode: '1v1', queueType: 'casual' } }));
    const foundA = await waitFor(a.msgs, m => m.type === 'match_found');
    const foundB = await waitFor(b.msgs, m => m.type === 'match_found');
    report('CN3 双方 match_found 同 roomId 且真人',
      !!foundA.data && !!foundB.data &&
      (foundA.data.roomId === foundB.data.roomId) &&
      foundA.data.isAI === false && foundB.data.isAI === false,
      { a: foundA.data, b: foundB.data });

    a.ws.close(); b.ws.close();
  } catch (e) {
    report('演练异常', false, { error: String(e), serverLog: serverLog.slice(-500) });
  } finally {
    child.kill('SIGTERM');
  }
  console.log('\nRESULT ' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
