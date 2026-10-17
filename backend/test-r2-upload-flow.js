const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '.env.local') });
dotenv.config();

const { isR2Configured, uploadToR2, getObjectFromR2, deleteFromR2 } = require('./src/services/r2Storage');

// Minimal valid 1x1 transparent PNG file bytes
const validPngBuffer = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, // PNG Signature
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82
]);

async function runUploadValidationTests() {
  console.log('--- Testing R2 Upload & Retrieval Pipeline ---');

  if (!isR2Configured()) {
    console.error('FAIL: R2 is not configured in .env.local');
    process.exit(1);
  }

  const testFilename = `test-img-${Date.now()}.png`;
  const testKey = `images/${testFilename}`;

  try {
    // 1. Test uploading valid PNG to R2
    console.log(`1. Uploading valid PNG (${validPngBuffer.length} bytes) to R2 as '${testKey}'...`);
    const uploadRes = await uploadToR2({
      key: testKey,
      buffer: validPngBuffer,
      contentType: 'image/png',
      metadata: { originalName: '1x1.png' },
    });
    console.log('   Upload successful! Key:', uploadRes.key);

    // 2. Test retrieving the object stream and verifying metadata
    console.log('2. Retrieving object stream from R2...');
    const getRes = await getObjectFromR2(testKey);
    console.log('   Retrieved Content-Type:', getRes.contentType);
    console.log('   Retrieved Content-Length:', getRes.contentLength);

    if (getRes.contentType !== 'image/png') {
      throw new Error(`Expected content-type image/png, got ${getRes.contentType}`);
    }
    if (Number(getRes.contentLength) !== validPngBuffer.length) {
      throw new Error(`Size mismatch: expected ${validPngBuffer.length}, got ${getRes.contentLength}`);
    }
    console.log('   Stream metadata verified successfully!');

    // 3. Test reading stream chunks
    console.log('3. Reading stream bytes from R2...');
    const chunks = [];
    for await (const chunk of getRes.stream) {
      chunks.push(chunk);
    }
    const downloadedBuffer = Buffer.concat(chunks);
    if (!downloadedBuffer.equals(validPngBuffer)) {
      throw new Error('Downloaded buffer does not match uploaded buffer byte-for-byte!');
    }
    console.log('   Byte-for-byte integrity verified!');

    // 4. Cleanup
    console.log('4. Cleaning up test image from R2...');
    await deleteFromR2(testKey);
    console.log('   Cleanup successful!');

    console.log('\nALL TESTS PASSED: R2 Upload, Stream Retrieval, and Data Integrity are verified!');
  } catch (err) {
    console.error('\nTest FAILED:', err.message);
    process.exit(1);
  }
}

runUploadValidationTests();
