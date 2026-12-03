#!/usr/bin/env node
/**
 * APK下载分享工具
 * 运行后在PC上启动HTTP服务器，手机扫码即可下载APK安装到手机桌面
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = 8888;

// 查找APK文件
function findApk() {
  // 优先检查pkg内嵌资源
  var bundledPath = path.join(__dirname, 'app.apk');
  try { if (fs.existsSync(bundledPath)) return bundledPath; } catch(e) {}
  
  var dir = path.dirname(process.execPath);
  var cwd = process.cwd();
  var searchDirs = [cwd, dir];
  
  var candidates = [];
  for (var i = 0; i < searchDirs.length; i++) {
    var d = searchDirs[i];
    candidates.push(path.join(d, '我的世界卡牌对战-离线版-v2.0.apk'));
    candidates.push(path.join(d, 'MCCardBattle-offline-v2.0.apk'));
    candidates.push(path.join(d, '我的世界卡牌对战-v1.0.apk'));
    candidates.push(path.join(d, 'MCCardBattle-v1.0.apk'));
    try {
      var files = fs.readdirSync(d);
      for (var j = 0; j < files.length; j++) {
        if (files[j].endsWith('.apk')) {
          candidates.push(path.join(d, files[j]));
        }
      }
    } catch(e) {}
  }
  
  for (var k = 0; k < candidates.length; k++) {
    try { if (fs.existsSync(candidates[k])) return candidates[k]; } catch(e) {}
  }
  return null;
}

// 获取本机局域网IP
function getLocalIP() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  const preferred = ips.find(ip => ip.startsWith('192.168.') || ip.startsWith('10.'));
  return preferred || ips[0] || '127.0.0.1';
}

const APK_PATH = findApk();
const LOCAL_IP = getLocalIP();
const BASE_URL = 'http://' + LOCAL_IP + ':' + PORT;

// 生成下载页面HTML
function generateHTML() {
  var apkName = APK_PATH ? path.basename(APK_PATH) : 'app.apk';
  var apkSize = APK_PATH ? (fs.statSync(APK_PATH).size / 1024 / 1024).toFixed(1) : '?';
  
  var html = '<!DOCTYPE html>\n';
  html += '<html lang="zh-CN">\n<head>\n';
  html += '<meta charset="UTF-8">\n';
  html += '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n';
  html += '<title>我的世界卡牌对战 - 手机版下载</title>\n';
  html += '<style>\n';
  html += '* { margin: 0; padding: 0; box-sizing: border-box; }\n';
  html += 'body { font-family: "Microsoft YaHei", sans-serif; background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%); min-height: 100vh; display: flex; align-items: center; justify-content: center; color: #fff; }\n';
  html += '.container { background: rgba(255,255,255,0.08); backdrop-filter: blur(10px); border: 1px solid rgba(255,255,255,0.15); border-radius: 24px; padding: 40px; max-width: 480px; width: 90%; text-align: center; box-shadow: 0 8px 32px rgba(0,0,0,0.4); }\n';
  html += '.icon { font-size: 64px; margin-bottom: 12px; }\n';
  html += 'h1 { font-size: 24px; margin-bottom: 8px; background: linear-gradient(90deg, #4ecca3, #5cb85c); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }\n';
  html += '.subtitle { font-size: 14px; color: rgba(255,255,255,0.6); margin-bottom: 24px; }\n';
  html += '.qr-section { background: #fff; border-radius: 16px; padding: 20px; margin: 20px auto; width: 240px; height: 240px; display: flex; align-items: center; justify-content: center; }\n';
  html += '.qr-section canvas { max-width: 200px; max-height: 200px; }\n';
  html += '.download-btn { display: inline-block; background: linear-gradient(135deg, #4ecca3, #5cb85c); color: #fff; text-decoration: none; padding: 14px 40px; border-radius: 30px; font-size: 18px; font-weight: bold; margin: 16px 0; transition: transform 0.2s; box-shadow: 0 4px 15px rgba(92,184,92,0.4); }\n';
  html += '.download-btn:active { transform: scale(0.95); }\n';
  html += '.info { font-size: 13px; color: rgba(255,255,255,0.5); margin-top: 16px; line-height: 1.8; }\n';
  html += '.badge { display: inline-block; background: rgba(78,204,163,0.2); color: #4ecca3; padding: 4px 12px; border-radius: 12px; font-size: 12px; margin: 0 4px; }\n';
  html += '.features { text-align: left; margin: 20px 0; padding: 0 20px; }\n';
  html += '.features li { list-style: none; padding: 6px 0; font-size: 14px; color: rgba(255,255,255,0.8); }\n';
  html += '.features li::before { content: "\\2705 "; }\n';
  html += '.no-apk { background: rgba(255,100,100,0.15); border: 1px solid rgba(255,100,100,0.3); border-radius: 12px; padding: 20px; margin: 16px 0; color: #ff9999; }\n';
  html += '</style>\n</head>\n<body>\n';
  html += '<div class="container">\n';
  html += '<div class="icon">\u26cf\u26cf\u26cf</div>\n';
  html += '<h1>我的世界卡牌对战</h1>\n';
  html += '<p class="subtitle">手机离线版 v2.0 - 无需网络即可游玩</p>\n';
  
  if (APK_PATH) {
    html += '<div class="badge">APK</div>\n';
    html += '<div class="badge">大小 ' + apkSize + 'MB</div>\n';
    html += '<div class="badge">Android 5.1+</div>\n';
    html += '<div class="qr-section"><canvas id="qrcode"></canvas></div>\n';
    html += '<p style="font-size:13px;color:rgba(255,255,255,0.5);margin-bottom:12px;">\u626b\u7801\u4e0b\u8f7d\u5b89\u88c5\u5230\u624b\u673a</p>\n';
    html += '<a href="/download" class="download-btn">\u2b07\ufe0f \u70b9\u51fb\u4e0b\u8f7d APK</a>\n';
    html += '<ul class="features">\n';
    html += '<li>\u5b8c\u5168\u79bb\u7ebf\uff0c\u65e0\u9700\u5916\u63a5\u670d\u52a1\u5668</li>\n';
    html += '<li>AI\u5bf9\u6218\uff0c\u5305\u542b\u5168\u90e8\u6e38\u620f\u903b\u8f91</li>\n';
    html += '<li>\u6570\u636e\u672c\u5730\u4fdd\u5b58\uff0c\u4e0d\u4e22\u5931</li>\n';
    html += '<li>\u5b89\u88c5\u540e\u56fe\u6807\u663e\u793a\u5728\u624b\u673a\u684c\u9762</li>\n';
    html += '</ul>\n';
  } else {
    html += '<div class="no-apk"><p>\u26a0\ufe0f \u672a\u627e\u5230APK\u6587\u4ef6</p>';
    html += '<p style="font-size:12px;margin-top:8px;">\u8bf7\u5c06APK\u6587\u4ef6\u653e\u5728\u672c\u7a0b\u5e8f\u540c\u76ee\u5f55\u4e0b</p></div>\n';
  }
  
  html += '<div class="info">\n';
  html += '\u4e0b\u8f7d\u5730\u5740: ' + BASE_URL + '/download<br>\n';
  html += '\u5c40\u57df\u7f51IP: ' + LOCAL_IP + '\n';
  html += '</div>\n';
  html += '</div>\n';
  
  if (APK_PATH) {
    html += '<script src="https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"></script>\n';
    html += '<script>\n';
    html += 'fetch("/qrcode").then(r=>r.text()).then(url=>{';
    html += 'new QRCode(document.getElementById("qrcode"), { text: url, width: 200, height: 200 });';
    html += '}).catch(()=>{';
    html += 'new QRCode(document.getElementById("qrcode"), { text: "' + BASE_URL + '/download", width: 200, height: 200 });';
    html += '});\n';
    html += '</script>\n';
  }
  
  html += '</body>\n</html>';
  return html;
}

// 创建HTTP服务器
var server = http.createServer(function(req, res) {
  if (req.url === '/download' || req.url === '/apk') {
    if (!APK_PATH) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>APK文件未找到</h1><p>请将APK文件放在本程序同目录下</p>');
      return;
    }
    var stat = fs.statSync(APK_PATH);
    res.writeHead(200, {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Length': stat.size,
      'Content-Disposition': 'attachment; filename="MCCardBattle-offline-v2.0.apk"',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(APK_PATH).pipe(res);
  } else if (req.url === '/qrcode') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end(BASE_URL + '/download');
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(generateHTML());
  }
});

server.listen(PORT, '0.0.0.0', function() {
  console.log('');
  console.log('  ============================================');
  console.log('    \u{1F4F1} \u6211\u7684\u4e16\u754c\u5361\u724c\u5bf9\u6218 - APK\u4e0b\u8f7d\u5de5\u5177');
  console.log('  ============================================');
  console.log('');
  
  if (APK_PATH) {
    var stat = fs.statSync(APK_PATH);
    console.log('  \u2705 APK\u6587\u4ef6: ' + path.basename(APK_PATH));
    console.log('  \u{1F4E6} \u6587\u4ef6\u5927\u5c0f: ' + (stat.size / 1024 / 1024).toFixed(1) + ' MB');
  } else {
    console.log('  \u26a0\ufe0f  \u672a\u627e\u5230APK\u6587\u4ef6\uff01\u8bf7\u5c06APK\u653e\u5728\u672c\u7a0b\u5e8f\u540c\u76ee\u5f55\u4e0b');
  }
  
  console.log('');
  console.log('  \u{1F310} \u4e0b\u8f7d\u9875\u9762: ' + BASE_URL);
  console.log('  \u{1F4F1} \u624b\u673a\u4e0b\u8f7d: ' + BASE_URL + '/download');
  console.log('');
  console.log('  \u{1F4CB} \u4f7f\u7528\u65b9\u6cd5:');
  console.log('     1. \u624b\u673a\u548c\u7535\u8111\u8fde\u63a5\u540c\u4e00\u4e2aWiFi');
  console.log('     2. \u7528\u624b\u673a\u6d4f\u89c8\u5668\u6253\u5f00\u4e0a\u9762\u7684\u4e0b\u8f7d\u9875\u9762');
  console.log('     3. \u4e0b\u8f7dAPK\u5e76\u5b89\u88c5');
  console.log('     4. \u5b89\u88c5\u540e\u6e38\u620f\u56fe\u6807\u51fa\u73b0\u5728\u624b\u673a\u684c\u9762');
  console.log('');
  console.log('  \u6309Ctrl+C\u5173\u95ed\u670d\u52a1\u5668');
  console.log('');
  
  // 尝试自动打开浏览器
  try {
    var child_process = require('child_process');
    if (process.platform === 'win32') {
      child_process.exec('start ' + BASE_URL);
    }
  } catch(e) {}
});

server.on('error', function(err) {
  if (err.code === 'EADDRINUSE') {
    console.error('\u274c \u7aef\u53e3' + PORT + '\u88ab\u5360\u7528\uff0c\u8bf7\u5173\u95ed\u5360\u7528\u7a0b\u5e8f\u540e\u91cd\u8bd5');
  } else {
    console.error('\u274c \u670d\u52a1\u5668\u9519\u8bef: ' + err.message);
  }
  process.exit(1);
});

process.on('SIGINT', function() {
  console.log('\n\n  \u670d\u52a1\u5668\u5df2\u5173\u95ed\uff0c\u518d\u89c1\uff01\n');
  process.exit(0);
});
