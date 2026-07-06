// 我的世界卡牌对战 - 自动保活脚本
// 功能：确保服务器和公网隧道始终运行，地址永久有效

const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');

const SERVER_PORT = 3456;
const TUNNEL_SUBDOMAIN = 'mc-pocket-forever';
const CHECK_INTERVAL = 20000; // 20秒检查一次
const LT_PATH = 'C:\\Users\\admin\\.workbuddy\\binaries\\node\\versions\\22.22.2\\lt.cmd';

let serverProcess = null;
let tunnelProcess = null;
let isStartingServer = false;
let isStartingTunnel = false;

function log(msg) {
  const time = new Date().toLocaleString('zh-CN');
  const line = `[${time}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(path.join(__dirname, 'keepalive.log'), line + '\n');
  } catch (e) {}
}

function isPortInUse(port, callback) {
  const sock = require('net').createServer();
  sock.once('error', (err) => {
    callback(err.code === 'EADDRINUSE');
  });
  sock.once('listening', () => {
    sock.close();
    callback(false);
  });
  sock.listen(port, '0.0.0.0');
}

function startServer() {
  if (serverProcess || isStartingServer) return;
  isStartingServer = true;

  log('检查服务器端口状态...');
  isPortInUse(SERVER_PORT, (inUse) => {
    if (inUse) {
      log(`端口 ${SERVER_PORT} 已被占用，服务器疑似运行中`);
      // 尝试连接到服务器验证
      const http = require('http');
      const req = http.get(`http://localhost:${SERVER_PORT}`, (res) => {
        log(`服务器已运行 (HTTP ${res.statusCode})`);
        serverProcess = { kelled: false, kell: () => { serverProcess = null; } };
        isStartingServer = false;
      });
      req.on('error', () => {
        log(`端口被占用但服务器无响应，尝试重启...`);
        serverProcess = null;
        isStartingServer = false;
        startServerInner();
      });
      return;
    }

    startServerInner();
  });
}

function startServerInner() {
  log('启动游戏服务器...');
  serverProcess = spawn('node', ['server.js'], {
    cwd: __dirname,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: false
  });

  serverProcess.stdout.on('data', (data) => {
    process.stdout.write(`[服务器] ${data}`);
  });

  serverProcess.stderr.on('data', (data) => {
    process.stderr.write(`[服务器错误] ${data}`);
  });

  serverProcess.on('close', (code) => {
    log(`服务器进程退出，代码: ${code}`);
    serverProcess = null;
    isStartingServer = false;
  });

  serverProcess.on('error', (err) => {
    log(`服务器进程错误: ${err.message}`);
    serverProcess = null;
    isStartingServer = false;
  });

  isStartingServer = false;
}

function startTunnel() {
  if (tunnelProcess || isStartingTunnel) return;
  isStartingTunnel = true;

  log(`启动公网隧道 (子域名: ${TUNNEL_SUBDOMAIN})...`);
  const ltPath = fs.existsSync(LT_PATH) ? LT_PATH : 'lt';
  
  tunnelProcess = spawn(ltPath, ['--port', SERVER_PORT, '--subdomain', TUNNEL_SUBDOMAIN], {
    cwd: __dirname,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: false,
    shell: true
  });

  tunnelProcess.stdout.on('data', (data) => {
    const output = data.toString();
    process.stdout.write(`[隧道] ${output}`);
    if (output.includes('your url is:')) {
      const match = output.match(/https?:\/\/[^\s]+/);
      const url = match ? match[0].trim() : '';
      if (url) {
        log(`公网地址已就绪: ${url}`);
        fs.writeFileSync(
          path.join(__dirname, 'public-url.txt'),
          `公网地址: ${url}\n更新时间: ${new Date().toLocaleString('zh-CN')}\n\n在浏览器中打开此地址即可远程访问游戏。\n子域名固定为: ${TUNNEL_SUBDOMAIN}\n`
        );
      }
    }
  });

  tunnelProcess.stderr.on('data', (data) => {
    process.stderr.write(`[隧道错误] ${data}`);
  });

  tunnelProcess.on('close', (code) => {
    log(`隧道进程退出，代码: ${code}`);
    tunnelProcess = null;
    isStartingTunnel = false;
  });

  tunnelProcess.on('error', (err) => {
    log(`隧道进程错误: ${err.message}`);
    tunnelProcess = null;
    isStartingTunnel = false;
  });

  isStartingTunnel = false;
}

function checkProcesses() {
  // 检查服务器
  if (!serverProcess || (serverProcess.killed && !isStartingServer)) {
    log('服务器未运行，正在重启...');
    serverProcess = null;
    startServer();
  }

  // 检查隧道
  if (!tunnelProcess || (tunnelProcess.killed && !isStartingTunnel)) {
    log('隧道未运行，正在重启...');
    tunnelProcess = null;
    startTunnel();
  }
}

// 启动
log('===== 我的世界卡牌对战 - 自动保活已启动 =====');
startServer();
setTimeout(() => startTunnel(), 5000);

// 定期检查
setInterval(checkProcesses, CHECK_INTERVAL);

// 优雅退出
process.on('SIGINT', () => {
  log('正在关闭...');
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
  if (tunnelProcess && !tunnelProcess.killed) tunnelProcess.kill();
  process.exit(0);
});

log(`保活脚本运行中，每${CHECK_INTERVAL / 1000}秒检查一次...`);
log(`预计公网地址: https://${TUNNEL_SUBDOMAIN}.loca.lt`);
log(`局域网地址: http://192.168.0.106:${SERVER_PORT}`);
log(`公网地址将写入文件: public-url.txt`);
