# SixtyWorlds 文件上传逻辑详解

## 📋 概述

SixtyWorlds 使用**预签名 URL (Presigned URL)** 模式上传 GLB 模型文件和预览图。这种方式让客户端直接上传到 S3（或本地存储），减轻服务器压力。

---

## 🏗️ 架构对比

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           两种部署模式对比                                     │
└─────────────────────────────────────────────────────────────────────────────┘

【云端部署 (AWS Serverless)】

  前端 (tour.html)                    AWS Lambda                    AWS S3
       │                                  │                            │
       │  1. POST /api/uploadWorld        │                            │
       │  ─────────────────────────────▶  │                            │
       │                                  │                            │
       │                                  │  2. 写入 DynamoDB          │
       │                                  │  3. 生成预签名 URL         │
       │                                  │                            │
       │  4. 返回 {paURL_preview,         │                            │
       │           paURL_model, serial}   │                            │
       │  ◀─────────────────────────────  │                            │
       │                                  │                            │
       │  5. PUT 预览图 ▶────────────────────────────────────────────▶│
       │  6. PUT 模型文件 ▶───────────────────────────────────────────▶│
       │                                                           │


【本地部署 (Local Mode)】

  前端 (tour.html)                    local-api.js                  本地文件系统
       │                                  │                            │
       │  1. POST /api/uploadWorld        │                            │
       │  ─────────────────────────────▶  │                            │
       │                                  │                            │
       │                                  │  2. 写入 JSON 文件         │
       │                                  │     (local-db/worlds.json) │
       │                                  │                            │
       │  3. 返回 {paURL_preview,         │                            │
       │           paURL_model, serial}   │                            │
       │  ◀─────────────────────────────  │                            │
       │                                  │                            │
       │  4. PUT /local-upload/...  ▶─────────────────────────────────▶│
       │                                  │                            │
       │                                  │     保存到 local-s3/       │
       │                                  │     (previews/models)      │

```

---

## 🔄 上传流程详解

### 第一步：收集元数据

**位置**: `public/ui.js` → `createConfigUI()`

用户在 Edit Mode 填写表单：
- Model Name (模型名称)
- Author Name (作者名)  
- Keywords (关键词)

### 第二步：调用上传函数

**位置**: `public/upload.js`

```javascript
export async function uploadWorld(author_UID, formData, blobUrl) {
  // 1. 整理配置信息
  let config = fetchConfigFromUI(author_UID, formData);
  
  // 2. 发送给后端，获取预签名URL
  const { paURL_preview, paURL_model, serial } = await writeToServer(config);
  
  // 3. 截取当前3D视图作为预览图
  const previewBlob = await createPreviewBlob();
  
  // 4. 上传预览图
  await uploadToAWS(paURL_preview, renamedPreviewBlob);
  
  // 5. 上传GLB模型文件
  const fileBlob = await fetch(blobUrl).then((res) => res.blob());
  await uploadToAWS(paURL_model, renamedFileBlob);
}
```

### 第三步：后端处理

**云端模式** (`serverless/src/handlers/uploadWorld.js`):
```javascript
export async function handler(event) {
  // 1. 获取下一个 serial ID
  const serial = await nextSerial(); // DynamoDB atomic increment
  
  // 2. 保存作者信息到 AuthorsTable
  await upsertAuthor(config.author_uid, config.author_name);
  
  // 3. 保存世界信息到 WorldsTable
  await putWorld(world);
  
  // 4. 生成 S3 预签名 URL (5分钟有效期)
  const paURL_preview = await generateUploadUrl(0, PREVIEW_BUCKET, previewName);
  const paURL_model = await generateUploadUrl(1, MODEL_BUCKET, serial);
  
  return { paURL_preview, paURL_model, serial };
}
```

**本地模式** (`serverless/src/lib/dynamo.js`):
```javascript
// LOCAL_DATA_MODE = true 时
export async function nextSerial() {
  // 读取 local-data/local-db/meta.json
  const meta = readLocal('meta');
  const next = meta.nextSerial + 1;
  writeLocal('meta', { ...meta, nextSerial: next });
  return String(next);
}

export async function putWorld(item) {
  // 写入 local-data/local-db/worlds.json
  dedupeAndUpsert([item], 'worlds');
}
```

### 第四步：生成上传 URL

**云端模式** (`serverless/src/lib/s3.js`):
```javascript
export async function generateUploadUrl(type, bucket, baseKey) {
  // 返回 AWS S3 预签名 URL
  // https://sixtyworlds-previews.s3.us-east-2.amazonaws.com/...&X-Amz-Signature=...
  return getSignedUrl(s3, command, { expiresIn: 300 });
}
```

**本地模式**:
```javascript
export async function generateUploadUrl(type, bucket, baseKey) {
  // 返回本地服务器 URL
  // http://127.0.0.1:3001/local-upload/sixtyworlds-previews/{authorUID}-{serial}.jpeg
  return `${LOCAL_BASE_URL}/local-upload/${bucket}/${key}`;
}
```

### 第五步：文件上传

**云端模式**:
```javascript
// 直接上传到 AWS S3
await fetch('https://sixtyworlds-previews.s3...', {
  method: 'PUT',
  body: previewBlob
});
```

**本地模式** (`serverless/local-api.js`):
```javascript
// 由 local-api.js 的 handleLocalFilePut 处理
async function handleLocalFilePut(pathname, req, res) {
  const bodyBuffer = await readBody(req);
  // 保存到 local-data/local-s3/previews/ 或 models/
  fs.writeFileSync(safePath, bodyBuffer);
}
```

---

## 📁 文件存储结构

### 云端部署 (AWS S3)

```
sixtyworlds-previews/
  └── {author_uid}-{serial}.jpeg    # 例如: 21bb95d0-...-0915-0.jpeg

sixtyworlds-models/
  └── {serial}.glb                  # 例如: 0.glb, 1.glb
```

### 本地部署 (Local Filesystem)

```
sixtyworlds-serverless/
  └── local-data/
      ├── local-db/                    # 替代 DynamoDB
      │   ├── meta.json                # nextSerial 计数器
      │   ├── worlds.json              # 世界元数据
      │   ├── authors.json             # 作者信息
      │   ├── comments.json            # 评论数据
      │   └── scenes.json              # Scene 数据
      │
      └── local-s3/                    # 替代 AWS S3
          ├── previews/
          │   └── {author_uid}-{serial}.jpeg
          └── models/
              └── {serial}.glb
```

---

## 🔧 关键技术细节

### 1. 预签名 URL (Presigned URL)

- **作用**: 允许临时、安全的直接上传到 S3
- **有效期**: 300秒 (5分钟)
- **安全性**: URL 包含签名，无需暴露 AWS 凭证给客户端

### 2. 预览图生成

```javascript
function createPreviewBlob() {
  // 强制渲染当前帧
  renderer.render(scene, camera);
  
  // 从 Canvas 导出 JPEG
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.95);
  });
}
```

### 3. Serial 生成策略

| 模式 | 实现方式 |
|------|----------|
| 云端 | DynamoDB UpdateExpression: `SET nextSerial = if_not_exists(nextSerial, 0) + 1` |
| 本地 | 读取 `meta.json`，递增后写回 |

### 4. 环境变量控制

```bash
# 本地模式开关
LOCAL_DATA_MODE=1    # 启用本地模式（不连接 AWS）

# AWS 相关（仅在 LOCAL_DATA_MODE=0 或云端部署时使用）
AWS_ACCESS_KEY_ID=xxx
AWS_SECRET_ACCESS_KEY=xxx
REGION=us-east-2
PREVIEW_BUCKET=sixtyworlds-previews
MODEL_BUCKET=sixtyworlds-models
```

---

## ❓ 常见问题

### Q1: 本地部署时会连接 AWS 吗？

**答**: 取决于 `LOCAL_DATA_MODE` 环境变量：

| LOCAL_DATA_MODE | 数据存储 | 文件存储 | 是否连接 AWS |
|----------------|----------|----------|--------------|
| `1` (默认) | `local-data/local-db/*.json` | `local-data/local-s3/` | ❌ 不连接 |
| `0` 或未设置 | DynamoDB | S3 Bucket | ✅ 连接 |

### Q2: 如何启动本地服务器？

```bash
cd sixtyworlds-serverless/serverless
npm install
npm run start:local
# 默认启动在 http://127.0.0.1:3001
```

### Q3: 如何导出云端数据到本地？

```bash
# 1. 创建目录
mkdir -p local-data/cloud-export local-data/local-db local-data/local-s3/previews local-data/local-s3/models

# 2. 导出 DynamoDB 数据
aws dynamodb scan --table-name sixtyworlds-sam-test-WorldsTable-xxx --output json > local-data/cloud-export/WorldsTable.scan.json

# 3. 同步 S3 文件
aws s3 sync s3://sixtyworlds-previews local-data/local-s3/previews
aws s3 sync s3://sixtyworlds-models local-data/local-s3/models

# 4. 转换为本地 JSON 格式
cd serverless
npm run prepare:local-data
```

### Q4: 上传大文件会超时吗？

- 预签名 URL 有效期为 5 分钟
- 如果是超大文件，可能需要分片上传（当前实现未支持）

---

## 📚 相关文件

| 文件 | 作用 |
|------|------|
| `public/upload.js` | 前端上传逻辑 |
| `public/ui.js` | ConfigUI 编辑界面 |
| `serverless/src/handlers/uploadWorld.js` | 上传处理器 |
| `serverless/src/lib/s3.js` | S3/本地存储操作 |
| `serverless/src/lib/dynamo.js` | DynamoDB/本地JSON操作 |
| `serverless/local-api.js` | 本地开发服务器 |
