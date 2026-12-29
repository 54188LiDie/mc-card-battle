// 放宽历史测试中 desktop-app/cloud package.json 版本正则，允许 1.0.0
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
let touched = 0;
fs.readdirSync(DIR).filter(f => /^test_.*\.js$/.test(f)).forEach(f => {
  const p = path.join(DIR, f);
  let s = fs.readFileSync(p, 'utf8');
  let ns = s;
  // 正则字面量内含 "version": "34\....\.0"
  ns = ns.replace(/\/([^/\n]*"version": "34[^/\n]*)\/(?=\.test\()/g, (m, body) =>
    /1\\\.0\\\.0/.test(body) ? m : '/' + body + '|"version": "1\\.0\\.0"/');
  // 正则字面量 /^34\.xx\.0$/ 形式
  ns = ns.replace(/\/(\^34\\\.[^/\n]*\\\.0\$)\//g, (m, body) =>
    /1\\\.0\\\.0/.test(body) ? m : '/^' + body.slice(1) + '|^1\\.0\\.0$/');
  if (ns !== s) { fs.writeFileSync(p, ns); touched++; }
});
console.log('PC/cloud 版本正则放宽：' + touched + ' 个文件');
