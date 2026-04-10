# Firebase Migration Checkpoint 01

Date: 2026-04-10

Status: Historical snapshot before Firebase values were applied.

## Completed
- Migration plan created.
- Existing S3 assets backed up locally.
- Auth code scaffold prepared for dual provider mode:
  - `public/auth.js` now supports Cognito and Firebase paths.
  - `public/auth.providers.js` and `public/auth.runtime.js` added.
  - `public/login.html` + `public/login.js` + `public/login.css` added.
  - `home/profile/tour` now load `auth.runtime.js`.
  - `public/script.js` now calls `ensureAuthSession()` before returning user state.
- SAM template prepared for JWT provider switch via deploy-time params:
  - `JwtIssuer`, `JwtAudience` added.
  - `UseCustomJwtConfig` condition added.
  - Authorizer uses custom JWT params when provided.
  - `serverless/samconfig.firebase.example.toml` added.

## Not Completed Yet
- Firebase project values are not filled in runtime config.
- Runtime provider is still `cognito` by default.
- SAM stack is not yet switched to Firebase JWT issuer/audience.

## Pending Inputs
- Firebase Web SDK values:
  - `apiKey`, `authDomain`, `projectId`, `appId`
- Firebase JWT authorizer values:
  - `JwtIssuer` (securetoken issuer URL)
  - `JwtAudience` (firebase project id)

## Next Commands (after filling Firebase values)
1. Update `public/auth.runtime.js` to `provider: 'firebase'` and fill config.
2. Deploy serverless using Firebase JWT params.
3. Run smoke tests for:
   - Google sign-in
   - Email sign-in / sign-up
   - profile upload
   - comment + scene operations
