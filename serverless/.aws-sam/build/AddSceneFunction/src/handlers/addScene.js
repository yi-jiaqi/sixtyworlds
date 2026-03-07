import { jsonResponse, parseJsonBody, getJwtClaims } from '../lib/http.js';
import { addScene } from '../lib/dynamo.js';
import { v4 as uuidv4 } from 'uuid';

function sceneSk(sequence, sceneId) {
  const seq = String(sequence ?? 0).padStart(4, '0');
  return `${seq}#${sceneId}`;
}

export async function handler(event) {
  try {
    const claims = getJwtClaims(event);
    if (!claims?.sub) return jsonResponse(401, { error: 'Unauthorized' });

    const body = parseJsonBody(event);
    const { serial, sequence, associatedCommentId, position, rotation, name } = body || {};

    if (!serial || !position || !rotation) {
      return jsonResponse(400, { error: 'Missing required fields' });
    }

    const sceneId = uuidv4();
    const createdAt = new Date().toISOString();
    const sk = sceneSk(sequence, sceneId);

    await addScene({
      serial,
      sk,
      sceneId,
      sequence: sequence ?? null,
      associatedCommentId: associatedCommentId || null,
      position: JSON.stringify(position),
      rotation: JSON.stringify(rotation),
      name: name || 'Untitled Scene',
      createdAt
    });

    return jsonResponse(201, { sceneId, message: 'Scene created successfully' });
  } catch (err) {
    console.error('addScene error', err);
    return jsonResponse(500, { error: 'Failed to create scene' });
  }
}
