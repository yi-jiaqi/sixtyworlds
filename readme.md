# Sixty Worlds

> **Thesis Project @ NYU ITP | 3D Model Sharing Platform for Spatial Designers**

[![Live Site](https://img.shields.io/badge/Live%20Site-sixtyworlds.com-blue)](https://sixtyworlds.com)
[![Portfolio](https://img.shields.io/badge/Portfolio-whyjq.com-green)](https://whyjq.com)

**Sixty Worlds** is a web platform where game designers and architects can upload, explore, and share 3D spatial designs in an immersive, first-person experience. Unlike traditional model viewers, Sixty Worlds lets you *walk through* spaces like a player, leave contextual comments, and save specific viewpoints as "Scenes."

---

## 🎥 Demo

![Sixty Worlds Preview](./images/userguide.jpeg)

**[🔗 Live Demo: https://sixtyworlds.com](https://sixtyworlds.com)**

---

## ✨ Key Features

| Feature | Description |
|---------|-------------|
| **First-Person Exploration** | Walk or fly through 3D models with collision detection and physics |
| **Scene System** | Save and teleport to specific viewpoints with camera position + rotation |
| **Contextual Comments** | Leave comments attached to 3D positions for design feedback |
| **GLB Upload** | Upload custom models with automatic preview generation |
| **Mobile Support** | Full joystick controls for phones and tablets |
| **Cloud Storage** | AWS S3 integration for models and preview images |

---

## 🛠️ Tech Stack

### Frontend
- **Three.js** – 3D rendering and scene management
- **Vanilla JavaScript (ES Modules)** – No framework, pure JS
- **Custom Physics** – Collision detection with Octree
- **GLTFLoader** – GLB/GLTF model loading

### Backend
- **Node.js + Express** – REST API server
- **AWS SAM (Serverless)** – Lambda functions for production
- **SQLite (better-sqlite3)** – Comments and Scenes storage
- **AWS S3** – Model and preview file storage
- **AWS Cognito** – OIDC authentication
- **DynamoDB** – Metadata storage (serverless branch)

### Infrastructure
- **AWS Lambda + API Gateway** – Serverless production deployment
- **Local Development Mode** – Offline development with local file storage
- **PM2** – Process management for EC2 deployment

---

## 🎯 My Role

As the solo creator of this project, I was responsible for:

- **Product Design** – Conceptualized the platform from user research to final UX
- **Full-Stack Development** – Built both frontend (Three.js) and backend (Node.js/AWS)
- **3D Engine Integration** – Implemented first-person controls, collision detection, and physics
- **Cloud Architecture** – Designed serverless infrastructure with AWS SAM
- **Database Design** – Schema design for comments, scenes, and user data
- **DevOps** – Deployment pipeline, local development environment, and production monitoring

---

## 🚀 Project Evolution

### Phase 1: MVP (Monolithic Express Server)
- CSV-based metadata storage
- SQLite for comments
- Direct S3 uploads with presigned URLs

### Phase 2: Serverless Migration
- Migrated to AWS Lambda + DynamoDB
- Implemented local development mode for offline work
- Added Firebase Auth as secondary provider

### Phase 3: Scene System (Current)
- Designing and implementing the "Scene" feature
- Allowing users to save and share specific viewpoints
- Building the Scene-based navigation UI

---

## 📁 Repository Structure

```
sixtyworlds-serverless/
├── public/                    # Frontend static files
│   ├── load.js               # Three.js scene setup & physics
│   ├── ui.js                 # UI components and interactions
│   ├── upload.js             # File upload logic
│   ├── script.js             # Gallery and API calls
│   └── tour.html             # 3D viewer page
│
├── serverless/               # AWS SAM serverless functions
│   ├── src/handlers/         # Lambda function handlers
│   ├── src/lib/              # Shared utilities (dynamo.js, s3.js)
│   └── local-api.js          # Local development server
│
├── local-data/               # Local dev data (gitignored)
│   ├── local-db/             # JSON files replacing DynamoDB
│   └── local-s3/             # Local file storage replacing S3
│
└── docs/                     # Documentation
    └── UPLOAD_LOGIC.md       # Technical documentation
```

---

## 🚀 Deployment

### 自动部署 (推荐)

推送到 `main` 分支自动触发完整部署：

```bash
git add .
git commit -m "Ready for production"
git push origin main
```

这会同时部署：
- **前端** → GitHub Pages
- **后端** → AWS Lambda

### 首次设置

运行设置脚本或手动配置：

```bash
# 一键设置 AWS 和 GitHub
./scripts/setup-aws.sh

# 或查看详细指南
# DEPLOY.md
```

需要的 GitHub Secrets：
- `AWS_DEPLOY_ROLE_ARN` - IAM 角色 ARN
- `AWS_SAM_BUCKET` - SAM 部署 S3 桶
- `COGNITO_USER_POOL_ID` - Cognito User Pool
- `COGNITO_CLIENT_ID` - Cognito App Client
- `S3_PREVIEW_BUCKET` - 预览图存储桶
- `S3_MODEL_BUCKET` - 模型文件存储桶

### 手动部署

```bash
# 前端 + 后端
npm run deploy

# 仅后端
npm run deploy:prod
```

---

## 🔧 Local Development

```bash
# Install dependencies
cd serverless
npm install

# Prepare local data (copy from cloud or start fresh)
npm run prepare:local-data

# Start local server (auto-login mode)
npm run start:local

# Or with Google Auth
npm run start:local:auth

# Open http://127.0.0.1:3001
```

**Note:** Local mode uses `LOCAL_DATA_MODE=1` which stores everything locally – no AWS credentials needed!

---

## 🎨 Design Decisions

### Why Presigned URLs for Upload?
- Keeps AWS credentials server-side only
- Allows direct browser-to-S3 uploads
- Reduces server bandwidth and cost

### Why Two Data Stores?
- **DynamoDB/SQLite** for structured data (comments, scenes, metadata)
- **S3** for large binary files (GLB models, preview images)
- This hybrid approach optimizes for both query performance and storage cost

### Why First-Person Instead of Orbit Controls?
- Traditional 3D viewers use orbit controls (rotate around a center)
- First-person is more intuitive for spatial design evaluation
- Architects and game designers need to *experience* space at human scale

---

## 📚 Related Links

- **Live Site:** [https://sixtyworlds.com](https://sixtyworlds.com)
- **My Portfolio:** [https://whyjq.com](https://whyjq.com)
- **NYU ITP:** [https://tisch.nyu.edu/itp](https://tisch.nyu.edu/itp)

---

## 📄 License

This project was created as an academic thesis project at NYU ITP.

---

**Created with ❤️ by Jiaqi Yi | 2024-2025**
