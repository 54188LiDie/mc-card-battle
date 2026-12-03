// v32.53 PC asar 内容校验：确认 exe 内 www 已含 v32.53 叠加式布局 + 设置弹窗
const path = require('path');
const fs = require('fs');
const asar = require('@electron/asar');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'desktop-app', 'dist');
const EXE = path.join(DIST, '破晓之战S6创世之力-PC版-32.53.0.exe');
const UNPACKED = path.join(DIST, 'win-unpacked', 'resources', 'app.asar');

let passN = 0, failN = 0;
const fails = [];
function C(label, cond, extra) {
  if (cond) { passN++; console.log('PASS | ' + label + (extra ? ' | ' + extra : '')); }
  else { failN++; fails.push(label); console.log('FAIL | ' + label + (extra ? ' | ' + extra : '')); }
}

C('P1 portable exe 存在', fs.existsSync(EXE),
  fs.existsSync(EXE) ? (fs.statSync(EXE).size / 1048576).toFixed(1) + 'MB' : 'missing');
C('P2 win-unpacked/app.asar 存在', fs.existsSync(UNPACKED));

// @electron/asar extractFile 的路径匹配规则很容易踩空：
//   listPackage 返回带前导反斜杠（\www\js\game.js）
//   extractFile 要求：去掉前导 \，且**多层目录必须用反斜杠**（www\js\game.js）
//   写成正斜杠 www/js/game.js 在 2 层以上路径会报 not found（单层 www\index.html 恰好能用）
// 所以这里对每个文件依次尝试几种形式，命中即可。
const rawList = asar.listPackage(UNPACKED);
const list = rawList.map(p => p.replace(/\\/g, '/').replace(/^\//, ''));
function readAsar(rel) {
  const hit = list.find(p => p === rel || p.endsWith('/' + rel));
  if (!hit) return '';
  const cands = [hit, hit.replace(/\//g, '\\')];
  for (const c of cands) {
    try { return asar.extractFile(UNPACKED, c).toString('utf8'); } catch (e) { /* next */ }
  }
  return '';
}

const html = readAsar('www/index.html');
const js = readAsar('www/js/game.js');
const css = readAsar('www/css/battle-v3.css');
const sw = readAsar('www/sw.js');
const srv = readAsar('www/js/local-server.js');

C('P3 asar 内 index.html 非空', html.length > 10000, html.length + ' chars');
C('P4 版本号 bump（game?v=76 / battle-v3?v=9 / local-server?v=68）',
  html.includes('js/game.js?v=76') && html.includes('css/battle-v3.css?v=9') &&
  html.includes('js/local-server.js?v=76'));
C('P5 SW 缓存名 1.3.63', sw.includes("CACHE_NAME = 'mc-card-battle-v1.3.63'"));

C('P6 叠加式：battle-top 悬浮 + 半透明', css.includes('rgba(10, 10, 20, 0.72)'));
C('P7 叠加式：棋盘容器铺满（border: none）', css.includes('border: none'));
C('P8 board-wrapper 空隙约束（56px / 88px）',
  css.includes('env(safe-area-inset-top, 0px) + 56px') && css.includes('bottom: 88px'));
C('P9 左右信息栏浮层', css.includes('translateY(-50%)'));

C('P10 设置弹窗 DOM + 7 项',
  html.includes('battle-settings-popup') &&
  ['战斗日志', '聊天', '缩放', '键位设置', '技能确认', '音乐', '脱离卡死'].every(k => html.includes(k)));
C('P11 顶部仅 ⚙️ 设置键', html.includes('id="battle-settings-btn"'));
C('P12 脱离卡死接入 unstuck()', html.includes('closeBattleSettings();unstuck()'));

C('P13 toggleBattleSettings / syncBattleSettingsIcons 存在',
  js.includes('window.toggleBattleSettings') && js.includes('function syncBattleSettingsIcons'));
C('P14 cellSize 删除 isMobile 固定 50 分支',
  !js.includes('const isMobile = window.innerWidth < 768'));
C('P15 cellSize 扣浮层 + 上下限 50/18',
  js.includes('Math.min(cellSize, 50)') && js.includes('Math.max(18'));
C('P16 _boardSettleTimer 400ms 重算', js.includes('_boardSettleTimer'));

C('P17 自动横屏 lockBattleLandscape 仍在', js.includes('function lockBattleLandscape'));
C('P18 闪避直闪链路仍在', js.includes('function triggerDodgeKey'));
C('P19 角色表 + AI 台词仍在',
  srv.includes('CHARACTER_DEFINITIONS') && srv.includes('AI_TAUNT_LINES'));
C('P20 音效/音乐资源打进 asar',
  list.some(p => p.includes('www/sounds/')) && list.some(p => p.includes('www/music/')));
C('P21 electron 主进程 + 局域网服务在', !!readAsar('main.js') && !!readAsar('host-server.js'));

console.log('');
console.log('========== v32.53 PC asar 校验: ' + passN + '/' + (passN + failN) + ' ==========');
if (fails.length) { console.log('失败项:'); fails.forEach(f => console.log('  - ' + f)); process.exit(1); }
