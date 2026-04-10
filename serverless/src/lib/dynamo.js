import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand, DeleteCommand, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';

const LOCAL_DATA_MODE = process.env.LOCAL_DATA_MODE === '1';
const REGION = process.env.REGION || 'us-east-2';
const DDB_ENDPOINT = process.env.DDB_ENDPOINT || process.env.AWS_DDB_ENDPOINT;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');
const LOCAL_DATA_DIR = path.resolve(process.env.LOCAL_DATA_DIR || path.join(REPO_ROOT, 'local-data', 'local-db'));

function ensureLocalDataDir() {
  if (!fs.existsSync(LOCAL_DATA_DIR)) {
    fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
  }
}

function dataFile(fileName) {
  ensureLocalDataDir();
  return path.join(LOCAL_DATA_DIR, fileName);
}

function readJson(fileName, fallback) {
  const filePath = dataFile(fileName);
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  const raw = fs.readFileSync(filePath, 'utf-8');
  if (!raw.trim()) {
    return fallback;
  }
  return JSON.parse(raw);
}

function writeJson(fileName, value) {
  const filePath = dataFile(fileName);
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf-8');
}

function normalizeNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function stringEq(a, b) {
  return String(a) === String(b);
}

function tableAlias(tableName) {
  const lower = String(tableName || '').toLowerCase();
  if (lower.includes('world')) return 'worlds';
  if (lower.includes('author')) return 'authors';
  if (lower.includes('comment')) return 'comments';
  if (lower.includes('scene')) return 'scenes';
  if (lower.includes('meta')) return 'meta';
  return null;
}

function readLocal(alias) {
  if (alias === 'meta') {
    return readJson('meta.json', { nextSerial: 0 });
  }
  return readJson(`${alias}.json`, []);
}

function writeLocal(alias, value) {
  if (alias === 'meta') {
    writeJson('meta.json', value);
    return;
  }
  writeJson(`${alias}.json`, value);
}

function dedupeAndUpsert(items, alias) {
  const current = readLocal(alias);
  const rows = Array.isArray(current) ? current : [];
  const upserted = [...rows];
  for (const item of items) {
    if (alias === 'worlds') {
      const idx = upserted.findIndex((row) => stringEq(row.serial, item.serial));
      if (idx >= 0) upserted[idx] = item; else upserted.push(item);
      continue;
    }
    if (alias === 'authors') {
      const idx = upserted.findIndex((row) => stringEq(row.uid, item.uid));
      if (idx >= 0) upserted[idx] = item; else upserted.push(item);
      continue;
    }
    if (alias === 'comments') {
      const idx = upserted.findIndex((row) => stringEq(row.serial, item.serial) && stringEq(row.sk, item.sk));
      if (idx >= 0) upserted[idx] = item; else upserted.push(item);
      continue;
    }
    if (alias === 'scenes') {
      const idx = upserted.findIndex((row) => stringEq(row.serial, item.serial) && stringEq(row.sk, item.sk));
      if (idx >= 0) upserted[idx] = item; else upserted.push(item);
      continue;
    }
  }
  writeLocal(alias, upserted);
}

function makeLocalDdb() {
  return {
    async send(command) {
      const input = command?.input || {};
      const alias = tableAlias(input.TableName);
      if (!alias) return { Items: [] };

      const rows = readLocal(alias);
      if (!Array.isArray(rows)) return { Items: [] };

      const expr = String(input.FilterExpression || '');
      const values = input.ExpressionAttributeValues || {};

      if (expr.includes('sceneId') && values[':sid'] !== undefined) {
        return { Items: rows.filter((row) => stringEq(row.sceneId, values[':sid'])) };
      }
      if (expr.includes('commentId') && values[':cid'] !== undefined) {
        return { Items: rows.filter((row) => stringEq(row.commentId, values[':cid'])) };
      }
      return { Items: rows };
    }
  };
}

function makeCloudDdb() {
  const client = new DynamoDBClient({
    region: REGION,
    ...(DDB_ENDPOINT ? {
      endpoint: DDB_ENDPOINT,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'local',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'local'
      }
    } : {})
  });
  return DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true }
  });
}

export const ddb = LOCAL_DATA_MODE ? makeLocalDdb() : makeCloudDdb();

export const TABLES = {
  worlds: process.env.WORLDS_TABLE || 'WorldsTable',
  authors: process.env.AUTHORS_TABLE || 'AuthorsTable',
  comments: process.env.COMMENTS_TABLE || 'CommentsTable',
  scenes: process.env.SCENES_TABLE || 'ScenesTable',
  meta: process.env.META_TABLE || 'MetaTable'
};

export async function getWorld(serial) {
  if (LOCAL_DATA_MODE) {
    const worlds = readLocal('worlds');
    return worlds.find((item) => stringEq(item.serial, serial)) || null;
  }
  const res = await ddb.send(new GetCommand({
    TableName: TABLES.worlds,
    Key: { serial }
  }));
  return res.Item || null;
}

export async function putWorld(item) {
  if (LOCAL_DATA_MODE) {
    dedupeAndUpsert([item], 'worlds');
    return;
  }
  await ddb.send(new PutCommand({
    TableName: TABLES.worlds,
    Item: item
  }));
}

export async function upsertAuthor(uid, author_name) {
  if (LOCAL_DATA_MODE) {
    dedupeAndUpsert([{ uid, author_name }], 'authors');
    return;
  }
  await ddb.send(new PutCommand({
    TableName: TABLES.authors,
    Item: { uid, author_name }
  }));
}

export async function getAuthor(uid) {
  if (LOCAL_DATA_MODE) {
    const authors = readLocal('authors');
    return authors.find((item) => stringEq(item.uid, uid)) || null;
  }
  const res = await ddb.send(new GetCommand({
    TableName: TABLES.authors,
    Key: { uid }
  }));
  return res.Item || null;
}

export async function listWorldsByTime(limit) {
  if (LOCAL_DATA_MODE) {
    const worlds = readLocal('worlds')
      .slice()
      .sort((a, b) => String(b.gsi_time_sk || `${b.upload_date || ''}#${b.serial || ''}`).localeCompare(String(a.gsi_time_sk || `${a.upload_date || ''}#${a.serial || ''}`)));
    return { Items: worlds.slice(0, limit) };
  }
  const res = await ddb.send(new QueryCommand({
    TableName: TABLES.worlds,
    IndexName: 'GSI_time',
    KeyConditionExpression: 'gsi_time_pk = :pk',
    ExpressionAttributeValues: { ':pk': 'worlds' },
    Limit: limit,
    ScanIndexForward: false
  }));
  return res;
}

export async function listWorldsByLikes(limit) {
  if (LOCAL_DATA_MODE) {
    const worlds = readLocal('worlds')
      .slice()
      .sort((a, b) => normalizeNumber(b.likes) - normalizeNumber(a.likes));
    return { Items: worlds.slice(0, limit) };
  }
  const res = await ddb.send(new QueryCommand({
    TableName: TABLES.worlds,
    IndexName: 'GSI_likes',
    KeyConditionExpression: 'gsi_likes_pk = :pk',
    ExpressionAttributeValues: { ':pk': 'worlds' },
    Limit: limit,
    ScanIndexForward: false
  }));
  return res;
}

export async function listWorldsByAuthor(uid, limit) {
  if (LOCAL_DATA_MODE) {
    const worlds = readLocal('worlds')
      .filter((item) => stringEq(item.author_uid, uid))
      .sort((a, b) => String(b.gsi_author_sk || `${b.upload_date || ''}#${b.serial || ''}`).localeCompare(String(a.gsi_author_sk || `${a.upload_date || ''}#${a.serial || ''}`)));
    return { Items: worlds.slice(0, limit) };
  }
  const res = await ddb.send(new QueryCommand({
    TableName: TABLES.worlds,
    IndexName: 'GSI_author',
    KeyConditionExpression: 'author_uid = :uid',
    ExpressionAttributeValues: { ':uid': uid },
    Limit: limit,
    ScanIndexForward: false
  }));
  return res;
}

export async function nextSerial() {
  if (LOCAL_DATA_MODE) {
    const meta = readLocal('meta');
    const worlds = readLocal('worlds');
    const maxSerial = worlds.reduce((max, item) => Math.max(max, normalizeNumber(item.serial, -1)), -1);
    const current = normalizeNumber(meta.nextSerial, maxSerial);
    const next = current + 1;
    writeLocal('meta', { ...meta, name: 'worlds', nextSerial: next });
    return String(next);
  }
  const res = await ddb.send(new UpdateCommand({
    TableName: TABLES.meta,
    Key: { name: 'worlds' },
    UpdateExpression: 'SET nextSerial = if_not_exists(nextSerial, :zero) + :inc',
    ExpressionAttributeValues: { ':inc': 1, ':zero': 0 },
    ReturnValues: 'UPDATED_NEW'
  }));
  const value = res.Attributes?.nextSerial;
  return String(value);
}

export async function addComment(item) {
  if (LOCAL_DATA_MODE) {
    dedupeAndUpsert([item], 'comments');
    return;
  }
  await ddb.send(new PutCommand({
    TableName: TABLES.comments,
    Item: item
  }));
}

export async function deleteComment(serial, sk) {
  if (LOCAL_DATA_MODE) {
    const rows = readLocal('comments').filter((item) => !(stringEq(item.serial, serial) && stringEq(item.sk, sk)));
    writeLocal('comments', rows);
    return;
  }
  await ddb.send(new DeleteCommand({
    TableName: TABLES.comments,
    Key: { serial, sk }
  }));
}

export async function listComments(serial, limit) {
  if (LOCAL_DATA_MODE) {
    return readLocal('comments')
      .filter((item) => stringEq(item.serial, serial))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, limit);
  }
  const res = await ddb.send(new QueryCommand({
    TableName: TABLES.comments,
    KeyConditionExpression: 'serial = :serial',
    ExpressionAttributeValues: { ':serial': serial },
    Limit: limit,
    ScanIndexForward: false
  }));
  return res.Items || [];
}

export async function addScene(item) {
  if (LOCAL_DATA_MODE) {
    dedupeAndUpsert([item], 'scenes');
    return;
  }
  await ddb.send(new PutCommand({
    TableName: TABLES.scenes,
    Item: item
  }));
}

export async function updateScene(serial, sk, updates) {
  if (LOCAL_DATA_MODE) {
    const rows = readLocal('scenes');
    const idx = rows.findIndex((item) => stringEq(item.serial, serial) && stringEq(item.sk, sk));
    if (idx < 0) return null;
    rows[idx] = { ...rows[idx], ...updates };
    writeLocal('scenes', rows);
    return { Attributes: rows[idx] };
  }
  const keys = Object.keys(updates);
  if (keys.length === 0) return null;
  const setExpr = keys.map((k, i) => `#k${i} = :v${i}`).join(', ');
  const exprNames = Object.fromEntries(keys.map((k, i) => [`#k${i}`, k]));
  const exprValues = Object.fromEntries(keys.map((k, i) => [`:v${i}`, updates[k]]));
  return ddb.send(new UpdateCommand({
    TableName: TABLES.scenes,
    Key: { serial, sk },
    UpdateExpression: `SET ${setExpr}`,
    ExpressionAttributeNames: exprNames,
    ExpressionAttributeValues: exprValues,
    ReturnValues: 'UPDATED_NEW'
  }));
}

export async function deleteScene(serial, sk) {
  if (LOCAL_DATA_MODE) {
    const rows = readLocal('scenes').filter((item) => !(stringEq(item.serial, serial) && stringEq(item.sk, sk)));
    writeLocal('scenes', rows);
    return;
  }
  await ddb.send(new DeleteCommand({
    TableName: TABLES.scenes,
    Key: { serial, sk }
  }));
}

export async function listScenesBySerial(serial) {
  if (LOCAL_DATA_MODE) {
    return readLocal('scenes')
      .filter((item) => stringEq(item.serial, serial))
      .sort((a, b) => normalizeNumber(a.sequence, 999999) - normalizeNumber(b.sequence, 999999));
  }
  const res = await ddb.send(new QueryCommand({
    TableName: TABLES.scenes,
    KeyConditionExpression: 'serial = :serial',
    ExpressionAttributeValues: { ':serial': serial },
    ScanIndexForward: true
  }));
  return res.Items || [];
}

export async function listScenesByComment(commentId) {
  if (LOCAL_DATA_MODE) {
    return readLocal('scenes')
      .filter((item) => stringEq(item.associatedCommentId, commentId))
      .sort((a, b) => normalizeNumber(a.sequence, 999999) - normalizeNumber(b.sequence, 999999));
  }
  const res = await ddb.send(new QueryCommand({
    TableName: TABLES.scenes,
    IndexName: 'GSI_comment',
    KeyConditionExpression: 'associatedCommentId = :cid',
    ExpressionAttributeValues: { ':cid': commentId },
    ScanIndexForward: true
  }));
  return res.Items || [];
}

export async function batchWrite(items, table) {
  if (LOCAL_DATA_MODE) {
    const alias = tableAlias(table);
    if (!alias) return;
    if (alias === 'meta') {
      const item = items[items.length - 1] || { nextSerial: 0 };
      writeLocal('meta', item);
      return;
    }
    dedupeAndUpsert(items, alias);
    return;
  }
  const putRequests = items.map((Item) => ({ PutRequest: { Item } }));
  await ddb.send(new BatchWriteCommand({
    RequestItems: { [table]: putRequests }
  }));
}
