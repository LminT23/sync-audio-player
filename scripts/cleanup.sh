#!/bin/bash

# 音频文件自动清理脚本
# 功能：清理上传超过 24 小时的文件，保持磁盘空间充足

UPLOAD_DIR="/root/.openclaw/workspace/music/uploads"
MAX_AGE_HOURS=24
MAX_DISK_USAGE_PERCENT=80
LOG_FILE="/root/.openclaw/workspace/music/logs/cleanup.log"

# 创建日志目录
mkdir -p "$(dirname "$LOG_FILE")"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

log "========== 开始清理任务 =========="

# 检查上传目录是否存在
if [ ! -d "$UPLOAD_DIR" ]; then
    log "错误：上传目录不存在 $UPLOAD_DIR"
    exit 1
fi

# 获取当前磁盘使用率
DISK_USAGE=$(df "$UPLOAD_DIR" | tail -1 | awk '{print $5}' | sed 's/%//')
log "当前磁盘使用率：${DISK_USAGE}%"

# 如果磁盘使用率超过阈值，清理更旧的文件
if [ "$DISK_USAGE" -gt "$MAX_DISK_USAGE_PERCENT" ]; then
    log "警告：磁盘使用率超过 ${MAX_DISK_USAGE_PERCENT}%，清理 12 小时前的文件"
    CLEAN_AGE_HOURS=12
else
    CLEAN_AGE_HOURS=$MAX_AGE_HOURS
fi

# 统计清理前的文件数量和大小
BEFORE_COUNT=$(find "$UPLOAD_DIR" -type f -name "*.mp3" -o -name "*.wav" -o -name "*.ogg" -o -name "*.m4a" -o -name "*.aac" -o -name "*.flac" | wc -l)
BEFORE_SIZE=$(du -sh "$UPLOAD_DIR" 2>/dev/null | cut -f1)
log "清理前：${BEFORE_COUNT} 个文件，总大小 ${BEFORE_SIZE}"

# 查找并删除过期文件
DELETED_COUNT=0
DELETED_SIZE=0

while IFS= read -r file; do
    if [ -f "$file" ]; then
        FILE_SIZE=$(stat -c%s "$file" 2>/dev/null || echo 0)
        rm -f "$file"
        DELETED_COUNT=$((DELETED_COUNT + 1))
        DELETED_SIZE=$((DELETED_SIZE + FILE_SIZE))
        log "删除：$(basename "$file")"
    fi
done < <(find "$UPLOAD_DIR" -type f \( -name "*.mp3" -o -name "*.wav" -o -name "*.ogg" -o -name "*.m4a" -o -name "*.aac" -o -name "*.flac" \) -mmin +$((CLEAN_AGE_HOURS * 60)))

# 转换删除大小为人类可读格式
if [ "$DELETED_SIZE" -gt 1048576 ]; then
    DELETED_SIZE_HUMAN="$((DELETED_SIZE / 1048576))MB"
elif [ "$DELETED_SIZE" -gt 1024 ]; then
    DELETED_SIZE_HUMAN="$((DELETED_SIZE / 1024))KB"
else
    DELETED_SIZE_HUMAN="${DELETED_SIZE}B"
fi

# 统计清理后的文件数量和大小
AFTER_COUNT=$(find "$UPLOAD_DIR" -type f -name "*.mp3" -o -name "*.wav" -o -name "*.ogg" -o -name "*.m4a" -o -name "*.aac" -o -name "*.flac" | wc -l)
AFTER_SIZE=$(du -sh "$UPLOAD_DIR" 2>/dev/null | cut -f1)

log "清理后：${AFTER_COUNT} 个文件，总大小 ${AFTER_SIZE}"
log "本次清理：${DELETED_COUNT} 个文件，释放空间 ${DELETED_SIZE_HUMAN}"
log "========== 清理任务完成 =========="
log ""
