#!/usr/bin/env bash
# ============================================================
# 破晓之战S7执行者 - 国内轻量服务器一键部署脚本
# 适用：腾讯云 / 阿里云 轻量应用服务器（Ubuntu / Debian / CentOS）
# 用法：把 cloud/ 整个目录上传到服务器，然后：
#       cd /opt/pxzs-cloud/cloud && sudo bash deploy-cn.sh
# 功能：安装 Node.js → 装依赖 → 建 systemd 服务(开机自启/崩溃重启) → 开放防火墙端口 → 启动
# ============================================================
set -e

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
SERVICE="pxzs-cloud"
PORT="3456"

echo "=========================================="
echo " 破晓之战S7执行者 · 国内服务器部署"
echo " 应用目录：$APP_DIR"
echo "=========================================="

if [ "$(id -u)" -ne 0 ]; then
  echo "请用 sudo 运行：sudo bash deploy-cn.sh"
  exit 1
fi

# ---------- 1. 校验部署文件 ----------
if [ ! -f "$APP_DIR/server.js" ] || [ ! -d "$APP_DIR/www" ]; then
  echo "错误：$APP_DIR 下缺少 server.js 或 www/，请把 cloud/ 目录完整上传后再运行。"
  exit 1
fi
cd "$APP_DIR"

# ---------- 2. 安装 Node.js（>=18） ----------
echo "检测 Node.js ..."
NEED_INSTALL=0
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
  if [ "$NODE_MAJOR" -ge 18 ] 2>/dev/null; then
    echo "Node.js 已安装：$(node -v)"
  else
    echo "Node.js 版本过低（$(node -v)），将升级到 20.x"
    NEED_INSTALL=1
  fi
else
  echo "未检测到 Node.js，将安装 20.x"
  NEED_INSTALL=1
fi

if [ "$NEED_INSTALL" -eq 1 ]; then
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update -y
    apt-get install -y curl ca-certificates
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt-get install -y nodejs
  elif command -v yum >/dev/null 2>&1; then
    yum install -y curl ca-certificates
    curl -fsSL https://rpm.nodesource.com/setup_20.x | bash -
    yum install -y nodejs
  else
    echo "未识别的包管理器，请手动安装 Node.js 20 后重跑本脚本。"
    exit 1
  fi
  echo "Node.js 安装完成：$(node -v)"
fi

# ---------- 3. 安装依赖 ws ----------
echo "安装依赖（ws）..."
npm install --omit=dev --registry=https://registry.npmmirror.com || \
  npm install ws --registry=https://registry.npmmirror.com

# ---------- 4. 配置 systemd 服务 ----------
NODE_BIN="$(command -v node)"
# 日志输出方式：systemd >=240 支持 append:；老版本(如 CentOS7)退回 journal
if [ -f package.json ]; then
  STARTER="${NODE_BIN} ${APP_DIR}/server.js"
else
  STARTER="${NODE_BIN} ${APP_DIR}/server.js"
fi
cat > "/etc/systemd/system/${SERVICE}.service" <<EOF
[Unit]
Description=PoxZS Cloud Server - 破晓之战S7执行者
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
Environment=PORT=${PORT}
Environment=PKZS_HOST_DATA=${APP_DIR}/data
ExecStart=${STARTER}
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
mkdir -p "$APP_DIR/data"
systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null 2>&1 || true
systemctl restart "$SERVICE"

# ---------- 5. 开放系统防火墙端口（不影响云控制台安全组） ----------
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -qi "active"; then
  ufw allow "${PORT}/tcp" >/dev/null 2>&1 || true
  echo "已尝试开放系统防火墙端口 ${PORT}/tcp（ufw）"
fi
if command -v firewall-cmd >/dev/null 2>&1 && systemctl is-active firewalld >/dev/null 2>&1; then
  firewall-cmd --permanent --add-port="${PORT}/tcp" >/dev/null 2>&1 || true
  firewall-cmd --reload >/dev/null 2>&1 || true
  echo "已尝试开放系统防火墙端口 ${PORT}/tcp（firewalld）"
fi

# ---------- 6. 等待启动并自检 ----------
sleep 2
if systemctl is-active --quiet "$SERVICE"; then
  echo "服务已启动"
else
  echo "服务启动失败，最近日志："
  journalctl -u "$SERVICE" -n 30 --no-pager 2>/dev/null || true
  exit 1
fi

HEALTH="$(curl -s --max-time 5 "http://127.0.0.1:${PORT}/api/health" || true)"
echo "本机健康检查：$HEALTH"

PUBLIC_IP="$(curl -s --max-time 5 ifconfig.me || curl -s --max-time 5 ip.sb || echo '你的公网IP')"
echo ""
echo "=========================================="
echo " 部署完成！"
echo " 公网地址：${PUBLIC_IP}:${PORT}"
echo " APK/PC 联机时填：${PUBLIC_IP}:${PORT}"
echo " 健康检查：http://${PUBLIC_IP}:${PORT}/api/health"
echo ""
echo " 常用命令："
echo "   查看状态：systemctl status ${SERVICE}"
echo "   查看日志：journalctl -u ${SERVICE} -f"
echo "   重启服务：systemctl restart ${SERVICE}"
echo ""
echo " 重要：还需在云厂商控制台【安全组/防火墙】放行 ${PORT} 端口！"
echo "=========================================="
