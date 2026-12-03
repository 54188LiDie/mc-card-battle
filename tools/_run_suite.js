// 顺序跑多个测试套件，汇总通过情况（每套件独立进程，避免端口/浏览器冲突）
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const list = JSON.parse(fs.readFileSync(path.join(__dirname, '_suite_list.json'), 'utf8'));
const logDir = path.join(ROOT, '_suite_logs');
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir);

const summary = [];
for (const f of list) {
  const out = spawnSync(process.execPath, [path.join(__dirname, f)], { cwd: ROOT, encoding: 'utf8', timeout: 300000 });
  const txt = (out.stdout || '') + (out.stderr || '');
  fs.writeFileSync(path.join(logDir, f + '.log'), txt);
  const m = txt.match(/====+.*?:\s*(\d+)\/(\d+)\s*====+/);
  const fails = (txt.match(/^FAIL \|.*$/gm) || []);
  const ok = out.status === 0 && (!m || m[1] === m[2]);
  summary.push({ f, code: out.status, ratio: m ? m[1] + '/' + m[2] : '?', ok, fails: fails.slice(0, 4) });
  console.log((ok ? 'OK  ' : 'BAD ') + f + '  ' + (m ? m[1] + '/' + m[2] : '?'));
  fails.slice(0, 4).forEach(x => console.log('     ' + x));
}
const bad = summary.filter(s => !s.ok);
console.log('\n套件通过: ' + (summary.length - bad.length) + '/' + summary.length);
if (bad.length) { console.log('失败套件: ' + bad.map(b => b.f).join(', ')); process.exit(1); }
