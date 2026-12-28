/**
 * v33.47 专项：
 *  A. 竖屏也能玩——遮罩降级为提示条、横屏布局保留、PWA 不再强制横屏
 *  B. APK/网页云端联机——可配置云端地址、一键连接、地址持久化
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + JSON.stringify(detail) : '')); }
}

const gm = read('mobile-app/www/js/game.js');
const css = read('mobile-app/www/css/battle-v3.css');
const manifest = JSON.parse(read('mobile-app/www/manifest.json'));
const html = read('mobile-app/www/index.html');

/* ---------- A. 竖屏也能玩 ---------- */
report('A1 PWA 不再强制横屏（orientation any）', manifest.orientation === 'any');

report('A2 竖屏遮罩降级为轻量提示条（不拦截触摸）',
  css.includes('#game-screen #rotate-hint { position: absolute; }') &&
  /#game-screen #rotate-hint \{[\s\S]{0,200}pointer-events: none;/.test(css) &&
  css.includes('#game-screen #rotate-hint.hint-faded { opacity: 0;'));

report('A3 竖屏自适应媒体查询存在（压缩侧栏/底栏/技能）',
  /@media \(orientation: portrait\) \{[\s\S]{0,2000}battle-left \{ width: min\(84px/.test(css) &&
  css.includes('#game-screen .battle-right { width: min(92px, 22vw)') &&
  css.includes('#game-screen .skills-bar .skill-btn { transform: none !important; }'));

report('A4 横屏布局媒体查询仍保留',
  /@media \(orientation: landscape\) and \(max-height: 500px\)/.test(css) &&
  /@media \(orientation: landscape\) and \(max-height: 620px\)/.test(css));

report('A5 提示条 3 秒淡出、转横屏复原',
  gm.includes("window._rotateHintTimer = setTimeout(function () { hint.classList.add('hint-faded'); }, 3000);") &&
  gm.includes('hint.classList.remove(\'hint-faded\');'));

report('A6 无原生桥时网页不请求全屏/锁定横屏',
  /var nativeHandled = _nativeOrientation\(on\);/.test(gm) &&
  /if \(nativeHandled\) \{[\s\S]{0,600}_domFullscreen\(true\);/.test(gm));

/* ---------- B. 云端联机 ---------- */
report('B1 云端地址常量与读取函数',
  /var CLOUD_SERVER_DEFAULT = '';/.test(gm) &&
  /function getCloudServer\(\) \{/.test(gm) &&
  gm.includes("localStorage.getItem('mc_cloud_server')"));

report('B2 联机弹窗含云端联机区（推荐）',
  gm.includes('☁️ 云端联机（推荐）') &&
  gm.includes('id="cloud-server-input"') &&
  gm.includes('onclick="connectToCloud()"') &&
  gm.includes('🌐 联机对战'));

report('B3 connectToCloud 一键连接并保存地址',
  /window\.connectToCloud = function\(\) \{/.test(gm) &&
  gm.includes("localStorage.setItem('mc_cloud_server', host)") &&
  gm.includes('State._remoteServer = wsUrl;') &&
  gm.includes('connectWS();'));

report('B4 wss 加密地址保留协议',
  /var wsUrl = \/\^wss\?:\\\\\/\//.test(gm) || gm.includes("(location.protocol === 'https:' ? 'wss://' : 'ws://') + host"));

report('B5 局域网联机入口仍保留',
  gm.includes('window.showJoinHostModal = function()') &&
  gm.includes('id="host-ip-input"') &&
  gm.includes('window.connectHostAddr = function(ip, port)') &&
  gm.includes('window.scanLanHosts = async function()'));

/* ---------- C. 版本 ---------- */
report('C1 版本 bump 到 v33.47',
  html.includes('js/game.js?v=222') &&
  html.includes('css/battle-v3.css?v=50') &&
  read('mobile-app/www/sw.js').includes('mc-card-battle-v1.3.247') &&
  read('desktop-app/package.json').includes('"version": "34.33.0"'));

console.log('\nRESULT ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
