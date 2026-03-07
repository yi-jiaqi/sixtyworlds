import { jsonResponse, parseJsonBody } from '../lib/http.js';
import { nextSerial, putWorld, upsertAuthor } from '../lib/dynamo.js';
import { generateUploadUrl } from '../lib/s3.js';

const PREVIEW_BUCKET = process.env.PREVIEW_BUCKET;
const MODEL_BUCKET = process.env.MODEL_BUCKET;

export async function handler(event) {
  try {
    const config = parseJsonBody(event);
    if (!config) return jsonResponse(400, { error: 'Invalid JSON' });

    const serial = await nextSerial();
    const upload_date = new Date().toISOString().split('T')[0];

    if (config.author_uid && config.author_name) {
      await upsertAuthor(config.author_uid, config.author_name);
    }

    const world = {
      serial,
      model_name: config.model_name || 'Untitled',
      author_uid: config.author_uid || 'unknown',
      upload_date,
      configuration: config.configuration || '"[0,0,0,0,0,0]"',
      keywords: config.keywords || '[]',
      likes: Number(config.likes || 0),
      gsi_time_pk: 'worlds',
      gsi_time_sk: `${upload_date}#${serial}`,
      gsi_likes_pk: 'worlds',
      gsi_likes_sk: `${String(config.likes || 0).padStart(10, '0')}#${serial}`,
      gsi_author_sk: `${upload_date}#${serial}`
    };

    await putWorld(world);

    const previewName = `${config.author_uid}-${serial}`;
    const paURL_preview = await generateUploadUrl(0, PREVIEW_BUCKET, previewName);
    const paURL_model = await generateUploadUrl(1, MODEL_BUCKET, serial);

    return jsonResponse(200, { paURL_preview, paURL_model, serial });
  } catch (err) {
    console.error('uploadWorld error', err);
    return jsonResponse(500, { error: 'Failed to process upload request' });
  }
}
