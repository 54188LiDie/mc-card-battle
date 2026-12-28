// 简易静态服务器：把 mobile-app/www 暴露在 http://127.0.0.1:8899 （供 headless 测试使用）
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'mobile-app', 'www');
const PORT = 8899;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
};

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(ROOT, urlPath);
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found: ' + urlPath); return; }
    const ext = path.extname(filePath).toLowerCase();
    // v34.12 测试环境默认展开全部角色，兼容历史 e2e 直接点击任意角色卡；
    // 分页功能由 tools/test_v3412.js 显式关闭该标记后验证。
    if (urlPath === '/index.html') {
      let text = data.toString('utf8');
      text = text.replace('<head>', '<head><script>try{localStorage.setItem("mc_char_select_all","1")}catch(e){}</script>');
      data = Buffer.from(text, 'utf8');
    }
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});

server.listen(PORT, '127.0.0.1', () => console.log('static server on http://127.0.0.1:' + PORT + ' root=' + ROOT));
