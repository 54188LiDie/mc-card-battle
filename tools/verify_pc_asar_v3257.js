// v32.57 PC asar 内容校验：确认 exe 内 www 已含 GOS 群星璀璨 + PVP 同款关卡战斗
const path = require('path');
const fs = require('fs');
const asar = require('@electron/asar');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'desktop-app', 'dist');
const EXE = path.join(DIST, '破晓之战S6创世之力-PC版-32.57.0.exe');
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

// @electron/asar extractFile 路径规则：listPackage 返回带前导 \，extractFile 需去掉前导 \
// 且多层目录必须用反斜杠（www\js\game.js）；正斜杠在 2 层以上会 not found。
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
const pve = readAsar('www/js/pve.js');
const pvecss = readAsar('www/css/pve.css');
const sw = readAsar('www/sw.js');
const srv = readAsar('www/js/local-server.js');

C('P3 asar 内 index.html 非空', html.length > 10000, html.length + ' chars');
C('P4 资源版本（game?v=76 / pve.js?v=3 / pve.css?v=3 / local-server?v=68）',
  html.includes('js/game.js?v=76') && html.includes('js/pve.js?v=3') &&
  html.includes('css/pve.css?v=3') && html.includes('js/local-server.js?v=76'));
C('P5 SW 缓存名 1.3.67', sw.includes("CACHE_NAME = 'mc-card-battle-v1.3.67'"));

C('P6 GOS 主界面 DOM 在（gos-home + 5 tab）',
  html.includes('id="gos-home"') && ['stage', 'team', 'char', 'dex', 'gacha'].every(t => html.includes('pve-tab-' + t)));
C('P7 双货币钱包（绿宝石 + 钻石）',
  html.includes('pve-emeralds') && html.includes('pve-diamonds'));
C('P8 pve.js / pve.css 已打进 asar', pve.length > 20000 && pvecss.length > 5000,
  pve.length + ' / ' + pvecss.length + ' chars');
C('P9 GOS 关卡数据（矿洞 1-1 + 僵尸 4 + 骷髅 2）',
  pve.includes('1-1') && pve.includes('zombie') && pve.includes('skeleton'));
C('P10 图鉴系统（bestiary + 图鉴解锁）',
  pve.includes('bestiary') && pve.includes('图鉴'));
C('P11 共鸣系统（绿宝石普通 pullGem / 钻石本源 pullDia 必出4星）',
  pve.includes('function pullGem') && pve.includes('function pullDia') &&
  pve.includes('必出 4★ 及以上角色'));

C('P12 前端 startPveBattle 入口', js.includes('window.startPveBattle'));
C('P13 前端 pve 组队判定 feTeamMode',
  js.includes("m === '2v2' || m === 'pve'"));
C('P14 PVE 结算回 GOS（onGameOver pve 分支）',
  js.includes("data.mode === 'pve'"));
C('P15 战斗结束返回星门（_pveBattleActive 复位）',
  js.includes('_pveBattleActive'));

C('P16 服务端 pve 模式分支', srv.includes("room.mode === 'pve'") && srv.includes("mode: 'pve'"));
C('P17 服务端 create_ai_game pve 房间构建',
  srv.includes("if (mode === 'pve')"));
C('P18 服务端 PVE 胜负与奖励结算',
  srv.includes("state.mode === 'pve'") && srv.includes('pve: state.mode'));
C('P19 PVE 怪物不说话（AI 嘴炮跳过）',
  srv.includes("room.mode === 'pve' ? []"));
C('P20 角色表 + 棋盘 PVP 战斗仍在',
  srv.includes('CHARACTER_DEFINITIONS') && js.includes('function renderBoard'));
C('P21 音效/音乐资源打进 asar',
  list.some(p => p.includes('www/sounds/')) && list.some(p => p.includes('www/music/')));
C('P22 electron 主进程 + 局域网服务在', !!readAsar('main.js') && !!readAsar('host-server.js'));

console.log('');
console.log('========== v32.57 PC asar 校验: ' + passN + '/' + (passN + failN) + ' ==========');
if (fails.length) { console.log('失败项:'); fails.forEach(f => console.log('  - ' + f)); process.exit(1); }
