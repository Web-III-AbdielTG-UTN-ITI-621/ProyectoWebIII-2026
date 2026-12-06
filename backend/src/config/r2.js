import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

function getClient() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (![R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET].every(Boolean)) {
    throw new Error('Configure the R2 environment variables.');
  }
  return new S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY }
  });
}

export async function readFileStream(key) {
  const result = await getClient().send(new GetObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key }));
  return result.Body;
}

export async function readJson(key) {
  const result = await getClient().send(new GetObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key }));
  const content = await result.Body.transformToString();
  return JSON.parse(content);
}

export async function uploadFile(key, buffer, type) {
  await getClient().send(new PutObjectCommand({
    Bucket: process.env.R2_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: type
  }));
  return key;
}

// Only invoked for a newly uploaded object whose Firestore transaction failed.
export async function deleteFile(key) {
  await getClient().send(new DeleteObjectCommand({Bucket:process.env.R2_BUCKET,Key:key}));
}
