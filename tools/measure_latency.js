/**
 * 云端服务器延迟测量工具（应用层 WebSocket RTT，贴近游戏实际体验）
 * 用法：
 *   node tools/measure_latency.js 123.45.67.89 3456      // 国内服务器 IP:端口
 *   node tools/measure_latency.js poxzs-s7-executor.onrender.com 443 wss
 * 输出：30 次 ping 的 RTT 最小值/均值/P95，并对照 20ms 目标给出结论。
 */
const WebSocket = require('ws');

const host = process.argv[2] || '127.0.0.1';
const port = process.argv[3] || '3456';
const proto = process.argv[4] || 'ws';
const url = `${proto}://${host}:${port}`;
const SAMPLES = 30;

console.log(`测量目标：${url}`);
console.log(`样本数：${SAMPLES}（应用层 WebSocket 往返 RTT）\n`);

const ws = new WebSocket(url);
const rtts = [];
let seq = 0;
const timer = setInterval(() => {
  if (ws.readyState !== WebSocket.OPEN || seq >= SAMPLES) return;
  pending.set(seq, Date.now());
  ws.send(JSON.stringify({ type: 'ping_probe', data: { seq, t: Date.now() } }));
  seq++;
}, 100);
const pending = new Map();
let got = 0;

ws.on('open', () => console.log('已连接，开始测量...'));
ws.on('message', raw => {
  // 服务端 echo 探针：cloud/server.js 收到 ping_probe 后原样回 ping_probe_echo
  let m; try { m = JSON.parse(raw.toString()); } catch (e) { return; }
  if (m.type === 'ping_probe_echo' && m.data) {
    const t0 = pending.get(m.data.seq);
    if (t0) {
      rtts.push(Date.now() - t0);
      pending.delete(m.data.seq);
      got++;
      if (got >= SAMPLES) finish();
    }
  }
});
ws.on('error', e => { console.error('连接失败：', e.message); cleanup(); process.exit(1); });
setTimeout(() => { if (rtts.length === 0) { console.error('超时：服务端未响应 ping_probe（可能未部署 echo 支持，请用 /api/health 的 HTTP RTT 代替）'); finish(); } }, 8000);

function cleanup() { clearInterval(timer); try { ws.close(); } catch (e) {} }
function finish() {
  cleanup();
  if (!rtts.length) { process.exit(1); }
  rtts.sort((a, b) => a - b);
  const min = rtts[0];
  const avg = rtts.reduce((a, b) => a + b, 0) / rtts.length;
  const p95 = rtts[Math.floor(rtts.length * 0.95)];
  console.log(`\n结果（${rtts.length} 个样本）：`);
  console.log(`  最小 RTT : ${min} ms`);
  console.log(`  平均 RTT : ${avg.toFixed(1)} ms`);
  console.log(`  P95  RTT : ${p95} ms`);
  console.log(`\n对照 20ms 目标：`);
  if (avg < 20) console.log('  ✅ 平均延迟低于 20ms，达标');
  else if (min < 20) console.log('  ⚠️ 最低延迟已低于 20ms，但平均偏高（跨网/拥塞抖动），同城玩家可达标');
  else console.log('  ❌ 未达标：20ms 受物理距离限制，需选择离玩家更近的节点（见优化建议）');
  process.exit(0);
}
