# 破晓之战S7执行者 · 云端联机

本目录是一个可独立部署的 Node 服务：**单进程同时提供游戏静态页面 + WebSocket 远程联机**，联机规则与单机/App 版 v33.46 完全一致。

## 目录结构

```
cloud/
  server.js       # 云端服务入口（静态资源 + WebSocket 联机 + 健康检查）
  package.json    # 仅依赖 ws（轻量）
  render.yaml     # Render.com 免费层配置
  www/            # 完整游戏前端：html / css / js / 图片 / 音乐 / 音效 / 视频
  data/           # 玩家数据本地持久化（部署时忽略）
```

`www/` 由 `tools/build_cloud_bundle.py` 从权威源码 `mobile-app/www/` 全量复制而来。每次游戏更新后重新运行该脚本即可同步。

## 部署到 Render.com（免费，永久网址）

1. 把本仓库推送到你的 GitHub（main 分支）。
2. 打开 https://render.com ，用 GitHub 登录。
3. New + → **Blueprint**（或 Web Service），选择该仓库。
4. Render 会读取根目录 `render.yaml` 自动配置；若用 Web Service 手动配置：
   - **Root Directory**: `cloud`
   - **Environment**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Health Check Path**: `/api/health`
   - **Plan**: Free
5. 部署完成后得到永久地址，如 `https://poxzs-s7-executor.onrender.com`。

## 玩家怎么联机

- 玩家用浏览器打开上面的公网地址（手机/电脑均可）。
- 前端检测到页面来自 http(s) 时，会**自动连接同源主机**（`wss://当前域名`），无需手动填服务器地址。
- 进入「联机对战」选择模式 → 匹配两名真人即可对战；也可点「立即开始」用 AI 补位。
- 若需连接其它主机，可在网址后加 `?ws=你的域名` 指定。

## 本地验证

```bash
cd cloud
npm install
node server.js
# 浏览器打开 http://localhost:3456
```

## 说明

- Render 免费层若长时间无访问会休眠，首次访问需等待约 30~60 秒唤醒，属正常现象。
- 玩家数据（钻石/角色/皮肤）存于服务端 `data/host-storage.json` 的持久化目录（云端用临时目录，重启会重置存档；如需持久化可挂载磁盘）。
