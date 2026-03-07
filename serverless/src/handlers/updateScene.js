import { jsonResponse, parseJsonBody, getPathParam, getJwtClaims } from '../lib/http.js';
import { ddb, TABLES, updateScene } from '../lib/dynamo.js';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';

export async function handler(event) {
  try {
    const claims = getJwtClaims(event);
    if (!claims?.sub) return jsonResponse(401, { error: 'Unauthorized' });

    const sceneId = getPathParam(event, 'sceneId');
    if (!sceneId) return jsonResponse(400, { error: 'Missing sceneId' });

    const body = parseJsonBody(event) || {};
    const updates = {};
    if (body.sequence !== undefined) updates.sequence = body.sequence;
    if (body.position) updates.position = JSON.stringify(body.position);
    if (body.rotation) updates.rotation = JSON.stringify(body.rotation);
    if (body.name) updates.name = body.name;

    if (Object.keys(updates).length === 0) {
      return jsonResponse(400, { error: 'No valid fields to update' });
    }

    const scanRes = await ddb.send(new ScanCommand({
      TableName: TABLES.scenes,
      FilterExpression: 'sceneId = :sid',
      ExpressionAttributeValues: { ':sid': sceneId }
    }));

    const scene = scanRes.Items?.[0];
    if (!scene) return jsonResponse(404, { error: 'Scene not found' });

    const result = await updateScene(scene.serial, scene.sk, updates);
    if (!result) return jsonResponse(400, { error: 'No valid fields to update' });

    return jsonResponse(200, { message: 'Scene updated successfully' });
  } catch (err) {
    console.error('updateScene error', err);
    return jsonResponse(500, { error: 'Failed to update scene' });
  }
}
