import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handler as addComment } from './src/handlers/addComment.js';
import { handler as addScene } from './src/handlers/addScene.js';
import { handler as deleteComment } from './src/handlers/deleteComment.js';
import { handler as deleteScene } from './src/handlers/deleteScene.js';
import { handler as getAuthorName } from './src/handlers/getAuthorName.js';
import { handler as getAuthorUid } from './src/handlers/getAuthorUid.js';
import { handler as getComments } from './src/handlers/getComments.js';
import { handler as getModel } from './src/handlers/getModel.js';
import { handler as getPreviews } from './src/handlers/getPreviews.js';
import { handler as getScenesByComment } from './src/handlers/getScenesByComment.js';
import { handler as getScenesByProject } from './src/handlers/getScenesByProject.js';
import { handler as getScenesBySerial } from './src/handlers/getScenesBySerial.js';
import { handler as rearrangeScenes } from './src/handlers/rearrangeScenes.js';
import { handler as renameScene } from './src/handlers/renameScene.js';
import { handler as updateScene } from './src/handlers/updateScene.js';
import { handler as uploadWorld } from './src/handlers/uploadWorld.js';
import { handler as userState } from './src/handlers/userState.js';
import { resolveLocalObjectPath } from './src/lib/s3.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.LOCAL_PORT || 3001);
const LOCAL_BASE_URL = process.env.LOCAL_BASE_URL || `http://127.0.0.1:${PORT}`;
const LOCAL_AUTH_BYPASS = process.env.LOCAL_AUTH_BYPASS === '1';

const routes = [
  ['GET', '/api/getPreviews', getPreviews],
  ['GET', '/api/getModel/:serial', getModel],
  ['POST', '/api/uploadWorld', uploadWorld],
  ['GET', '/api/comments', getComments],
  ['POST', '/api/comments', addComment],
  ['DELETE', '/api/comments/:id', deleteComment],
  ['GET', '/api/scenes', getScenesBySerial],
  ['POST', '/api/scenes', addScene],
  ['PATCH', '/api/scenes/:sceneId', updateScene],
  ['DELETE', '/api/scenes/:sceneId', deleteScene],
  ['GET', '/api/scenes/comment/:commentId', getScenesByComment],
  ['GET', '/api/scenes/project/:serial', getScenesByProject],
  ['PUT', '/api/scenes/:serial/rearrange', rearrangeScenes],
  ['PATCH', '/api/scenes/:serial/rename', renameScene],
  ['GET', '/api/getAuthorName/:uid', getAuthorName],
  ['GET', '/api/getAuthorUID/:serial', getAuthorUid],
  ['GET', '/api/user-state', userState]
];

function parseQuery(urlObj) {
  const out = {};
  for (const [key, value] of urlObj.searchParams.entries()) {
    out[key] = value;
  }
  return out;
}

function matchRoute(method, pathname) {
  const incoming = pathname.split('/').filter(Boolean);
  for (const [routeMethod, pattern, handler] of routes) {
    if (routeMethod !== method) continue;
    const expected = pattern.split('/').filter(Boolean);
    if (expected.length !== incoming.length) continue;

    const pathParameters = {};
    let ok = true;
    for (let i = 0; i < expected.length; i += 1) {
      const exp = expected[i];
      const got = incoming[i];
      if (exp.startsWith(':')) {
        pathParameters[exp.slice(1)] = decodeURIComponent(got);
      } else if (exp !== got) {
        ok = false;
        break;
      }
    }
    if (ok) return { handler, pathParameters };
  }
  return null;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS'
  });
  res.end(JSON.stringify(payload));
}

function contentTypeFor(filePath) {
  if (filePath.endsWith('.html')) return 'text/html; charset=utf-8';
  if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) return 'text/javascript; charset=utf-8';
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (filePath.endsWith('.svg')) return 'image/svg+xml';
  if (filePath.endsWith('.ico')) return 'image/x-icon';
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
  if (filePath.endsWith('.woff2')) return 'font/woff2';
  if (filePath.endsWith('.woff')) return 'font/woff';
  if (filePath.endsWith('.ttf')) return 'font/ttf';
  if (filePath.endsWith('.jpeg') || filePath.endsWith('.jpg')) return 'image/jpeg';
  if (filePath.endsWith('.png')) return 'image/png';
  if (filePath.endsWith('.glb')) return 'model/gltf-binary';
  if (filePath.endsWith('.gltf')) return 'model/gltf+json';
  return 'application/octet-stream';
}

function safeResolve(base, target) {
  const resolved = path.resolve(base, target);
  if (!resolved.startsWith(base)) {
    throw new Error('Invalid path');
  }
  return resolved;
}

async function handleLocalFileGet(pathname, res) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length < 3) {
    sendJson(res, 400, { error: 'Invalid local file path' });
    return;
  }
  const bucket = decodeURIComponent(parts[1]);
  const key = decodeURIComponent(parts.slice(2).join('/'));
  const filePath = resolveLocalObjectPath(bucket, key);
  const safePath = safeResolve(path.join(REPO_ROOT, 'local-data', 'local-s3'), path.relative(path.join(REPO_ROOT, 'local-data', 'local-s3'), filePath));
  const exists = fs.existsSync(safePath);

  if (!exists) {
    sendJson(res, 404, { error: 'File not found' });
    return;
  }

  const data = fs.readFileSync(safePath);
  res.writeHead(200, {
    'Content-Type': contentTypeFor(safePath),
    'Access-Control-Allow-Origin': '*'
  });
  res.end(data);
}

// Local runtime config that overrides auth.runtime.js for local development
function getLocalRuntimeConfig() {
  return {
    provider: 'local',
    cognito: {},
    firebase: null,
    apiBaseUrl: LOCAL_BASE_URL
  };
}

// Mock user for local development bypass
function getLocalMockUser() {
  return {
    sub: 'local-dev-user-001',
    email: 'dev@localhost',
    name: 'Local Developer',
    nickname: 'Dev'
  };
}

async function handlePublicGet(pathname, method, res) {
  const publicRoot = path.join(REPO_ROOT, 'public');
  // Route mapping for clean URLs (without .html extension)
  const routeMap = {
    'profile': 'profile.html',
    'login': 'login.html',
    'home': 'home.html',
    'tour': 'tour.html'
  };
  
  let trimmed = pathname === '/' ? 'home.html' : pathname.replace(/^\/+/, '');
  
  // Check if it's a clean route (e.g., /profile -> profile.html)
  if (routeMap[trimmed]) {
    trimmed = routeMap[trimmed];
  }
  
  const decoded = decodeURIComponent(trimmed);
  const candidates = [decoded];
  if (!path.extname(decoded)) {
    candidates.push(`${decoded}.html`);
  }

  let foundPath = null;
  for (const rel of candidates) {
    const safePath = safeResolve(publicRoot, rel);
    if (fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
      foundPath = safePath;
      break;
    }
  }

  if (!foundPath) return false;

  const headers = {
    'Content-Type': contentTypeFor(foundPath),
    'Access-Control-Allow-Origin': '*'
  };

  if (method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return true;
  }

  let data = fs.readFileSync(foundPath);

  // Inject local runtime config override for HTML files
  if (foundPath.endsWith('.html')) {
    const html = data.toString('utf-8');
    const injectedScript = `<script>window.__SW_AUTH_RUNTIME__ = ${JSON.stringify(getLocalRuntimeConfig())};</script>`;
    // Insert after <head> tag
    data = html.replace(/<head>/i, `<head>\n${injectedScript}`);
  }

  // Serve local runtime config for auth.runtime.js
  if (foundPath.endsWith('auth.runtime.js')) {
    const config = getLocalRuntimeConfig();
    data = `window.__SW_AUTH_RUNTIME__ = ${JSON.stringify(config, null, 2)};`;
  }

  res.writeHead(200, headers);
  res.end(data);
  return true;
}

async function handleLocalFilePut(pathname, req, res) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length < 3) {
    sendJson(res, 400, { error: 'Invalid local upload path' });
    return;
  }
  const bucket = decodeURIComponent(parts[1]);
  const key = decodeURIComponent(parts.slice(2).join('/'));
  const filePath = resolveLocalObjectPath(bucket, key);
  const localS3Root = path.join(REPO_ROOT, 'local-data', 'local-s3');
  const safePath = safeResolve(localS3Root, path.relative(localS3Root, filePath));
  fs.mkdirSync(path.dirname(safePath), { recursive: true });
  const bodyBuffer = await readBody(req);
  fs.writeFileSync(safePath, bodyBuffer);
  sendJson(res, 200, { ok: true, key, bucket });
}

async function handleLambdaRoute(match, req, res, urlObj) {
  const bodyBuffer = await readBody(req);
  const bodyText = bodyBuffer.length > 0 ? bodyBuffer.toString('utf-8') : null;
  
  // In bypass mode, use mock user; otherwise check header
  const mockUser = LOCAL_AUTH_BYPASS ? getLocalMockUser() : null;
  const userSub = req.headers['x-local-user-sub'] || mockUser?.sub;
  
  const event = {
    headers: req.headers,
    queryStringParameters: parseQuery(urlObj),
    pathParameters: match.pathParameters,
    body: bodyText,
    requestContext: {
      authorizer: {
        jwt: {
          claims: userSub
            ? { 
                sub: userSub,
                email: mockUser?.email,
                name: mockUser?.name,
                nickname: mockUser?.nickname
              }
            : {}
        }
      }
    }
  };

  const response = await match.handler(event);
  const statusCode = response?.statusCode || 200;
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    ...(response?.headers || {})
  };
  const body = response?.body ?? '';

  res.writeHead(statusCode, headers);
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const pathname = urlObj.pathname;

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS'
      });
      res.end();
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && pathname.startsWith('/local-s3/')) {
      await handleLocalFileGet(pathname, res);
      return;
    }

    if (req.method === 'PUT' && pathname.startsWith('/local-upload/')) {
      await handleLocalFilePut(pathname, req, res);
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && !pathname.startsWith('/api/')) {
      const served = await handlePublicGet(pathname, req.method, res);
      if (served) return;
    }

    const match = matchRoute(req.method, pathname);
    if (!match) {
      sendJson(res, 404, { error: 'Not Found', method: req.method, path: pathname });
      return;
    }

    await handleLambdaRoute(match, req, res, urlObj);
  } catch (error) {
    console.error('local-api error', error);
    sendJson(res, 500, { error: 'Internal Server Error', detail: String(error.message || error) });
  }
});

server.listen(PORT, () => {
  console.log(`[local-api] running on http://127.0.0.1:${PORT}`);
});
