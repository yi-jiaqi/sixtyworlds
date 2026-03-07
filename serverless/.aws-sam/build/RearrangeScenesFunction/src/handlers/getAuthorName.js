import { jsonResponse, getPathParam } from '../lib/http.js';
import { getAuthor } from '../lib/dynamo.js';

export async function handler(event) {
  try {
    const uid = getPathParam(event, 'uid');
    if (!uid) return jsonResponse(400, { error: 'Missing uid' });

    const author = await getAuthor(uid);
    if (!author) return jsonResponse(404, { error: 'UID not found' });

    return jsonResponse(200, { author_name: author.author_name });
  } catch (err) {
    console.error('getAuthorName error', err);
    return jsonResponse(500, { error: 'Error reading author' });
  }
}
