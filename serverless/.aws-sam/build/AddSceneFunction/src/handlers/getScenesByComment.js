import { jsonResponse, getPathParam } from '../lib/http.js';
import { listScenesByComment } from '../lib/dynamo.js';

export async function handler(event) {
  try {
    const commentId = getPathParam(event, 'commentId');
    if (!commentId) return jsonResponse(400, { error: 'Missing commentId' });

    const scenes = await listScenesByComment(commentId);
    const mapped = scenes.map((scene) => ({
      ...scene,
      position: JSON.parse(scene.position),
      rotation: JSON.parse(scene.rotation)
    }));

    return jsonResponse(200, mapped);
  } catch (err) {
    console.error('getScenesByComment error', err);
    return jsonResponse(500, { error: 'Failed to fetch scenes' });
  }
}
