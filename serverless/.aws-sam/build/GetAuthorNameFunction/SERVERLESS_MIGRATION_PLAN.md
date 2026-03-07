# Sixty Worlds Serverless Migration Plan

## 1. Goal
Migrate backend from EC2 Express + CSV/SQLite to AWS serverless while preserving current product behavior for a 3D model sharing website.

- Public can browse/read.
- Authenticated users can comment and manage scenes.
- Models/previews stay in S3.
- Cognito remains the identity provider.

## 2. Current Architecture (Before)
- Runtime: Node.js Express (`app.js`)
- Auth: Cognito + server-side session
- Metadata: `worlds.csv`, `authors.csv`
- Interaction DB: `comments.db` (SQLite via `db.js`)
- File storage: S3 buckets for preview/model

## 3. Target Architecture (After)
- IaC/Deploy: AWS SAM
- API: API Gateway HTTP API
- Compute: Lambda handlers in `serverless/src/handlers`
- Data: DynamoDB tables
  - `WorldsTable`
  - `AuthorsTable`
  - `CommentsTable`
  - `ScenesTable`
  - `MetaTable`
- Auth: Cognito JWT authorizer on protected endpoints
- File storage: existing S3 buckets
  - `sixtyworlds-previews`
  - `sixtyworlds-models`

## 4. Environment and Known Values
- Region: `us-east-2`
- Cognito User Pool ID: `us-east-2_j5HYIIuHG`
- Cognito App Client ID: `7gker7fo6ed1bt3k9tvhotvklg`
- Cognito Issuer: `https://cognito-idp.us-east-2.amazonaws.com/us-east-2_j5HYIIuHG`
- Hosted UI Domain: `https://us-east-2arf7gdgij.auth.us-east-2.amazoncognito.com`
- Deployed API URL: `https://pue3rfrt21.execute-api.us-east-2.amazonaws.com/dev`

## 5. Data Model (DynamoDB)
### worlds
- PK: `serial`
- Fields: `model_name`, `author_uid`, `upload_date`, `configuration`, `keywords`, `likes`
- GSI:
  - `GSI_time`: (`gsi_time_pk`, `gsi_time_sk`)
  - `GSI_likes`: (`gsi_likes_pk`, `gsi_likes_sk`)
  - `GSI_author`: (`author_uid`, `gsi_author_sk`)

### authors
- PK: `uid`
- Fields: `author_name`

### comments
- PK: `serial`
- SK: `sk` (`createdAt#commentId`)
- Fields: `commentId`, `userId`, `content`, `positionArray`, `attachScene`, `associatedSceneId`, `createdAt`

### scenes
- PK: `serial`
- SK: `sk` (`sequence#sceneId`)
- Fields: `sceneId`, `sequence`, `associatedCommentId`, `position`, `rotation`, `name`, `createdAt`
- GSI:
  - `GSI_comment`: (`associatedCommentId`, `sk`)

### meta
- PK: `name`
- Field: `nextSerial`
- Used for atomic serial allocation with `UpdateItem`.

## 6. API Mapping
| Route | Lambda | Auth |
|---|---|---|
| `GET /api/getPreviews` | `getPreviews` | Public |
| `GET /api/getModel/{serial}` | `getModel` | Public |
| `POST /api/uploadWorld` | `uploadWorld` | Public |
| `GET /api/comments` | `getComments` | Public |
| `POST /api/comments` | `addComment` | JWT |
| `DELETE /api/comments/{id}` | `deleteComment` | JWT |
| `GET /api/scenes` | `getScenesBySerial` | Public |
| `POST /api/scenes` | `addScene` | JWT |
| `PATCH /api/scenes/{sceneId}` | `updateScene` | JWT |
| `DELETE /api/scenes/{sceneId}` | `deleteScene` | JWT |
| `GET /api/scenes/comment/{commentId}` | `getScenesByComment` | Public |
| `GET /api/scenes/project/{serial}` | `getScenesByProject` | Public |
| `PUT /api/scenes/{serial}/rearrange` | `rearrangeScenes` | JWT |
| `PATCH /api/scenes/{serial}/rename` | `renameScene` | JWT |
| `GET /api/getAuthorName/{uid}` | `getAuthorName` | Public |
| `GET /api/getAuthorUID/{serial}` | `getAuthorUid` | Public |
| `GET /api/user-state` | `userState` | Public |

## 7. Migration Steps (Execution Order)
1. Deploy SAM stack (`sam build`, `sam deploy`).
2. Confirm DynamoDB tables and API Gateway endpoint exist.
3. Export physical table names as env vars.
4. Run one-time migration script:
   - `authors.csv` -> `AuthorsTable`
   - `worlds.csv` -> `WorldsTable`
   - `comments.db/comments` -> `CommentsTable`
   - `comments.db/scenes` -> `ScenesTable`
   - initialize `MetaTable.nextSerial`
5. Verify public endpoints.
6. Verify auth-protected write endpoints with Cognito token.
7. Point frontend API base to deployed API.
8. Freeze old EC2 backend after validation.

## 8. Test Checklist
### Public read tests
- `GET /api/getPreviews?index=0&number=3` returns list or `{isEnd:true}`.
- `GET /api/getModel/0` returns world metadata + `model_url` (when serial exists).
- `GET /api/comments?serial=0` returns list.

### Auth write tests
- Anonymous `POST /api/comments` returns `401`.
- JWT-authenticated `POST /api/comments` returns `201`.
- Scene create/update/delete works with JWT.

### Data checks
- Row counts between old sources and DynamoDB match expected totals.
- Random serial spot checks match old metadata.
- Existing model/preview objects are still accessible by presigned URLs.

## 9. Known Risks / Notes
- `sam local` may skip enforcing JWT authorizer locally; real enforcement occurs in deployed API Gateway.
- Some handlers currently use DynamoDB `Scan` for ID lookup paths (`commentId`/`sceneId`), which is acceptable at low traffic but should be indexed later.
- If a stack deploy updates `PhysicalResourceId` names, migration env vars must be refreshed.

## 10. Rollback Plan
- Keep EC2 backend running during verification.
- If critical issue appears after cutover, revert frontend API base to legacy backend immediately.
- Keep migrated DynamoDB data; perform forward fix and redeploy.

## 11. Completion Criteria
- All public reads successful via API Gateway URL.
- Auth writes successful only with valid Cognito JWT.
- Data migration validated with spot checks and counts.
- Old backend can be stopped without feature loss.
