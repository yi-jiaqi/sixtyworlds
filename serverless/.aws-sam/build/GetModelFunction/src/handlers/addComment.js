import { jsonResponse, parseJsonBody, getJwtClaims } from '../lib/http.js';
import { addComment, addScene } from '../lib/dynamo.js';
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
    if (!body?.serial || !body?.content) {
      return jsonResponse(400, { error: 'Missing required fields' });
    }

    const commentId = uuidv4();
    const createdAt = new Date().toISOString();
    const sk = `${createdAt}#${commentId}`;

    let associatedSceneId = null;

    if (body.attachScene === true) {
      const sceneId = uuidv4();
      const sequence = 0;
      const skScene = sceneSk(sequence, sceneId);
      const positionArray = JSON.parse(body.positionArray || '[]');
      const position = positionArray.slice(0, 3);
      const rotation = positionArray.slice(3, 6);

      await addScene({
        serial: body.serial,
        sk: skScene,
        sceneId,
        sequence,
        associatedCommentId: commentId,
        position: JSON.stringify(position),
        rotation: JSON.stringify(rotation),
        name: 'Scene from comment',
        createdAt
      });
      associatedSceneId = sceneId;
    }

    await addComment({
      serial: body.serial,
      sk,
      commentId,
      userId: claims.sub,
      content: body.content,
      positionArray: body.positionArray || null,
      attachScene: body.attachScene ? 1 : 0,
      associatedSceneId,
      createdAt
    });

    return jsonResponse(201, {
      commentId,
      sceneId: associatedSceneId,
      message: 'Comment created successfully'
    });
  } catch (err) {
    console.error('addComment error', err);
    return jsonResponse(500, { error: 'Failed to create comment' });
  }
}
