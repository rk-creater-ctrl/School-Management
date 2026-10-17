const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');

let cachedClient = null;

function getR2Config() {
  return {
    endpoint: process.env.R2_ENDPOINT,
    bucketName: process.env.R2_BUCKET_NAME || 'savvymother-school-storage',
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  };
}

function isR2Configured() {
  const { endpoint, bucketName, accessKeyId, secretAccessKey } = getR2Config();
  return Boolean(endpoint && bucketName && accessKeyId && secretAccessKey);
}

function getR2Client() {
  if (cachedClient) return cachedClient;

  const { endpoint, accessKeyId, secretAccessKey } = getR2Config();

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error('Cloudflare R2 credentials missing. Please check R2_ENDPOINT, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.');
  }

  cachedClient = new S3Client({
    region: 'auto',
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return cachedClient;
}

/**
 * Uploads a buffer to Cloudflare R2
 * @param {Object} params
 * @param {string} params.key - The object key (e.g. images/17150000-random.jpg)
 * @param {Buffer} params.buffer - The file data buffer
 * @param {string} params.contentType - The MIME type (e.g. image/jpeg)
 * @param {Object} [params.metadata] - Optional key-value metadata
 */
async function uploadToR2({ key, buffer, contentType, metadata = {} }) {
  const client = getR2Client();
  const { bucketName } = getR2Config();

  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    Body: buffer,
    ContentType: contentType,
    Metadata: metadata,
  });

  await client.send(command);

  return {
    key,
    bucket: bucketName,
    size: buffer.length,
    contentType,
  };
}

/**
 * Retrieves an object stream from Cloudflare R2
 * @param {string} key - The object key
 */
async function getObjectFromR2(key) {
  const client = getR2Client();
  const { bucketName } = getR2Config();

  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  const response = await client.send(command);

  return {
    stream: response.Body,
    contentType: response.ContentType || 'application/octet-stream',
    contentLength: response.ContentLength,
    etag: response.ETag,
    lastModified: response.LastModified,
  };
}

/**
 * Checks if an object exists in Cloudflare R2
 * @param {string} key - The object key
 */
async function checkObjectExistsInR2(key) {
  const client = getR2Client();
  const { bucketName } = getR2Config();

  try {
    const command = new HeadObjectCommand({
      Bucket: bucketName,
      Key: key,
    });
    await client.send(command);
    return true;
  } catch (err) {
    if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) {
      return false;
    }
    throw err;
  }
}

/**
 * Deletes an object from Cloudflare R2
 * @param {string} key - The object key
 */
async function deleteFromR2(key) {
  const client = getR2Client();
  const { bucketName } = getR2Config();

  const command = new DeleteObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  await client.send(command);
  return { deleted: true, key };
}

module.exports = {
  isR2Configured,
  getR2Client,
  uploadToR2,
  getObjectFromR2,
  checkObjectExistsInR2,
  deleteFromR2,
};
