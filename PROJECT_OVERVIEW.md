# Sixty Worlds – How It Works

This document summarizes how the project works, the job of each JavaScript file, and conservative, low-risk improvement ideas.

## High-level architecture

- **Backend**: Node.js + Express in `app.js`.
- **Storage**:
  - **S3** for model files (`.glb/.gltf`) and preview images (`.jpg/.png/.jpeg`).
  - **CSV** (`worlds.csv`, `authors.csv`) for model metadata and author names.
  - **SQLite** (`comments.db`) for comments and scenes.
- **Auth**: AWS Cognito OpenID Connect (OIDC) via `openid-client`.
- **Frontend**: Static files in `public/`, with Three.js-based viewer and uploader.

## Runtime flow (happy path)

1. **User visits the site**
   - `GET /` serves `public/home.html` (static).
   - Frontend JS requests `/api/getPreviews` to populate the gallery.

2. **User logs in**
   - `GET /login` sends the user to Cognito.
   - `GET /callback` exchanges the code for tokens and stores `userInfo` in the session.

3. **Viewing a world**
   - Frontend requests `GET /api/getModel/:serial`.
   - Backend reads CSV row by serial and returns a short-lived presigned S3 URL for the model.
   - Three.js loads the model and enables interaction/touring.

4. **Uploading a world**
   - Frontend collects metadata and calls `POST /api/uploadWorld`.
   - Backend appends to `authors.csv` and `worlds.csv` and returns presigned S3 URLs.
   - Frontend uploads the model file and a preview image directly to S3.

5. **Comments & scenes**
   - Comments (and optional scene snapshots) are stored in SQLite via `/api/comments` and `/api/scenes`.

## Secrets and credentials

- **Local secrets file**: `.env` in the repo root (same level as `app.js`). This is where we keep secrets like the session secret and Cognito client secret when not hardcoding them in code.
- **Git ignore**: `.gitignore` explicitly ignores `.env`, so secrets are not committed.
- **AWS credentials (local dev)**: provided through standard AWS SDK sources (for example environment variables or `~/.aws/credentials`), not stored in the repo.

## JavaScript files and what they do

### Backend

- `app.js`
  - Express server and routing.
  - Cognito OIDC login flow and session handling.
  - CSV-based metadata store for worlds and authors.
  - S3 presigned URL generation for previews and models.
  - API endpoints for previews, models, uploads, comments, and scenes.

- `db.js`
  - SQLite setup and migrations for `comments` and `scenes` tables.
  - CRUD helpers for comments and scenes.

- `ecosystem.config.js`
  - PM2 process configuration for running in dev/prod modes.

### Frontend (custom)

- `public/script.js`
  - Fetches previews (`/api/getPreviews`) and renders the gallery.
  - Fetches model data (`/api/getModel/:serial`).
  - Opens the upload file picker and boots upload flow.

- `public/load.js`
  - Three.js scene setup and rendering loop.
  - Camera, lights, gravity, collision, and movement control.
  - Model loading and physics/tour mechanics.

- `public/upload.js`
  - Handles upload flow: metadata → `/api/uploadWorld` → S3 uploads.
  - Captures the preview image from the Three.js canvas.

- `public/ui.js`
  - UI layout logic for desktop vs. mobile.
  - Loading gear/progress UI.
  - UI toggles, panels, and interaction helpers.

- `public/backups/*.js`
  - Backup or experimental code snapshots (not active runtime code).

### Frontend (vendor libraries)

- `public/build/three.module.js`
  - Three.js core build.

- `public/jsm/**`
  - Three.js addons and helpers (loaders, math, controls, etc.).
  - These are third‑party library files and are not project logic.

- `public/lib/nipple.js`
  - Third‑party joystick library for mobile control.

## Conservative, safe improvements

These suggestions are intentionally low-risk and minimize behavior changes.

1. **Move secrets to environment variables**
   - In `app.js`, `client_secret` and session `secret` are hardcoded. Put them in `.env` and read via `process.env`.

2. **Harden session and security defaults**
   - Consider `cookie.secure` to match `ENV === 'pro'` (current check uses `'production'`).
   - Add `helmet` with a conservative CSP if possible.

3. **Input validation and error handling**
   - Validate `req.body` for `/api/uploadWorld`, `/api/comments`, and `/api/scenes` to prevent malformed data from breaking CSV or DB.
   - Add guards for JSON parsing of `keywords` and `positionArray` on the frontend/back.

4. **CSV concurrency safety**
   - Appending to CSV from multiple requests risks race conditions.
   - A simple lock (or a small migration to SQLite for metadata) would be safer.

5. **Reduce duplicated or unused code paths**
   - There is legacy code (e.g., `/upload-model`) and some repeated auth callback logic. Prune if confirmed unused.

6. **Improve logging clarity**
   - Use a small logger wrapper and consistent log levels for easier debugging.

7. **Explicit CORS origin list**
   - Keep only known domains and consider config-driven list per environment.

If you want, I can turn any of these into a concrete patch and keep behavior unchanged unless you ask otherwise.
