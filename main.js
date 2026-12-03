/**
 * Electron 主进程 - 我的世界·卡牌对战 App
 * 直接在主进程中启动WebSocket服务器 + 打开游戏窗口
 * 支持离线模式：无需联网即可人机对战
 */

// === 第一时间清除可能干扰 Electron 运行的环境变量 ===
// ELECTRON_RUN_AS_NODE 会导致 Electron 以 Node.js 模式运行（app 为 undefined）
delete process.env.ELECTRON_RUN_AS_NODE;
delete process.env.ELECTRON_OVERRIDE_DIST_PATH;

const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');
const http = require('http');

const SERVER_PORT = 3456;
let mainWindow = null;
let serverStarted = false;

// 检查服务器是否已就绪
function waitForServer(port, maxRetries = 30) {
  return new Promise((resolve, reject) => {
    let retries = 0;
    const check = () => {
      const req = http.request(`http://localhost:${port}/`, { method: 'GET' }, (res) => {
        resolve(true);
      });
      req.on('error', () => {
        retries++;
        if (retries >= maxRetries) {
          reject(new Error('服务器启动超时'));
        } else {
          setTimeout(check, 300);
        }
      });
      req.setTimeout(2000, () => {
        req.destroy();
        retries++;
        if (retries >= maxRetries) {
          reject(new Error('服务器启动超时'));
        } else {
          setTimeout(check, 300);
        }
      });
      req.end();
    };
    check();
  });
}

// 启动内嵌服务器（直接在主进程中 require）
function startServer() {
  if (serverStarted) return;
  serverStarted = true;

  try {
    // 设置环境变量
    process.env.PORT = SERVER_PORT;
    process.env.ELECTRON_APP = 'true';
    process.env.SKIP_TUNNEL = 'true'; // 跳过 localtunnel，离线模式不需要公网隧道

    // 直接 require server.js，服务器会在同一进程中启动
    require('./server.js');
    console.log('[App] 服务器模块已加载（离线模式）');
  } catch (err) {
    console.error('[App] 服务器启动失败:', err.message);
    serverStarted = false;
  }
}

// 创建游戏窗口
async function createWindow() {
  // 启动服务器
  startServer();

  // 等待服务器就绪
  try {
    await waitForServer(SERVER_PORT);
    console.log('[App] 服务器已就绪，正在打开游戏窗口...');
  } catch (err) {
    console.error('[App] 服务器启动失败:', err.message);
    // 即使超时也尝试打开窗口
  }

  mainWindow = new BrowserWindow({
    width: 480,
    height: 800,
    minWidth: 360,
    minHeight: 500,
    title: '我的世界·卡牌对战',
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

  // 移除菜单栏
  Menu.setApplicationMenu(null);

  // 加载游戏页面
  mainWindow.loadURL(`http://localhost:${SERVER_PORT}`);

  // 窗口准备好后再显示（避免白屏闪烁）
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // 禁止右键菜单
  mainWindow.webContents.on('context-menu', (e) => {
    e.preventDefault();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Electron 生命周期
app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
