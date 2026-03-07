import { jsonResponse, parseJsonBody, getPathParam, getJwtClaims } from '../lib/http.js';
import { ddb, TABLES, updateScene } from '../lib/dynamo.js';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';

export async function handler(event) {
  try {
    const claims = getJwtClaims(event);
    if (!claims?.sub) return jsonResponse(401, { error: 'Unauthorized' });

    const serial = getPathParam(event, 'serial');
    const body = parseJsonBody(event) || {};
    const sequences = body.sequences;

    if (!serial || !Array.isArray(sequences)) {
      return jsonResponse(400, { error: 'Missing serial or sequences' });
    }

    for (const item of sequences) {
      if (!item.sceneId || item.sequence === undefined) continue;
      const scanRes = await ddb.send(new ScanCommand({
        TableName: TABLES.scenes,
        FilterExpression: 'sceneId = :sid',
        ExpressionAttributeValues: { ':sid': item.sceneId }
      }));
      const scene = scanRes.Items?.[0];
      if (scene) {
        await updateScene(scene.serial, scene.sk, { sequence: item.sequence });
      }
    }

    return { statusCode: 200, body: '' };
  } catch (err) {
    console.error('rearrangeScenes error', err);
    return jsonResponse(500, { error: 'Failed to rearrange scenes' });
  }
}
