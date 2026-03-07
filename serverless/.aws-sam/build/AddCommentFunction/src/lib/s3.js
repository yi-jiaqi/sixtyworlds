import { S3Client, GetObjectCommand, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const REGION = process.env.REGION;
const s3 = new S3Client({ region: REGION });

export async function generateUploadUrl(type, bucket, baseKey) {
  const extension = type === 0 ? '.jpeg' : '.glb';
  const key = `${baseKey}${extension}`;
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: type === 0 ? 'image/jpeg' : 'model/gltf-binary'
  });
  return await getSignedUrl(s3, command, { expiresIn: 300 });
}

export async function generatePresignedUrl(type, bucket, baseKey) {
  const key = await findFileKey(type, bucket, baseKey);
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  return await getSignedUrl(s3, command, { expiresIn: 300 });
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
      // Some SDK errors use $metadata status codes
      if (err?.$metadata?.httpStatusCode === 404) continue;
      throw err;
    }
  }
  throw new Error(`File not found with base key: ${baseKey}`);
}
