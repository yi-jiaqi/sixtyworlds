import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand, DeleteCommand, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';

const REGION = process.env.REGION;
const client = new DynamoDBClient({ region: REGION });
export const ddb = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true }
});

export const TABLES = {
  worlds: process.env.WORLDS_TABLE,
  authors: process.env.AUTHORS_TABLE,
  comments: process.env.COMMENTS_TABLE,
  scenes: process.env.SCENES_TABLE,
  meta: process.env.META_TABLE
};

export async function getWorld(serial) {
  const res = await ddb.send(new GetCommand({
    TableName: TABLES.worlds,
    Key: { serial }
  }));
  return res.Item || null;
}

export async function putWorld(item) {
  await ddb.send(new PutCommand({
    TableName: TABLES.worlds,
    Item: item
  }));
}

export async function upsertAuthor(uid, author_name) {
  await ddb.send(new PutCommand({
    TableName: TABLES.authors,
    Item: { uid, author_name }
  }));
}

export async function getAuthor(uid) {
  const res = await ddb.send(new GetCommand({
    TableName: TABLES.authors,
    Key: { uid }
  }));
  return res.Item || null;
}

export async function listWorldsByTime(limit, lastKey) {
  const res = await ddb.send(new QueryCommand({
    TableName: TABLES.worlds,
    IndexName: 'GSI_time',
    KeyConditionExpression: 'gsi_time_pk = :pk',
    ExpressionAttributeValues: { ':pk': 'worlds' },
    Limit: limit,
    ScanIndexForward: false,
    ExclusiveStartKey: lastKey || undefined
  }));
  return res;
}

export async function listWorldsByLikes(limit, lastKey) {
  const res = await ddb.send(new QueryCommand({
    TableName: TABLES.worlds,
    IndexName: 'GSI_likes',
    KeyConditionExpression: 'gsi_likes_pk = :pk',
    ExpressionAttributeValues: { ':pk': 'worlds' },
    Limit: limit,
    ScanIndexForward: false,
    ExclusiveStartKey: lastKey || undefined
  }));
  return res;
}

export async function listWorldsByAuthor(uid, limit, lastKey) {
  const res = await ddb.send(new QueryCommand({
    TableName: TABLES.worlds,
    IndexName: 'GSI_author',
    KeyConditionExpression: 'author_uid = :uid',
    ExpressionAttributeValues: { ':uid': uid },
    Limit: limit,
    ScanIndexForward: false,
    ExclusiveStartKey: lastKey || undefined
  }));
  return res;
}

export async function nextSerial() {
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
  await ddb.send(new PutCommand({
    TableName: TABLES.comments,
    Item: item
  }));
}

export async function deleteComment(serial, sk) {
  await ddb.send(new DeleteCommand({
    TableName: TABLES.comments,
    Key: { serial, sk }
  }));
}

export async function listComments(serial, limit) {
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
  await ddb.send(new PutCommand({
    TableName: TABLES.scenes,
    Item: item
  }));
}

export async function updateScene(serial, sk, updates) {
  const keys = Object.keys(updates);
  if (keys.length === 0) return null;
  const setExpr = keys.map((k, i) => `#k${i} = :v${i}`).join(', ');
  const exprNames = Object.fromEntries(keys.map((k, i) => [`#k${i}`, k]));
  const exprValues = Object.fromEntries(keys.map((k, i) => [`:v${i}`, updates[k]]));
  return await ddb.send(new UpdateCommand({
    TableName: TABLES.scenes,
    Key: { serial, sk },
    UpdateExpression: `SET ${setExpr}`,
    ExpressionAttributeNames: exprNames,
    ExpressionAttributeValues: exprValues,
    ReturnValues: 'UPDATED_NEW'
  }));
}

export async function deleteScene(serial, sk) {
  await ddb.send(new DeleteCommand({
    TableName: TABLES.scenes,
    Key: { serial, sk }
  }));
}

export async function listScenesBySerial(serial) {
  const res = await ddb.send(new QueryCommand({
    TableName: TABLES.scenes,
    KeyConditionExpression: 'serial = :serial',
    ExpressionAttributeValues: { ':serial': serial },
    ScanIndexForward: true
  }));
  return res.Items || [];
}

export async function listScenesByComment(commentId) {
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
  const putRequests = items.map((Item) => ({ PutRequest: { Item } }));
  await ddb.send(new BatchWriteCommand({
    RequestItems: { [table]: putRequests }
  }));
}
