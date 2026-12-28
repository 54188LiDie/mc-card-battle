/**
 * 破晓之战S7执行者 - 电脑端本地游戏主机
 * 双模式运行：
 *   1. Electron主进程: require('./host-server.js').attachTo(httpServer) —— 与静态资源共用端口
 *   2. 独立Node运行:   node host-server.js [端口] —— 仅WebSocket游戏服务（测试/调试）
 *
 * 游戏逻辑直接复用 www/js/local-server.js（7300+行，浏览器/Node双端兼容），
 * 真实WebSocket通过 LocalGameServer.attachRealSocket() 接入同一套大厅/匹配/对战管线。
 */
'use strict';

const path = require('path');
const fs = require('fs');

// ---------- localStorage shim（文件持久化，供 local-server.js 存取玩家数据） ----------
// Electron打包后 __dirname 在asar内不可写，由main.js通过 PKZS_HOST_DATA 指定userData目录
const STORE_FILE = path.join(process.env.PKZS_HOST_DATA || __dirname, 'host-storage.json');
let _store = {};
try { _store = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8')); } catch (e) { _store = {}; }
let _storeDirty = false;
// v30.6 健壮性：原子写入（先写临时文件再rename），断电/崩溃不会损坏存档
function _flushStore() {
  if (!_storeDirty) return;
  try {
    const tmp = STORE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(_store));
    fs.renameSync(tmp, STORE_FILE);
    _storeDirty = false;
  } catch (e) {}
}
process.on('exit', _flushStore);
process.on('SIGINT', () => { _flushStore(); process.exit(0); });
process.on('SIGTERM', () => { _flushStore(); process.exit(0); });
global.localStorage = {
  getItem: (k) => (k in _store ? String(_store[k]) : null),
  setItem: (k, v) => { _store[k] = String(v); _storeDirty = true; setTimeout(_flushStore, 500); },
  removeItem: (k) => { delete _store[k]; _storeDirty = true; setTimeout(_flushStore, 500); },
  clear: () => { _store = {}; _storeDirty = true; setTimeout(_flushStore, 500); }
};
setInterval(_flushStore, 5000).unref();

// ---------- v32.36 服务器口令（跨网联机防护） ----------
// 优先级：启动参数 > 环境变量 PKZS_SERVER_PASSWORD > PKZS_HOST_DATA/server-password.txt
// 例：node host-server.js 3456 我的口令   或   设置环境变量后启动
(function resolveServerPassword() {
  let pwd = '';
  // 独立模式：node host-server.js [端口] [口令]
  if (require.main === module && process.argv[3]) pwd = String(process.argv[3]).trim();
  if (!pwd && process.env.PKZS_SERVER_PASSWORD) pwd = String(process.env.PKZS_SERVER_PASSWORD).trim();
  if (!pwd) {
    try {
      const f = path.join(process.env.PKZS_HOST_DATA || __dirname, 'server-password.txt');
      if (fs.existsSync(f)) pwd = fs.readFileSync(f, 'utf-8').trim();
    } catch (e) {}
  }
  if (pwd) {
    // 直接写内存 store（不落盘），避免环境变量撤掉后口令仍残留
    _store['pkzs_server_password'] = pwd;
    console.log('[Host] 服务器口令已启用（客户端联机时需输入口令）');
  }
})();

// ---------- 加载游戏逻辑（浏览器/Node双端兼容） ----------
// IIFE 以 (typeof window !== 'undefined' ? window : this) 结尾，Node下 this = module.exports
// v34.33 增量热更新：Electron 主进程可指定已校验的补丁版 local-server.js（PKZS_HOT_LOCAL_SERVER），与页面资源同版本
let gameLogicPath = path.join(__dirname, 'www', 'js', 'local-server.js');
if (process.env.PKZS_HOT_LOCAL_SERVER && fs.existsSync(process.env.PKZS_HOT_LOCAL_SERVER)) {
  gameLogicPath = process.env.PKZS_HOT_LOCAL_SERVER;
}
const gameLogic = require(gameLogicPath);
const LocalGameServer = gameLogic.LocalGameServer;
if (!LocalGameServer || !LocalGameServer.attachRealSocket) {
  throw new Error('local-server.js 未导出 attachRealSocket，请检查版本');
}

// ---------- WebSocket服务 ----------
function createGameWss() {
  let WebSocket;
  try { WebSocket = require('ws'); }
  catch (e) {
    // 打包环境兜底：asar内 lib/ws（electron-builder对node_modules有特殊处理，故放lib）
    WebSocket = require(path.join(__dirname, 'lib', 'ws'));
  }
  const wss = new WebSocket.Server({ noServer: true });
  wss.on('connection', (ws) => {
    try {
      LocalGameServer.attachRealSocket(ws);
      console.log('[Host] 玩家接入，当前在线:', wss.clients.size);
    } catch (e) {
      console.error('[Host] 接入失败:', e.message);
    }
  });
  return wss;
}

/** Electron模式：挂载到已有http服务器（同端口HTTP静态资源 + WS升级） */
function attachTo(httpServer) {
  const wss = createGameWss();
  httpServer.on('upgrade', (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });
  return wss;
}

/** 独立模式：静态页面 + 游戏服务 + host-info 接口（测试/调试/无Electron环境） */
if (require.main === module) {
  const port = parseInt(process.argv[2] || '3456', 10);
  const os = require('os');
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
  const wwwRoot = path.join(__dirname, 'www');
  function getLanIp() {
    const ifs = os.networkInterfaces();
    for (const name of Object.keys(ifs)) {
      for (const it of ifs[name] || []) {
        if (it.family === 'IPv4' && !it.internal) return it.address;
      }
    }
    return '127.0.0.1';
  }
  const server = require('http').createServer((req, res) => {
    try {
      let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/api/host-info') {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-cache'
        });
        res.end(JSON.stringify({ ok: true, name: '破晓之战S7执行者主机', game: 'poxiaozhans5', ip: getLanIp(), port: port, players: wss.clients.size, version: 'v30.7' }));
        return;
      }
      if (urlPath === '/') urlPath = '/index.html';
      const filePath = path.normalize(path.join(wwwRoot, urlPath));
      if (!filePath.startsWith(wwwRoot)) { res.writeHead(403); res.end('Forbidden'); return; }
      fs.stat(filePath, (err, stat) => {
        if (err || !stat.isFile()) { res.writeHead(404); res.end('Not Found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        fs.createReadStream(filePath).pipe(res);
      });
    } catch (e) { res.writeHead(500); res.end('Error'); }
  });
  const wss = createGameWss();
  server.on('upgrade', (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });
  server.listen(port, '0.0.0.0', () => {
    console.log('[Host] 游戏主机已启动: ws://0.0.0.0:' + port + ' （局域网IP: ' + getLanIp() + '）');
  });
}

module.exports = { attachTo, createGameWss, LocalGameServer };
