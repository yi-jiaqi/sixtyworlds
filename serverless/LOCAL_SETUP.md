# Local-Only Setup (Serverless Branch)

## 1) Export cloud data

From repo root:

```bash
mkdir -p local-data/cloud-export local-data/local-db local-data/local-s3/previews local-data/local-s3/models

aws dynamodb scan --region us-east-2 --table-name sixtyworlds-sam-test-AuthorsTable-GK7ZAOSTWU65 --no-paginate --output json > local-data/cloud-export/AuthorsTable.scan.json
aws dynamodb scan --region us-east-2 --table-name sixtyworlds-sam-test-CommentsTable-5E6Z9V6RI0UN --no-paginate --output json > local-data/cloud-export/CommentsTable.scan.json
aws dynamodb scan --region us-east-2 --table-name sixtyworlds-sam-test-MetaTable-ESPROB7L9YJR --no-paginate --output json > local-data/cloud-export/MetaTable.scan.json
aws dynamodb scan --region us-east-2 --table-name sixtyworlds-sam-test-ScenesTable-220OHX7JD7VP --no-paginate --output json > local-data/cloud-export/ScenesTable.scan.json
aws dynamodb scan --region us-east-2 --table-name sixtyworlds-sam-test-WorldsTable-1VB2BS7275N6A --no-paginate --output json > local-data/cloud-export/WorldsTable.scan.json

aws s3 sync s3://sixtyworlds-previews local-data/local-s3/previews --exclude "*" --include "*.jpeg" --include "*.jpg" --include "*.png"
aws s3 sync s3://sixtyworlds-models local-data/local-s3/models --exclude "*" --include "*.glb" --include "*.gltf"
```

## 2) Build local DB files

From `serverless/`:

```bash
npm install
npm run prepare:local-data
```

This generates:

- `local-data/local-db/authors.json`
- `local-data/local-db/comments.json`
- `local-data/local-db/scenes.json`
- `local-data/local-db/worlds.json`
- `local-data/local-db/meta.json`

## 3) Start local API

From `serverless/`:

```bash
npm run start:local
```

Default URL:

- `http://127.0.0.1:3001`

## 4) Quick smoke tests

```bash
curl -sS 'http://127.0.0.1:3001/api/getPreviews?index=0&number=3' | jq '.'
curl -sS 'http://127.0.0.1:3001/api/getModel/0' | jq '.'
curl -sS 'http://127.0.0.1:3001/api/comments?serial=0' | jq '.'
curl -sS 'http://127.0.0.1:3001/api/scenes?serial=0' | jq '.'
```

Write endpoint test (auth bypass enabled in local mode):

```bash
curl -sS -X POST 'http://127.0.0.1:3001/api/comments' \
  -H 'Content-Type: application/json' \
  -H 'x-local-user-sub: local-tester-001' \
  --data '{"serial":"0","content":"local smoke comment","positionArray":"[1,2,3,0,0,0]","attachScene":true}' | jq '.'
```
