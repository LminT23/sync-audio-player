FROM node:18-alpine

WORKDIR /app

# 复制 package 文件
COPY package*.json ./

# 安装依赖
RUN npm install --production
# 安装 COS SDK（如果启用了 COS）
RUN if [ "$COS_ENABLED" = "true" ]; then npm install cos-nodejs-sdk-v5; fi

# 复制项目文件
COPY . .

# 创建上传目录
RUN mkdir -p uploads

# 暴露端口
EXPOSE 3000

# 启动服务
CMD ["npm", "start"]
