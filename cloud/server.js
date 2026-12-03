/**
 * 破晓之战S7执行者 - 云端联机服务器（Render / 任意 Node 主机）
 *
 * 设计：
 *  - 复用 desktop-app/host-server.js 已验证的「local-server.js + 真实 WebSocket 桥接」管线，
 *    联机规则与单机/手机端 v33.46 完全一致（几十个角色、技能、PVP/PVE 全同步）。
 *  - 单进程同时提供：静态页面（www/）+ WebSocket 联机 + 健康检查接口。
 *  - Render 免费层只提供 process.env.PORT 且需绑定 0.0.0.0。
 *
 * 目录：把 mobile-app/www/ 的完整内容放到本目录下的 www/（部署包脚本会复制）。
 */
'use strict';

const path = require('path');
const fs = require('fs');
const os = require('os');

// ---------- localStorage shim（云端用临时目录持久化玩家数据） ----------
const DATA_DIR = process.env.PKZS_HOST_DATA || path.join(os.tmpdir(), 'pxzs-cloud-data');
try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}
const STORE_FILE = path.join(DATA_DIR, 'host-storage.json');
let _store = {};
try { _store = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8')); } catch (e) { _store = {}; }
let _storeDirty = false;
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
setInterval(_flushStore, 5000).unref();
global.localStorage = {
  getItem: (k) => (k in _store ? String(_store[k]) : null),
  setItem: (k, v) => { _store[k] = String(v); _storeDirty = true; },
  removeItem: (k) => { delete _store[k]; _storeDirty = true; },
  clear: () => { _store = {}; _storeDirty = true; }
};

// ---------- 加载最新战斗逻辑（v33.46，Node/浏览器双端兼容） ----------
const WWW_ROOT = path.join(__dirname, 'www');
const gameLogicPath = path.join(WWW_ROOT, 'js', 'local-server.js');
if (!fs.existsSync(gameLogicPath)) {
  console.error('[Cloud] 缺少 www/js/local-server.js，请先运行部署包脚本复制前端资源');
  process.exit(1);
}
const gameLogic = require(gameLogicPath);
const LocalGameServer = gameLogic.LocalGameServer;
if (!LocalGameServer || !LocalGameServer.attachRealSocket) {
  console.error('[Cloud] local-server.js 未导出 attachRealSocket');
  process.exit(1);
}

// ---------- WebSocket 联机服务 ----------
let WebSocket;
try { WebSocket = require('ws'); }
catch (e) { WebSocket = require(path.join(__dirname, '..', 'node_modules', 'ws')); }
const wss = new WebSocket.Server({ noServer: true });
wss.on('connection', (ws) => {
  try {
    // v33.48 低延迟优化：关闭 Nagle 算法，小包立即发送（否则最多攒 40ms 等 ACK）
    // 游戏操作/特效都是小 JSON 包，TCP_NODELAY 是压低端到端延迟的关键一项。
    if (ws._socket && typeof ws._socket.setNoDelay === 'function') {
      ws._socket.setNoDelay(true);
      ws._socket.setKeepAlive(true, 30000);
    }
    // v33.48 延迟测量探针：仅回显探针包，不进入游戏逻辑（tools/measure_latency.js 用）
    const _origSend = ws.send.bind(ws);
    ws.on('message', (raw) => {
      try {
        const m = JSON.parse(raw.toString());
        if (m && m.type === 'ping_probe') {
          _origSend(JSON.stringify({ type: 'ping_probe_echo', data: m.data }));
        }
      } catch (e) {}
    });
    LocalGameServer.attachRealSocket(ws);
    console.log('[Cloud] 玩家接入，在线:', wss.clients.size);
  } catch (e) {
    console.error('[Cloud] 接入失败:', e.message);
  }
});

// ---------- HTTP 静态服务 ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf'
};
const PORT = parseInt(process.env.PORT || '3456', 10);
const server = require('http').createServer((req, res) => {
  try {
    let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (urlPath === '/api/health' || urlPath === '/api/host-info') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache'
      });
      res.end(JSON.stringify({ ok: true, name: '破晓之战S7执行者', game: 'poxiaozhans5', players: wss.clients.size, version: 'v33.46' }));
      return;
    }
    if (urlPath === '/') urlPath = '/index.html';
    const filePath = path.normalize(path.join(WWW_ROOT, urlPath));
    if (!filePath.startsWith(WWW_ROOT)) { res.writeHead(403); res.end('Forbidden'); return; }
    fs.stat(filePath, (err, stat) => {
      if (err || !stat.isFile()) { res.writeHead(404); res.end('Not Found'); return; }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      fs.createReadStream(filePath).pipe(res);
    });
  } catch (e) { res.writeHead(500); res.end('Error'); }
});

server.on('upgrade', (req, socket, head) => {
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('[Cloud] 破晓之战S7执行者云端服务已启动，端口:', PORT);
});
