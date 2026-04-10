# Firebase Auth Migration Plan (No User/Data UID Migration)

## Goal
- Replace Cognito auth with Firebase Auth.
- Allow sign-in with Google (primary) and Email (fallback).
- No account UID migration; all users can re-register manually.
- Keep object storage on S3 for previews/models.
- Preserve existing uploaded assets by backing up locally before auth cutover.

## Scope
- In scope:
  - Frontend auth flow (`public/auth.js` and consumers)
  - API JWT authorizer config in SAM template
  - Backup existing S3 assets to local filesystem
  - Verification and rollback checklist
- Out of scope:
  - Migrating old Cognito users to Firebase UIDs
  - Auto remapping existing world ownership in DynamoDB

## Execution Phases

### Phase 0: Safety Backup (Start immediately)
1. Sync S3 previews bucket to local backup path.
2. Sync S3 models bucket to local backup path.
3. Generate inventory files (counts + top-level size report).
4. Record backup paths and timestamp.

Acceptance:
- Local backup exists for previews and models.
- Inventory files generated.

### Phase 1: Firebase Project/Auth Setup
1. Create/confirm Firebase project.
2. Enable Google and Email/Password providers.
3. Set account setting to one-account-per-email.
4. Register authorized domains and redirect origins.

Acceptance:
- Google sign-in and Email sign-in both enabled in Firebase console.

### Phase 2: Frontend Auth Replacement
1. Replace Cognito URL/token logic in `public/auth.js` with Firebase Auth SDK.
2. Keep exported API surface stable for existing callers where possible.
3. Update login/logout button actions in home/profile flows.
4. Ensure bearer token injection still works for API calls.

Acceptance:
- User can sign in with Google and Email from home page.
- Profile page resolves authenticated user.

### Phase 3: Backend JWT Authorizer Switch
1. Update SAM `HttpApi` JWT authorizer issuer/audience to Firebase.
2. Validate protected routes still enforce auth.
3. Deploy stack.

Acceptance:
- Protected endpoints reject unauthenticated requests.
- Authenticated Firebase token passes.

### Phase 4: Smoke Test & Cutover
1. End-to-end smoke test:
   - login
   - open profile
   - upload model
   - comment/scene actions
2. Document known behavior: old uploads remain in storage, ownership not remapped.

Acceptance:
- Critical flows pass with Firebase-authenticated accounts.

## Rollback Plan
- Keep current Cognito config snapshot in git history.
- If cutover fails:
  1. revert auth module + SAM authorizer config commit
  2. redeploy previous SAM template
  3. restore frontend env/config and retest

## Estimated Effort
- Phase 0: 0.5 day (depends on asset size/network)
- Phase 1-3: 1.5-2.5 days
- Phase 4: 0.5 day

Total: ~2.5-3.5 days

## Current Status
- [x] Plan created
- [x] Phase 0 backup completed
- [x] Firebase auth setup completed
- [x] Frontend auth replacement completed
- [x] Backend authorizer switch completed
- [ ] Smoke test completed

## Current Deployment
- API URL: `https://qppiybp6o6.execute-api.us-east-2.amazonaws.com/dev`
- JWT provider: Firebase (`securetoken.google.com/sixtyworldstest`)
- Public endpoint check:
  - `GET /api/getPreviews` reachable
- Protected endpoint check:
  - unauthenticated `POST /api/comments` returns `401`

## Remaining To-Do
1. Manual end-to-end smoke test in browser:
   - `/login.html?auto=google&next=/profile.html`
   - Email sign-in/sign-up path
   - Upload flow
   - Comment + scene flow
2. Confirm expected behavior for legacy content ownership (no UID migration).
3. Re-upload selected worlds under new Firebase accounts (manual).
