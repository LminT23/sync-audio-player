# 🚀 部署指南

同步音频播放器 - 生产环境部署完整方案

---

## 📋 目录

1. [方案选择](#方案选择)
2. [方案一：Docker 部署（推荐）](#方案一 docker-部署推荐)
3. [方案二：Systemd 服务部署](#方案二 systemd-服务部署)
4. [方案三：PM2 部署](#方案三 pm2-部署)
5. [Nginx 反向代理](#nginx-反向代理)
6. [HTTPS 配置](#https-配置)
7. [防火墙配置](#防火墙配置)
8. [监控与维护](#监控与维护)

---

## 方案选择

| 方案 | 适用场景 | 优点 | 难度 |
|------|---------|------|------|
| **Docker** | 任何环境，推荐首选 | 隔离性好，一键部署，易迁移 | ⭐⭐ |
| **Systemd** | Linux 服务器 | 系统原生，资源占用低 | ⭐⭐⭐ |
| **PM2** | Node.js 项目 | 进程管理，日志轮询，集群模式 | ⭐⭐ |

---

## 方案一：Docker 部署（推荐）

### 前置要求

- Docker 20.10+
- Docker Compose 2.0+ 或 Docker Compose 插件

### 步骤

#### 1. 安装 Docker（如未安装）

```bash
# Ubuntu/Debian
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER

# 验证安装
docker --version
docker compose version
```

#### 2. 构建并启动

```bash
cd /root/.openclaw/workspace/music

# 使用 docker-compose
docker compose up -d --build

# 或使用 docker compose（新版）
docker-compose up -d --build
```

#### 3. 查看状态

```bash
# 查看容器状态
docker ps

# 查看日志
docker logs -f sync-audio-player

# 查看实时日志（带时间戳）
docker logs -f sync-audio-player --since 1h
```

#### 4. 常用命令

```bash
# 停止服务
docker stop sync-audio-player

# 重启服务
docker restart sync-audio-player

# 删除服务（保留数据）
docker compose down

# 完全删除（包括数据卷）
docker compose down -v

# 更新镜像
docker compose pull
docker compose up -d --build
```

#### 5. 访问

```
http://服务器IP:3000
```

---

## 方案二：Systemd 服务部署

### 前置要求

- Node.js 18+
- npm 9+

### 步骤

#### 1. 安装 Node.js（如未安装）

```bash
# 使用 NodeSource
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# 验证
node --version
npm --version
```

#### 2. 安装依赖

```bash
cd /root/.openclaw/workspace/music
npm install --production
```

#### 3. 创建服务文件

```bash
sudo nano /etc/systemd/system/sync-audio-player.service
```

内容：

```ini
[Unit]
Description=Sync Audio Player
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/root/.openclaw/workspace/music
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=10
Environment=NODE_ENV=production
Environment=PORT=3000

# 安全增强
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

#### 4. 启动服务

```bash
# 重载 systemd
sudo systemctl daemon-reload

# 启动服务
sudo systemctl start sync-audio-player

# 设置开机自启
sudo systemctl enable sync-audio-player

# 查看状态
sudo systemctl status sync-audio-player
```

#### 5. 常用命令

```bash
# 停止服务
sudo systemctl stop sync-audio-player

# 重启服务
sudo systemctl restart sync-audio-player

# 查看日志
sudo journalctl -u sync-audio-player -f

# 查看最近 100 行日志
sudo journalctl -u sync-audio-player -n 100
```

---

## 方案三：PM2 部署

### 前置要求

- Node.js 18+
- PM2

### 步骤

#### 1. 安装 PM2

```bash
npm install -g pm2
```

#### 2. 创建 PM2 配置文件

```bash
cd /root/.openclaw/workspace/music
nano ecosystem.config.js
```

内容：

```javascript
module.exports = {
  apps: [{
    name: 'sync-audio-player',
    script: 'npm',
    args: 'start',
    cwd: '/root/.openclaw/workspace/music',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '500M',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: './logs/error.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true
  }]
};
```

#### 3. 启动服务

```bash
# 启动
pm2 start ecosystem.config.js

# 保存 PM2 列表（开机自启）
pm2 save

# 生成 systemd 启动脚本
pm2 startup
```

#### 4. 常用命令

```bash
# 查看状态
pm2 status

# 查看日志
pm2 logs sync-audio-player

# 重启
pm2 restart sync-audio-player

# 停止
pm2 stop sync-audio-player

# 删除
pm2 delete sync-audio-player

# 监控
pm2 monit
```

---

## Nginx 反向代理

### 1. 安装 Nginx

```bash
sudo apt update
sudo apt install nginx -y
```

### 2. 配置站点

```bash
sudo nano /etc/nginx/sites-available/sync-audio-player
```

使用项目中的 `nginx.conf` 配置，修改域名：

```nginx
server {
    listen 80;
    server_name your-domain.com;  # 改为你的域名
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### 3. 启用站点

```bash
# 创建软链接
sudo ln -s /etc/nginx/sites-available/sync-audio-player /etc/nginx/sites-enabled/

# 测试配置
sudo nginx -t

# 重启 Nginx
sudo systemctl restart nginx
```

---

## HTTPS 配置（推荐）

### 使用 Let's Encrypt 免费证书

#### 1. 安装 Certbot

```bash
sudo apt install certbot python3-certbot-nginx -y
```

#### 2. 获取证书

```bash
sudo certbot --nginx -d your-domain.com
```

#### 3. 自动续期

Certbot 会自动创建定时任务，验证：

```bash
sudo systemctl status certbot.timer
```

手动测试续期：

```bash
sudo certbot renew --dry-run
```

---

## 防火墙配置

### UFW（Ubuntu）

```bash
# 启用 UFW
sudo ufw enable

# 允许 SSH
sudo ufw allow 22/tcp

# 允许 HTTP/HTTPS
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# 如果直接访问（不用 Nginx）
sudo ufw allow 3000/tcp

# 查看状态
sudo ufw status
```

### Firewalld（CentOS/RHEL）

```bash
# 启动
sudo systemctl start firewalld
sudo systemctl enable firewalld

# 允许服务
sudo firewall-cmd --permanent --add-service=ssh
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https
sudo firewall-cmd --permanent --add-port=3000/tcp

# 重载
sudo firewall-cmd --reload
```

---

## 监控与维护

### 日志查看

```bash
# Docker 日志
docker logs -f sync-audio-player

# Systemd 日志
sudo journalctl -u sync-audio-player -f

# PM2 日志
pm2 logs sync-audio-player
```

### 性能监控

```bash
# 查看资源占用
docker stats sync-audio-player

# 或
top -p $(pgrep -f "node server.js")
```

### 备份上传文件

```bash
# 备份
tar -czf music-uploads-backup-$(date +%Y%m%d).tar.gz uploads/

# 恢复
tar -xzf music-uploads-backup-*.tar.gz
```

### 自动备份脚本

```bash
#!/bin/bash
BACKUP_DIR="/backup/sync-audio-player"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR
tar -czf $BACKUP_DIR/uploads-$DATE.tar.gz /root/.openclaw/workspace/music/uploads/

# 删除 30 天前的备份
find $BACKUP_DIR -name "*.tar.gz" -mtime +30 -delete
```

添加到 crontab：

```bash
crontab -e

# 每天凌晨 2 点备份
0 2 * * * /root/.openclaw/workspace/music/backup.sh
```

---

## 故障排查

### 服务无法启动

```bash
# 查看日志
sudo journalctl -u sync-audio-player -n 100

# 检查端口占用
sudo lsof -i :3000

# 检查 Node.js 版本
node --version
```

### WebSocket 连接失败

检查 Nginx 配置中的 WebSocket 支持：

```nginx
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection 'upgrade';
```

### 文件上传失败

1. 检查 Nginx 的 `client_max_body_size`
2. 检查磁盘空间：`df -h`
3. 检查目录权限：`ls -la uploads/`

---

## 安全建议

1. ✅ 使用 HTTPS（Let's Encrypt）
2. ✅ 配置防火墙只开放必要端口
3. ✅ 定期更新系统和依赖
4. ✅ 限制上传文件大小
5. ✅ 使用非 root 用户运行服务
6. ✅ 定期备份上传文件
7. ✅ 监控日志异常访问

---

## 性能优化

### 1. 启用 Gzip 压缩

在 Nginx 配置中添加：

```nginx
gzip on;
gzip_vary on;
gzip_types text/plain text/css application/javascript;
```

### 2. 静态文件缓存

```nginx
location /uploads/ {
    expires 30d;
    add_header Cache-Control "public, immutable";
}
```

### 3. 使用 CDN

将静态文件（CSS、JS）托管到 CDN 加速。

---

## 快速部署（一键脚本）

```bash
cd /root/.openclaw/workspace/music
chmod +x deploy.sh
./deploy.sh
```

脚本会自动检测环境并引导部署。

---

## 部署检查清单

- [ ] 安装 Docker 或 Node.js
- [ ] 配置防火墙
- [ ] 部署服务
- [ ] 配置 Nginx（可选）
- [ ] 配置 HTTPS（推荐）
- [ ] 测试访问
- [ ] 测试文件上传
- [ ] 测试多人同步
- [ ] 配置监控
- [ ] 设置备份

---

部署完成后，访问 `http://服务器IP:3000` 即可使用！🎵
