import { jsonResponse, getPathParam } from '../lib/http.js';
import { getWorld, getAuthor } from '../lib/dynamo.js';
import { generatePresignedUrl } from '../lib/s3.js';

const MODEL_BUCKET = process.env.MODEL_BUCKET;

export async function handler(event) {
  try {
    const serial = getPathParam(event, 'serial');
    if (!serial) return jsonResponse(400, { error: 'Missing serial' });

    const world = await getWorld(serial);
    if (!world) return jsonResponse(404, { error: 'Item not found' });

    const model_url = await generatePresignedUrl(1, MODEL_BUCKET, serial);
    const author = await getAuthor(world.author_uid);

    return jsonResponse(200, {
      ...world,
      author_name: author?.author_name || 'Anonymous',
      model_url
    });
  } catch (err) {
    console.error('getModel error', err);
    return jsonResponse(500, { error: 'Failed to get model' });
  }
}
