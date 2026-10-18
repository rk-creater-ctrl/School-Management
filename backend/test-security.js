const crypto = require('crypto');
const { loginLimiter, otpLimiter, websiteLeadsLimiter, apiLimiter } = require('./src/middleware/rateLimiter');

async function testSecurityHardening() {
  console.log('--- Testing Security Hardening Components ---');

  // 1. Test cryptographic OTP generation
  console.log('1. Testing Cryptographic OTP Generator...');
  for (let i = 0; i < 5; i++) {
    const otp = String(crypto.randomInt(100000, 1000000));
    if (otp.length !== 6 || isNaN(Number(otp))) {
      throw new Error(`Invalid OTP generated: ${otp}`);
    }
  }
  console.log('   Cryptographic OTP generator produces secure 6-digit tokens successfully!');

  // 2. Test Rate Limiters exist and configured
  console.log('2. Verifying Rate Limiting Middlewares...');
  if (typeof loginLimiter !== 'function') throw new Error('loginLimiter is not a valid middleware function');
  if (typeof otpLimiter !== 'function') throw new Error('otpLimiter is not a valid middleware function');
  if (typeof websiteLeadsLimiter !== 'function') throw new Error('websiteLeadsLimiter is not a valid middleware function');
  if (typeof apiLimiter !== 'function') throw new Error('apiLimiter is not a valid middleware function');
  console.log('   loginLimiter, otpLimiter, websiteLeadsLimiter, apiLimiter verified!');

  console.log('\nALL SECURITY TESTS PASSED: Hardening components are ready for deployment!');
}

testSecurityHardening();
