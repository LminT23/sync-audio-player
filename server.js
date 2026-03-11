const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// 配置
const PORT = process.env.PORT || 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');

// 确保上传目录存在
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// 配置文件上传
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB 限制
  fileFilter: (req, file, cb) => {
    const allowedTypes = /mp3|wav|ogg|m4a|aac|flac/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname || mimetype) {
      cb(null, true);
    } else {
      cb(new Error('只支持音频文件：mp3, wav, ogg, m4a, aac, flac'));
    }
  }
});

// 房间状态管理
const rooms = new Map();

// 文件存储管理
const FILE_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 小时
const MAX_TOTAL_SIZE_BYTES = 500 * 1024 * 1024; // 500MB 总限制

// 腾讯云 COS 配置
const COS_ENABLED = process.env.COS_ENABLED === 'true';
const COS_SECRET_ID = process.env.TENCENT_COS_SECRET_ID;
const COS_SECRET_KEY = process.env.TENCENT_COS_SECRET_KEY;
const COS_REGION = process.env.TENCENT_COS_REGION;
const COS_BUCKET = process.env.TENCENT_COS_BUCKET;
const COS_DIR = 'music-sync-player'; // COS 存储目录

let cos = null;
if (COS_ENABLED && COS_SECRET_ID && COS_SECRET_KEY && COS_REGION && COS_BUCKET) {
  try {
    const COS = require('cos-nodejs-sdk-v5');
    cos = new COS({
      SecretId: COS_SECRET_ID,
      SecretKey: COS_SECRET_KEY
    });
    console.log('☁️  腾讯云 COS 云存储已启用');
    console.log(`📦 存储桶：${COS_BUCKET} (${COS_REGION})`);
  } catch (e) {
    console.log('⚠️  COS SDK 未安装，使用本地存储');
  }
} else {
  console.log('📁 使用本地存储（未配置 COS）');
}

// 检查并清理过期文件
function cleanupExpiredFiles() {
  const now = Date.now();
  
  if (!fs.existsSync(UPLOAD_DIR)) return;
  
  fs.readdir(UPLOAD_DIR, (err, files) => {
    if (err) return;
    
    files.forEach(file => {
      const filePath = path.join(UPLOAD_DIR, file);
      fs.stat(filePath, (err, stats) => {
        if (err) return;
        
        // 检查文件是否过期
        if (stats.isFile() && (now - stats.mtimeMs) > FILE_MAX_AGE_MS) {
          fs.unlink(filePath, (err) => {
            if (err) return;
            console.log(`🗑️  清理过期文件：${file}`);
          });
        }
      });
    });
  });
}

// 检查总大小是否超限
function checkTotalSize() {
  if (!fs.existsSync(UPLOAD_DIR)) return { size: 0, ok: true };
  
  let totalSize = 0;
  const files = fs.readdirSync(UPLOAD_DIR);
  files.forEach(file => {
    const filePath = path.join(UPLOAD_DIR, file);
    try {
      const stats = fs.statSync(filePath);
      if (stats.isFile()) {
        totalSize += stats.size;
      }
    } catch (e) {}
  });
  
  return {
    size: totalSize,
    sizeMB: (totalSize / 1024 / 1024).toFixed(2),
    ok: totalSize < MAX_TOTAL_SIZE_BYTES,
    usagePercent: ((totalSize / MAX_TOTAL_SIZE_BYTES) * 100).toFixed(2)
  };
}

// 每 30 分钟清理一次过期文件
setInterval(cleanupExpiredFiles, 30 * 60 * 1000);
console.log('📦 文件自动清理已启用（24 小时过期，500MB 限制）');

// 每 10 分钟清理一次空房间
setInterval(() => {
  let cleanedCount = 0;
  rooms.forEach((room, roomId) => {
    if (room.users.length === 0) {
      rooms.delete(roomId);
      cleanedCount++;
      console.log(`🧹 清理空房间：${roomId}`);
    }
  });
  if (cleanedCount > 0) {
    console.log(`✅ 共清理 ${cleanedCount} 个空房间`);
  }
}, 10 * 60 * 1000);
console.log('🧹 空房间自动清理已启用（10 分钟检查）');

// 静态文件服务（禁用缓存用于开发）
app.use(express.static(path.join(__dirname, 'public'), {
  etag: true,
  lastModified: true,
  setHeaders: (res, path) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
}));
app.use('/uploads', express.static(UPLOAD_DIR));

// API 路由 - 存储状态查询
app.get('/api/storage-status', (req, res) => {
  if (COS_ENABLED && cos) {
    res.json({
      ok: true,
      type: 'cos',
      message: '云存储已启用',
      bucket: COS_BUCKET,
      region: COS_REGION
    });
  } else {
    const sizeCheck = checkTotalSize();
    res.json({
      ok: sizeCheck.ok,
      type: 'local',
      usedMB: sizeCheck.sizeMB,
      limitMB: 500,
      usagePercent: sizeCheck.usagePercent,
      fileCount: fs.readdirSync(UPLOAD_DIR).filter(f => 
        fs.statSync(path.join(UPLOAD_DIR, f)).isFile()
      ).length
    });
  }
});

// 上传文件到 COS
function uploadToCOS(filePath, key) {
  return new Promise((resolve, reject) => {
    if (!cos) {
      reject(new Error('COS 未启用'));
      return;
    }
    
    const fs = require('fs');
    const fileContent = fs.readFileSync(filePath);
    
    cos.putObject({
      Bucket: COS_BUCKET,
      Region: COS_REGION,
      Key: `${COS_DIR}/${key}`,
      Body: fileContent
    }, (err, data) => {
      if (err) {
        reject(err);
      } else {
        resolve(data);
      }
    });
  });
}

// 从 COS 获取签名 URL
function getCosSignUrl(key) {
  return new Promise((resolve, reject) => {
    if (!cos) {
      reject(new Error('COS 未启用'));
      return;
    }
    
    cos.getObjectUrl({
      Bucket: COS_BUCKET,
      Region: COS_REGION,
      Key: `${COS_DIR}/${key}`,
      Expires: 604800 // 7 天
    }, (err, data) => {
      if (err) {
        reject(err);
      } else {
        resolve(data.Url);
      }
    });
  });
}

// 从 COS 删除文件
function deleteFromCOS(key) {
  return new Promise((resolve, reject) => {
    if (!cos) {
      reject(new Error('COS 未启用'));
      return;
    }
    
    cos.deleteObject({
      Bucket: COS_BUCKET,
      Region: COS_REGION,
      Key: `${COS_DIR}/${key}`
    }, (err, data) => {
      if (err) {
        reject(err);
      } else {
        resolve(data);
      }
    });
  });
}

app.post('/api/upload', upload.single('audio'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '未上传文件' });
  }
  
  try {
    const fileKey = `${req.file.filename}`;
    let publicUrl;
    
    // 如果启用了 COS，上传到云端
    if (COS_ENABLED && cos) {
      console.log(`☁️  上传到 COS：${req.file.originalname}`);
      
      // 上传到 COS
      await uploadToCOS(req.file.path, fileKey);
      console.log(`✅ COS 上传成功`);
      
      // 获取签名 URL
      publicUrl = await getCosSignUrl(fileKey);
      console.log(`🔗 访问链接：${publicUrl}`);
      
      // 删除本地临时文件
      fs.unlink(req.file.path, () => {});
      
      console.log(`📤 文件已上传到 COS：${req.file.originalname} (${(req.file.size / 1024 / 1024).toFixed(2)}MB)`);
      
      res.json({
        success: true,
        url: publicUrl,
        filename: req.file.originalname,
        size: req.file.size,
        storage: {
          type: 'cos',
          bucket: COS_BUCKET,
          region: COS_REGION
        }
      });
    } else {
      // 使用本地存储
      const sizeCheck = checkTotalSize();
      if (!sizeCheck.ok) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ 
          error: '存储空间不足',
          message: `当前存储使用 ${sizeCheck.sizeMB}MB (限制 500MB)`,
          usagePercent: sizeCheck.usagePercent
        });
      }
      
      publicUrl = `/uploads/${fileKey}`;
      console.log(`📤 文件上传（本地）：${req.file.originalname} (${(req.file.size / 1024 / 1024).toFixed(2)}MB)`);
      console.log(`📊 存储使用：${sizeCheck.sizeMB}MB / 500MB (${sizeCheck.usagePercent}%)`);
      
      res.json({
        success: true,
        url: publicUrl,
        filename: req.file.originalname,
        size: req.file.size,
        storage: {
          type: 'local',
          used: sizeCheck.sizeMB,
          limit: 500,
          percent: sizeCheck.usagePercent
        }
      });
    }
  } catch (error) {
    console.error('❌ 上传失败:', error);
    fs.unlink(req.file.path, () => {});
    res.status(500).json({
      error: '上传失败',
      message: error.message
    });
  }
});

// 主页
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Socket.IO 连接处理
io.on('connection', (socket) => {
  console.log(`用户连接：${socket.id}`);

  // 加入房间
  socket.on('join-room', (roomId) => {
    socket.join(roomId);
    
    if (!rooms.has(roomId)) {
      rooms.set(roomId, {
        users: [],
        currentState: {
          isPlaying: false,
          currentTime: 0,
          audioUrl: null,
          audioType: 'url', // 'url' or 'upload'
          filename: null
        }
      });
    }
    
    const room = rooms.get(roomId);
    room.users.push(socket.id);
    
    // 发送当前房间状态给新用户
    console.log(`📊 发送房间状态给新用户 ${socket.id}:`, room.currentState);
    socket.emit('room-state', room.currentState);
    
    // 通知其他人有新用户加入
    socket.to(roomId).emit('user-joined', {
      userId: socket.id,
      userCount: room.users.length
    });
    
    socket.emit('room-info', {
      roomId,
      userCount: room.users.length
    });
    
    console.log(`✅ 用户 ${socket.id} 加入房间 ${roomId} 完成`);
  });

  // 同步播放状态
  socket.on('sync-play', (data) => {
    try {
      if (!data || !data.roomId) {
        console.error('❌ [SYNC-PLAY] 无效的数据:', data);
        return;
      }
      const { roomId, currentTime } = data;
      const room = rooms.get(roomId);
      if (room) {
        room.currentState.isPlaying = true;
        room.currentState.currentTime = currentTime;
        socket.to(roomId).emit('play', { currentTime });
        console.log(`▶️ [SYNC-PLAY] 房间 ${roomId} 播放同步`);
      }
    } catch (err) {
      console.error('❌ [SYNC-PLAY] 错误:', err.message);
    }
  });

  // 同步暂停状态
  socket.on('sync-pause', (data) => {
    try {
      if (!data || !data.roomId) {
        console.error('❌ [SYNC-PAUSE] 无效的数据:', data);
        return;
      }
      const { roomId, currentTime } = data;
      const room = rooms.get(roomId);
      if (room) {
        room.currentState.isPlaying = false;
        room.currentState.currentTime = currentTime;
        socket.to(roomId).emit('pause', { currentTime });
        console.log(`⏸️ [SYNC-PAUSE] 房间 ${roomId} 暂停同步`);
      }
    } catch (err) {
      console.error('❌ [SYNC-PAUSE] 错误:', err.message);
    }
  });

  // 同步进度跳转
  socket.on('sync-seek', (data) => {
    try {
      if (!data || !data.roomId) {
        console.error('❌ [SYNC-SEEK] 无效的数据:', data);
        return;
      }
      const { roomId, currentTime } = data;
      const room = rooms.get(roomId);
      if (room) {
        room.currentState.currentTime = currentTime;
        socket.to(roomId).emit('seek', { currentTime });
        console.log(`⏩ [SYNC-SEEK] 房间 ${roomId} 进度同步: ${currentTime}`);
      }
    } catch (err) {
      console.error('❌ [SYNC-SEEK] 错误:', err.message);
    }
  });

  // 设置音频源（URL 或上传）
  socket.on('set-audio', (data) => {
    const { roomId, audioUrl, audioType, filename } = data;
    const room = rooms.get(roomId);
    
    console.log(`📢 [SET-AUDIO] 收到音频设置请求 - 房间：${roomId}, 文件：${filename}`);
    console.log(`📢 [SET-AUDIO] 房间状态:`, room ? '存在' : '不存在');
    if (room) {
      console.log(`📢 [SET-AUDIO] 房间内用户数：${room.users.length}`);
      console.log(`📢 [SET-AUDIO] 广播 audio-changed 事件`);
      
      room.currentState.audioUrl = audioUrl;
      room.currentState.audioType = audioType;
      room.currentState.filename = filename;
      room.currentState.isPlaying = false;
      room.currentState.currentTime = 0;
      
      io.to(roomId).emit('audio-changed', {
        audioUrl,
        audioType,
        filename
      });
      
      console.log(`✅ [SET-AUDIO] 广播完成`);
    } else {
      console.error(`❌ [SET-AUDIO] 房间不存在：${roomId}`);
    }
  });

  // 定时同步（用于保持多设备同步）
  socket.on('sync-time', (data) => {
    const { roomId, currentTime } = data;
    const room = rooms.get(roomId);
    if (room && room.currentState.isPlaying) {
      // 只广播给其他人，不发送给发送者
      socket.to(roomId).emit('time-update', { currentTime });
    }
  });

  // 断开连接
  socket.on('disconnect', () => {
    console.log(`用户断开：${socket.id}`);
    
    rooms.forEach((room, roomId) => {
      const index = room.users.indexOf(socket.id);
      if (index > -1) {
        room.users.splice(index, 1);
        socket.to(roomId).emit('user-left', {
          userId: socket.id,
          userCount: room.users.length
        });
        
        // 如果房间为空，清理房间
        if (room.users.length === 0) {
          rooms.delete(roomId);
        }
      }
    });
  });
});

server.listen(PORT, () => {
  console.log(`🎵 音频同步播放器运行在 http://localhost:${PORT}`);
  console.log(`📁 上传目录：${UPLOAD_DIR}`);
});
