import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const CLOUD_EXPORT_DIR = path.join(REPO_ROOT, 'local-data', 'cloud-export');
const LOCAL_DB_DIR = path.join(REPO_ROOT, 'local-data', 'local-db');
const LOCAL_S3_DIR = path.join(REPO_ROOT, 'local-data', 'local-s3');

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  const raw = fs.readFileSync(filePath, 'utf-8');
  if (!raw.trim()) return fallback;
  return JSON.parse(raw);
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf-8');
}

function fromDdb(node) {
  if (Array.isArray(node)) return node.map(fromDdb);
  if (!node || typeof node !== 'object') return node;

  const keys = Object.keys(node);
  if (keys.length === 1) {
    if (keys[0] === 'S') return node.S;
    if (keys[0] === 'N') {
      const asNumber = Number(node.N);
      return Number.isFinite(asNumber) ? asNumber : node.N;
    }
    if (keys[0] === 'BOOL') return node.BOOL;
    if (keys[0] === 'NULL') return null;
    if (keys[0] === 'L') return node.L.map(fromDdb);
    if (keys[0] === 'M') {
      return Object.fromEntries(Object.entries(node.M).map(([k, v]) => [k, fromDdb(v)]));
    }
  }

  return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, fromDdb(v)]));
}

function loadScanItems(logicalName) {
  const filePath = path.join(CLOUD_EXPORT_DIR, `${logicalName}.scan.json`);
  const payload = readJson(filePath, { Items: [] });
  return (payload.Items || []).map(fromDdb);
}

function toIsoDate(value) {
  if (!value) return new Date().toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function getModelSerials() {
  const modelDir = path.join(LOCAL_S3_DIR, 'models');
  if (!fs.existsSync(modelDir)) return [];
  return fs.readdirSync(modelDir)
    .filter((name) => name.endsWith('.glb') || name.endsWith('.gltf'))
    .map((name) => name.replace(/\.(glb|gltf)$/i, ''))
    .filter((serial) => serial.length > 0);
}

function detectAuthorForSerial(serial, fallbackAuthor) {
  const previewDir = path.join(LOCAL_S3_DIR, 'previews');
  if (!fs.existsSync(previewDir)) return fallbackAuthor;
  const candidates = fs.readdirSync(previewDir).filter((name) => {
    return new RegExp(`-${String(serial)}\\.(jpeg|jpg|png)$`, 'i').test(name);
  });
  if (candidates.length === 0) return fallbackAuthor;
  const fileName = candidates[0];
  const match = fileName.match(/^(.*)-[^-]+\.(jpeg|jpg|png)$/i);
  return match?.[1] || fallbackAuthor;
}

function buildFallbackWorlds(authors, comments, scenes) {
  const fallbackAuthor = authors[0]?.uid || 'local-author';
  const serialSet = new Set([
    ...comments.map((item) => String(item.serial)),
    ...scenes.map((item) => String(item.serial)),
    ...getModelSerials()
  ]);
  const serials = [...serialSet].filter(Boolean).sort((a, b) => Number(a) - Number(b));

  return serials.map((serial) => {
    const author_uid = detectAuthorForSerial(serial, fallbackAuthor);
    const upload_date = new Date().toISOString().slice(0, 10);
    return {
      serial: String(serial),
      model_name: `Local World ${serial}`,
      author_uid,
      upload_date,
      configuration: '"[0,0,0,0,0,0]"',
      keywords: '[]',
      likes: 0,
      gsi_time_pk: 'worlds',
      gsi_time_sk: `${upload_date}#${serial}`,
      gsi_likes_pk: 'worlds',
      gsi_likes_sk: `${String(0).padStart(10, '0')}#${serial}`,
      gsi_author_sk: `${upload_date}#${serial}`
    };
  });
}

function normalizeWorlds(worlds) {
  return worlds.map((world) => {
    const upload_date = toIsoDate(world.upload_date);
    const serial = String(world.serial);
    const likes = Number(world.likes || 0);
    return {
      ...world,
      serial,
      upload_date,
      likes,
      gsi_time_pk: world.gsi_time_pk || 'worlds',
      gsi_time_sk: world.gsi_time_sk || `${upload_date}#${serial}`,
      gsi_likes_pk: world.gsi_likes_pk || 'worlds',
      gsi_likes_sk: world.gsi_likes_sk || `${String(likes).padStart(10, '0')}#${serial}`,
      gsi_author_sk: world.gsi_author_sk || `${upload_date}#${serial}`
    };
  });
}

function buildMeta(metaItems, worlds) {
  const existing = metaItems.find((item) => item.name === 'worlds') || {};
  const maxSerial = worlds.reduce((max, world) => {
    const parsed = Number(world.serial);
    return Number.isFinite(parsed) ? Math.max(max, parsed) : max;
  }, -1);
  const nextSerial = Number.isFinite(Number(existing.nextSerial))
    ? Number(existing.nextSerial)
    : maxSerial;
  return { name: 'worlds', nextSerial };
}

function main() {
  ensureDir(LOCAL_DB_DIR);

  const authors = loadScanItems('AuthorsTable');
  const comments = loadScanItems('CommentsTable');
  const scenes = loadScanItems('ScenesTable');
  const metaItems = loadScanItems('MetaTable');
  let worlds = loadScanItems('WorldsTable');

  if (worlds.length === 0) {
    worlds = buildFallbackWorlds(authors, comments, scenes);
  }

  worlds = normalizeWorlds(worlds);
  const meta = buildMeta(metaItems, worlds);

  writeJson(path.join(LOCAL_DB_DIR, 'authors.json'), authors);
  writeJson(path.join(LOCAL_DB_DIR, 'comments.json'), comments);
  writeJson(path.join(LOCAL_DB_DIR, 'scenes.json'), scenes);
  writeJson(path.join(LOCAL_DB_DIR, 'worlds.json'), worlds);
  writeJson(path.join(LOCAL_DB_DIR, 'meta.json'), meta);

  writeJson(path.join(LOCAL_DB_DIR, '_summary.json'), {
    generatedAt: new Date().toISOString(),
    source: 'cloud-export',
    counts: {
      authors: authors.length,
      comments: comments.length,
      scenes: scenes.length,
      worlds: worlds.length
    },
    notes: [
      'Worlds table in cloud export was empty; fallback records may be synthesized from comments/scenes/models.',
      'Meta table is normalized to { name: "worlds", nextSerial }.'
    ]
  });

  console.log('Local data prepared successfully.');
  console.log(`authors=${authors.length}, comments=${comments.length}, scenes=${scenes.length}, worlds=${worlds.length}`);
}

main();
