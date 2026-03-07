import { jsonResponse, getPathParam, getJwtClaims } from '../lib/http.js';
import { ddb, TABLES, deleteComment, deleteScene } from '../lib/dynamo.js';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';

export async function handler(event) {
  try {
    const claims = getJwtClaims(event);
    if (!claims?.sub) return jsonResponse(401, { error: 'Unauthorized' });

    const commentId = getPathParam(event, 'id');
    if (!commentId) return jsonResponse(400, { error: 'Missing comment id' });

    const scanRes = await ddb.send(new ScanCommand({
      TableName: TABLES.comments,
      FilterExpression: 'commentId = :cid',
      ExpressionAttributeValues: { ':cid': commentId }
    }));

    const comment = scanRes.Items?.[0];
    if (!comment) return jsonResponse(404, { error: 'Comment not found' });
    if (comment.userId !== claims.sub) return jsonResponse(403, { error: 'Forbidden' });

    await deleteComment(comment.serial, comment.sk);

    if (comment.associatedSceneId) {
      const sceneScan = await ddb.send(new ScanCommand({
        TableName: TABLES.scenes,
        FilterExpression: 'sceneId = :sid',
        ExpressionAttributeValues: { ':sid': comment.associatedSceneId }
      }));
      const scene = sceneScan.Items?.[0];
      if (scene) {
        await deleteScene(scene.serial, scene.sk);
      }
    }

    return { statusCode: 204, body: '' };
  } catch (err) {
    console.error('deleteComment error', err);
    return jsonResponse(500, { error: 'Failed to delete comment' });
  }
}
