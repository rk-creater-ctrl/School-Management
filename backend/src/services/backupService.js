const { getSupabase } = require('../lib/supabaseModel');
const BackupJob = require('../models/BackupJob');
const {
  isR2Configured,
  uploadToR2,
  getObjectFromR2,
  checkObjectExistsInR2,
} = require('./r2Storage');

const TABLE_NAME = process.env.SUPABASE_RECORDS_TABLE || 'school_records';
const WEEKLY_BACKUP_KEY = 'backups/erp-weekly-latest.json';
const WEEKLY_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

// Text and core institutional records only (images live in R2 /uploads/images/, never duplicated in backups)
const BACKUP_COLLECTIONS = [
  'academicyears',
  'schools',
  'classes',
  'students',
  'fees',
  'transportvehicles',
  'transportfees',
  'attendance',
  'staffpayrolls',
  'teacherprofiles',
  'teacherclassrecords',
  'teacherannouncements',
  'homeworks',
  'classnotices',
  'websiteleads',
  'modulerecords',
  'users',
];

const ALLOWED_RESTORE_SET = new Set(BACKUP_COLLECTIONS);
let activeWeeklyRunPromise = null;

function isBase64DataUri(value) {
  return (
    typeof value === 'string' &&
    /^data:(image|video|audio|application\/octet-stream)(?:\/[a-z0-9.+-]+)?;base64,/i.test(value.trim())
  );
}

function sanitizeRecordData(value, stats = { strippedBlobs: 0 }) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (isBase64DataUri(value) || value.length > 65000) {
      stats.strippedBlobs += 1;
      return '';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeRecordData(item, stats));
  }
  if (typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      // Never embed binary buffers or raw image blobs
      if (k === 'buffer' || k === 'imageData' || k === 'base64') continue;
      clean[k] = sanitizeRecordData(v, stats);
    }
    return clean;
  }
  return value;
}

function sanitizeRowForBackup(collection, row, stats) {
  const cleanData = sanitizeRecordData(row.data || {}, stats);
  if (collection === 'users' && cleanData && typeof cleanData === 'object') {
    delete cleanData.password;
    delete cleanData.otpHash;
    delete cleanData.otpExpiresAt;
    delete cleanData.otpAttempts;
  }
  return {
    id: row.id,
    data: cleanData,
    updatedAt: row.updated_at || null,
  };
}

async function fetchAllRowsForCollection(collection) {
  const supabase = getSupabase();
  const pageSize = 1000;
  let from = 0;
  const rows = [];

  while (true) {
    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('id, data, updated_at')
      .eq('collection', collection)
      .range(from, from + pageSize - 1);

    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

async function buildTextOnlyBackupPayload({ trigger = 'manual' } = {}) {
  const stats = { strippedBlobs: 0, totalRecords: 0 };
  const collections = {};
  const counts = {};

  const results = await Promise.all(
    BACKUP_COLLECTIONS.map(async (collection) => {
      const rows = await fetchAllRowsForCollection(collection);
      return { collection, rows };
    })
  );

  for (const { collection, rows } of results) {
    const cleaned = rows.map((row) => sanitizeRowForBackup(collection, row, stats));
    collections[collection] = cleaned;
    counts[collection] = cleaned.length;
    stats.totalRecords += cleaned.length;
  }

  return {
    format: 'savvy-erp-text-backup-v1',
    exportedAt: new Date().toISOString(),
    trigger,
    imagesExcluded: true,
    note: 'Text and core ERP records only. Media/image files in R2 are preserved by URL reference and not duplicated.',
    stats: {
      ...stats,
      counts,
    },
    collections,
  };
}

async function pruneOldBackupJobs(keepCount = 12) {
  const jobs = await BackupJob.find({ storageProvider: 'cloudflare-r2' })
    .sort({ createdAt: -1 })
    .lean();
  if (jobs.length <= keepCount) return;

  const toDelete = jobs.slice(keepCount);
  await Promise.all(
    toDelete.map((job) => BackupJob.findByIdAndDelete(job._id || job.id).catch(() => {}))
  );
}

async function runCloudflareBackup({ trigger = 'manual', requestedBy = null } = {}) {
  if (!isR2Configured()) {
    const err = new Error('Cloudflare R2 is not configured. Check R2_ENDPOINT, R2_BUCKET_NAME, and R2 keys.');
    err.statusCode = 503;
    throw err;
  }

  const payload = await buildTextOnlyBackupPayload({ trigger });
  const jsonText = JSON.stringify(payload);
  const buffer = Buffer.from(jsonText, 'utf8');

  // Upload to fixed object key so the older backup in Cloudflare R2 is cleanly replaced every run
  const uploaded = await uploadToR2({
    key: WEEKLY_BACKUP_KEY,
    buffer,
    contentType: 'application/json; charset=utf-8',
    metadata: {
      trigger: String(trigger),
      exportedat: payload.exportedAt,
      totalrecords: String(payload.stats.totalRecords),
      imagesexcluded: 'true',
    },
  });

  const job = await BackupJob.create({
    requestedBy: requestedBy || null,
    type: 'text-data-only',
    storageProvider: 'cloudflare-r2',
    status: 'completed',
    fileUrl: WEEKLY_BACKUP_KEY,
    sizeBytes: uploaded.size,
    totalRecords: payload.stats.totalRecords,
    strippedBlobs: payload.stats.strippedBlobs,
    counts: payload.stats.counts,
    trigger,
    completedAt: new Date(),
  });

  await pruneOldBackupJobs(12);

  return {
    key: WEEKLY_BACKUP_KEY,
    bucket: uploaded.bucket,
    sizeBytes: uploaded.size,
    exportedAt: payload.exportedAt,
    stats: payload.stats,
    job,
  };
}

async function getLatestCloudflareBackupInfo() {
  const latestJob = await BackupJob.findOne({
    storageProvider: 'cloudflare-r2',
    status: 'completed',
  })
    .sort({ completedAt: -1, createdAt: -1 })
    .lean();

  let r2Exists = false;
  if (isR2Configured()) {
    r2Exists = await checkObjectExistsInR2(WEEKLY_BACKUP_KEY).catch(() => false);
  }

  const lastCompletedAt = latestJob?.completedAt || latestJob?.createdAt || null;
  const nextAutoBackupAt = lastCompletedAt
    ? new Date(new Date(lastCompletedAt).getTime() + WEEKLY_INTERVAL_MS).toISOString()
    : null;

  return {
    r2Configured: isR2Configured(),
    r2ObjectKey: WEEKLY_BACKUP_KEY,
    r2Exists,
    lastBackupAt: lastCompletedAt,
    nextAutoBackupAt,
    sizeBytes: latestJob?.sizeBytes || 0,
    totalRecords: latestJob?.totalRecords || 0,
    counts: latestJob?.counts || {},
    trigger: latestJob?.trigger || '',
  };
}

async function readStreamToString(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function downloadCloudflareBackup() {
  if (!isR2Configured()) {
    const err = new Error('Cloudflare R2 is not configured.');
    err.statusCode = 503;
    throw err;
  }
  return getObjectFromR2(WEEKLY_BACKUP_KEY);
}

async function restoreErpBackup({ source = 'json', payload = null } = {}) {
  let backupObj = payload;

  if (source === 'r2') {
    const obj = await downloadCloudflareBackup();
    const rawText = await readStreamToString(obj.stream);
    backupObj = JSON.parse(rawText);
  }

  if (!backupObj || typeof backupObj !== 'object' || !backupObj.collections) {
    const err = new Error('Invalid backup format. Expected a valid ERP JSON backup file.');
    err.statusCode = 400;
    throw err;
  }

  const supabase = getSupabase();
  const stats = { strippedBlobs: 0 };
  const restoredCounts = {};
  let totalRestored = 0;

  for (const [collection, rows] of Object.entries(backupObj.collections)) {
    if (!ALLOWED_RESTORE_SET.has(collection) || !Array.isArray(rows) || rows.length === 0) continue;

    // For users, preserve existing live password hashes & OTP security fields
    let existingUserMap = new Map();
    if (collection === 'users') {
      const existingUsers = await fetchAllRowsForCollection('users');
      existingUserMap = new Map(existingUsers.map((u) => [String(u.id), u.data || {}]));
    }

    const upsertRows = [];
    for (const row of rows) {
      if (!row || !row.id || !row.data || typeof row.data !== 'object') continue;
      const cleanData = sanitizeRecordData(row.data, stats);

      if (collection === 'users') {
        const liveUser = existingUserMap.get(String(row.id));
        if (!liveUser) {
          // Do not insert orphan user records without password hashes
          continue;
        }
        cleanData.password = liveUser.password;
        cleanData.otpHash = liveUser.otpHash || null;
        cleanData.otpExpiresAt = liveUser.otpExpiresAt || null;
        cleanData.otpAttempts = liveUser.otpAttempts || 0;
        cleanData.passwordChangedAt = liveUser.passwordChangedAt || null;
      }

      upsertRows.push({
        collection,
        id: String(row.id),
        data: cleanData,
        updated_at: new Date().toISOString(),
      });
    }

    for (let i = 0; i < upsertRows.length; i += 100) {
      const chunk = upsertRows.slice(i, i + 100);
      const { error } = await supabase.from(TABLE_NAME).upsert(chunk, {
        onConflict: 'collection,id',
      });
      if (error) throw error;
    }

    restoredCounts[collection] = upsertRows.length;
    totalRestored += upsertRows.length;
  }

  return {
    restoredAt: new Date().toISOString(),
    totalRestored,
    restoredCounts,
  };
}

async function maybeRunWeeklyBackup() {
  if (!isR2Configured() || activeWeeklyRunPromise) return null;

  try {
    const latestJob = await BackupJob.findOne({
      storageProvider: 'cloudflare-r2',
      status: 'completed',
    })
      .sort({ completedAt: -1, createdAt: -1 })
      .lean();

    const lastTime = latestJob?.completedAt || latestJob?.createdAt;
    if (lastTime && Date.now() - new Date(lastTime).getTime() < WEEKLY_INTERVAL_MS) {
      return null;
    }

    activeWeeklyRunPromise = runCloudflareBackup({ trigger: 'auto-weekly' }).finally(() => {
      activeWeeklyRunPromise = null;
    });
    return await activeWeeklyRunPromise;
  } catch (err) {
    console.error('Auto weekly Cloudflare backup error:', err.message);
    return null;
  }
}

module.exports = {
  WEEKLY_BACKUP_KEY,
  buildTextOnlyBackupPayload,
  runCloudflareBackup,
  getLatestCloudflareBackupInfo,
  downloadCloudflareBackup,
  restoreErpBackup,
  maybeRunWeeklyBackup,
};
