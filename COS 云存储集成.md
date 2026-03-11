# ☁️ 腾讯云 COS 云存储集成

## 🎉 功能特性

### 已实现
- ✅ **自动上传到 COS** - 文件直接存储到云端
- ✅ **获取签名 URL** - 7 天有效期的访问链接
- ✅ **本地临时文件清理** - 上传后自动删除本地文件
- ✅ **双模式支持** - COS 不可用时自动降级到本地存储
- ✅ **存储状态查询 API** - 实时查看存储类型和状态

### 优势对比

| 特性 | 本地存储 | COS 云存储 |
|------|---------|-----------|
| 存储容量 | 500MB 限制 | 几乎无限 |
| 文件保存 | 24 小时 | 可配置（默认 7 天 URL） |
| 访问速度 | 内网快 | CDN 加速（可选） |
| 数据备份 | ❌ | ✅ 云端冗余 |
| 成本 | 免费 | 约 0.13 元/GB/月 |
| 适用场景 | 测试/小文件 | 生产环境 |

---

## 📋 配置步骤

### 步骤 1：创建腾讯云存储桶

1. 登录 [腾讯云控制台](https://console.cloud.tencent.com)
2. 进入「对象存储 (COS)」
3. 点击「创建存储桶」
4. 配置：
   - **名称**：自定义（如 `music-audio-1250000000`）
   - **地域**：选择最近的（如广州、上海）
   - **访问权限**：私有读写
5. 点击「确认」

### 步骤 2：获取 API 密钥

1. 进入「访问管理」>「API 密钥管理」
2. 点击「新建密钥」
3. 复制 `SecretId` 和 `SecretKey`

### 步骤 3：配置环境变量

在项目根目录创建 `.env` 文件：

```bash
cd /root/.openclaw/workspace/music
cp .env.example .env
nano .env
```

编辑 `.env` 文件：

```bash
# 启用 COS
COS_ENABLED=true

# 腾讯云凭证
TENCENT_COS_SECRET_ID=AKIDxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TENCENT_COS_SECRET_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# 存储桶信息
TENCENT_COS_REGION=ap-guangzhou
TENCENT_COS_BUCKET=music-audio-1250000000
```

### 步骤 4：重新构建并启动

```bash
cd /root/.openclaw/workspace/music
docker compose down
docker compose build --no-cache
docker compose up -d
```

### 步骤 5：验证配置

```bash
# 查看日志
docker logs sync-audio-player | grep "COS"

# 应该看到：
# ☁️  腾讯云 COS 云存储已启用
# 📦 存储桶：music-audio-1250000000 (ap-guangzhou)
```

---

## 🧪 测试上传

### 方法 1：通过 Web 界面

1. 访问 `http://106.53.132.155:3000`
2. 加入房间
3. 上传音频文件
4. 查看返回的 URL（应该是 COS 链接）

### 方法 2：通过 API

```bash
# 查询存储状态
curl http://106.53.132.155:3000/api/storage-status

# COS 启用时返回：
{
  "ok": true,
  "type": "cos",
  "bucket": "music-audio-1250000000",
  "region": "ap-guangzhou"
}
```

---

## 📊 费用估算

### 存储费用
- 单价：0.13 元/GB/月
- 示例：10GB/月 = 1.3 元

### 流量费用
- 外网流量：0.5 元/GB
- 内网流量：免费
- CDN 流量：0.2-0.3 元/GB（需配置 CDN）

### 请求费用
- 写请求：0.01 元/万次
- 读请求：0.01 元/万次

### 月度示例
假设每天：
- 上传 10 个文件（5MB/个）= 50MB/天
- 下载 100 次（5MB/次）= 500MB/天

**月度费用：**
- 存储：1.5GB × 0.13 = 0.20 元
- 下载流量：15GB × 0.5 = 7.5 元
- 请求：(300+3000)/10000 × 0.01 = 0.03 元
- **总计：约 7.73 元/月**

---

## 🔧 高级配置

### 1. 配置 CDN 加速

在 COS 控制台绑定自定义域名：

```bash
# .env 添加
COS_DOMAIN=cdn.your-domain.com
COS_PROTOCOL=https
```

### 2. 调整文件保存时间

修改 `server.js` 中的 URL 过期时间：

```javascript
cos.getObjectUrl({
  // ...
  Expires: 604800 // 7 天（秒）
}, ...)
```

### 3. 自动清理 COS 文件

添加定时任务清理过期文件：

```javascript
// 每 24 小时清理一次
setInterval(async () => {
  // 列出 COS_DIR 下的所有文件
  // 删除超过 24 小时的文件
}, 24 * 60 * 60 * 1000);
```

---

## 🚨 故障排查

### 问题 1：COS 未启用

**症状：** 日志显示"使用本地存储"

**解决：**
```bash
# 检查 .env 文件
cat .env | grep COS_ENABLED

# 确保 COS_ENABLED=true
# 重启服务
docker compose restart
```

### 问题 2：上传失败

**症状：** 提示"COS 上传失败"

**解决：**
```bash
# 检查凭证
docker exec sync-audio-player env | grep TENCENT_COS

# 测试 COS 连接
docker exec sync-audio-player node -e "
  const COS = require('cos-nodejs-sdk-v5');
  const cos = new COS({
    SecretId: process.env.TENCENT_COS_SECRET_ID,
    SecretKey: process.env.TENCENT_COS_SECRET_KEY
  });
  cos.getBucket({
    Bucket: process.env.TENCENT_COS_BUCKET,
    Region: process.env.TENCENT_COS_REGION
  }, (err, data) => {
    console.log(err || '连接成功');
  });
"
```

### 问题 3：权限错误

**症状：** 提示"AccessDenied"

**解决：**
1. 检查存储桶权限是否为"私有读写"
2. 检查 API 密钥是否有 COS 操作权限
3. 在 CAM 控制台添加 COS 相关权限

---

## 📈 监控与统计

### 查看存储使用量

```bash
# 通过 API
curl http://106.53.132.155:3000/api/storage-status
```

### 腾讯云控制台

访问：https://console.cloud.tencent.com/cos/bucket

查看：
- 存储用量
- 流量统计
- 请求次数

---

## 🔐 安全建议

1. **使用子账号密钥** - 不要使用主账号密钥
2. **限制密钥权限** - 只授予 COS 操作权限
3. **定期轮换密钥** - 每 3-6 个月更换
4. **不要泄露密钥** - 不要提交到 Git
5. **启用日志审计** - 记录所有 COS 操作

---

## 📞 技术支持

**腾讯云文档：**
- COS 产品文档：https://cloud.tencent.com/document/product/436
- SDK 文档：https://cloud.tencent.com/document/product/436/8629
- 价格计算器：https://cloud.tencent.com/document/product/436/6239

**项目文档：**
- `COS 配置指南.md` - 凭证获取指南
- `存储管理说明.md` - 完整存储策略

---

配置完成后告诉我，我会帮你测试！🚀
