const FAST2SMS_BULK_URL = 'https://www.fast2sms.com/dev/bulkV2';
const FAST2SMS_SMART_OTP_URL = 'https://www.fast2sms.com/dev/otp/send';

function normalizeIndianPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

function isValidTenDigitPhone(value) {
  return /^\d{10}$/.test(normalizeIndianPhone(value));
}

async function postJson(url, payload, headers = {}) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...headers,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  return { ok: response.ok, status: response.status, data };
}

function extractFast2SmsError(data, fallback) {
  if (!data) return fallback;
  if (Array.isArray(data.message) && data.message.length) {
    return data.message.join(', ');
  }
  return data.message || data.error || fallback;
}

async function sendViaFast2Sms({ phone, otp }) {
  const apiKey = String(process.env.FAST2SMS_API_KEY || '').trim();
  if (!apiKey) return null;

  const headers = { authorization: apiKey };
  const otpId = String(process.env.FAST2SMS_OTP_ID || '').trim();
  const senderId = String(process.env.FAST2SMS_SENDER_ID || '').trim();
  const templateId = String(process.env.FAST2SMS_TEMPLATE_ID || '').trim();

  // 1. Smart OTP route if otp_id is configured
  if (otpId) {
    const res = await postJson(
      FAST2SMS_SMART_OTP_URL,
      {
        mobile: phone,
        otp_id: otpId,
        otp: String(otp),
        otp_length: 6,
        otp_expiry: 10,
      },
      headers
    );
    if (res.ok && res.data?.return !== false) {
      return { provider: 'fast2sms-smart-otp', response: res.data };
    }
    throw new Error(extractFast2SmsError(res.data, 'Fast2SMS Smart OTP delivery failed'));
  }

  // 2. DLT route if sender_id + message template ID are configured
  if (senderId && templateId) {
    const res = await postJson(
      FAST2SMS_BULK_URL,
      {
        route: 'dlt',
        sender_id: senderId,
        message: templateId,
        variables_values: String(otp),
        numbers: phone,
      },
      headers
    );
    if (res.ok && res.data?.return === true) {
      return { provider: 'fast2sms-dlt', response: res.data };
    }
    throw new Error(extractFast2SmsError(res.data, 'Fast2SMS DLT SMS delivery failed'));
  }

  // 3. Try OTP route first, then fall back to Quick SMS route ('q') if needed
  const otpAttempt = await postJson(
    FAST2SMS_BULK_URL,
    {
      route: 'otp',
      variables_values: String(otp),
      numbers: phone,
    },
    headers
  );

  if (otpAttempt.ok && otpAttempt.data?.return === true) {
    return { provider: 'fast2sms-otp', response: otpAttempt.data };
  }

  const quickAttempt = await postJson(
    FAST2SMS_BULK_URL,
    {
      route: 'q',
      message: `Your Savvy Mother Toddler School ERP password reset OTP is ${otp}. Valid for 10 minutes. Do not share this code.`,
      numbers: phone,
    },
    headers
  );

  if (quickAttempt.ok && quickAttempt.data?.return === true) {
    return { provider: 'fast2sms-quick', response: quickAttempt.data };
  }

  const firstMsg = extractFast2SmsError(otpAttempt.data, '');
  const secondMsg = extractFast2SmsError(quickAttempt.data, 'Fast2SMS could not deliver OTP SMS');
  throw new Error(secondMsg || firstMsg);
}

async function sendViaWebhook({ phone, otp, name }) {
  const webhookUrl = String(process.env.SMS_WEBHOOK_URL || '').trim();
  if (!webhookUrl) return null;

  const secret = String(process.env.SMS_WEBHOOK_SECRET || '').trim();
  const res = await postJson(
    webhookUrl,
    {
      phone,
      otp: String(otp),
      name: name || '',
      message: `Your Savvy Mother Toddler School ERP password reset OTP is ${otp}. Valid for 10 minutes.`,
    },
    secret ? { Authorization: `Bearer ${secret}` } : {}
  );

  if (!res.ok) {
    throw new Error(res.data?.error || res.data?.message || 'SMS webhook delivery failed');
  }

  return { provider: 'webhook', response: res.data };
}

async function sendOtpSms({ phone, otp, name }) {
  const normalizedPhone = normalizeIndianPhone(phone);
  if (!/^\d{10}$/.test(normalizedPhone)) {
    throw new Error('Valid 10-digit mobile number is required');
  }

  if (process.env.FAST2SMS_API_KEY) {
    return sendViaFast2Sms({ phone: normalizedPhone, otp, name });
  }

  if (process.env.SMS_WEBHOOK_URL) {
    return sendViaWebhook({ phone: normalizedPhone, otp, name });
  }

  if (process.env.NODE_ENV !== 'production') {
    return { provider: 'dev-preview', skipped: true };
  }

  const error = new Error(
    'SMS OTP service is not configured. Contact your administrator to configure Fast2SMS or an SMS gateway.'
  );
  error.statusCode = 503;
  throw error;
}

async function sendBulkSms({ phones = [], message = '' } = {}) {
  const apiKey = String(process.env.FAST2SMS_API_KEY || '').trim();
  const cleanNumbers = Array.from(
    new Set(
      (Array.isArray(phones) ? phones : [phones])
        .map(normalizeIndianPhone)
        .filter((num) => /^\d{10}$/.test(num))
    )
  );
  const text = String(message || '').trim();

  if (!cleanNumbers.length) {
    const err = new Error('At least one valid 10-digit mobile number is required');
    err.statusCode = 400;
    throw err;
  }
  if (!text) {
    const err = new Error('SMS message text is required');
    err.statusCode = 400;
    throw err;
  }

  if (!apiKey) {
    if (process.env.NODE_ENV !== 'production') {
      return { provider: 'dev-preview', count: cleanNumbers.length, skipped: true };
    }
    const err = new Error('Fast2SMS API key is not configured.');
    err.statusCode = 503;
    throw err;
  }

  const res = await postJson(
    FAST2SMS_BULK_URL,
    {
      route: 'q',
      message: text.slice(0, 480),
      numbers: cleanNumbers.join(','),
    },
    { authorization: apiKey }
  );

  if (res.ok && res.data?.return === true) {
    return { provider: 'fast2sms-quick', count: cleanNumbers.length, response: res.data };
  }

  const err = new Error(extractFast2SmsError(res.data, 'Fast2SMS could not deliver SMS'));
  err.statusCode = 502;
  throw err;
}

module.exports = {
  normalizeIndianPhone,
  isValidTenDigitPhone,
  sendOtpSms,
  sendBulkSms,
};
