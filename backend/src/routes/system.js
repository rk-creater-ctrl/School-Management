const express = require('express');
const auth = require('../middleware/auth');
const { authorize } = require('../middleware/auth');
const {
  listBackups,
  getBackupStatus,
  runBackupNow,
  downloadLocalSnapshot,
  downloadR2Backup,
  restoreBackup,
  autoBackupCron,
  requestBackup,
  markBackupComplete,
} = require('../controllers/systemController');

const router = express.Router();

// Vercel weekly schedule target (protected by CRON_SECRET bearer header)
router.get('/auto-backup', autoBackupCron);

router.use(auth);
router.get('/backups', authorize('settings.manage', 'admin'), listBackups);
router.get('/backups/status', authorize('settings.manage', 'admin'), getBackupStatus);
router.post('/backups/run', authorize('settings.manage', 'admin'), runBackupNow);
router.get('/backups/export', authorize('settings.manage', 'admin'), downloadLocalSnapshot);
router.get('/backups/download-r2', authorize('settings.manage', 'admin'), downloadR2Backup);
router.post('/backups/restore', authorize('settings.manage', 'admin'), restoreBackup);
router.post('/backups', authorize('settings.manage', 'admin'), requestBackup);
router.patch('/backups/:id/complete', authorize('settings.manage', 'admin'), markBackupComplete);

module.exports = router;
