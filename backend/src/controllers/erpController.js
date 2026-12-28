const ActivityLog = require('../models/ActivityLog');
const ModuleRecord = require('../models/ModuleRecord');
const Notification = require('../models/Notification');
const Student = require('../models/Student');
const User = require('../models/User');
const TeacherProfile = require('../models/TeacherProfile');
const Fee = require('../models/Fee');
const TransportFee = require('../models/TransportFee');
const Attendance = require('../models/Attendance');
const WebsiteLead = require('../models/WebsiteLead');
const { writeActivity } = require('../utils/audit');
const { filterStudentsForUser, getRole, hasAnyRole, hasPermission } = require('../utils/accessScope');
const { sendBulkSms } = require('../services/smsService');
const { maybeRunWeeklyBackup } = require('../services/backupService');

const modulePermissions = {
  admissions: { view: 'admissions.view', manage: 'admissions.manage' },
  reception: { view: 'admissions.view', manage: 'admissions.manage' },
  studentConfig: { view: 'students.view', manage: 'students.manage' },
  feesConfig: { view: 'fees.view', manage: 'fees.manage' },
  expenses: { view: 'fees.view', manage: 'fees.manage' },
  staff: { view: 'staff.view', manage: 'staff.manage' },
  staffConfig: { view: 'staff.view', manage: 'staff.manage' },
  payroll: { view: 'staff.view', manage: 'staff.manage' },
  payrollHeads: { view: 'staff.view', manage: 'staff.manage' },
  staffAttendance: { view: 'staff_attendance.view', manage: 'staff_attendance.manage' },
  leave: { view: 'attendance.view', manage: 'attendance.manage' },
  academics: { view: 'classes.view', manage: 'classes.manage' },
  exams: { view: 'exams.view', manage: 'exams.manage' },
  certificates: { view: 'documents.view', manage: 'documents.manage' },
  results: { view: 'reports.view', manage: 'reports.manage' },
  timetable: { view: 'classes.view', manage: 'classes.manage' },
  assignments: { view: 'classes.view', manage: 'classes.manage' },
  lms: { view: 'lms.view', manage: 'lms.manage' },
  communication: { view: 'notices.view', manage: 'notices.manage' },
  transport: { view: 'transport.view', manage: 'transport.manage' },
  library: { view: 'library.view', manage: 'library.manage' },
  hostel: { view: 'admissions.view', manage: 'admissions.manage' },
  inventory: { view: 'inventory.view', manage: 'inventory.manage' },
  reports: { view: 'reports.view', manage: 'reports.manage' },
  ai: { view: 'teachers.view', manage: 'teachers.manage' },
  schoolSettings: { view: 'settings.view', manage: 'settings.manage' },
};

function canAccess(user, module) {
  if (!user) return false;
  if (user.role === 'superadmin') return true;
  const config = modulePermissions[module];
  return config ? hasPermission(user, config.view) || hasPermission(user, config.manage) : false;
}

function canWrite(user, module) {
  if (!user) return false;
  const config = modulePermissions[module];
  return config ? hasPermission(user, config.manage) : false;
}

function scopedQuery(user, extra = {}) {
  return extra;
}

function isFamilyRole(user) {
  return ['parent', 'student'].includes(getRole(user));
}

function getRecordStudentId(record) {
  return String(record?.student?._id || record?.student || record?.studentId || '');
}

function getRecordAdmissionNo(record) {
  return String(record?.admissionNo || record?.studentAdmissionNo || '').trim().toLowerCase();
}

function filterRecordsByStudents(records, visibleStudentIds, visibleAdmissionNos) {
  return records.filter((record) => {
    const studentId = getRecordStudentId(record);
    const admissionNo = getRecordAdmissionNo(record);
    return visibleStudentIds.has(studentId) || (admissionNo && visibleAdmissionNos.has(admissionNo));
  });
}

function monthLabels() {
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
}

function titleCase(value) {
  const text = String(value || '').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Active';
}

function summarizeTeacherWork(profile) {
  const assignments = profile?.assignments || [];
  if (assignments.length) {
    return assignments
      .slice(0, 3)
      .map((item) => [item.className, item.subject].filter(Boolean).join(' - '))
      .join(', ');
  }

  const subjects = profile?.subjects || [];
  return subjects.length ? subjects.join(', ') : 'Teaching';
}

async function getTeacherStaffRecords() {
  const teachers = await User.find({ role: 'teacher' })
    .select('name username email phone status createdAt updatedAt')
    .sort({ name: 1 })
    .lean();

  if (!teachers.length) return [];

  const profiles = await TeacherProfile.find({ userId: { $in: teachers.map((teacher) => teacher._id) } }).lean();
  const profileByUserId = new Map(profiles.map((profile) => [String(profile.userId), profile]));

  return teachers.map((teacher) => {
    const profile = profileByUserId.get(String(teacher._id));
    return {
      referenceNo: profile?.employeeCode || `TCHR-${String(teacher._id).slice(-6).toUpperCase()}`,
      title: teacher.name || 'Teacher',
      ownerName: teacher.name || 'Teacher',
      groupName: profile?.department || 'Teaching Staff',
      status: titleCase(teacher.status),
      priority: 'medium',
      payload: {
        source: 'teacher-account',
        action: 'Teacher login account',
        payrollCategory: 'Skilled',
        designation: profile?.designation || 'Teacher',
        subject: summarizeTeacherWork(profile),
        phone: profile?.alternatePhone || teacher.phone || '',
        email: teacher.email || '',
        username: teacher.username || '',
      },
      readOnly: true,
      sourceId: teacher._id,
      createdAt: teacher.createdAt,
      updatedAt: profile?.updatedAt || teacher.updatedAt,
    };
  });
}

function addTeacherCountToModules(moduleCounts, teacherCount) {
  const modules = moduleCounts.map((item) => ({
    module: item._id,
    count: item.count,
    pending: item.pending,
  }));

  if (!teacherCount) return modules;

  const staffModule = modules.find((item) => item.module === 'staff');
  if (staffModule) {
    staffModule.count += teacherCount;
  } else {
    modules.push({ module: 'staff', count: teacherCount, pending: 0 });
  }

  return modules;
}

function toLocalDateKey(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

exports.sendCommunicationSms = async (req, res) => {
  try {
    if (!canWrite(req.user, 'communication') && !hasAnyRole(req.user, ['superadmin', 'admin'])) {
      return res.status(403).json({ error: 'You do not have permission to send SMS broadcasts' });
    }

    const { phones = [], message = '', audience = 'Selected Recipients', title = 'SMS Broadcast' } = req.body || {};
    const smsResult = await sendBulkSms({ phones, message });

    const record = await ModuleRecord.create({
      module: 'communication',
      referenceNo: `SMS-${Date.now()}`,
      title: String(title || 'SMS Broadcast').trim(),
      groupName: String(audience || 'Selected Recipients').trim(),
      ownerName: req.user.name || '',
      status: 'Sent',
      note: String(message || '').trim(),
      payload: {
        channel: 'SMS',
        provider: smsResult.provider,
        recipientCount: smsResult.count,
        date: new Date().toISOString().slice(0, 10),
      },
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    await writeActivity(req, 'send_sms', 'communication', record._id.toString(), {
      count: smsResult.count,
      provider: smsResult.provider,
    });

    res.json({
      success: true,
      count: smsResult.count,
      provider: smsResult.provider,
      record,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Unable to send SMS' });
  }
};

exports.analytics = async (req, res) => {
  try {
    const familyRole = isFamilyRole(req.user);
    if (!familyRole) {
      maybeRunWeeklyBackup().catch(() => {});
    }
    const [
      allStudents,
      teachers,
      allFees,
      allTransportFees,
      allAttendance,
      activities,
      notifications,
      moduleCounts,
      expenseRecords,
      admissionRecords,
      websiteLeads,
      staffAttendanceRecords,
      receptionRecords,
      schoolSettingsRecords,
    ] = await Promise.all([
      Student.find(scopedQuery(req.user)).lean(),
      User.countDocuments(scopedQuery(req.user, { role: 'teacher' })),
      Fee.find(scopedQuery(req.user)).lean(),
      TransportFee.find(scopedQuery(req.user)).lean(),
      Attendance.find(scopedQuery(req.user)).select('student studentId admissionNo date status').lean(),
      ActivityLog.find(scopedQuery(req.user)).sort({ createdAt: -1 }).limit(10).lean(),
      Notification.find(scopedQuery(req.user)).sort({ createdAt: -1 }).limit(10).lean(),
      ModuleRecord.aggregate([
        { $match: scopedQuery(req.user) },
        { $group: { _id: '$module', count: { $sum: 1 }, pending: { $sum: { $cond: [{ $regexMatch: { input: '$status', regex: /pending/i } }, 1, 0] } } } },
      ]),
      ModuleRecord.find({ module: 'expenses' }).lean(),
      ModuleRecord.find({ module: 'admissions' }).lean(),
      familyRole ? Promise.resolve([]) : WebsiteLead.find().select('status formType createdAt').lean(),
      familyRole ? Promise.resolve([]) : ModuleRecord.find({ module: 'staffAttendance' }).lean(),
      familyRole ? Promise.resolve([]) : ModuleRecord.find({ module: 'reception' }).lean(),
      ModuleRecord.find({ module: 'schoolSettings' }).limit(1).lean(),
    ]);
    const visibleStudents = filterStudentsForUser(allStudents, req.user);
    const visibleStudentIds = new Set(visibleStudents.map((student) => String(student._id || student.id)));
    const visibleAdmissionNos = new Set(visibleStudents.map((student) => String(student.admissionNo || '').trim().toLowerCase()).filter(Boolean));
    const fees = familyRole ? filterRecordsByStudents(allFees, visibleStudentIds, visibleAdmissionNos) : allFees;
    const transportFees = familyRole ? filterRecordsByStudents(allTransportFees, visibleStudentIds, visibleAdmissionNos) : allTransportFees;
    const attendance = familyRole ? filterRecordsByStudents(allAttendance, visibleStudentIds, visibleAdmissionNos) : allAttendance;
    const safeActivities = familyRole ? [] : activities;
    const safeNotifications = familyRole ? [] : notifications;
    const safeModuleCounts = familyRole ? [] : moduleCounts;
    const teacherCount = familyRole ? 0 : teachers;

    const now = new Date();
    const requestedToday = typeof req.query.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.today.trim())
      ? req.query.today.trim()
      : '';
    const todayKey = requestedToday || toLocalDateKey(now);
    const monthPrefix = todayKey.slice(0, 7);
    const todayMonthDay = todayKey.slice(5, 10);

    let todayCollection = 0;
    let todayReceiptsCount = 0;
    let currentMonthCollection = 0;
    const todayReceiptSet = new Set();

    const extractPayments = (entry) => {
      const payments = Array.isArray(entry?.payments) ? entry.payments : [];
      if (payments.length > 0) {
        for (const pay of payments) {
          const amt = Number(pay.amount || 0);
          if (!amt || !pay.paidDate) continue;
          const localKey = toLocalDateKey(pay.paidDate);
          if (!localKey) continue;
          if (localKey === todayKey) {
            todayCollection += amt;
            if (pay.receiptNo) todayReceiptSet.add(pay.receiptNo);
            else todayReceiptsCount += 1;
          }
          if (localKey.startsWith(monthPrefix)) {
            currentMonthCollection += amt;
          }
        }
      } else if (entry?.status === 'Paid' && entry?.paidDate) {
        const amt = Number(entry.amountPaid || entry.amount || 0);
        const localKey = toLocalDateKey(entry.paidDate);
        if (localKey && amt > 0) {
          if (localKey === todayKey) {
            todayCollection += amt;
            todayReceiptsCount += 1;
          }
          if (localKey.startsWith(monthPrefix)) {
            currentMonthCollection += amt;
          }
        }
      }
    };

    for (const fee of fees) {
      for (const item of fee.items || []) {
        if (item.mode === 'MONTHLY') {
          for (const m of item.months || []) extractPayments(m);
        } else {
          extractPayments(item);
        }
      }
    }

    for (const tf of transportFees) {
      for (const m of tf.months || []) {
        if (m.status === 'Paid' && m.paidDate) {
          const amt = Number(m.amount || 0) + Number(m.lateFeePaidAmount || 0);
          const localKey = toLocalDateKey(m.paidDate);
          if (localKey && amt > 0) {
            if (localKey === todayKey) {
              todayCollection += amt;
              todayReceiptsCount += 1;
            }
            if (localKey.startsWith(monthPrefix)) {
              currentMonthCollection += amt;
            }
          }
        }
      }
    }

    const totalExpenses = (familyRole ? [] : expenseRecords)
      .filter((rec) => !rec.payload?.entryType || rec.payload?.entryType === 'expense')
      .reduce((sum, rec) => sum + Number(rec.payload?.amount || 0), 0);

    const activeStudents = visibleStudents.filter(
      (s) => !['disabled', 'inactive'].includes(String(s.status || '').toLowerCase())
    );
    const activeStudentsCount = activeStudents.length;
    const disabledStudentsCount = Math.max(0, visibleStudents.length - activeStudentsCount);

    const presentStudentIds = new Set();
    for (const rec of attendance) {
      if (!['Present', 'HalfDay'].includes(rec.status)) continue;
      if (toLocalDateKey(rec.date) === todayKey) {
        const sid = String(rec.student?._id || rec.student || rec.studentId || rec._id || '');
        if (sid) presentStudentIds.add(sid);
      }
    }

    const presentStaffKeys = new Set();
    for (const rec of staffAttendanceRecords) {
      const st = String(rec.status || rec.payload?.status || '').toLowerCase();
      if (!['present', 'halfday'].includes(st)) continue;
      const dateStr = toLocalDateKey(rec.payload?.date || rec.createdAt);
      if (dateStr === todayKey) {
        const key = String(rec.referenceNo || rec.payload?.staffCode || rec.ownerName || rec._id || '');
        if (key) presentStaffKeys.add(key);
      }
    }

    const birthdayStudents = [];
    for (const student of activeStudents) {
      const dobKey = toLocalDateKey(student.dob);
      if (dobKey && dobKey.slice(5, 10) === todayMonthDay) {
        birthdayStudents.push({
          id: String(student._id || student.id || ''),
          name: student.name || 'Student',
          className: student.className || '',
          section: student.section || '',
          admissionNo: student.admissionNo || '',
        });
      }
    }

    const resolvedLeadStatuses = new Set(['admitted', 'converted', 'closed', 'rejected', 'resolved', 'completed']);
    const pendingLeadsCount = websiteLeads.filter(
      (lead) => !resolvedLeadStatuses.has(String(lead.status || 'new').toLowerCase())
    ).length;
    const pendingAdmissionEnquiries = (familyRole ? [] : admissionRecords).filter((rec) => {
      const st = String(rec.status || '').toLowerCase();
      return st === 'pending' || st === 'new' || st === 'open' || st === 'enquiry';
    }).length;

    const pendingPhoneActions = receptionRecords.filter((rec) => {
      const st = String(rec.status || '').toLowerCase();
      return st.includes('pending') || st.includes('follow') || st === 'open' || rec.payload?.followUpPending === true;
    }).length;

    const settingsPayload = schoolSettingsRecords[0]?.payload || {};
    const smsBalance = Number(settingsPayload.smsBalance || 0) || 0;
    const whatsappBalance = Number(settingsPayload.whatsappBalance || 0) || 0;

    const feeTotals = fees.reduce(
      (totals, fee) => ({
        totalFee: totals.totalFee + (fee.totalFee || 0),
        paidAmount: totals.paidAmount + (fee.paidAmount || 0),
        dueAmount: totals.dueAmount + (fee.dueAmount || 0),
      }),
      { totalFee: 0, paidAmount: 0, dueAmount: 0 }
    );

    const attendanceByMonth = monthLabels().map((label, monthIndex) => {
      const rows = attendance.filter((item) => new Date(item.date).getMonth() === monthIndex && item.status !== 'Holiday');
      const present = rows.filter((item) => ['Present', 'HalfDay'].includes(item.status)).length;
      return {
        label,
        value: rows.length ? Math.round((present / rows.length) * 100) : 0,
      };
    });

    const revenueByMonth = monthLabels().map((label, monthIndex) => {
      const value = fees
        .filter((fee) => new Date(fee.createdAt).getMonth() === monthIndex)
        .reduce((sum, fee) => sum + (fee.paidAmount || 0), 0);
      return { label, value };
    });

    res.json({
      totals: {
        students: visibleStudents.length,
        activeStudents: activeStudentsCount,
        disabledStudents: disabledStudentsCount,
        teachers: teacherCount,
        feePlans: fees.length,
        attendanceRecords: attendance.length,
        classes: new Set(visibleStudents.map((s) => s.className).filter(Boolean)).size,
        todayCollection,
        todayReceiptsCount: todayReceiptSet.size + todayReceiptsCount,
        currentMonthCollection,
        totalExpenses,
        admissionsCount: familyRole ? 0 : websiteLeads.length + admissionRecords.length,
        studentPresentToday: presentStudentIds.size,
        staffPresentToday: presentStaffKeys.size,
        studentBirthdaysCount: birthdayStudents.length,
        smsBalance,
        whatsappBalance,
        pendingEnquiryCount: pendingLeadsCount + pendingAdmissionEnquiries,
        pendingPhoneActions,
        ...feeTotals,
      },
      birthdayStudents,
      charts: {
        attendance: attendanceByMonth,
        revenue: revenueByMonth,
      },
      activities: safeActivities,
      notifications: safeNotifications,
      modules: addTeacherCountToModules(safeModuleCounts, teacherCount),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.auditLogs = async (req, res) => {
  try {
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only superadmin can view audit logs' });
    }

    const query = {};
    if (req.query.module) query.module = req.query.module;
    if (req.query.action) query.action = req.query.action;
    if (req.query.actorRole) query.actorRole = req.query.actorRole;
    if (req.query.from || req.query.to) {
      query.createdAt = {};
      if (req.query.from) query.createdAt.$gte = new Date(req.query.from);
      if (req.query.to) query.createdAt.$lte = new Date(req.query.to);
    }

    const limit = Math.min(Number(req.query.limit) || 200, 500);
    const logs = await ActivityLog.find(query)
      .populate('actor', 'name username email role')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.listRecords = async (req, res) => {
  try {
    const { module } = req.params;
    if (!canAccess(req.user, module)) return res.status(403).json({ error: 'Access denied' });

    const query = {
      module,
      ...(req.query.status ? { status: req.query.status } : {}),
    };

    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const records = await ModuleRecord.find(query).sort({ createdAt: -1 }).limit(limit).lean();
    if (module === 'staff') {
      const teacherRecords = await getTeacherStaffRecords();
      return res.json([...teacherRecords, ...records]);
    }

    res.json(records);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.createRecord = async (req, res) => {
  try {
    const { module } = req.params;
    if (!canAccess(req.user, module)) return res.status(403).json({ error: 'Access denied' });
    if (!canWrite(req.user, module)) return res.status(403).json({ error: 'You do not have permission to edit this module' });

    const { _id, id: _ignoredId, createdBy, updatedBy, module: _ignoredModule, ...safeBody } = req.body || {};
    const record = await ModuleRecord.create({
      ...safeBody,
      module,
      referenceNo: safeBody.referenceNo || `${module.toUpperCase()}-${Date.now()}`,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    await writeActivity(req, 'create', module, record._id.toString(), { title: record.title });
    res.status(201).json(record);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateRecord = async (req, res) => {
  try {
    const { module, id } = req.params;
    if (!canAccess(req.user, module)) return res.status(403).json({ error: 'Access denied' });
    if (!canWrite(req.user, module)) return res.status(403).json({ error: 'Only superadmin can edit this module' });

    const { _id, id: _ignoredId, createdBy, updatedBy, module: _ignoredModule, ...safeUpdates } = req.body || {};
    const record = await ModuleRecord.findOneAndUpdate(
      { _id: id, module },
      { ...safeUpdates, updatedBy: req.user._id },
      { new: true, runValidators: true }
    );
    if (!record) return res.status(404).json({ error: 'Record not found' });

    await writeActivity(req, 'update', module, record._id.toString(), { title: record.title });
    res.json(record);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.deleteRecord = async (req, res) => {
  try {
    const { module, id } = req.params;
    if (!canAccess(req.user, module)) return res.status(403).json({ error: 'Access denied' });
    if (!canWrite(req.user, module)) return res.status(403).json({ error: 'Only superadmin can edit this module' });

    const record = await ModuleRecord.findOneAndDelete({
      _id: id,
      module,
    });
    if (!record) return res.status(404).json({ error: 'Record not found' });

    await writeActivity(req, 'delete', module, id, { title: record.title });
    res.json({ message: 'Record deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
