const BackupJob = require('../models/BackupJob');
const User = require('../models/User');
const { writeActivity } = require('../utils/audit');
const {
  WEEKLY_BACKUP_KEY,
  buildTextOnlyBackupPayload,
  runCloudflareBackup,
  getLatestCloudflareBackupInfo,
  downloadCloudflareBackup,
  restoreErpBackup,
  maybeRunWeeklyBackup,
} = require('../services/backupService');

exports.listBackups = async (req, res) => {
  try {
    // Opportunistic weekly fallback check if more than 7 days elapsed since last R2 backup
    await maybeRunWeeklyBackup().catch(() => {});

    const [backups, r2Status] = await Promise.all([
      BackupJob.find().sort({ createdAt: -1 }).limit(20).lean(),
      getLatestCloudflareBackupInfo(),
    ]);

    res.json({ backups, r2Status });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getBackupStatus = async (req, res) => {
  try {
    await maybeRunWeeklyBackup().catch(() => {});
    const status = await getLatestCloudflareBackupInfo();
    res.json(status);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.runBackupNow = async (req, res) => {
  try {
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only superadmin can upload backups to Cloudflare R2' });
    }

    const result = await runCloudflareBackup({
      trigger: 'manual',
      requestedBy: req.user._id,
    });

    await writeActivity(req, 'cloudflare_backup', 'system', result.job._id.toString(), {
      key: result.key,
      totalRecords: result.stats.totalRecords,
      sizeBytes: result.sizeBytes,
    });

    res.json({
      message: 'Text-only ERP backup uploaded to Cloudflare R2 (replaced previous backup).',
      ...result,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Cloudflare backup failed' });
  }
};

exports.downloadLocalSnapshot = async (req, res) => {
  try {
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only superadmin can export full ERP snapshots' });
    }
    const payload = await buildTextOnlyBackupPayload({ trigger: 'local-download' });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="school-erp-backup-${new Date().toISOString().slice(0, 10)}.json"`
    );
    res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to build backup snapshot' });
  }
};

exports.downloadR2Backup = async (req, res) => {
  try {
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only superadmin can download Cloudflare R2 backups' });
    }
    const object = await downloadCloudflareBackup();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="erp-weekly-latest-${new Date().toISOString().slice(0, 10)}.json"`
    );
    if (object.contentLength) {
      res.setHeader('Content-Length', object.contentLength);
    }
    object.stream.pipe(res);
  } catch (error) {
    if (error.name === 'NoSuchKey' || error.$metadata?.httpStatusCode === 404) {
      return res.status(404).json({ error: `No backup found in Cloudflare R2 (${WEEKLY_BACKUP_KEY}) yet.` });
    }
    res.status(error.statusCode || 500).json({ error: error.message || 'Failed to download R2 backup' });
  }
};

exports.restoreBackup = async (req, res) => {
  try {
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only superadmin can restore ERP backups' });
    }
    const { superadminPassword, source = 'json', payload } = req.body || {};
    if (!superadminPassword) {
      return res.status(400).json({ error: 'Superadmin password is required to restore data' });
    }
    const superadmin = await User.findById(req.user._id).select('+password');
    if (!superadmin || !(await superadmin.comparePassword(superadminPassword))) {
      return res.status(403).json({ error: 'Invalid superadmin password' });
    }

    const result = await restoreErpBackup({ source, payload });
    await writeActivity(req, 'restore_backup', 'system', source, {
      totalRestored: result.totalRestored,
    });

    res.json({
      message: `Restored ${result.totalRestored} records successfully.`,
      ...result,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Backup restore failed' });
  }
};

exports.autoBackupCron = async (req, res) => {
  try {
    const cronSecret = String(process.env.CRON_SECRET || '').trim();
    const authHeader = String(req.header('Authorization') || '');
    if (process.env.NODE_ENV === 'production' && !cronSecret) {
      return res.status(503).json({ error: 'CRON_SECRET is not configured' });
    }
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return res.status(401).json({ error: 'Unauthorized scheduled backup call' });
    }

    const result = await runCloudflareBackup({ trigger: 'vercel-weekly-schedule' });
    res.json({
      ok: true,
      key: result.key,
      sizeBytes: result.sizeBytes,
      totalRecords: result.stats.totalRecords,
      exportedAt: result.exportedAt,
    });
  } catch (error) {
    console.error('Scheduled Cloudflare backup error:', error);
    res.status(error.statusCode || 500).json({ error: error.message || 'Scheduled backup failed' });
  }
};

exports.requestBackup = async (req, res) => {
  try {
    const result = await runCloudflareBackup({
      trigger: 'manual',
      requestedBy: req.user._id,
    });
    res.status(201).json({
      message: 'Text-only backup uploaded to Cloudflare R2.',
      backup: result.job,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message });
  }
};

exports.markBackupComplete = async (req, res) => {
  try {
    const backup = await BackupJob.findOneAndUpdate(
      { _id: req.params.id },
      {
        status: 'completed',
        fileUrl: req.body.fileUrl,
        checksum: req.body.checksum,
        completedAt: new Date(),
      },
      { new: true }
    );

    if (!backup) return res.status(404).json({ error: 'Backup job not found' });
    await writeActivity(req, 'complete_backup', 'system', backup._id.toString());

    res.json(backup);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
