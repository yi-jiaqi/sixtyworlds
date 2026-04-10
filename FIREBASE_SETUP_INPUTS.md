# Firebase Setup Inputs (Recorded)

The following values are already collected and applied:

## Frontend Firebase Web SDK
- `apiKey`
- `authDomain`
- `projectId`
- `appId`

Applied values:
- `apiKey`: `AIzaSyBOGcrYllBtMGcz0YBRR_VR-0O2W6NkzB4`
- `authDomain`: `sixtyworldstest.firebaseapp.com`
- `projectId`: `sixtyworldstest`
- `appId`: `1:837344358218:web:ebe0824825910d5461dbb3`

## Backend JWT Authorizer (SAM)
- `issuer` (Firebase Secure Token issuer URL)
- `audience` (Firebase project identifier expected by JWT authorizer)

Applied values:
- `issuer`: `https://securetoken.google.com/sixtyworldstest`
- `audience`: `sixtyworldstest`

## Runtime config wiring target
- `window.__SW_AUTH_RUNTIME__.provider = "firebase"`
- `window.__SW_AUTH_RUNTIME__.firebase = { ... }`

Current code is running with Firebase auth provider.

## Where to fill values
- Frontend runtime switch:
  - `public/auth.runtime.js`
  - set `provider: 'firebase'`
  - fill `firebase.apiKey`, `firebase.authDomain`, `firebase.projectId`, `firebase.appId`
- Backend SAM deploy parameters:
  - copy `serverless/samconfig.firebase.example.toml` to your active deploy config
  - replace `<your-firebase-project-id>` in `JwtIssuer` / `JwtAudience`
