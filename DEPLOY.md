# Sixty Worlds - 自动部署配置指南

## 🚀 概述

本项目配置了完整的 CI/CD 流水线，推送到 `main` 分支会自动部署：

- **前端** → GitHub Pages
- **后端** → AWS Lambda (via SAM)

## 📋 前置要求

### 1. AWS 账号配置

#### 创建 IAM 部署角色

```bash
# 创建信任策略文件
cat > trust-policy.json << 'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::<YOUR_ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": "repo:<GITHUB_USERNAME>/sixtyworlds-serverless:ref:refs/heads/main"
        }
      }
    }
  ]
}
EOF

# 创建 IAM 角色
aws iam create-role \
  --role-name sixtyworlds-deploy-role \
  --assume-role-policy-document file://trust-policy.json

# 附加权限策略
aws iam attach-role-policy \
  --role-name sixtyworlds-deploy-role \
  --policy-arn arn:aws:iam::aws:policy/AWSLambda_FullAccess

aws iam attach-role-policy \
  --role-name sixtyworlds-deploy-role \
  --policy-arn arn:aws:iam::aws:policy/AmazonAPIGatewayAdministrator

aws iam attach-role-policy \
  --role-name sixtyworlds-deploy-role \
  --policy-arn arn:aws:iam::aws:policy/AmazonDynamoDBFullAccess

aws iam attach-role-policy \
  --role-name sixtyworlds-deploy-role \
  --policy-arn arn:aws:iam::aws:policy/AmazonS3FullAccess

aws iam attach-role-policy \
  --role-name sixtyworlds-deploy-role \
  --policy-arn arn:aws:iam::aws:policy/AWSCloudFormationFullAccess

aws iam attach-role-policy \
  --role-name sixtyworlds-deploy-role \
  --policy-arn arn:aws:iam::aws:policy/IAMFullAccess
```

#### 获取角色 ARN

```bash
aws iam get-role --role-name sixtyworlds-deploy-role --query 'Role.Arn' --output text
# 输出示例: arn:aws:iam::123456789012:role/sixtyworlds-deploy-role
```

### 2. 创建 S3 部署桶

```bash
aws s3 mb s3://sixtyworlds-sam-deployments-<YOUR_ACCOUNT_ID>
```

### 3. GitHub 配置

#### 启用 GitHub Pages

1. 进入仓库 Settings → Pages
2. Source: GitHub Actions

#### 配置 GitHub Secrets

进入 Settings → Secrets and variables → Actions → New repository secret

| Secret Name | Value | 说明 |
|------------|-------|------|
| `AWS_DEPLOY_ROLE_ARN` | `arn:aws:iam::123456789012:role/sixtyworlds-deploy-role` | IAM 角色 ARN |
| `AWS_SAM_BUCKET` | `sixtyworlds-sam-deployments-<YOUR_ACCOUNT_ID>` | SAM 部署桶 |
| `COGNITO_USER_POOL_ID` | `us-east-2_xxxxx` | Cognito User Pool ID |
| `COGNITO_CLIENT_ID` | `xxxxxxxxxxxxx` | Cognito App Client ID |
| `COGNITO_ISSUER` | `https://cognito-idp.us-east-2.amazonaws.com/us-east-2_xxxxx` | Cognito Issuer |
| `JWT_ISSUER` | (可选) Firebase Issuer | 如果用 Firebase Auth |
| `JWT_AUDIENCE` | (可选) Firebase Project ID | 如果用 Firebase Auth |
| `S3_PREVIEW_BUCKET` | `sixtyworlds-previews` | 预览图 S3 桶 |
| `S3_MODEL_BUCKET` | `sixtyworlds-models` | 模型文件 S3 桶 |
| `API_BASE_URL` | `https://xxxxx.execute-api.us-east-2.amazonaws.com/prod` | (可选) 已有 API URL |

## 🔧 手动触发部署

### 通过 GitHub Web UI

1. 进入 Actions → Deploy Full Stack
2. 点击 "Run workflow"
3. 选择部署目标:
   - `all` - 同时部署前后端
   - `frontend` - 仅部署前端
   - `backend` - 仅部署后端

### 通过命令行

```bash
# 触发完整部署
curl -X POST \
  -H "Authorization: token <YOUR_GITHUB_TOKEN>" \
  -H "Accept: application/vnd.github.v3+json" \
  https://api.github.com/repos/<OWNER>/<REPO>/actions/workflows/deploy.yml/dispatches \
  -d '{"ref":"main","inputs":{"deploy_target":"all"}}'
```

## 📁 部署文件说明

```
.github/workflows/deploy.yml    # CI/CD 工作流
serverless/template.yaml        # SAM 模板
serverless/samconfig.toml       # SAM 本地配置
public/auth.runtime.js          # 运行时配置 (自动更新)
```

## 🔄 部署流程

```
Push to main
    │
    ├─► Deploy Backend ──► SAM Build ──► SAM Deploy ──► Get API URL
    │                                                       │
    │                       Update auth.runtime.js ◄────────┘
    │                               │
    └─► Deploy Frontend ◄───────────┘
            │
            ▼
    GitHub Pages (Live!)
```

## 🛠️ 故障排除

### 部署失败

1. **检查 AWS 凭证**
   ```bash
   aws sts get-caller-identity
   ```

2. **手动测试 SAM 构建**
   ```bash
   cd serverless
   sam build
   sam deploy --guided
   ```

3. **查看 GitHub Actions 日志**
   - Actions → Deploy Full Stack → 失败的 job → 查看日志

### API URL 未更新

检查 `auth.runtime.js` 是否正确生成：
```bash
# 下载构建产物
curl https://<your-domain>/auth.runtime.js
```

## 📝 环境变量说明

### 开发环境 (本地)

```bash
LOCAL_DATA_MODE=1          # 使用本地 JSON 而非 DynamoDB
LOCAL_AUTH_BYPASS=1        # 绕过认证
LOCAL_BASE_URL=http://127.0.0.1:3001
```

### 生产环境 (AWS)

部署时自动注入 Lambda 环境变量：
- `WORLDS_TABLE`
- `AUTHORS_TABLE`
- `COMMENTS_TABLE`
- `SCENES_TABLE`
- `META_TABLE`
- `PREVIEW_BUCKET`
- `MODEL_BUCKET`
- `REGION`

## 🔒 安全最佳实践

1. **使用 OIDC 而非长期凭证**
   - GitHub Actions 使用 AWS OIDC  provider
   - 无需存储 AWS access key/secret

2. **最小权限原则**
   - 部署角色仅拥有必要权限
   - 生产数据操作需额外 MFA

3. **分支保护**
   - main 分支开启强制 review
   - 部署仅触发于 main 分支

## 📊 监控

部署成功后查看：
- **网站**: https://sixtyworlds.com
- **API**: https://xxxxx.execute-api.us-east-2.amazonaws.com/prod
- **DynamoDB**: AWS Console → DynamoDB
- **CloudWatch**: AWS Console → CloudWatch → Logs

---

**Last Updated**: 2024
**Maintainer**: Jiaqi Yi
