const crypto = require('crypto');
const User = require('../models/User');
const PasswordChangeRequest = require('../models/PasswordChangeRequest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { hasAnyRole } = require('../utils/accessScope');
const { normalizePermissionMode, normalizePermissions } = require('../utils/permissionCatalog');
const {
  normalizeIndianPhone,
  isValidTenDigitPhone,
  sendOtpSms,
} = require('../services/smsService');

function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: JWT_SECRET environment variable is missing in production!');
  }
  return jwt.sign(
    { userId: user._id, role: user.role },
    secret || 'development-secret',
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function publicUser(user) {
  return {
    _id: user._id,
    id: user._id,
    name: user.name,
    username: user.username,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    studentId: user.studentId,
    linkedStudentId: user.linkedStudentId,
    studentAdmissionNo: user.studentAdmissionNo,
    linkedStudentAdmissionNo: user.linkedStudentAdmissionNo,
    permissions: normalizePermissions(user.permissions),
    permissionMode: normalizePermissionMode(user.permissionMode),
    profilePhotoUrl: user.profilePhotoUrl || "",
    campus: user.campus || "",
    academicYear: user.academicYear || "",
    isEmailVerified: user.isEmailVerified,
  };
}

function cleanString(value) {
  return String(value || '').trim();
}

async function findUserByPhone(rawPhone, { activeOnly = false } = {}) {
  const normalizedPhone = normalizeIndianPhone(rawPhone);
  if (!/^\d{10}$/.test(normalizedPhone)) return null;

  const users = await User.find(activeOnly ? { status: 'active' } : {}).select('+password');
  return (
    users.find((u) => normalizeIndianPhone(u.phone) === normalizedPhone) ||
    null
  );
}

async function checkDuplicateAccount({ email, username, phone, excludeId }) {
  const normalizedEmail = cleanString(email).toLowerCase();
  const normalizedUsername = cleanString(username).toLowerCase();
  const normalizedPhone = normalizeIndianPhone(phone);

  const users = await User.find({}).select('_id email username phone').lean();
  for (const existing of users) {
    if (excludeId && String(existing._id) === String(excludeId)) continue;
    if (normalizedEmail && String(existing.email || '').toLowerCase().trim() === normalizedEmail) {
      return 'Username or email already exists';
    }
    if (normalizedUsername && String(existing.username || '').toLowerCase().trim() === normalizedUsername) {
      return 'Username or email already exists';
    }
    if (normalizedPhone && normalizeIndianPhone(existing.phone) === normalizedPhone) {
      return 'A user account with this mobile number already exists';
    }
  }
  return '';
}

function passwordRequestResponse(request, user, reviewer) {
  const plain = request?.toObject ? request.toObject() : { ...(request || {}) };
  delete plain.requestedPasswordHash;

  return {
    ...plain,
    user: user
      ? {
          _id: user._id,
          id: user._id,
          name: user.name,
          username: user.username,
          email: user.email,
          role: user.role,
          profilePhotoUrl: user.profilePhotoUrl || "",
        }
      : null,
    reviewer: reviewer
      ? {
          _id: reviewer._id,
          id: reviewer._id,
          name: reviewer.name,
          role: reviewer.role,
        }
      : null,
  };
}

function canReviewPasswordRequest(actor, targetUser) {
  if (!actor || !targetUser) return false;
  if (String(actor._id || actor.id) === String(targetUser._id || targetUser.id)) return false;
  if (actor.role === 'superadmin') return true;
  if (!hasAnyRole(actor, ['admin'])) return false;
  if (targetUser.role === 'superadmin') return false;
  return !hasAnyRole(targetUser, ['admin']);
}

exports.register = async (req, res) => {
  try {
    const { name, username, email, password, phone } = req.body;
    const userCount = await User.countDocuments();
    if (userCount > 0) {
      return res.status(403).json({ error: 'Accounts must be created by superadmin or admin' });
    }
    
    const existingUser = await User.findOne({
      $or: [
        { email: String(email || "").toLowerCase().trim() },
        ...(username ? [{ username: String(username).toLowerCase().trim() }] : []),
      ],
    });
    if (existingUser) return res.status(400).json({ error: 'User already exists' });
    if (!isValidTenDigitPhone(phone)) {
      return res.status(400).json({ error: 'A valid 10-digit mobile number is required' });
    }

    const user = new User({
      name,
      username,
      email,
      password,
      role: 'superadmin',
      phone: normalizeIndianPhone(phone),
    });
    await user.save();

    const token = signToken(user);
    res.status(201).json({ token, user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, username, identifier, password } = req.body;
    const loginId = String(identifier || username || email || "").toLowerCase().trim();
    
    const user = await User.findOne({
      $or: [{ email: loginId }, { username: loginId }],
    }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user);
    res.json({ token, user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.me = async (req, res) => {
  res.json({ user: publicUser(req.user) });
};

exports.updateMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const email = cleanString(req.body.email).toLowerCase();
    if (email && email !== user.email) {
      const existing = await User.findOne({ _id: { $ne: user._id }, email });
      if (existing) return res.status(400).json({ error: 'Email already exists' });
      user.email = email;
    }

    if (req.body.name !== undefined) user.name = cleanString(req.body.name) || user.name;
    if (req.body.phone !== undefined) {
      const normalizedPhone = normalizeIndianPhone(req.body.phone);
      if (normalizedPhone && !isValidTenDigitPhone(normalizedPhone)) {
        return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
      }
      if (normalizedPhone) {
        const dupMsg = await checkDuplicateAccount({ phone: normalizedPhone, excludeId: user._id });
        if (dupMsg) return res.status(400).json({ error: dupMsg });
      }
      user.phone = normalizedPhone;
    }
    if (req.body.campus !== undefined) user.campus = cleanString(req.body.campus);
    if (req.body.academicYear !== undefined) user.academicYear = cleanString(req.body.academicYear);
    if (req.body.profilePhotoUrl !== undefined) user.profilePhotoUrl = cleanString(req.body.profilePhotoUrl);

    await user.save();
    res.json({ user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Unable to update profile' });
  }
};

const FORGOT_PASSWORD_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

function getRemainingForgotCooldown(user) {
  const candidates = [user?.lastForgotPasswordAt, user?.lastPasswordResetAt]
    .map((d) => (d ? new Date(d).getTime() : 0))
    .filter((t) => Number.isFinite(t) && t > 0);
  if (!candidates.length) return null;

  const latest = Math.max(...candidates);
  const nextAllowedMs = latest + FORGOT_PASSWORD_COOLDOWN_MS;
  if (Date.now() < nextAllowedMs) {
    return new Date(nextAllowedMs);
  }
  return null;
}

async function findUserByIdentifier(rawIdentifier, { activeOnly = false } = {}) {
  const loginId = cleanString(rawIdentifier).toLowerCase();
  if (!loginId) return null;
  const query = {
    $or: [{ username: loginId }, { email: loginId }],
    ...(activeOnly ? { status: 'active' } : {}),
  };
  return User.findOne(query).select('+password');
}

exports.forgotPassword = async (req, res) => {
  try {
    const rawIdentifier = cleanString(req.body.identifier || req.body.username || req.body.email);
    if (!rawIdentifier) {
      return res.status(400).json({ error: 'Please enter your username' });
    }

    const user = await findUserByIdentifier(rawIdentifier, { activeOnly: true });
    if (!user || !isValidTenDigitPhone(user.phone)) {
      return res.status(404).json({
        error: 'Contact your management for help.',
      });
    }

    const normalizedPhone = normalizeIndianPhone(user.phone);
    const nextAllowedDate = getRemainingForgotCooldown(user);
    if (nextAllowedDate) {
      const formattedDate = nextAllowedDate.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      return res.status(429).json({
        error: `Forgot password can only be used once every 7 days. Next reset allowed after ${formattedDate}, or contact your management for help.`,
      });
    }

    // Cryptographically secure random 6-digit OTP (100000 to 999999)
    const otp = String(crypto.randomInt(100000, 1000000));
    user.otpHash = await bcrypt.hash(otp, 10);
    user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    user.otpAttempts = 0;
    await user.save();

    try {
      await sendOtpSms({ phone: normalizedPhone, otp, name: user.name });
    } catch (smsError) {
      user.otpHash = null;
      user.otpExpiresAt = null;
      user.otpAttempts = 0;
      await user.save();
      return res.status(smsError.statusCode || 502).json({
        error: smsError.message || 'Unable to send OTP SMS. Contact your management for help.',
      });
    }

    user.lastForgotPasswordAt = new Date();
    await user.save();

    res.json({
      message: `Enter the OTP sent to ******${normalizedPhone.slice(-4)}.`,
      maskedPhone: `******${normalizedPhone.slice(-4)}`,
      devOtp: process.env.NODE_ENV === 'production' ? undefined : otp,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.verifyOtp = async (req, res) => {
  try {
    const { email, phone, otp } = req.body;
    let user = null;
    if (phone) {
      user = await findUserByPhone(phone, { activeOnly: true });
    } else if (email) {
      user = await User.findOne({ email: String(email).toLowerCase().trim() });
    }

    if (!user || !user.otpHash || !user.otpExpiresAt || new Date(user.otpExpiresAt) < new Date()) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }

    // Invalidate OTP if attempts exceeded to prevent brute force
    if ((user.otpAttempts || 0) >= 5) {
      user.otpHash = null;
      user.otpExpiresAt = null;
      user.otpAttempts = 0;
      await user.save();
      return res.status(429).json({ error: 'Too many failed attempts. Please request a new OTP.' });
    }

    const isValid = await bcrypt.compare(String(otp || '').trim(), user.otpHash);
    if (!isValid) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      await user.save();
      const remaining = 5 - user.otpAttempts;
      return res.status(400).json({
        error: remaining > 0
          ? `Invalid OTP. ${remaining} attempt(s) remaining.`
          : 'Too many failed attempts. Please request a new OTP.',
      });
    }

    user.isEmailVerified = true;
    user.otpHash = null;
    user.otpExpiresAt = null;
    user.otpAttempts = 0;
    await user.save();

    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const rawIdentifier = cleanString(req.body.identifier || req.body.username || req.body.email);
    const normalizedPhone = normalizeIndianPhone(req.body.phone);
    const otp = cleanString(req.body.otp);
    const newPassword = String(req.body.newPassword || '');

    if (!rawIdentifier && !isValidTenDigitPhone(normalizedPhone)) {
      return res.status(400).json({ error: 'Username is required' });
    }
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: 'Please enter the 6-digit OTP' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long' });
    }

    const user = rawIdentifier
      ? await findUserByIdentifier(rawIdentifier, { activeOnly: true })
      : await findUserByPhone(normalizedPhone, { activeOnly: true });
    if (!user || !user.otpHash || !user.otpExpiresAt || new Date(user.otpExpiresAt) < new Date()) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }

    if (
      user.lastPasswordResetAt &&
      Date.now() - new Date(user.lastPasswordResetAt).getTime() < FORGOT_PASSWORD_COOLDOWN_MS
    ) {
      return res.status(429).json({
        error: 'Password reset via OTP can only be completed once every 7 days.',
      });
    }

    if ((user.otpAttempts || 0) >= 5) {
      user.otpHash = null;
      user.otpExpiresAt = null;
      user.otpAttempts = 0;
      await user.save();
      return res.status(429).json({ error: 'Too many failed attempts. Please try again after cooldown.' });
    }

    const isValid = await bcrypt.compare(otp, user.otpHash);
    if (!isValid) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      await user.save();
      const remaining = 5 - user.otpAttempts;
      return res.status(400).json({
        error: remaining > 0
          ? `Invalid OTP. ${remaining} attempt(s) remaining.`
          : 'Too many failed attempts. OTP locked.',
      });
    }

    user.password = newPassword;
    user.passwordChangedAt = new Date();
    user.lastPasswordResetAt = new Date();
    user.otpHash = null;
    user.otpExpiresAt = null;
    user.otpAttempts = 0;
    await user.save();

    res.json({
      success: true,
      message: 'Password reset successful. You can now sign in with your new password.',
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.confirmPassword = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password) return res.status(400).json({ error: 'Password is required' });

    const user = await User.findById(req.user._id).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.listUsers = async (req, res) => {
  try {
    const filter = req.user.role === 'superadmin' ? {} : { role: { $in: ['student', 'teacher'] } };
    const users = await User.find(filter).select('-password -otpHash').sort({ role: 1, name: 1 }).lean();
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.createUser = async (req, res) => {
  try {
    const requestedRole = req.body.role;
    const {
      name,
      username,
      email,
      password,
      phone,
      studentId,
      linkedStudentId,
      studentAdmissionNo,
      linkedStudentAdmissionNo,
      permissions,
      permissionMode,
    } = req.body;
    const role = requestedRole || 'student';

    if (req.user.role !== 'superadmin' && !['student', 'teacher'].includes(role)) {
      return res.status(403).json({ error: 'Admin can create student and teacher accounts only' });
    }

    if (!isValidTenDigitPhone(phone)) {
      return res.status(400).json({ error: 'A valid 10-digit mobile number is required' });
    }
    const normalizedPhone = normalizeIndianPhone(phone);

    const dupError = await checkDuplicateAccount({ email, username, phone: normalizedPhone });
    if (dupError) return res.status(400).json({ error: dupError });

    const user = new User({
      name,
      username,
      email,
      password,
      phone: normalizedPhone,
      role,
      studentId,
      linkedStudentId,
      studentAdmissionNo,
      linkedStudentAdmissionNo,
      permissions: req.user.role === 'superadmin' ? permissions : [],
      permissionMode: req.user.role === 'superadmin' ? permissionMode : 'role',
    });
    await user.save();
    res.status(201).json(publicUser(user));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateUser = async (req, res) => {
  try {
    const { password, updates = {} } = req.body;
    const isSuperadmin = req.user.role === 'superadmin';

    const user = await User.findById(req.params.id).select('+password');
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (!isSuperadmin) {
      if (!['student', 'teacher'].includes(user.role)) {
        return res.status(403).json({ error: 'Admin can edit student and teacher accounts only' });
      }
      if (updates.role !== undefined && !['student', 'teacher'].includes(String(updates.role).toLowerCase())) {
        return res.status(403).json({ error: 'Admin can assign student and teacher roles only' });
      }
      if (updates.permissions !== undefined || updates.permissionMode !== undefined) {
        return res.status(403).json({ error: 'Only superadmin can modify custom permissions' });
      }
    }

    if (String(req.user._id) === String(user._id)) {
      if (updates.role !== undefined && String(updates.role).toLowerCase() !== user.role) {
        return res.status(400).json({ error: 'You cannot change your own role' });
      }
      if (updates.status !== undefined && String(updates.status).toLowerCase() !== 'active') {
        return res.status(400).json({ error: 'You cannot deactivate your own account' });
      }
    }

    if (updates.password) {
      if (!password) return res.status(400).json({ error: 'Superadmin password is required to change a user password' });

      const superadmin = await User.findById(req.user._id).select('+password');
      if (!superadmin || superadmin.role !== 'superadmin' || !(await superadmin.comparePassword(password))) {
        return res.status(403).json({ error: 'Invalid superadmin password' });
      }
    }

    const allowed = [
      'name',
      'username',
      'email',
      'phone',
      'role',
      'status',
      'studentId',
      'linkedStudentId',
      'studentAdmissionNo',
      'linkedStudentAdmissionNo',
      ...(isSuperadmin ? ['permissions', 'permissionMode'] : []),
      'profilePhotoUrl',
      'campus',
      'academicYear',
    ];
    for (const key of allowed) {
      if (updates[key] !== undefined) user[key] = updates[key];
    }

    if (updates.phone !== undefined) {
      const normalizedPhone = normalizeIndianPhone(updates.phone);
      if (!isValidTenDigitPhone(normalizedPhone)) {
        return res.status(400).json({ error: 'A valid 10-digit mobile number is required' });
      }
      user.phone = normalizedPhone;
    }

    if (updates.password) {
      user.password = updates.password;
      user.passwordChangedAt = new Date();
    }

    const dupError = await checkDuplicateAccount({
      email: updates.email,
      username: updates.username,
      phone: updates.phone !== undefined ? user.phone : '',
      excludeId: user._id,
    });
    if (dupError) return res.status(400).json({ error: dupError });

    await user.save();
    res.json(publicUser(user));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.createPasswordChangeRequest = async (req, res) => {
  try {
    if (req.user.role === 'superadmin') {
      return res.status(400).json({ error: 'Superadmin passwords are changed directly from user management.' });
    }

    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user || !(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const existingPending = await PasswordChangeRequest.findOne({ userId: user._id, status: 'pending' }).lean();
    if (existingPending) {
      return res.status(409).json({ error: 'A password change request is already pending approval' });
    }

    const requestedPasswordHash = await bcrypt.hash(newPassword, 12);
    const request = await PasswordChangeRequest.create({
      userId: user._id,
      requestedBy: user._id,
      requesterRole: user.role,
      requestedPasswordHash,
      approverRoles: hasAnyRole(user, ['admin']) ? ['superadmin'] : ['admin', 'superadmin'],
      status: 'pending',
      note: cleanString(req.body.note),
      requestedAt: new Date(),
    });

    res.status(201).json(passwordRequestResponse(request, user));
  } catch (error) {
    res.status(500).json({ error: error.message || 'Unable to create password request' });
  }
};

exports.listPasswordChangeRequests = async (req, res) => {
  try {
    const requests = await PasswordChangeRequest.find({}).sort({ createdAt: -1 }).lean();
    const userIds = [...new Set(requests.map((item) => String(item.userId || '')).filter(Boolean))];
    const reviewerIds = [...new Set(requests.map((item) => String(item.reviewedBy || '')).filter(Boolean))];
    const users = userIds.length
      ? await User.find({ _id: { $in: userIds } }).select('-password -otpHash').lean()
      : [];
    const reviewers = reviewerIds.length
      ? await User.find({ _id: { $in: reviewerIds } }).select('-password -otpHash').lean()
      : [];
    const userById = new Map(users.map((user) => [String(user._id), user]));
    const reviewerById = new Map(reviewers.map((user) => [String(user._id), user]));

    const visible = requests
      .filter((request) => canReviewPasswordRequest(req.user, userById.get(String(request.userId))))
      .map((request) =>
        passwordRequestResponse(
          request,
          userById.get(String(request.userId)),
          reviewerById.get(String(request.reviewedBy))
        )
      )
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return new Date(b.createdAt || b.requestedAt || 0) - new Date(a.createdAt || a.requestedAt || 0);
      });

    res.json(visible);
  } catch (error) {
    res.status(500).json({ error: error.message || 'Unable to load password requests' });
  }
};

exports.reviewPasswordChangeRequest = async (req, res) => {
  try {
    const nextStatus = cleanString(req.body.status).toLowerCase();
    if (!['approved', 'rejected'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Status must be approved or rejected' });
    }

    const request = await PasswordChangeRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ error: 'Password request not found' });
    if (request.status !== 'pending') {
      return res.status(400).json({ error: 'This password request has already been reviewed' });
    }

    const user = await User.findById(request.userId).select('+password');
    if (!user) return res.status(404).json({ error: 'Request user not found' });
    if (!canReviewPasswordRequest(req.user, user)) {
      return res.status(403).json({ error: 'You cannot review this password request' });
    }

    if (nextStatus === 'approved') {
      user.password = request.requestedPasswordHash;
      user.passwordChangedAt = new Date();
      await user.save();
    }

    request.status = nextStatus;
    request.reviewNote = cleanString(req.body.reviewNote);
    request.reviewedBy = req.user._id;
    request.reviewedAt = new Date();
    await request.save();

    res.json(passwordRequestResponse(request, user, req.user));
  } catch (error) {
    res.status(500).json({ error: error.message || 'Unable to review password request' });
  }
};

exports.deleteUser = async (req, res) => {
  try {
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only superadmin can delete user accounts' });
    }
    if (String(req.user._id) === String(req.params.id)) {
      return res.status(400).json({ error: 'You cannot delete your own superadmin account' });
    }

    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.role === 'superadmin') {
      return res.status(403).json({ error: 'Superadmin accounts cannot be deleted' });
    }

    await User.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
