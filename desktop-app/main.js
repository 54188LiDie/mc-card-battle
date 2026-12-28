/**
 * Electron 主进程 - 破晓之战S7执行者 电脑端
 * v30.5: 本机同时作为【游戏主机】——
 *   - 同端口提供 HTTP 静态资源 + WebSocket 游戏服务（attachTo 挂载）
 *   - 手机在同一Wi-Fi下通过「联机对战」输入本机地址即可连接，真人跨设备对战
 *   - 本机客户端也走真实WebSocket（?ws=127.0.0.1:端口），与手机完全同一套代码路径
 */

delete process.env.ELECTRON_RUN_AS_NODE;
delete process.env.ELECTRON_OVERRIDE_DIST_PATH;

const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');
const fs = require('fs');

// v33.51 游戏内自动更新：版本/下载/打开安装包 IPC
const APP_VERSION = require('./package.json').version;
function httpGet(url, redirects, cb) {
  redirects = redirects || 0;
  if (redirects > 5) return cb(new Error('重定向过多'));
  const mod = url.startsWith('https:') ? https : http;
  const req = mod.get(url, { headers: { 'User-Agent': 'Poxiaozhan-Updater' } }, res => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume();
      return httpGet(res.headers.location, redirects + 1, cb);
    }
    if (res.statusCode !== 200) { res.resume(); return cb(new Error('HTTP ' + res.statusCode)); }
    cb(null, res, req);
  });
  req.on('error', e => cb(e));
}

ipcMain.handle('update:get-version', () => APP_VERSION);
ipcMain.handle('update:download', (e, payload) => new Promise((resolve, reject) => {
  const { id, url, fileName } = payload || {};
  if (!url || !/^https?:\/\//.test(url)) return reject(new Error('下载地址无效'));
  const downloads = app.getPath('downloads');
  const outPath = path.join(downloads, fileName || '破晓之战S7执行者-更新.exe');
  const tmpPath = outPath + '.part';
  httpGet(url, 0, (err, res) => {
    if (err) return reject(err);
    const total = parseInt(res.headers['content-length'], 10) || 0;
    let got = 0, lastPct = -1;
    const out = fs.createWriteStream(tmpPath);
    res.on('data', chunk => {
      got += chunk.length;
      if (total) {
        const pct = Math.min(100, Math.floor(got * 100 / total));
        if (pct !== lastPct) {
          lastPct = pct;
          if (mainWindow) mainWindow.webContents.send('update:progress', { id, percent: pct });
        }
      }
    });
    res.pipe(out);
    out.on('finish', () => {
      out.close(() => {
        try {
          if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
          fs.renameSync(tmpPath, outPath);
          if (mainWindow) mainWindow.webContents.send('update:progress', { id, percent: 100 });
          resolve({ ok: true, path: outPath });
        } catch (e2) { reject(e2); }
      });
    });
    out.on('error', reject);
  });
}));
ipcMain.handle('update:open', (e, payload) => {
  try {
    if (payload && payload.filePath && fs.existsSync(payload.filePath)) {
      shell.openPath(payload.filePath);
      return { ok: true };
    }
  } catch (err) {}
  return { ok: false };
});

// 远程桌面/无GPU环境下GPU进程会反复崩溃导致退出（FATAL GPU process isn't usable）
// 实测 in-process-gpu 可根治；2D游戏性能足够，普通桌面环境同样正常
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('in-process-gpu');
app.commandLine.appendSwitch('disable-gpu-compositing');

// 主机存档目录（asar内不可写，用userData）
process.env.PKZS_HOST_DATA = app.getPath('userData');

// v34.33 增量热更新：补丁文件放在 userData/hotupdate/www，取资源时优先于安装包内置文件
const hot = require('./hot-update.js').createHotUpdate({
  wwwRoot: path.join(__dirname, 'www'),
  hotRoot: path.join(app.getPath('userData'), 'hotupdate'),
  log: function () { console.log.apply(console, ['[Hot]'].concat(Array.prototype.slice.call(arguments))); }
});
// 内置主机逻辑与页面资源保持同一版本：已生效的补丁版 local-server.js 同样优先（sha1 已校验）
(function () {
  try {
    const r = hot.resolve('js/local-server.js');
    if (r && r.hot) process.env.PKZS_HOT_LOCAL_SERVER = r.path;
  } catch (e) {}
})();
const host = require('./host-server.js');

// v34.33 增量热更新 IPC：资源对比 / 清单拉取 / 下载校验 / 重载
ipcMain.handle('hot:native-rev', () => hot.NATIVE_REV);
ipcMain.handle('hot:applied-version', () => { const a = hot.applied(); return a ? String(a.version || '') : ''; });
ipcMain.handle('hot:fetch-text', (e, urls) => {
  if (!Array.isArray(urls) || !urls.length || !urls.every(u => typeof u === 'string' && /^https:\/\//.test(u))) {
    return Promise.reject(new Error('地址无效'));
  }
  return hot.fetchText(urls);
});
ipcMain.handle('hot:compare', (e, files) => hot.compare(files));
ipcMain.handle('hot:download', (e, payload) => {
  const { id, need, bases, meta } = payload || {};
  if (!Array.isArray(need)) return Promise.reject(new Error('下载列表无效'));
  if (!Array.isArray(bases) || !bases.length || !bases.every(b => typeof b === 'string' && /^https:\/\//.test(b))) {
    return Promise.reject(new Error('下载地址无效'));
  }
  return hot.download(need, bases, meta || {}, (done, total, percent) => {
    if (mainWindow) mainWindow.webContents.send('hot:progress', { id, done, total, percent });
  });
});
ipcMain.handle('hot:reload', () => {
  try {
    if (mainWindow) {
      mainWindow.webContents.session.clearCache();
      mainWindow.webContents.reloadIgnoringCache();
    }
    return { ok: true };
  } catch (err) { return { ok: false, error: String(err && err.message) }; }
});

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

let mainWindow = null;
let server = null;
let serverPort = 0;
let gameWss = null; // v30.7: 保存wss引用，host-info上报在线人数

// 获取局域网IPv4
function getLanIp() {
  const ifs = os.networkInterfaces();
  for (const name of Object.keys(ifs)) {
    for (const it of ifs[name] || []) {
      if (it.family === 'IPv4' && !it.internal) return it.address;
    }
  }
  return '127.0.0.1';
}

// 启动本地服务：HTTP静态资源 + WebSocket游戏主机（同端口）
function startServer() {
  const wwwRoot = path.join(__dirname, 'www');
  server = http.createServer((req, res) => {
    try {
      let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/') urlPath = '/index.html';
      // v34.33 增量热更新：补丁文件优先；补丁标记删除的文件直接 404
      const hit = hot.resolve(urlPath);
      if (hit && hit.deleted) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const filePath = hit ? hit.path : path.normalize(path.join(wwwRoot, urlPath));
      if (!hit && !filePath.startsWith(wwwRoot)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.stat(filePath, (err, stat) => {
        if (err || !stat.isFile()) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-cache'
        });
        fs.createReadStream(filePath).pipe(res);
      });
    } catch (e) {
      res.writeHead(500);
      res.end('Error');
    }
  });

  // v30.5: 挂载游戏主机（WebSocket升级 → LocalGameServer.attachRealSocket）
  host.attachTo(server);

  return new Promise((resolve, reject) => {
    // 固定端口优先（手机端需要稳定地址），被占用则向后顺延
    const base = 3456;
    let attempt = 0;
    const tryListen = () => {
      const port = base + attempt;
      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE' && attempt < 10) {
          attempt++;
          tryListen();
        } else {
          reject(err);
        }
      });
      server.listen(port, '0.0.0.0', () => {
        server.removeAllListeners('error');
        serverPort = port;
        console.log('[App] 游戏主机已就绪: ws://0.0.0.0:' + port + ' （局域网IP: ' + getLanIp() + '）');
        resolve();
      });
    };
    tryListen();
  });
}

async function createWindow() {
  try {
    await startServer();
  } catch (err) {
    console.error('[App] 服务器启动失败:', err.message);
  }

  const lanIp = getLanIp();

  mainWindow = new BrowserWindow({
    width: 480,
    height: 820,
    minWidth: 360,
    minHeight: 520,
    title: '破晓之战S7执行者',
    icon: path.join(__dirname, 'app.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    autoHideMenuBar: true,
    backgroundColor: '#1a1a2e',
    show: false
  });

  Menu.setApplicationMenu(null);

  // 本机客户端也连真实游戏主机（与手机端同一套代码路径）
  mainWindow.loadURL('http://127.0.0.1:' + serverPort + '/index.html?ws=127.0.0.1:' + serverPort);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    // 标题显示联机地址，方便手机端输入
    mainWindow.setTitle('破晓之战S7执行者 - 联机地址 ' + lanIp + ':' + serverPort);
  });

  mainWindow.webContents.session.setPermissionRequestHandler((wc, permission, callback) => {
    callback(false);
  });

  mainWindow.webContents.on('context-menu', (e) => {
    e.preventDefault();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (server) {
    try { server.close(); } catch (e) { /* ignore */ }
  }
  app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
