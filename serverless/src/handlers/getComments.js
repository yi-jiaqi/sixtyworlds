import { jsonResponse, getQuery } from '../lib/http.js';
import { listComments, getAuthor } from '../lib/dynamo.js';

export async function handler(event) {
  try {
    const serial = getQuery(event, 'serial');
    const limit = parseInt(getQuery(event, 'limit', '15'), 10) || 15;
    if (!serial) return jsonResponse(400, { error: 'Missing serial parameter' });

    const comments = await listComments(serial, limit);
    const enriched = await Promise.all(
      comments.map(async (comment) => {
        const author = await getAuthor(comment.userId);
        return {
          ...comment,
          username: author?.author_name || 'Anonymous',
          positionArray: comment.positionArray ? JSON.parse(comment.positionArray) : []
        };
      })
    );

    return jsonResponse(200, enriched);
  } catch (err) {
    console.error('getComments error', err);
    return jsonResponse(500, { error: 'Failed to fetch comments' });
  }
}
