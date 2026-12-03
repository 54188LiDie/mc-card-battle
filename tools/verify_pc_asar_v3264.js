// v32.64 PC asar 内容校验：v32.62 兑换码 / v32.63 角色贴图 / v32.64 锻造+怪物加强+队友主动+吞噬UX
const path = require('path');
const fs = require('fs');
const asar = require('@electron/asar');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'desktop-app', 'dist');
const EXE = path.join(DIST, '破晓之战S6创世之力-PC版-32.64.0.exe');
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
C('P4 资源版本（local-server?v=72 / game?v=82 / pve.js?v=8 / pve.css?v=8）',
  html.includes('js/local-server.js?v=72') && html.includes('js/game.js?v=82') &&
  html.includes('js/pve.js?v=8') && html.includes('css/pve.css?v=8'));
C('P5 SW 缓存名 1.3.74', sw.includes("CACHE_NAME = 'mc-card-battle-v1.3.74'"));

// ---- v32.62 全角色兑换码 ----
C('P6 兑换码「李蝶是最帅的」已登记（allCharacters）',
  srv.includes("'李蝶是最帅的'") && srv.includes('allCharacters: true'));
C('P7 服务端 handleRedeemCode 全角色派生 + ownedCharacters 回包',
  srv.includes('getShopCharacters({ ownedCharacters: [] })') &&
  srv.includes('ownedCharacters: player.ownedCharacters.slice()'));
C('P8 前端 redeem_success allCharacters 分支接管 State',
  js.includes('State.ownedCharacters = msg.data.ownedCharacters'));

// ---- v32.63 角色贴图 ----
C('P9 贴图助手 charImgOf/nameImgOf（pve.js）',
  pve.includes('function charImgOf') && pve.includes('function nameImgOf'));
C('P10 三处贴图接入（结果卡/CG卡/对话立绘）',
  pve.includes('pve-pull-img') && pve.includes('pve-cine-img') && pve.includes('gos-dlg-pimg'));
C('P11 贴图 CSS 打进 asar', pvecss.includes('.pve-pull-img') && pvecss.includes('.gos-dlg-pimg'));

// ---- v32.64 锻造 + 兑换规则 + 怪物加强 + 队友主动 + 吞噬 UX ----
C('P12 武器锻造（FORGE_MAX=5 / 重复即升级 / 满级溢出折绿宝石）',
  pve.includes('FORGE_MAX = 5') && pve.includes('function findWeaponInstByDef') &&
  pve.includes('cur.forge = f + 1'));
C('P13 锻造属性加成进 effAttack/effMaxHp + UI ⚒ 徽章',
  pve.includes('pve-forge-tag') && /effAttack[\s\S]{0,1200}FORGE_ATK/.test(pve));
C('P14 兑换规则：4★→1绿宝石 / 5·6★→5钻石',
  pve.includes('s.emeralds += 1') && pve.includes('s.diamonds += 5') &&
  pve.includes("converted: 1, cur: 'emerald'") && pve.includes("converted: 5, cur: 'diamond'"));
C('P15 怪物加强 PVE_MOB_BUFF（小怪 hp×1.35 攻+2 / Boss ×1.15 攻+2）',
  srv.includes('mobHpMul: 1.35') && srv.includes('bossHpMul: 1.15') &&
  srv.includes('mobAtkAdd: 2'));
C('P16 GOS 队友主动（_isPveAlly：撤退阈值 0.2 + 跳过天气走位）',
  srv.includes("_isPveAlly") && srv.includes('? 0.2 : 0.35'));
C('P17 吞噬 UX：devour 进客户端单目标白名单 + 射程/BOSS/已被吞校验',
  js.includes("'devour'") && js.includes("State.skillTargetId === 'devour'"));
C('P18 服务端吞噬技能 + 3 格射程兜底', srv.includes("case 'devour'") && srv.includes('devouredBy'));

// ---- 基础回归面 ----
C('P19 GOS 主界面 DOM 在（gos-home + 5 tab）',
  html.includes('id="gos-home"') && ['stage', 'team', 'char', 'dex', 'gacha'].every(t => html.includes('pve-tab-' + t)));
C('P20 双货币钱包（绿宝石 + 钻石）',
  html.includes('pve-emeralds') && html.includes('pve-diamonds'));
C('P21 pve.js / pve.css 已打进 asar', pve.length > 20000 && pvecss.length > 5000,
  pve.length + ' / ' + pvecss.length + ' chars');
C('P22 前端 startPveBattle 入口 + PVE 结算分支',
  js.includes('window.startPveBattle') && js.includes("data.mode === 'pve'"));
C('P23 服务端 pve 模式分支 + 角色表', srv.includes("mode === 'pve'") && srv.includes('CHARACTER_DEFINITIONS'));
C('P24 音效/音乐资源打进 asar',
  list.some(p => p.includes('www/sounds/')) && list.some(p => p.includes('www/music/')));
C('P25 electron 主进程 + 局域网服务在', !!readAsar('main.js') && !!readAsar('host-server.js'));
C('P26 角色贴图样本打进 asar（zuiye.jpg / lidie4.jpg）',
  list.some(p => p.endsWith('www/images/zuiye.jpg')) && list.some(p => p.endsWith('www/images/lidie4.jpg')));

console.log('');
console.log('========== v32.64 PC asar 校验: ' + passN + '/' + (passN + failN) + ' ==========');
if (fails.length) { console.log('失败项:'); fails.forEach(f => console.log('  - ' + f)); process.exit(1); }
