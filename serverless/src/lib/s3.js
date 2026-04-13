import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { S3Client, GetObjectCommand, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const LOCAL_DATA_MODE = process.env.LOCAL_DATA_MODE === '1';
const REGION = process.env.REGION || 'us-east-2';
const S3_ENDPOINT = process.env.S3_ENDPOINT || process.env.AWS_S3_ENDPOINT;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');
const LOCAL_S3_DIR = path.resolve(process.env.LOCAL_S3_DIR || path.join(REPO_ROOT, 'local-data', 'local-s3'));
const LOCAL_BASE_URL = process.env.LOCAL_BASE_URL || `http://127.0.0.1:${process.env.LOCAL_PORT || '3001'}`;
const PREVIEW_BUCKET = process.env.PREVIEW_BUCKET || 'sixtyworlds-previews';
const MODEL_BUCKET = process.env.MODEL_BUCKET || 'sixtyworlds-models';

const s3 = new S3Client({
  region: REGION,
  ...(S3_ENDPOINT ? {
    endpoint: S3_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'local',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'local'
    }
  } : {})
});

function bucketFolder(bucket) {
  if (bucket === PREVIEW_BUCKET || String(bucket).toLowerCase().includes('preview')) {
    return 'previews';
  }
  if (bucket === MODEL_BUCKET || String(bucket).toLowerCase().includes('model')) {
    return 'models';
  }
  return bucket;
}

export function resolveLocalObjectPath(bucket, key) {
  return path.join(LOCAL_S3_DIR, bucketFolder(bucket), key);
}

export async function generateUploadUrl(type, bucket, baseKey) {
  const resolvedBucket = bucket || (type === 0 ? PREVIEW_BUCKET : MODEL_BUCKET);
  const extension = type === 0 ? '.jpeg' : '.glb';
  const key = `${baseKey}${extension}`;

  if (LOCAL_DATA_MODE) {
    return `${LOCAL_BASE_URL}/local-upload/${encodeURIComponent(resolvedBucket)}/${encodeURIComponent(key)}`;
  }

  const command = new PutObjectCommand({
    Bucket: resolvedBucket,
    Key: key,
    ContentType: type === 0 ? 'image/jpeg' : 'model/gltf-binary'
  });
  return getSignedUrl(s3, command, { expiresIn: 300 });
}

export async function generatePresignedUrl(type, bucket, baseKey) {
  const resolvedBucket = bucket || (type === 0 ? PREVIEW_BUCKET : MODEL_BUCKET);
  if (LOCAL_DATA_MODE) {
    const key = await findLocalFileKey(type, resolvedBucket, baseKey);
    return `${LOCAL_BASE_URL}/local-s3/${encodeURIComponent(resolvedBucket)}/${encodeURIComponent(key)}`;
  }

  const key = await findFileKey(type, resolvedBucket, baseKey);
  const command = new GetObjectCommand({ Bucket: resolvedBucket, Key: key });
  return getSignedUrl(s3, command, { expiresIn: 300 });
}

async function findLocalFileKey(type, bucket, baseKey) {
  const possibleExtensions = type === 1 ? ['.glb', '.gltf'] : ['.jpeg', '.jpg', '.png'];
  for (const ext of possibleExtensions) {
    const key = `${baseKey}${ext}`;
    const filePath = resolveLocalObjectPath(bucket, key);
    if (fs.existsSync(filePath)) {
      return key;
    }
  }
  throw new Error(`Local file not found with base key: ${baseKey}`);
}

async function findFileKey(type, bucket, baseKey) {
  const possibleExtensions = type === 1 ? ['.glb', '.gltf'] : ['.jpeg', '.jpg', '.png'];
  for (const ext of possibleExtensions) {
    const key = `${baseKey}${ext}`;
    try {
      await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return key;
    } catch (err) {
      if (err?.name === 'NotFound') continue;
      if (err?.$metadata?.httpStatusCode === 404) continue;
      throw err;
    }
  }
  throw new Error(`File not found with base key: ${baseKey}`);
}
