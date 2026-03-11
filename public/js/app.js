// 全局状态
let socket = null;
let currentRoomId = null;
let audioElement = null;
let isPlaying = false;
let currentTime = 0;
let duration = 0;
let isDragging = false;
let syncInterval = null;

// DOM 元素
const elements = {
  roomSection: document.getElementById('roomSection'),
  currentRoomSection: document.getElementById('currentRoomSection'),
  displayRoomId: document.getElementById('displayRoomId'),
  displayUserCount: document.getElementById('displayUserCount'),
  directLink: document.getElementById('directLink'),
  quickCopyBtn: document.getElementById('quickCopyBtn'),
  changeRoomBtn: document.getElementById('changeRoomBtn'),
  audioSection: document.getElementById('audioSection'),
  playerSection: document.getElementById('playerSection'),
  currentAudioSection: document.getElementById('currentAudioSection'),
  roomIdInput: document.getElementById('roomIdInput'),
  joinRoomBtn: document.getElementById('joinRoomBtn'),
  roomInfo: document.getElementById('roomInfo'),
  currentRoomId: document.getElementById('currentRoomId'),
  userCount: document.getElementById('userCount'),
  shareLink: document.getElementById('shareLink'),
  copyLinkBtn: document.getElementById('copyLinkBtn'),
  audioUrlInput: document.getElementById('audioUrlInput'),
  loadUrlBtn: document.getElementById('loadUrlBtn'),
  uploadArea: document.getElementById('uploadArea'),
  fileInput: document.getElementById('fileInput'),
  uploadProgress: document.getElementById('uploadProgress'),
  uploadStatus: document.getElementById('uploadStatus'),
  audioFilename: document.getElementById('audioFilename'),
  audioType: document.getElementById('audioType'),
  progressContainer: document.getElementById('progressContainer'),
  progressBarFill: document.getElementById('progressBarFill'),
  progressThumb: document.getElementById('progressThumb'),
  currentTime: document.getElementById('currentTime'),
  duration: document.getElementById('duration'),
  playPauseBtn: document.getElementById('playPauseBtn'),
  iconPlay: document.querySelector('.icon-play'),
  iconPause: document.querySelector('.icon-pause'),
  syncStatus: document.getElementById('syncStatus'),
  toast: document.getElementById('toast')
};

// 初始化
document.addEventListener('DOMContentLoaded', () => {
  initAudio();
  initEventListeners();
  checkRoomFromUrl();
});

// 初始化音频
function initAudio() {
  audioElement = new Audio();
  audioElement.crossOrigin = 'anonymous';
  audioElement.preload = 'auto';
  
  audioElement.addEventListener('timeupdate', handleTimeUpdate);
  audioElement.addEventListener('loadedmetadata', handleLoadedMetadata);
  audioElement.addEventListener('ended', handleEnded);
  audioElement.addEventListener('error', (e) => {
    console.error('❌ 音频加载错误:', e);
    showToast('音频加载失败', 'error');
  });
  
  // 设置 Media Session API（支持耳机线控、锁屏控制等）
  if ('mediaSession' in navigator) {
    console.log('🎧 设置 Media Session API');
    navigator.mediaSession.setActionHandler('play', () => {
      console.log('🎧 Media Session: play');
      audioElement.play();
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      console.log('🎧 Media Session: pause');
      audioElement.pause();
    });
    navigator.mediaSession.setActionHandler('seekbackward', (details) => {
      console.log('🎧 Media Session: seekbackward', details);
      audioElement.currentTime = Math.max(0, audioElement.currentTime - (details.seekOffset || 10));
    });
    navigator.mediaSession.setActionHandler('seekforward', (details) => {
      console.log('🎧 Media Session: seekforward', details);
      audioElement.currentTime = Math.min(audioElement.duration || 0, audioElement.currentTime + (details.seekOffset || 10));
    });
    navigator.mediaSession.setActionHandler('previoustrack', () => {
      console.log('🎧 Media Session: previoustrack');
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      console.log('🎧 Media Session: nexttrack');
    });
  }
  audioElement.addEventListener('play', () => {
    console.log('▶️ 触发 play 事件（可能是耳机线控）');
    
    // 如果音频已结束，重置到开头
    if (audioElement.ended || audioElement.currentTime >= (audioElement.duration || 0) - 0.5) {
      console.log('🎵 音频已结束，重置到开头（耳机线控）');
      audioElement.currentTime = 0;
    }
    
    isPlaying = true;
    updatePlayPauseButton();
    startSyncInterval();
    
    // 同步播放给其他设备（包括耳机线控）
    if (currentRoomId && socket && socket.connected) {
      socket.emit('sync-play', {
        roomId: currentRoomId,
        currentTime: audioElement.currentTime
      });
      console.log('📤 已发送同步播放事件（来自耳机线控）');
    }
  });
  
  audioElement.addEventListener('pause', () => {
    console.log('⏸️ 触发 pause 事件（可能是耳机线控）');
    isPlaying = false;
    updatePlayPauseButton();
    stopSyncInterval();
    
    // 同步暂停给其他设备（包括耳机线控）
    if (currentRoomId && socket && socket.connected) {
      socket.emit('sync-pause', {
        roomId: currentRoomId,
        currentTime: audioElement.currentTime
      });
      console.log('📤 已发送同步暂停事件（来自耳机线控）');
    }
  });
}

// 初始化事件监听
function initEventListeners() {
  // 房间操作
  elements.joinRoomBtn.addEventListener('click', joinRoom);
  elements.roomIdInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') joinRoom();
  });
  elements.copyLinkBtn.addEventListener('click', copyShareLink);
  
  // 顶部房间操作
  elements.quickCopyBtn.addEventListener('click', quickCopyLink);
  elements.changeRoomBtn.addEventListener('click', changeRoom);
  elements.directLink.addEventListener('click', (e) => {
    e.preventDefault();
    window.open(elements.shareLink.value, '_blank', 'noopener');
  });

  // URL 加载
  elements.loadUrlBtn.addEventListener('click', loadAudioUrl);
  elements.audioUrlInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') loadAudioUrl();
  });

  // 文件上传
  elements.uploadArea.addEventListener('click', () => elements.fileInput.click());
  elements.uploadArea.addEventListener('dragover', handleDragOver);
  elements.uploadArea.addEventListener('dragleave', handleDragLeave);
  elements.uploadArea.addEventListener('drop', handleDrop);
  elements.fileInput.addEventListener('change', handleFileSelect);

  // 播放控制
  elements.playPauseBtn.addEventListener('click', togglePlayPause);

  // 进度条（鼠标）
  elements.progressContainer.addEventListener('mousedown', handleProgressStart);
  document.addEventListener('mousemove', handleProgressMove);
  document.addEventListener('mouseup', handleProgressEnd);

  // 进度条（触摸）
  elements.progressContainer.addEventListener('touchstart', handleProgressStart, { passive: false });
  document.addEventListener('touchmove', handleProgressMove, { passive: false });
  document.addEventListener('touchend', handleProgressEnd);
}

// 从 URL 检查房间 ID
function checkRoomFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const roomId = params.get('room');
  if (roomId) {
    elements.roomIdInput.value = roomId;
    joinRoom();
  }
}

// 加入房间
function joinRoom() {
  let roomId = elements.roomIdInput.value.trim();
  if (!roomId) {
    roomId = generateRoomId();
    elements.roomIdInput.value = roomId;
  }

  console.log('🚪 加入房间:', roomId);
  
  if (!socket) {
    console.log('🔌 创建新的 Socket 连接');
    socket = io();
    setupSocketListeners();
  } else {
    console.log('🔌 使用现有 Socket 连接，已连接:', socket.connected);
  }

  socket.emit('join-room', roomId);
  currentRoomId = roomId;
  
  console.log('✅ 已设置 currentRoomId:', currentRoomId);

  // 更新 URL
  const newUrl = `${window.location.pathname}?room=${roomId}`;
  window.history.pushState({ roomId }, '', newUrl);

  showToast('已加入房间', 'success');
  
  // 请求房间当前状态
  setTimeout(() => {
    if (socket && socket.connected) {
      console.log('📊 请求房间状态...');
    }
  }, 100);
}

// 生成房间 ID
function generateRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Socket 监听器
function setupSocketListeners() {
  socket.on('room-info', (data) => {
    elements.roomSection.classList.add('hidden');
    elements.currentRoomSection.classList.remove('hidden');
    elements.playerSection.classList.remove('hidden');
    elements.currentAudioSection.classList.remove('hidden');
    elements.audioSection.classList.remove('hidden');
    
    elements.currentRoomId.textContent = data.roomId;
    elements.userCount.textContent = data.userCount;
    elements.shareLink.value = `${window.location.origin}${window.location.pathname}?room=${data.roomId}`;
    
    // 更新顶部房间显示
    elements.displayRoomId.textContent = data.roomId;
    elements.displayUserCount.textContent = data.userCount;
    elements.directLink.href = `${window.location.origin}${window.location.pathname}?room=${data.roomId}`;
    
    updateSyncStatus('已连接', true);
    
    console.log('✅ 房间信息已更新:', data.roomId, '用户数:', data.userCount);
  });

  socket.on('room-state', (state) => {
    console.log('📢 收到房间状态:', state);
    if (state.audioUrl) {
      setAudioSource(state.audioUrl, state.audioType, state.filename);
      
      // 设置当前时间
      audioElement.currentTime = state.currentTime || 0;
      
      // 根据房间状态更新 UI
      if (state.isPlaying) {
        console.log('▶️ 房间状态为播放中，尝试自动播放');
        // 尝试自动播放，但处理可能的失败
        audioElement.play().then(() => {
          console.log('✅ 自动播放成功');
          isPlaying = true;
        }).catch((e) => {
          console.log('⚠️ 自动播放被阻止:', e.message);
          // 自动播放失败，设置为暂停状态
          isPlaying = false;
        }).finally(() => {
          updatePlayPauseButton();
        });
      } else {
        console.log('⏸️ 房间状态为暂停');
        isPlaying = false;
        updatePlayPauseButton();
      }
    }
  });

  socket.on('user-joined', (data) => {
    elements.userCount.textContent = data.userCount;
    elements.displayUserCount.textContent = data.userCount;
    showToast(`新用户加入 (${data.userCount}人)`, 'success');
  });

  socket.on('user-left', (data) => {
    elements.userCount.textContent = data.userCount;
    elements.displayUserCount.textContent = data.userCount;
  });

  socket.on('audio-changed', (data) => {
    console.log('📢 [AUDIO-CHANGED] 收到音频变更:', JSON.stringify(data, null, 2));
    console.log('📢 [AUDIO-CHANGED] 当前房间:', currentRoomId);
    setAudioSource(data.audioUrl, data.audioType, data.filename);
    showToast('🎵 新音频已加载，请点击播放', 'success');
  });

  socket.on('play', (data) => {
    console.log('📢 收到播放事件，当前时间:', data.currentTime, '当前是否有源:', !!audioElement.src);
    if (audioElement.src) {
      audioElement.currentTime = data.currentTime;
      audioElement.play().then(() => {
        console.log('✅ 同步播放成功');
        isPlaying = true;
        updatePlayPauseButton();
      }).catch((e) => {
        console.error('❌ 同步播放失败:', e);
        // 播放失败时也更新状态和 UI
        isPlaying = true;
        updatePlayPauseButton();
      });
    } else {
      // 如果还没有音频源，只更新状态
      console.log('⚠️ 暂无音频源，但更新播放状态');
      isPlaying = true;
      updatePlayPauseButton();
    }
  });

  socket.on('pause', (data) => {
    console.log('📢 收到暂停事件，当前时间:', data.currentTime);
    if (audioElement.src) {
      audioElement.pause();
      audioElement.currentTime = data.currentTime;
    }
    isPlaying = false;
    updatePlayPauseButton();
    console.log('⏸️ 已同步暂停，isPlaying=false');
  });

  socket.on('seek', (data) => {
    audioElement.currentTime = data.currentTime;
    updateProgressUI();
  });

  socket.on('time-update', (data) => {
    // 可选：用于严格同步，暂时不使用以避免跳动
  });

  socket.on('connect', () => {
    updateSyncStatus('已连接', true);
  });

  socket.on('disconnect', () => {
    updateSyncStatus('断开连接', false);
  });

  socket.on('connect_error', (error) => {
    updateSyncStatus('连接失败', false);
    showToast('连接服务器失败', 'error');
  });
}

// 设置音频源
function setAudioSource(url, type, filename) {
  console.log('🎵 设置音频源:', { url: url.substring(0, 50) + '...', type, filename });
  
  audioElement.crossOrigin = 'anonymous';
  audioElement.preload = 'auto';
  audioElement.src = url;
  audioElement.load();
  
  // 显示当前音频信息
  if (elements.currentAudioSection) {
    elements.currentAudioSection.classList.remove('hidden');
  }
  if (elements.audioFilename) {
    elements.audioFilename.textContent = filename || '在线音频';
  }
  if (elements.audioType) {
    elements.audioType.textContent = type === 'upload' ? '上传文件' : '在线链接';
  }
  
  // 启用播放按钮
  if (elements.playPauseBtn) {
    elements.playPauseBtn.disabled = false;
  }
  
  console.log('✅ 音频元素已设置，开始加载...');
  
  // 更新 Media Session 元数据（支持耳机线控、锁屏显示）
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: filename || '在线音频',
      artist: '同步音频播放器',
      album: '多人同步房间',
      artwork: [
        { src: 'https://via.placeholder.com/96x96?text=🎵', sizes: '96x96', type: 'image/png' },
        { src: 'https://via.placeholder.com/128x128?text=🎵', sizes: '128x128', type: 'image/png' },
        { src: 'https://via.placeholder.com/192x192?text=🎵', sizes: '192x192', type: 'image/png' }
      ]
    });
    console.log('🎧 Media Session 元数据已更新');
  }
  
  // 监听加载成功
  audioElement.addEventListener('loadeddata', () => {
    console.log('✅ 音频加载成功！');
  }, { once: true });
  
  // 监听加载失败
  audioElement.addEventListener('error', (e) => {
    console.error('❌ 音频加载失败:', e);
    showToast('音频加载失败，请检查控制台', 'error');
  }, { once: true });
}

// 加载音频 URL
function loadAudioUrl() {
  const url = elements.audioUrlInput.value.trim();
  if (!url) {
    showToast('请输入音频 URL', 'error');
    return;
  }

  if (!currentRoomId || !socket) {
    showToast('请先加入房间', 'error');
    return;
  }

  // 设置本地音频源
  setAudioSource(url, 'url', url);
  
  // 通知房间内所有人
  socket.emit('set-audio', {
    roomId: currentRoomId,
    audioUrl: url,
    audioType: 'url',
    filename: url
  });
}

// 文件上传处理
function handleDragOver(e) {
  e.preventDefault();
  elements.uploadArea.classList.add('dragover');
}

function handleDragLeave(e) {
  e.preventDefault();
  elements.uploadArea.classList.remove('dragover');
}

function handleDrop(e) {
  e.preventDefault();
  elements.uploadArea.classList.remove('dragover');
  
  const files = e.dataTransfer.files;
  if (files.length > 0) {
    uploadFile(files[0]);
  }
}

function handleFileSelect(e) {
  const files = e.target.files;
  if (files.length > 0) {
    uploadFile(files[0]);
  }
}

// 上传文件
function uploadFile(file) {
  if (!currentRoomId || !socket) {
    showToast('请先加入房间', 'error');
    return;
  }

  // 验证文件类型
  const allowedTypes = ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/flac'];
  const ext = file.name.split('.').pop().toLowerCase();
  const allowedExts = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'];
  
  if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
    showToast('不支持的文件格式', 'error');
    return;
  }

  // 验证文件大小 (50MB)
  if (file.size > 50 * 1024 * 1024) {
    showToast('文件大小不能超过 50MB', 'error');
    return;
  }

  const formData = new FormData();
  formData.append('audio', file);

  elements.uploadProgress.classList.remove('hidden');
  elements.uploadStatus.textContent = '';

  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/upload', true);

  xhr.upload.addEventListener('progress', (e) => {
    if (e.lengthComputable && elements.uploadProgress) {
      const percent = (e.loaded / e.total) * 100;
      const progressBar = elements.uploadProgress.querySelector('.progress-bar-fill');
      const progressText = elements.uploadProgress.querySelector('.progress-text');
      if (progressBar) progressBar.style.width = `${percent}%`;
      if (progressText) progressText.textContent = `上传中 ${Math.round(percent)}%`;
    }
  });

  xhr.addEventListener('load', () => {
    elements.uploadProgress.classList.add('hidden');
    
    if (xhr.status === 200) {
      const response = JSON.parse(xhr.responseText);
      
      // 设置音频源（本地）
      setAudioSource(response.url, 'upload', response.filename);
      
      // 通知房间内所有人有新音频
      socket.emit('set-audio', {
        roomId: currentRoomId,
        audioUrl: response.url,
        audioType: 'upload',
        filename: response.filename
      });
      
      elements.uploadStatus.className = 'status success';
      elements.uploadStatus.textContent = '上传成功！';
    } else {
      const error = JSON.parse(xhr.responseText);
      elements.uploadStatus.className = 'status error';
      elements.uploadStatus.textContent = error.error || '上传失败';
      showToast('上传失败', 'error');
    }
  });

  xhr.addEventListener('error', () => {
    elements.uploadProgress.classList.add('hidden');
    elements.uploadStatus.className = 'status error';
    elements.uploadStatus.textContent = '网络错误';
    showToast('上传失败', 'error');
  });

  xhr.send(formData);
}

// 播放/暂停
function togglePlayPause() {
  if (!audioElement.src) return;
  
  // 检查是否已加入房间
  if (!currentRoomId || !socket || !socket.connected) {
    console.error('❌ 未连接到房间，无法同步播放');
    showToast('请先加入房间', 'error');
    return;
  }

  if (isPlaying) {
    audioElement.pause();
    // 同步暂停给所有人
    socket.emit('sync-pause', {
      roomId: currentRoomId,
      currentTime: audioElement.currentTime
    });
    console.log('⏸️ 已同步暂停');
  } else {
    // 如果音频已经播放结束，重置到开头
    if (audioElement.ended || audioElement.currentTime >= audioElement.duration - 0.5) {
      console.log('🎵 音频已结束，重置到开头');
      audioElement.currentTime = 0;
    }
    
    console.log('▶️ 开始播放，当前时间:', audioElement.currentTime, '房间:', currentRoomId);
    
    audioElement.play().then(() => {
      console.log('✅ 播放成功');
    }).catch((e) => {
      console.error('❌ 播放失败:', e);
    });
    
    // 同步播放给所有人
    socket.emit('sync-play', {
      roomId: currentRoomId,
      currentTime: audioElement.currentTime
    });
    console.log('📤 已发送同步播放事件');
  }
}

// 更新播放按钮
function updatePlayPauseButton() {
  if (isPlaying) {
    elements.iconPlay.classList.add('hidden');
    elements.iconPause.classList.remove('hidden');
  } else {
    elements.iconPlay.classList.remove('hidden');
    elements.iconPause.classList.add('hidden');
  }
}

// 进度条处理
function handleProgressStart(e) {
  e.preventDefault();
  isDragging = true;
  updateProgressFromEvent(e);
}

function handleProgressMove(e) {
  if (!isDragging) return;
  e.preventDefault();
  updateProgressFromEvent(e);
}

function handleProgressEnd(e) {
  if (!isDragging) return;
  isDragging = false;
  
  if (currentRoomId && socket && duration > 0) {
    socket.emit('sync-seek', {
      roomId: currentRoomId,
      currentTime: audioElement.currentTime
    });
  }
}

function updateProgressFromEvent(e) {
  if (!duration) return;

  const rect = elements.progressContainer.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const percent = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  
  currentTime = percent * duration;
  audioElement.currentTime = currentTime;
  updateProgressUI();
}

// 时间更新
function handleTimeUpdate() {
  if (!isDragging) {
    currentTime = audioElement.currentTime;
    updateProgressUI();
  }
}

function handleLoadedMetadata() {
  duration = audioElement.duration;
  elements.duration.textContent = formatTime(duration);
}

function handleEnded() {
  isPlaying = false;
  updatePlayPauseButton();
  stopSyncInterval();
  
  console.log('⏹️ 音频播放结束，当前时间:', audioElement.currentTime);
  
  // 同步暂停给所有人
  if (currentRoomId && socket) {
    socket.emit('sync-pause', {
      roomId: currentRoomId,
      currentTime: audioElement.currentTime
    });
  }
}

// 更新进度 UI
function updateProgressUI() {
  if (!duration) return;
  
  const percent = (currentTime / duration) * 100;
  elements.progressBarFill.style.width = `${percent}%`;
  elements.progressThumb.style.left = `${percent}%`;
  elements.currentTime.textContent = formatTime(currentTime);
}

// 同步间隔
function startSyncInterval() {
  stopSyncInterval();
  syncInterval = setInterval(() => {
    if (currentRoomId && socket && isPlaying) {
      socket.emit('sync-time', {
        roomId: currentRoomId,
        currentTime: audioElement.currentTime
      });
    }
  }, 1000);
}

function stopSyncInterval() {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
}

// 复制分享链接
function copyShareLink() {
  elements.shareLink.select();
  document.execCommand('copy');
  showToast('链接已复制', 'success');
}

// 快速复制链接（顶部按钮）
function quickCopyLink() {
  const link = `${window.location.origin}${window.location.pathname}?room=${currentRoomId}`;
  const tempInput = document.createElement('input');
  tempInput.value = link;
  document.body.appendChild(tempInput);
  tempInput.select();
  document.execCommand('copy');
  document.body.removeChild(tempInput);
  
  showToast('房间链接已复制', 'success');
  
  // 动画反馈
  const originalText = elements.quickCopyBtn.textContent;
  elements.quickCopyBtn.textContent = '✅ 已复制';
  setTimeout(() => {
    elements.quickCopyBtn.textContent = originalText;
  }, 2000);
}

// 更换房间
function changeRoom() {
  if (socket) {
    socket.disconnect();
  }
  
  currentRoomId = null;
  isPlaying = false;
  currentTime = 0;
  duration = 0;
  
  elements.currentRoomSection.classList.add('hidden');
  elements.roomSection.classList.remove('hidden');
  elements.playerSection.classList.add('hidden');
  elements.currentAudioSection.classList.add('hidden');
  elements.usersSection.classList.add('hidden');
  elements.audioSection.classList.add('hidden');
  
  elements.roomIdInput.value = '';
  elements.roomIdInput.focus();
  
  showToast('请输入新房间 ID', 'success');
  
  // 清除 URL 参数
  const newUrl = window.location.pathname;
  window.history.pushState({}, '', newUrl);
}

// 更新同步状态
function updateSyncStatus(text, connected) {
  const indicator = elements.syncStatus.querySelector('.sync-indicator');
  const statusText = elements.syncStatus.querySelector('.sync-text');
  
  statusText.textContent = text;
  if (connected) {
    indicator.classList.add('connected');
  } else {
    indicator.classList.remove('connected');
  }
}

// 格式化时间
function formatTime(seconds) {
  if (isNaN(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// Toast 提示
function showToast(message, type = '') {
  elements.toast.textContent = message;
  elements.toast.className = `toast ${type} show`;
  
  setTimeout(() => {
    elements.toast.classList.remove('show');
  }, 3000);
}

// 页面可见性变化处理
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    // 页面隐藏时可以选择暂停
  } else {
    // 页面显示时恢复
  }
});

// 防止页面卸载时未清理
window.addEventListener('beforeunload', () => {
  if (socket) {
    socket.disconnect();
  }
  stopSyncInterval();
});
