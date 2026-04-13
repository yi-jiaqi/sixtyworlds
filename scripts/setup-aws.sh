#!/bin/bash
# Sixty Worlds - AWS 部署设置脚本
# 运行前确保已安装 AWS CLI 并配置好凭证

set -e

echo "🚀 Sixty Worlds - AWS 部署设置"
echo "================================"
echo ""

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 获取 AWS 账户信息
echo "🔍 检查 AWS 配置..."
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text 2>/dev/null) || {
    echo -e "${RED}❌ AWS CLI 未配置，请先运行 'aws configure'${NC}"
    exit 1
}
AWS_REGION=$(aws configure get region)

echo -e "${GREEN}✓${NC} AWS Account: $AWS_ACCOUNT_ID"
echo -e "${GREEN}✓${NC} AWS Region: $AWS_REGION"
echo ""

# 获取 GitHub 信息
echo "🔍 检查 GitHub 配置..."
GITHUB_REPO=$(git remote get-url origin 2>/dev/null | sed 's/.*github.com[:/]\(.*\)\.git/\1/' || echo "")
if [ -z "$GITHUB_REPO" ]; then
    read -p "请输入 GitHub 仓库 (格式: username/repo): " GITHUB_REPO
else
    echo -e "${GREEN}✓${NC} GitHub Repo: $GITHUB_REPO"
fi
echo ""

# 创建部署角色
echo "🔧 步骤 1/5: 创建 IAM 部署角色..."
ROLE_NAME="sixtyworlds-deploy-role"
TRUST_POLICY_FILE=$(mktemp)

cat > "$TRUST_POLICY_FILE" << EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::$AWS_ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": "repo:$GITHUB_REPO:ref:refs/heads/main"
        }
      }
    }
  ]
}
EOF

# 检查角色是否已存在
if aws iam get-role --role-name "$ROLE_NAME" &>/dev/null; then
    echo -e "${YELLOW}⚠ 角色 $ROLE_NAME 已存在${NC}"
else
    aws iam create-role \
        --role-name "$ROLE_NAME" \
        --assume-role-policy-document "file://$TRUST_POLICY_FILE" \
        --query 'Role.Arn' --output text
    echo -e "${GREEN}✓${NC} 角色已创建"
fi

rm -f "$TRUST_POLICY_FILE"

# 附加策略
echo "🔧 步骤 2/5: 附加 IAM 策略..."
POLICIES=(
    "arn:aws:iam::aws:policy/AWSLambda_FullAccess"
    "arn:aws:iam::aws:policy/AmazonAPIGatewayAdministrator"
    "arn:aws:iam::aws:policy/AmazonDynamoDBFullAccess"
    "arn:aws:iam::aws:policy/AmazonS3FullAccess"
    "arn:aws:iam::aws:policy/AWSCloudFormationFullAccess"
    "arn:aws:iam::aws:policy/IAMFullAccess"
)

for POLICY in "${POLICIES[@]}"; do
    aws iam attach-role-policy \
        --role-name "$ROLE_NAME" \
        --policy-arn "$POLICY" 2>/dev/null || true
done
echo -e "${GREEN}✓${NC} 策略已附加"

# 获取角色 ARN
ROLE_ARN=$(aws iam get-role --role-name "$ROLE_NAME" --query 'Role.Arn' --output text)
echo ""

# 创建 S3 部署桶
echo "🔧 步骤 3/5: 创建 S3 部署桶..."
BUCKET_NAME="sixtyworlds-sam-deployments-$AWS_ACCOUNT_ID"
if aws s3 ls "s3://$BUCKET_NAME" &>/dev/null; then
    echo -e "${YELLOW}⚠ 桶 $BUCKET_NAME 已存在${NC}"
else
    aws s3 mb "s3://$BUCKET_NAME" --region "$AWS_REGION"
    echo -e "${GREEN}✓${NC} 桶已创建"
fi
echo ""

# Cognito 配置
echo "🔧 步骤 4/5: Cognito 配置..."
echo -e "${YELLOW}请确保已在 AWS Cognito 中创建 User Pool${NC}"
echo "参考: https://console.aws.amazon.com/cognito/"
echo ""

read -p "Cognito User Pool ID (格式: us-east-2_xxxxx): " COGNITO_USER_POOL_ID
read -p "Cognito App Client ID: " COGNITO_CLIENT_ID

echo ""
echo "🔧 步骤 5/5: 生成 GitHub Secrets..."
echo ""
echo "请在 GitHub 仓库设置中添加以下 Secrets:"
echo "----------------------------------------"
echo ""
echo "Repository: https://github.com/$GITHUB_REPO/settings/secrets/actions"
echo ""
echo -e "${GREEN}AWS_DEPLOY_ROLE_ARN${NC}"
echo "$ROLE_ARN"
echo ""
echo -e "${GREEN}AWS_SAM_BUCKET${NC}"
echo "$BUCKET_NAME"
echo ""
echo -e "${GREEN}COGNITO_USER_POOL_ID${NC}"
echo "$COGNITO_USER_POOL_ID"
echo ""
echo -e "${GREEN}COGNITO_CLIENT_ID${NC}"
echo "$COGNITO_CLIENT_ID"
echo ""
echo -e "${GREEN}COGNITO_ISSUER${NC}"
echo "https://cognito-idp.$AWS_REGION.amazonaws.com/$COGNITO_USER_POOL_ID"
echo ""
echo -e "${GREEN}S3_PREVIEW_BUCKET${NC}"
echo "sixtyworlds-previews"
echo ""
echo -e "${GREEN}S3_MODEL_BUCKET${NC}"
echo "sixtyworlds-models"
echo ""
echo "----------------------------------------"

# 保存到文件
CONFIG_FILE=".env.deploy"
cat > "$CONFIG_FILE" << EOF
# Sixty Worlds 部署配置
# 生成时间: $(date)

AWS_DEPLOY_ROLE_ARN=$ROLE_ARN
AWS_SAM_BUCKET=$BUCKET_NAME
COGNITO_USER_POOL_ID=$COGNITO_USER_POOL_ID
COGNITO_CLIENT_ID=$COGNITO_CLIENT_ID
COGNITO_ISSUER=https://cognito-idp.$AWS_REGION.amazonaws.com/$COGNITO_USER_POOL_ID
S3_PREVIEW_BUCKET=sixtyworlds-previews
S3_MODEL_BUCKET=sixtyworlds-models
EOF

echo ""
echo -e "${GREEN}✓${NC} 配置已保存到: $CONFIG_FILE"
echo ""
echo "🎉 设置完成！"
echo ""
echo "下一步:"
echo "1. 在 GitHub 中添加上述 Secrets"
echo "2. 推送代码到 main 分支触发自动部署"
echo "3. 或者手动运行: npm run deploy"
