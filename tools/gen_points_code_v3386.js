// v33.95 点券兑换码生成器（作者 / 管理员离线使用）
// 用法：node tools/gen_points_code_v3386.js <订单号> <点券数>
// 例：  node tools/gen_points_code_v3386.js PZMC7X8K2 300
// 玩家付款后把订单号与支付凭证发给作者，作者核对后运行本脚本生成一次性兑换码。
// 作者码用 AUTHOR 摘要签发：玩家端无需保留本地订单即可核销到账（解决跨存档/换设备后玩家端无订单的问题）。
// 每个码只能核销一次，重复输入会被玩家端已核销码列表拒绝。
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'points.js'), 'utf8');
const m = /var\s+MAC_SECRET\s*=\s*'([^']+)'/.exec(src);
if (!m) { console.error('无法从 points.js 读取 MAC_SECRET'); process.exit(1); }
const SECRET = m[1];

function fnv1a(s) {
  let h = 2166136261;
  for (let i = 0; i < String(s).length; i++) { h ^= String(s).charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return ('00000000' + h.toString(16)).slice(-8).toUpperCase();
}

const orderId = (process.argv[2] || '').trim().toUpperCase();
const points = parseInt(process.argv[3], 10);
if (!/^PZ[A-Z0-9]+$/.test(orderId) || !Number.isInteger(points) || points <= 0) {
  console.error('用法：node tools/gen_points_code_v3386.js <订单号PZ...> <点券数>');
  process.exit(1);
}
// 与游戏内作者工具 authorCode() 一致：AUTHOR 摘要，玩家端独立存档即可核销
const mac = fnv1a(SECRET + '|AUTHOR|' + orderId + '|' + points);
const code = `PD-${orderId}-${points}-${mac}`;
console.log('订单号：' + orderId);
console.log('面额：' + points + ' 点券');
console.log('兑换码：' + code);
console.log('请把兑换码发给玩家，在游戏内「点券中心 → 订单记录 / 支付页」输入。一个订单只能兑换一次。');
