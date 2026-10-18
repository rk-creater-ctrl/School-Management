const rateLimit = require('express-rate-limit');

/**
 * Rate limiter for login endpoint to block credential stuffing and brute-force attacks.
 * Allows max 10 failed/successful attempts per 15 minutes per IP.
 */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many login attempts from this network. Please wait 15 minutes before trying again.',
  },
});

/**
 * Rate limiter for OTP requests and verification to prevent OTP brute-forcing.
 * Allows max 5 attempts per 10 minutes per IP.
 */
const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many OTP requests or attempts. Please wait 10 minutes before requesting or verifying again.',
  },
});

/**
 * Rate limiter for public website leads to stop automated lead-spamming bots.
 * Allows max 10 submissions per 15 minutes per IP.
 */
const websiteLeadsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many inquiries submitted from this network. Please wait 15 minutes before submitting again.',
  },
});

/**
 * General API protection limiter to prevent Denial of Service resource exhaustion.
 * Allows 600 requests per 15 minutes per IP.
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests. Please slow down.',
  },
});

module.exports = {
  loginLimiter,
  otpLimiter,
  websiteLeadsLimiter,
  apiLimiter,
};
