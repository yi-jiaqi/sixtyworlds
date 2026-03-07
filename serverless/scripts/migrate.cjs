const fs = require('fs');
const path = require('path');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, BatchWriteCommand } = require('@aws-sdk/lib-dynamodb');
const Database = require('better-sqlite3');

const REGION = process.env.REGION || 'us-east-2';
const WORLDS_TABLE = process.env.WORLDS_TABLE;
const AUTHORS_TABLE = process.env.AUTHORS_TABLE;
const COMMENTS_TABLE = process.env.COMMENTS_TABLE;
const SCENES_TABLE = process.env.SCENES_TABLE;
const META_TABLE = process.env.META_TABLE;

if (!WORLDS_TABLE || !AUTHORS_TABLE || !COMMENTS_TABLE || !SCENES_TABLE || !META_TABLE) {
  console.error('Missing table env vars. Set WORLDS_TABLE, AUTHORS_TABLE, COMMENTS_TABLE, SCENES_TABLE, META_TABLE.');
  process.exit(1);
}

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }), {
  marshallOptions: { removeUndefinedValues: true }
});

function readCsv(filePath) {
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  const lines = raw.split(/\r?\n/);
  const header = lines.shift().split(',');
  return lines.map((line) => {
    const values = line.split(',');
    const row = {};
    header.forEach((h, i) => {
      row[h.trim()] = values[i];
    });
    return row;
  });
}

function resolveDataPath(fileName) {
  const candidates = [
    path.join(process.cwd(), fileName),
    path.join(process.cwd(), '..', fileName)
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

async function batchPut(table, items) {
  const chunks = [];
  for (let i = 0; i < items.length; i += 25) {
    chunks.push(items.slice(i, i + 25));
  }
  for (const chunk of chunks) {
    const RequestItems = {
      [table]: chunk.map((Item) => ({ PutRequest: { Item } }))
    };
    await ddb.send(new BatchWriteCommand({ RequestItems }));
  }
}

async function migrateAuthors() {
  const authorsPath = resolveDataPath('authors.csv');
  if (!authorsPath) return;
  const rows = readCsv(authorsPath);
  const items = rows.map((r) => ({ uid: r.UID, author_name: r.author_name }));
  await batchPut(AUTHORS_TABLE, items);
  console.log('Authors migrated:', items.length);
}

async function migrateWorlds() {
  const worldsPath = resolveDataPath('worlds.csv');
  if (!worldsPath) return;
  const rows = readCsv(worldsPath);
  const items = rows.map((r) => ({
    serial: r.serial,
    model_name: r.model_name,
    author_uid: r.author_uid,
    upload_date: r.upload_date,
    configuration: r.configuration,
    keywords: r.keywords,
    likes: Number(r.likes || 0),
    gsi_time_pk: 'worlds',
    gsi_time_sk: `${r.upload_date}#${r.serial}`,
    gsi_likes_pk: 'worlds',
    gsi_likes_sk: `${String(r.likes || 0).padStart(10, '0')}#${r.serial}`,
    gsi_author_sk: `${r.upload_date}#${r.serial}`
  }));
  await batchPut(WORLDS_TABLE, items);
  console.log('Worlds migrated:', items.length);
  const nextSerial = String(items.length);
  await ddb.send(new PutCommand({
    TableName: META_TABLE,
    Item: { name: 'worlds', nextSerial: Number(nextSerial) }
  }));
}

async function migrateCommentsScenes() {
  const dbPath = resolveDataPath('comments.db');
  if (!dbPath) return;
  const db = new Database(dbPath, { readonly: true });

  const comments = db.prepare('SELECT * FROM comments').all();
  const commentItems = comments.map((c) => ({
    serial: c.serial,
    sk: `${c.createdAt}#${c.id}`,
    commentId: String(c.id),
    userId: c.userId,
    content: c.content,
    positionArray: c.positionArray || null,
    attachScene: c.attachScene ? 1 : 0,
    associatedSceneId: c.associatedSceneId ? String(c.associatedSceneId) : null,
    createdAt: c.createdAt
  }));
  await batchPut(COMMENTS_TABLE, commentItems);
  console.log('Comments migrated:', commentItems.length);

  const scenes = db.prepare('SELECT * FROM scenes').all();
  const sceneItems = scenes.map((s) => ({
    serial: String(s.serial),
    sk: `${String(s.sequence ?? 0).padStart(4, '0')}#${s.sceneId}`,
    sceneId: String(s.sceneId),
    sequence: s.sequence ?? null,
    ...(s.associatedCommentId ? { associatedCommentId: String(s.associatedCommentId) } : {}),
    position: s.position,
    rotation: s.rotation,
    name: s.name,
    createdAt: s.createdAt
  }));
  await batchPut(SCENES_TABLE, sceneItems);
  console.log('Scenes migrated:', sceneItems.length);
}

(async () => {
  await migrateAuthors();
  await migrateWorlds();
  await migrateCommentsScenes();
  console.log('Migration complete');
})();
