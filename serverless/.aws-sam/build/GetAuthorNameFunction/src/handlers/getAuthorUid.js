import { jsonResponse, getPathParam } from '../lib/http.js';
import { getWorld, getAuthor } from '../lib/dynamo.js';

export async function handler(event) {
  try {
    const serial = getPathParam(event, 'serial');
    if (!serial) return jsonResponse(400, { error: 'Missing serial' });

    const world = await getWorld(serial);
    if (!world?.author_uid) return jsonResponse(404, { error: 'No data found for the provided serial.' });

    const author = await getAuthor(world.author_uid);
    return jsonResponse(200, {
      ...world,
      author_name: author?.author_name || 'Anonymous'
    });
  } catch (err) {
    console.error('getAuthorUid error', err);
    return jsonResponse(500, { error: 'Error resolving serial data' });
  }
}
