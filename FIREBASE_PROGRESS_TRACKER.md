# Firebase Migration Progress Tracker

Updated: 2026-04-10

## Done
- [x] Migration plan created
- [x] Cloud asset backup completed (models + previews)
- [x] Firebase project configured (Google + Email providers, authorized domains)
- [x] Frontend auth migrated to Firebase runtime mode
- [x] Login entry page added (`/login.html`)
- [x] API Gateway JWT authorizer switched to Firebase issuer/audience
- [x] SAM build and deploy completed

## In Progress
- [ ] Browser smoke tests with real user sessions

## To Do
1. Validate Google login from `login.html` -> redirect to `profile.html`.
2. Validate Email sign-up and sign-in flow.
3. Validate upload flow from profile (`Share` button).
4. Validate authenticated comment + scene creation in tour page.
5. Confirm logout behavior and session persistence across refresh.
6. Document re-upload checklist for existing worlds under new accounts.

## Notes
- API base URL:
  - `https://qppiybp6o6.execute-api.us-east-2.amazonaws.com/dev`
- Backup path:
  - `local-data/firebase-cutover-backup/20260410_093810`
- Current migration strategy:
  - no user UID migration
  - manual account re-registration
  - S3 remains the storage backend
