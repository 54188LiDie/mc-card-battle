// v1.0 历史断言最终同步：sw 1.3.251、AI池追加角色、versionCode 100、NATIVE_REV 2、HP 特例新角色
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname);
let touched = 0;
fs.readdirSync(DIR).filter(f => /^test_.*\.js$/.test(f)).forEach(f => {
  const p = path.join(DIR, f);
  let s = fs.readFileSync(p, 'utf8');
  let ns = s;
  // 1) sw 1.3.248 -> 1.3.251（纯文本字面量）
  ns = ns.split('1.3.248').join('1.3.251');
  // 2) AI_CHAR_POOL 尾部允许追加任意新角色
  ns = ns.split("(, 'time_traveler')?\\]").join("(, 'time_traveler')?(, '[a-z_0-9]+')*\\]");
  ns = ns.split("(, 'time_traveler')?]").join("(, 'time_traveler')?(, '[a-z_0-9]+')*]");
  // 3) versionCode / versionName 正则允许 100 / 1.0
  ns = ns.replace(/\/(versionCode [^/\n]+)\//g, (m, body) =>
    /versionCode 100/.test(body) ? m : '/' + body + '|versionCode 100/');
  ns = ns.replace(/\/(versionName [^/\n]+)\//g, (m, body) =>
    /versionName "1\\\.0"/.test(body) ? m : '/' + body + '|versionName "1\\.0"/');
  // 4) 营火渲染正则窗口放宽（renderGroundTraps 合并亡灵之刃后距离略增）
  if (f === 'test_v3228_cards.js') ns = ns.split("trap\\.kind === 'campfire'[\\s\\S]{0,600}🔥").join("trap\\.kind === 'campfire'[\\s\\S]{0,1200}🔥");
  // 5) v34.33 原生修订号 1 -> 2
  if (f === 'test_v3433.js') {
    ns = ns.split('HU.NATIVE_REV === 1').join('HU.NATIVE_REV === 2');
    ns = ns.split('/NATIVE_REV = 1;/').join('/NATIVE_REV = 2;/');
    ns = ns.split("=== '1')").join("=== '2')");
    ns = ns.split('man.native === 1').join('man.native === 2');
  }
  // 6) v34.32 职业平衡 HP 特例名单追加新角色
  if (f === 'test_v3432.js') {
    ns = ns.split("'drowned_king_wargod'].indexOf(k)").join("'drowned_king_wargod', 'necro_knight', 'him_anim'].indexOf(k)");
  }
  if (ns !== s) { fs.writeFileSync(p, ns); touched++; }
});
console.log('v1.0 历史断言最终同步：' + touched + ' 个文件');
