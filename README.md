# 🎵 同步音频播放器

基于 Web 的多人实时音频同步播放器，完美适配移动端。

## ✨ 功能特性

- 🔗 **链接播放** - 支持直接输入音频 URL 播放
- 📤 **文件上传** - 支持拖拽上传音频文件（mp3, wav, ogg, m4a, aac, flac）
- 🔄 **实时同步** - 多人播放/暂停/进度完全同步
- 📱 **移动优先** - 完美适配手机、平板、桌面
- 🎨 **现代 UI** - 渐变设计、流畅动画、深色模式支持
- 🔗 **分享房间** - 一键生成分享链接邀请好友

## 🚀 快速开始

### 1. 安装依赖

```bash
cd music
npm install
```

### 2. 启动服务

```bash
npm start
```

服务将在 `http://localhost:3000` 启动

### 3. 使用流程

1. 打开浏览器访问 `http://localhost:3000`
2. 输入房间 ID（或留空自动生成）
3. 点击"加入/创建房间"
4. 选择音频来源：
   - 输入音频 URL 点击"加载"
   - 拖拽音频文件到上传区域
5. 使用播放控制按钮
6. 分享房间链接邀请好友一起听

## 📱 移动端适配

- 触摸友好的大按钮设计
- 响应式布局适配各种屏幕
- 支持触摸拖动进度条
- 防止误触优化
- 深色模式自动适配

## 🛠️ 技术栈

**前端：**
- HTML5 + CSS3 + Vanilla JavaScript
- Socket.IO Client
- 原生 Web Audio API

**后端：**
- Node.js + Express
- Socket.IO（WebSocket）
- Multer（文件上传）

## 📁 项目结构

```
music/
├── package.json          # 项目配置
├── server.js             # 后端服务器
├── README.md             # 说明文档
├── uploads/              # 上传文件存储目录
└── public/
    ├── index.html        # 主页面
    ├── css/
    │   └── style.css     # 样式文件
    └── js/
        └── app.js        # 前端逻辑
```

## 🔌 API 接口

### POST /api/upload
上传音频文件

**请求：**
- `audio`: 音频文件 (FormData)

**响应：**
```json
{
  "success": true,
  "url": "/uploads/xxx.mp3",
  "filename": "original.mp3",
  "size": 12345678
}
```

## 🎯 Socket.IO 事件

**客户端 → 服务器：**
- `join-room` - 加入房间
- `sync-play` - 同步播放
- `sync-pause` - 同步暂停
- `sync-seek` - 同步进度跳转
- `set-audio` - 设置音频源
- `sync-time` - 定时同步

**服务器 → 客户端：**
- `room-state` - 房间状态
- `room-info` - 房间信息
- `user-joined` - 用户加入
- `user-left` - 用户离开
- `audio-changed` - 音频变更
- `play` - 播放指令
- `pause` - 暂停指令
- `seek` - 跳转指令

## ⚙️ 配置

通过环境变量配置：

```bash
PORT=3000  # 服务端口
```

## 📝 使用说明

### 创建/加入房间
- 输入自定义房间 ID 或留空自动生成
- 房间 ID 会添加到 URL，方便分享
- 示例：`http://localhost:3000?room=ABC123`

### 播放控制
- ▶️ 播放 - 所有人同步开始播放
- ⏸️ 暂停 - 所有人同步暂停
- 拖动进度条 - 所有人同步跳转

### 上传限制
- 支持格式：mp3, wav, ogg, m4a, aac, flac
- 最大文件大小：50MB
- 文件存储在 `uploads/` 目录

## 🔐 安全说明

- 文件类型验证（扩展名 + MIME 类型）
- 文件大小限制
- CORS 跨域处理
- 建议在生产环境添加认证机制

## 🌐 生产部署

### Docker 部署（推荐）

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

### Nginx 反向代理

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📄 许可证

MIT License
