import { jsonResponse, getPathParam } from '../lib/http.js';
import { listScenesBySerial } from '../lib/dynamo.js';

export async function handler(event) {
  try {
    const serial = getPathParam(event, 'serial');
    if (!serial) return jsonResponse(400, { error: 'Missing serial' });

    const scenes = await listScenesBySerial(serial);
    const mapped = scenes.map((scene) => ({
      ...scene,
      position: JSON.parse(scene.position),
      rotation: JSON.parse(scene.rotation)
    }));

    return jsonResponse(200, mapped);
  } catch (err) {
    console.error('getScenesByProject error', err);
    return jsonResponse(500, { error: 'Failed to fetch scenes' });
  }
}
