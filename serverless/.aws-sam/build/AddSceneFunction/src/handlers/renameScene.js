import { jsonResponse, parseJsonBody, getPathParam, getJwtClaims } from '../lib/http.js';
import { listScenesBySerial, updateScene } from '../lib/dynamo.js';

export async function handler(event) {
  try {
    const claims = getJwtClaims(event);
    if (!claims?.sub) return jsonResponse(401, { error: 'Unauthorized' });

    const serial = getPathParam(event, 'serial');
    const body = parseJsonBody(event) || {};
    const { sequence, newName } = body;

    if (!serial || newName === undefined || sequence === undefined) {
      return jsonResponse(400, { error: 'Missing required fields' });
    }

    const scenes = await listScenesBySerial(serial);
    const scene = scenes.find((s) => s.sequence === sequence);
    if (!scene) return jsonResponse(404, { error: 'Scene not found' });

    await updateScene(scene.serial, scene.sk, { name: newName });
    return { statusCode: 200, body: '' };
  } catch (err) {
    console.error('renameScene error', err);
    return jsonResponse(500, { error: 'Failed to rename scene' });
  }
}
