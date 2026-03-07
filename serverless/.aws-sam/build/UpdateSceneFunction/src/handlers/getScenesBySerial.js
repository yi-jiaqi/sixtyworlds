import { jsonResponse, getQuery } from '../lib/http.js';
import { listScenesBySerial } from '../lib/dynamo.js';

export async function handler(event) {
  try {
    const serial = getQuery(event, 'serial');
    if (!serial) return jsonResponse(400, { error: 'Missing serial parameter' });

    const scenes = await listScenesBySerial(serial);
    const mapped = scenes.map((scene) => ({
      ...scene,
      position: JSON.parse(scene.position),
      rotation: JSON.parse(scene.rotation)
    }));

    return jsonResponse(200, mapped);
  } catch (err) {
    console.error('getScenesBySerial error', err);
    return jsonResponse(500, { error: 'Failed to fetch scenes' });
  }
}
