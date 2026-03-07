import { jsonResponse, getPathParam, getJwtClaims } from '../lib/http.js';
import { ddb, TABLES, deleteScene } from '../lib/dynamo.js';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';

export async function handler(event) {
  try {
    const claims = getJwtClaims(event);
    if (!claims?.sub) return jsonResponse(401, { error: 'Unauthorized' });

    const sceneId = getPathParam(event, 'sceneId');
    if (!sceneId) return jsonResponse(400, { error: 'Missing sceneId' });

    const scanRes = await ddb.send(new ScanCommand({
      TableName: TABLES.scenes,
      FilterExpression: 'sceneId = :sid',
      ExpressionAttributeValues: { ':sid': sceneId }
    }));

    const scene = scanRes.Items?.[0];
    if (!scene) return jsonResponse(404, { error: 'Scene not found' });

    await deleteScene(scene.serial, scene.sk);
    return { statusCode: 204, body: '' };
  } catch (err) {
    console.error('deleteScene error', err);
    return jsonResponse(500, { error: 'Failed to delete scene' });
  }
}
