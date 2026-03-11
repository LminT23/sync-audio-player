#!/bin/bash

# 同步音频播放器 - 部署脚本
# 支持：Docker 部署 / 直接部署 / systemd 服务

set -e

APP_NAME="sync-audio-player"
APP_DIR="/root/.openclaw/workspace/music"
PORT=3000

echo "🎵 同步音频播放器 - 部署脚本"
echo "================================"

# 检查是否使用 Docker
if command -v docker &> /dev/null; then
    echo ""
    echo "✅ 检测到 Docker"
    echo ""
    read -p "是否使用 Docker 部署？(Y/n): " use_docker
    if [[ $use_docker != "n" && $use_docker != "N" ]]; then
        deploy_docker
        exit 0
    fi
fi

# 直接部署
echo ""
echo "📦 开始直接部署..."

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "❌ 未检测到 Node.js，请先安装 Node.js 18+"
    exit 1
fi

echo "✅ Node.js 版本：$(node --version)"

# 进入项目目录
cd $APP_DIR

# 安装依赖
echo ""
echo "📦 安装依赖..."
npm install --production

# 创建 systemd 服务
echo ""
read -p "是否创建 systemd 服务（推荐）？(Y/n): " create_service
if [[ $create_service != "n" && $create_service != "N" ]]; then
    create_systemd_service
fi

echo ""
echo "✅ 部署完成！"
echo ""
echo "📝 使用说明："
if [[ $create_service != "n" && $create_service != "N" ]]; then
    echo "  启动服务：sudo systemctl start $APP_NAME"
    echo "  停止服务：sudo systemctl stop $APP_NAME"
    echo "  重启服务：sudo systemctl restart $APP_NAME"
    echo "  查看状态：sudo systemctl status $APP_NAME"
    echo "  开机启动：sudo systemctl enable $APP_NAME"
else
    echo "  启动服务：cd $APP_DIR && npm start"
fi
echo ""
echo "🌐 访问地址：http://服务器IP:$PORT"

# 函数：Docker 部署
deploy_docker() {
    echo ""
    echo "🐳 使用 Docker 部署..."
    
    cd $APP_DIR
    
    # 检查 docker-compose
    if command -v docker-compose &> /dev/null; then
        docker-compose up -d --build
    elif docker compose version &> /dev/null; then
        docker compose up -d --build
    else
        echo "❌ 未检测到 docker-compose 或 docker compose 插件"
        exit 1
    fi
    
    echo ""
    echo "✅ Docker 部署完成！"
    echo ""
    echo "📝 使用说明："
    echo "  查看日志：docker logs -f $APP_NAME"
    echo "  停止服务：docker stop $APP_NAME"
    echo "  重启服务：docker restart $APP_NAME"
    echo "  删除服务：docker-compose down"
    echo ""
    echo "🌐 访问地址：http://服务器IP:$PORT"
}

# 函数：创建 systemd 服务
create_systemd_service() {
    SERVICE_FILE="/etc/systemd/system/$APP_NAME.service"
    
    cat > $SERVICE_FILE << EOF
[Unit]
Description=Sync Audio Player
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=$APP_DIR
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=10
Environment=NODE_ENV=production
Environment=PORT=$PORT

# 安全增强
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF

    echo ""
    echo "📝 创建 systemd 服务文件：$SERVICE_FILE"
    
    # 重载 systemd
    systemctl daemon-reload
    
    # 启动服务
    read -p "是否立即启动服务？(Y/n): " start_now
    if [[ $start_now != "n" && $start_now != "N" ]]; then
        systemctl start $APP_NAME
        systemctl enable $APP_NAME
        echo ""
        echo "✅ 服务已启动并设置开机自启"
        
        # 显示状态
        echo ""
        systemctl status $APP_NAME --no-pager
    fi
}
