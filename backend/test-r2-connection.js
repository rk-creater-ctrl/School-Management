const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '.env.local') });
dotenv.config();

const {
  isR2Configured,
  uploadToR2,
  checkObjectExistsInR2,
  deleteFromR2,
} = require('./src/services/r2Storage');

async function testR2() {
  console.log('Testing Cloudflare R2 Connection...');
  console.log('Bucket:', process.env.R2_BUCKET_NAME);
  console.log('Endpoint:', process.env.R2_ENDPOINT);

  if (!isR2Configured()) {
    console.error('ERROR: R2 credentials are not fully configured in .env.local');
    process.exit(1);
  }

  const testKey = `_test/test-connection-${Date.now()}.txt`;
  const testBuffer = Buffer.from('Cloudflare R2 connection test for School Management System');

  try {
    console.log(`1. Uploading test object to ${testKey}...`);
    await uploadToR2({
      key: testKey,
      buffer: testBuffer,
      contentType: 'text/plain',
      metadata: { test: 'true' },
    });
    console.log('   Upload successful!');

    console.log('2. Verifying object exists in R2...');
    const exists = await checkObjectExistsInR2(testKey);
    if (!exists) {
      throw new Error('Object was uploaded but HeadObject returned not found');
    }
    console.log('   Verification successful: Object confirmed in bucket!');

    console.log('3. Cleaning up test object...');
    await deleteFromR2(testKey);
    console.log('   Cleanup successful!');

    console.log('\nSUCCESS: Cloudflare R2 is configured and working perfectly!');
  } catch (err) {
    console.error('\nR2 Test FAILED:', err.message);
    if (err.$metadata) {
      console.error('HTTP Status:', err.$metadata.httpStatusCode);
    }
    process.exit(1);
  }
}

testR2();
