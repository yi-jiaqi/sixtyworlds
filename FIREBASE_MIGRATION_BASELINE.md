# Firebase Migration Baseline Report

Generated: 2026-04-10 (America/New_York)

## 1) Backup status (completed)
- Backup root:
  - `local-data/firebase-cutover-backup/20260410_093810`
- Buckets backed up:
  - `s3://sixtyworlds-previews` -> `.../previews`
  - `s3://sixtyworlds-models` -> `.../models`
- Summary:
  - preview files: 10
  - model files: 10
  - preview size: 760K
  - model size: 81M
  - total size: 82M
- Reports:
  - `local-data/firebase-cutover-backup/20260410_093810/reports/backup-summary.txt`
  - `local-data/firebase-cutover-backup/20260410_093810/reports/backup-samples.txt`

## 2) Current auth architecture
- Frontend auth is Cognito Hosted UI + id_token localStorage:
  - `public/auth.js`
- Frontend sends bearer token via `Authorization` header:
  - `public/auth.js` (`authFetch`)
- API authorization is HTTP API JWT Authorizer in SAM:
  - `serverless/template.yaml` (`Auth -> Authorizers -> CognitoJWT`)
- Current stack parameter wiring:
  - `serverless/samconfig.toml` (`CognitoUserPoolId`, `CognitoUserPoolClientId`, `CognitoIssuer`)

## 3) Dependency baseline
- Root package (`/package.json`):
  - runtime deps: 14
  - dev deps: 1
  - currently not installed in this workspace (npm reports `MISSING`)
- Serverless package (`/serverless/package.json`):
  - runtime deps: 7
- Outdated (serverless):
  - AWS SDK packages can move from `3.1001.0` -> `3.1028.0`
  - `uuid` can move from `11.x` -> `13.x` (major)

## 4) Security baseline
- `npm audit` on `serverless/` reports 2 high vulnerabilities:
  - path: `@aws-sdk/client-cognito-identity-provider -> @aws-sdk/core -> @aws-sdk/xml-builder -> fast-xml-parser`
  - current `fast-xml-parser`: 5.4.1

## 5) Immediate migration work order
1. Add Firebase project config placeholders (without breaking current app runtime).
2. Implement Firebase auth module while preserving exported API used by pages.
3. Switch SAM JWT issuer/audience from Cognito to Firebase.
4. Deploy + smoke test protected routes.
