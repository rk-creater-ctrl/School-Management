const express = require("express");
const Fee = require("../models/Fee");
const ModuleRecord = require("../models/ModuleRecord");
const Student = require("../models/Student");
const auth = require("../middleware/auth");
const { authorize } = require("../middleware/auth");
const {
  assertStudentAccess,
  canViewAllFees,
  filterStudentsForUser,
  handleAccessError,
} = require("../utils/accessScope");
const {
  canonicalClassKey,
  normalizePlanType,
  resolveClassFeeStructure,
  buildTuitionItemsForPlanType,
} = require("../utils/feeStructureCatalog");
const {
  getActiveAcademicYearLabel,
  loadMergedFeeStructures,
  ensureStudentFeePlan,
  ensureMissingPlansForYear,
  hasTuitionPayments,
  applyClassStructureToUnpaidStudents,
} = require("../utils/feePlanAuto");

const router = express.Router();
const FEE_VIEW_ROLES = ["fees.view"];
const FEE_MANAGE_ROLES = ["fees.edit", "fees.manage"];
const FEE_CREATE_ROLES = ["fees.create", "fees.manage"];
const FEE_DELETE_ROLES = ["fees.delete", "fees.manage"];

router.use(auth);

const DEFAULT_MONTHS = [
  "April",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
  "January",
  "February",
  "March",
];
const NON_FEE_MONTHS = new Set(["May", "June"]);
const NEXT_YEAR_MONTHS = new Set(["January", "February", "March"]);
const MONTH_INDEX = DEFAULT_MONTHS.reduce((map, month, index) => {
  map[month] = index;
  return map;
}, {});
const CALENDAR_MONTH_INDEX = {
  April: 3,
  May: 4,
  June: 5,
  July: 6,
  August: 7,
  September: 8,
  October: 9,
  November: 10,
  December: 11,
  January: 0,
  February: 1,
  March: 2,
};
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_LATE_FEE_PER_DAY = 10;
const LATE_FEE_START_DAY = 10;
const LATE_FEE_END_DAY = 30;

function getAcademicYearParts(academicYear) {
  const parts = String(academicYear || "").match(/\d{4}/g) || [];
  const startYear = Number(parts[0]) || new Date().getFullYear();
  const endYear = Number(parts[1]) || startYear + 1;
  return { startYear, endYear };
}

function getLateFeeDate(monthName, academicYear, startDay = 10) {
  const { startYear, endYear } = getAcademicYearParts(academicYear);
  const calendarMonthIndex = CALENDAR_MONTH_INDEX[monthName] ?? 0;
  const calendarYear = NEXT_YEAR_MONTHS.has(monthName) ? endYear : startYear;
  return normalizeDate(new Date(calendarYear, calendarMonthIndex, Number(startDay) || 10));
}

function getLateFeeEndDate(monthName, academicYear) {
  const { startYear, endYear } = getAcademicYearParts(academicYear);
  const calendarMonthIndex = CALENDAR_MONTH_INDEX[monthName] ?? 0;
  const calendarYear = NEXT_YEAR_MONTHS.has(monthName) ? endYear : startYear;
  const lastDate = new Date(calendarYear, calendarMonthIndex + 1, 0).getDate();
  return normalizeDate(new Date(calendarYear, calendarMonthIndex, Math.min(LATE_FEE_END_DAY, lastDate)));
}

function normalizeMoney(value) {
  const amount = Number(value || 0);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function normalizeText(value, fallback = "") {
  const text = String(value || "").trim();
  return text || fallback;
}

function normalizeBoolean(value, fallback = true) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  return !["false", "0", "no", "off"].includes(String(value).trim().toLowerCase());
}

function shouldIncludeLateFees(entry) {
  return entry?.includeLateFees !== false;
}

function normalizeKey(value) {
  return normalizeText(value).toLowerCase();
}

async function filterFeesForUser(fees, user) {
  if (canViewAllFees(user)) return fees;

  const visibleStudents = filterStudentsForUser(await Student.find(), user);
  const visibleStudentIds = new Set(visibleStudents.map((student) => String(student._id || student.id)));
  const visibleAdmissionNos = new Set(visibleStudents.map((student) => normalizeKey(student.admissionNo)).filter(Boolean));

  return fees.filter((fee) => {
    const studentId = String(fee.student?._id || fee.student || "");
    const admissionNo = normalizeKey(fee.admissionNo);
    return visibleStudentIds.has(studentId) || (admissionNo && visibleAdmissionNos.has(admissionNo));
  });
}

function normalizeDate(date) {
  const next = date ? new Date(date) : new Date();
  next.setHours(0, 0, 0, 0);
  return next;
}

function getMonthDateRange(monthName, academicYear) {
  const { startYear, endYear } = getAcademicYearParts(academicYear);
  const calendarYear = NEXT_YEAR_MONTHS.has(monthName) ? endYear : startYear;
  const calendarMonth = CALENDAR_MONTH_INDEX[monthName] ?? 0;

  return {
    from: normalizeDate(new Date(calendarYear, calendarMonth, 1)),
    to: normalizeDate(new Date(calendarYear, calendarMonth + 1, 0)),
  };
}

function isMonthDueNow(monthName, academicYear, asOf = new Date()) {
  const today = normalizeDate(asOf);
  return getMonthDateRange(monthName, academicYear).from <= today;
}

function getMonthLateFee(month, item, academicYear, asOf = new Date()) {
  const perDay = normalizeMoney(month.lateFeeAmount ?? item.lateFeeAmount) || DEFAULT_LATE_FEE_PER_DAY;
  const startDay = Number(month.lateFeeStartDay || item.lateFeeStartDay || LATE_FEE_START_DAY);
  const compareDate = normalizeDate(month.status === "Paid" && month.paidDate ? month.paidDate : asOf);
  const lateDate = getLateFeeDate(month.name, academicYear, startDay);
  if (compareDate < lateDate) return 0;

  const lateEndDate = getLateFeeEndDate(month.name, academicYear);
  const cappedCompareDate = compareDate > lateEndDate ? lateEndDate : compareDate;
  return (Math.floor((cappedCompareDate - lateDate) / DAY_MS) + 1) * perDay;
}

function normalizeMonthName(value) {
  const text = normalizeText(value);
  if (!text) return "";
  return DEFAULT_MONTHS.find((month) => month.toLowerCase() === text.toLowerCase()) || "";
}

function isOneTimeItemDueNow(item, academicYear, asOf = new Date()) {
  const applicableMonth = normalizeMonthName(item.applicableMonth);
  if (!applicableMonth) return true;
  return isMonthDueNow(applicableMonth, academicYear, asOf);
}

function getOneTimeLateFee(item, academicYear, asOf = new Date()) {
  const applicableMonth = normalizeMonthName(item.applicableMonth);
  if (!applicableMonth) return 0;

  return getMonthLateFee(
    {
      name: applicableMonth,
      status: item.status,
      paidDate: item.paidDate,
      lateFeeAmount: item.lateFeeAmount,
      lateFeeStartDay: item.lateFeeStartDay,
    },
    item,
    academicYear,
    asOf
  );
}

function getDiscountedAmount(amount, concessionAmount) {
  return Math.max(0, normalizeMoney(amount) - normalizeMoney(concessionAmount));
}

function getPaymentsTotal(entry) {
  return (entry.payments || []).reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);
}

function getStoredPaidAmount(entry, payableAmount) {
  const paymentsTotal = getPaymentsTotal(entry);
  if (paymentsTotal > 0) return paymentsTotal;

  const storedPaid = normalizeMoney(entry.amountPaid);
  if (storedPaid > 0) return storedPaid;

  return entry.status === "Paid" ? payableAmount : 0;
}

function syncPaymentState(entry, payableAmount) {
  const paidAmount = getStoredPaidAmount(entry, payableAmount);
  entry.amountPaid = paidAmount;

  const sortedPayments = [...(entry.payments || [])]
    .filter((payment) => payment.paidDate)
    .sort((a, b) => new Date(b.paidDate) - new Date(a.paidDate));
  const latestPayment = sortedPayments[0];
  if (latestPayment) {
    entry.paidDate = latestPayment.paidDate;
    entry.paymentMode = latestPayment.paymentMode || entry.paymentMode || "Cash";
    entry.receiptNo = latestPayment.receiptNo || entry.receiptNo;
    entry.chequeNo = latestPayment.chequeNo || entry.chequeNo || "";
    entry.accountNo = latestPayment.accountNo || entry.accountNo || "";
    entry.paymentNote = latestPayment.note || entry.paymentNote;
    entry.collectedBy = latestPayment.collectedBy || entry.collectedBy;
  }

  if (payableAmount <= 0 || paidAmount <= 0) {
    entry.status = "Pending";
  } else if (paidAmount >= payableAmount) {
    entry.status = "Paid";
  } else {
    entry.status = "Partial";
  }

  if (entry.status === "Pending") {
    entry.paidDate = null;
    entry.receiptNo = "";
  }

  return paidAmount;
}

function createReceiptNo(fee, period) {
  const year = String(fee.academicYear || "YEAR").replace(/\D/g, "").slice(0, 8);
  const admission = String(fee.admissionNo || fee.student || "STD").replace(/\W/g, "").slice(-6).toUpperCase();
  const code = String(period || "FEE").replace(/\W/g, "").slice(0, 8).toUpperCase();
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  return `R-${year}-${admission}-${code}-${stamp}`;
}

function clearPayments(entry) {
  entry.payments = [];
  entry.amountPaid = 0;
  entry.status = "Pending";
  entry.paidDate = null;
  entry.paymentMode = "Cash";
  entry.receiptNo = "";
  entry.chequeNo = "";
  entry.accountNo = "";
  entry.paymentNote = "";
  entry.collectedBy = "";
  entry.includeLateFees = true;
}

function addPayment(entry, fee, period, body = {}) {
  const amount = normalizeMoney(body.amount);
  if (!amount) {
    const error = new Error("Payment amount is required");
    error.status = 400;
    throw error;
  }

  const paidDate = body.paidDate ? new Date(body.paidDate) : new Date();
  const payment = {
    amount,
    paidDate,
    paymentMode: normalizeText(body.paymentMode, "Cash"),
    receiptNo: normalizeText(body.receiptNo, createReceiptNo(fee, period)),
    chequeNo: normalizeText(body.chequeNo || body.checkNo),
    accountNo: normalizeText(body.accountNo || body.accountNumber),
    note: normalizeText(body.note),
    collectedBy: normalizeText(body.collectedBy),
    includeLateFees: normalizeBoolean(body.includeLateFees, shouldIncludeLateFees(entry)),
  };

  entry.payments = [...(entry.payments || []), payment];
  entry.paymentMode = payment.paymentMode;
  entry.paidDate = payment.paidDate;
  entry.receiptNo = payment.receiptNo;
  entry.chequeNo = payment.chequeNo;
  entry.accountNo = payment.accountNo;
  entry.paymentNote = payment.note;
  entry.collectedBy = payment.collectedBy;
}

// Recalculate totals based on items and months
function recomputeTotals(fee, asOf = new Date()) {
  let total = 0;
  let paid = 0;
  let due = 0;

  for (const item of fee.items) {
    if (item.mode === "MONTHLY") {
      if (!normalizeMoney(item.lateFeeAmount)) {
        item.lateFeeAmount = DEFAULT_LATE_FEE_PER_DAY;
      }
      if (!item.lateFeeStartDay) item.lateFeeStartDay = LATE_FEE_START_DAY;

      item.months = (item.months || []).filter((month) => !NON_FEE_MONTHS.has(month.name));
      const months = item.months;
      for (const m of months) {
        const baseAmount = normalizeMoney(m.amount);
        if (!normalizeMoney(m.lateFeeAmount)) {
          m.lateFeeAmount = normalizeMoney(item.lateFeeAmount) || DEFAULT_LATE_FEE_PER_DAY;
        }
        if (!m.lateFeeStartDay) m.lateFeeStartDay = item.lateFeeStartDay || LATE_FEE_START_DAY;

        const dueNow = isMonthDueNow(m.name, fee.academicYear, asOf);
        const isFullyPaidLegacy = m.status === "Paid";
        const compareDate = isFullyPaidLegacy && m.paidDate ? m.paidDate : asOf;
        const lateFee = shouldIncludeLateFees(m) && (dueNow || isFullyPaidLegacy)
          ? getMonthLateFee(m, item, fee.academicYear, compareDate)
          : 0;
        const discountedAmount = getDiscountedAmount(baseAmount, m.concessionAmount);
        const payableAmount = discountedAmount + lateFee;
        const paidAmount = syncPaymentState(m, payableAmount);

        m.lateFeeDueAmount = lateFee;
        m.lateFeePaidAmount = m.status === "Paid" ? lateFee : 0;
        total += payableAmount;
        paid += paidAmount;
        if (dueNow) due += Math.max(0, payableAmount - paidAmount);
      }
    } else if (item.mode === "ONE_TIME") {
      if (!normalizeMoney(item.lateFeeAmount)) {
        item.lateFeeAmount = DEFAULT_LATE_FEE_PER_DAY;
      }
      if (!item.lateFeeStartDay) item.lateFeeStartDay = LATE_FEE_START_DAY;

      const dueNow = isOneTimeItemDueNow(item, fee.academicYear, asOf);
      const compareDate = item.status === "Paid" && item.paidDate ? item.paidDate : asOf;
      const lateFee = shouldIncludeLateFees(item) && (dueNow || item.status === "Paid")
        ? getOneTimeLateFee(item, fee.academicYear, compareDate)
        : 0;
      const payableAmount = getDiscountedAmount(item.amount, item.concessionAmount) + lateFee;
      const paidAmount = syncPaymentState(item, payableAmount);
      item.lateFeeDueAmount = lateFee;
      item.lateFeePaidAmount = item.status === "Paid" ? lateFee : 0;
      total += payableAmount;
      paid += paidAmount;
      if (dueNow) due += Math.max(0, payableAmount - paidAmount);
    }
  }

  fee.totalFee = total;
  fee.paidAmount = paid;
  fee.dueAmount = Math.max(0, due);
}

// Get pre-configured class fee structures (Monthly, Yearly, 4 Installments)
router.get("/structures", authorize(...FEE_VIEW_ROLES), async (req, res) => {
  try {
    const structures = await loadMergedFeeStructures();
    res.json(structures);
  } catch (err) {
    console.error("Error loading fee structures", err);
    res.status(500).json({ error: "Failed to load class fee structures" });
  }
});

// Save or update a class fee structure (and optionally sync existing unpaid students)
router.put("/structures", authorize(...FEE_MANAGE_ROLES), async (req, res) => {
  try {
    const {
      className,
      schoolLabel,
      defaultPlanType = "INSTALLMENTS",
      annualAmount,
      monthlyAmount,
      installments = [],
      lateFeeAmount = DEFAULT_LATE_FEE_PER_DAY,
      extraHeads = [],
      academicYear,
      applyToExisting = true,
    } = req.body;

    if (!normalizeText(className)) {
      return res.status(400).json({ error: "className is required" });
    }

    const cleanInstallments = [0, 1, 2, 3].map((idx) => normalizeMoney(installments[idx]));
    const instTotal = cleanInstallments.reduce((sum, amt) => sum + amt, 0);
    const cleanAnnual = normalizeMoney(annualAmount) || instTotal;
    const cleanMonthly =
      normalizeMoney(monthlyAmount) ||
      (cleanAnnual > 0 ? Math.round(cleanAnnual / DEFAULT_MONTHS.length) : 0);
    const cleanLateFee = normalizeMoney(lateFeeAmount) || DEFAULT_LATE_FEE_PER_DAY;
    const normalizedPlanType = normalizePlanType(defaultPlanType, "INSTALLMENTS");
    const targetKey = canonicalClassKey(className);

    const existingRecords = await ModuleRecord.find({ module: "feesConfig" });
    const existingRecord = (existingRecords || []).find(
      (r) =>
        r.payload?.configType === "classStructure" &&
        canonicalClassKey(r.payload?.className || r.title) === targetKey
    );

    const payload = {
      configType: "classStructure",
      className: normalizeText(className),
      schoolLabel: normalizeText(schoolLabel, "School"),
      defaultPlanType: normalizedPlanType,
      annualAmount: cleanAnnual,
      monthlyAmount: cleanMonthly,
      installments: cleanInstallments,
      lateFeeAmount: cleanLateFee,
      extraHeads: Array.isArray(extraHeads) ? extraHeads : [],
    };

    if (existingRecord) {
      existingRecord.title = payload.className;
      existingRecord.groupName = payload.defaultPlanType;
      existingRecord.status = "Active";
      existingRecord.payload = payload;
      await existingRecord.save();
    } else {
      await ModuleRecord.create({
        module: "feesConfig",
        title: payload.className,
        groupName: payload.defaultPlanType,
        status: "Active",
        payload,
      });
    }

    let syncSummary = { created: 0, updated: 0, skippedPaid: 0 };
    if (applyToExisting !== false) {
      const targetYear = normalizeText(academicYear) || (await getActiveAcademicYearLabel());
      syncSummary = await applyClassStructureToUnpaidStudents({
        academicYear: targetYear,
        structure: payload,
        recomputeTotals,
      });
    }

    const updatedStructures = await loadMergedFeeStructures();
    res.json({
      structure: resolveClassFeeStructure(payload.className, updatedStructures),
      structures: updatedStructures,
      syncSummary,
    });
  } catch (err) {
    console.error("Error saving class fee structure", err);
    res.status(500).json({ error: err.message || "Failed to save class fee structure" });
  }
});

// Initialize fee plans early for all missing students (optionally filtered by className)
router.post("/initialize-all", authorize(...FEE_CREATE_ROLES), async (req, res) => {
  try {
    const { academicYear, className = "", planType = "" } = req.body || {};
    const targetYear = normalizeText(academicYear) || (await getActiveAcademicYearLabel());
    const result = await ensureMissingPlansForYear({
      academicYear: targetYear,
      targetClassName: className,
      planTypeOverride: planType,
      recomputeTotals,
    });
    res.json(result);
  } catch (err) {
    console.error("Error initializing fee plans", err);
    res.status(500).json({ error: err.message || "Failed to initialize fee plans" });
  }
});

// Switch a student's fee schedule between MONTHLY, INSTALLMENTS, and YEARLY
router.patch("/:feeId/switch-plan", authorize(...FEE_MANAGE_ROLES), async (req, res) => {
  try {
    const { feeId } = req.params;
    const { planType } = req.body || {};
    const nextPlanType = normalizePlanType(planType, "");
    if (!nextPlanType) {
      return res.status(400).json({ error: "planType must be MONTHLY, INSTALLMENTS, or YEARLY" });
    }

    const fee = await Fee.findById(feeId);
    if (!fee) return res.status(404).json({ error: "Fee plan not found" });

    if (hasTuitionPayments(fee)) {
      return res.status(400).json({
        error: "Cannot change billing schedule because tuition payments are already recorded. Revert paid tuition receipts first.",
      });
    }

    const student = await Student.findById(fee.student);
    const mergedStructures = await loadMergedFeeStructures();
    const structure =
      resolveClassFeeStructure(student?.className || fee.className, mergedStructures) ||
      fee.scheduleSnapshot;

    if (!structure) {
      return res.status(404).json({ error: "No class fee structure configured for this student." });
    }

    const nextTuitionItems = buildTuitionItemsForPlanType(nextPlanType, structure);
    if (nextTuitionItems.length === 0) {
      return res.status(400).json({
        error: `No ${nextPlanType.toLowerCase()} fee schedule configured for ${fee.className || "this class"}.`,
      });
    }

    const nonTuitionItems = (fee.items || []).filter((item) => item.type !== "TUITION");
    fee.billingPlanType = nextPlanType;
    fee.scheduleSnapshot = {
      monthlyAmount: structure.monthlyAmount,
      annualAmount: structure.annualAmount,
      installments: structure.installments,
      lateFeeAmount: structure.lateFeeAmount,
    };
    fee.items = [...nextTuitionItems, ...nonTuitionItems];
    recomputeTotals(fee);
    await fee.save();

    res.json(fee);
  } catch (err) {
    console.error("Error switching fee plan mode", err);
    res.status(500).json({ error: err.message || "Failed to switch fee schedule" });
  }
});

// Get all fee plans (admin list) - auto-provisions missing active-year plans early
router.get("/", authorize(...FEE_VIEW_ROLES), async (req, res) => {
  try {
    await ensureMissingPlansForYear({ recomputeTotals }).catch(() => {});
    const fees = await filterFeesForUser(await Fee.find().sort({ createdAt: -1 }), req.user);
    fees.forEach((fee) => recomputeTotals(fee));
    res.json(fees);
  } catch (err) {
    console.error("Error fetching fees", err);
    res.status(500).json({ error: "Failed to fetch fees" });
  }
});

// Get detail for one student + year (auto-provisions from class structure if missing)
router.get("/student/:studentId/year/:year", authorize(...FEE_VIEW_ROLES), async (req, res) => {
  try {
    const { studentId, year } = req.params;
    const student = await assertStudentAccess(Student, studentId, req.user, ["accountant"]);
    let fee = await Fee.findOne({
      student: studentId,
      academicYear: year,
    });

    if (!fee) {
      fee = await ensureStudentFeePlan(student, year, recomputeTotals);
    }

    if (!fee) return res.status(404).json({ error: "Fee plan not found" });

    recomputeTotals(fee);
    res.json(fee);
  } catch (err) {
    if (err.status) return handleAccessError(res, err);
    console.error("Error fetching fee detail", err);
    res.status(500).json({ error: "Failed to fetch fee detail" });
  }
});

// Get all plans for one student (student app)
router.get("/student/:studentId", authorize(...FEE_VIEW_ROLES), async (req, res) => {
  try {
    const student = await assertStudentAccess(Student, req.params.studentId, req.user, ["accountant"]);
    let fees = await Fee.find({ student: req.params.studentId }).sort({
      academicYear: -1,
    });
    if (!fees.length) {
      const activeYear = await getActiveAcademicYearLabel();
      const autoPlan = await ensureStudentFeePlan(student, activeYear, recomputeTotals);
      if (autoPlan) fees = [autoPlan];
    }
    fees.forEach((fee) => recomputeTotals(fee));
    res.json(fees);
  } catch (err) {
    if (err.status) return handleAccessError(res, err);
    console.error("Error fetching student fees", err);
    res.status(500).json({ error: "Failed to fetch student fees" });
  }
});

// Create tuition plan (month-wise) for a student+year
router.post("/create-tuition", authorize(...FEE_CREATE_ROLES), async (req, res) => {
  try {
    const { studentId, academicYear, monthlyAmount, lateFeeAmount = DEFAULT_LATE_FEE_PER_DAY } = req.body;

    if (!studentId || !academicYear || !monthlyAmount) {
      return res.status(400).json({
        error: "studentId, academicYear and monthlyAmount are required",
      });
    }

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ error: "Student not found" });
    }

    let fee = await Fee.findOne({
      student: studentId,
      academicYear,
    });

    const amountNum = Number(monthlyAmount);
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      return res.status(400).json({ error: "monthlyAmount must be > 0" });
    }
    const lateFeeNum = normalizeMoney(lateFeeAmount);

    const months = DEFAULT_MONTHS.map((name) => ({
      name,
      amount: amountNum,
      status: "Pending",
      paidDate: null,
      amountPaid: 0,
      concessionAmount: 0,
      paymentMode: "Cash",
      receiptNo: "",
      chequeNo: "",
      accountNo: "",
      paymentNote: "",
      payments: [],
      includeLateFees: true,
      lateFeeAmount: lateFeeNum,
      lateFeeStartDay: LATE_FEE_START_DAY,
      lateFeeDueAmount: 0,
      lateFeePaidAmount: 0,
    }));

    const tuitionItem = {
      label: "Tuition Fee",
      type: "TUITION",
      mode: "MONTHLY",
      monthlyAmount: amountNum,
      lateFeeAmount: lateFeeNum,
      lateFeeStartDay: LATE_FEE_START_DAY,
      months,
    };

    if (!fee) {
      fee = new Fee({
        student: student._id,
        studentName: student.name,
        admissionNo: student.admissionNo,
        className: student.className,
        academicYear,
        items: [tuitionItem],
      });
    } else {
      const hasTuition = fee.items.some(
        (i) => i.type === "TUITION" && i.mode === "MONTHLY"
      );
      if (hasTuition) {
        return res
          .status(400)
          .json({ error: "Tuition plan already exists for this year" });
      }
      fee.items.push(tuitionItem);
    }

    recomputeTotals(fee);
    await fee.save();
    res.status(201).json(fee);
  } catch (err) {
    console.error("Error creating tuition plan", err);
    res.status(500).json({ error: "Failed to create tuition plan" });
  }
});

// Update tuition late fee settings
router.patch("/:feeId/tuition-late-fee", authorize(...FEE_MANAGE_ROLES), async (req, res) => {
  try {
    const { feeId } = req.params;
    const { itemId, lateFeeAmount = DEFAULT_LATE_FEE_PER_DAY } = req.body;

    const fee = await Fee.findById(feeId);
    if (!fee) return res.status(404).json({ error: "Fee plan not found" });

    const item = fee.items.id(itemId);
    if (!item || item.mode !== "MONTHLY") {
      return res.status(404).json({ error: "Tuition item not found" });
    }

    const lateFeeNum = normalizeMoney(lateFeeAmount);
    item.lateFeeAmount = lateFeeNum;
    item.lateFeeStartDay = LATE_FEE_START_DAY;
    item.months.forEach((month) => {
      if (month.status === "Paid") {
        if (month.lateFeeAmount === undefined || month.lateFeeAmount === null) {
          month.lateFeeAmount = lateFeeNum;
        }
        return;
      }

      month.lateFeeAmount = lateFeeNum;
      month.lateFeeStartDay = LATE_FEE_START_DAY;
      month.lateFeePaidAmount = 0;
    });

    recomputeTotals(fee);
    await fee.save();
    res.json(fee);
  } catch (err) {
    console.error("Error updating late fee", err);
    res.status(500).json({ error: err.message || "Failed to update late fee" });
  }
});

// Add other fee (exam/activity/other)
router.post("/add-item", authorize(...FEE_CREATE_ROLES), async (req, res) => {
  try {
    const {
      studentId,
      academicYear,
      label,
      type = "OTHER",
      mode = "ONE_TIME",
      amount,
      applicableMonth,
    } = req.body;

    if (!studentId || !academicYear || !label || !amount) {
      return res.status(400).json({
        error: "studentId, academicYear, label and amount are required",
      });
    }

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ error: "Student not found" });
    }

    let fee = await Fee.findOne({
      student: studentId,
      academicYear,
    });

    const amountNum = Number(amount);
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      return res.status(400).json({ error: "amount must be > 0" });
    }
    const normalizedType = ["TUITION", "EXAM", "ACTIVITY", "OTHER"].includes(String(type).toUpperCase())
      ? String(type).toUpperCase()
      : "OTHER";
    const normalizedApplicableMonth = normalizeMonthName(applicableMonth);
    if (normalizedType === "EXAM" && !normalizedApplicableMonth) {
      return res.status(400).json({ error: "Exam month is required for exam fees" });
    }
    if (applicableMonth && !normalizedApplicableMonth) {
      return res.status(400).json({ error: "Invalid applicable month" });
    }

    const item = {
      label,
      type: normalizedType,
      mode: "ONE_TIME",
      amount: amountNum,
      applicableMonth: normalizedApplicableMonth,
      status: "Pending",
      paidDate: null,
      amountPaid: 0,
      concessionAmount: 0,
      paymentMode: "Cash",
      receiptNo: "",
      chequeNo: "",
      accountNo: "",
      paymentNote: "",
      payments: [],
      includeLateFees: true,
      lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
      lateFeeStartDay: LATE_FEE_START_DAY,
      lateFeeDueAmount: 0,
      lateFeePaidAmount: 0,
    };

    if (!fee) {
      fee = new Fee({
        student: student._id,
        studentName: student.name,
        admissionNo: student.admissionNo,
        className: student.className,
        academicYear,
        items: [item],
      });
    } else {
      fee.items.push(item);
    }

    recomputeTotals(fee);
    await fee.save();
    res.status(201).json(fee);
  } catch (err) {
    console.error("Error adding fee item", err);
    res.status(500).json({ error: "Failed to add fee item" });
  }
});

// Toggle tuition month paid/pending (with optional paidDate)
router.patch("/:feeId/toggle-month", authorize(...FEE_MANAGE_ROLES), async (req, res) => {
  try {
    const { feeId } = req.params;
    const { itemId, monthName, paidDate, paymentMode = "Cash" } = req.body;

    const fee = await Fee.findById(feeId);
    if (!fee) return res.status(404).json({ error: "Fee plan not found" });

    const item = fee.items.id(itemId);
    if (!item || item.mode !== "MONTHLY") {
      return res.status(404).json({ error: "Tuition item not found" });
    }

    const month = item.months.find((m) => m.name === monthName);
    if (!month) {
      return res.status(404).json({ error: "Month not found" });
    }

    if (month.status === "Paid" || month.status === "Partial") {
      clearPayments(month);
    } else {
      const paidOn = paidDate ? new Date(paidDate) : new Date();
      const lateFee = getMonthLateFee(month, item, fee.academicYear, paidOn);
      const payableAmount = getDiscountedAmount(month.amount, month.concessionAmount) + lateFee;
      month.payments = [];
      month.includeLateFees = true;
      month.lateFeePaidAmount = lateFee;
      addPayment(month, fee, month.name, {
        amount: payableAmount,
        paidDate: paidOn,
        paymentMode,
        note: "Full month payment",
      });
    }

    recomputeTotals(fee);
    await fee.save();
    res.json(fee);
  } catch (err) {
    console.error("Error toggling month", err);
    res.status(500).json({ error: "Failed to toggle month status" });
  }
});

// Record tuition month payment with support for partial payment, concession and mode.
router.patch("/:feeId/month-payment", authorize(...FEE_MANAGE_ROLES), async (req, res) => {
  try {
    const { feeId } = req.params;
    const { itemId, monthName, concessionAmount, includeLateFees } = req.body;

    const fee = await Fee.findById(feeId);
    if (!fee) return res.status(404).json({ error: "Fee plan not found" });

    const item = fee.items.id(itemId);
    if (!item || item.mode !== "MONTHLY") {
      return res.status(404).json({ error: "Tuition item not found" });
    }

    const month = item.months.find((m) => m.name === monthName);
    if (!month) return res.status(404).json({ error: "Month not found" });

    if (concessionAmount !== undefined) {
      month.concessionAmount = normalizeMoney(concessionAmount);
    }
    if (includeLateFees !== undefined) {
      month.includeLateFees = normalizeBoolean(includeLateFees, true);
    }

    addPayment(month, fee, month.name, req.body);
    recomputeTotals(fee);
    await fee.save();
    res.json(fee);
  } catch (err) {
    console.error("Error recording month payment", err);
    res.status(err.status || 500).json({ error: err.message || "Failed to record month payment" });
  }
});

// Toggle one-time item paid/pending (with optional paidDate)
router.patch("/:feeId/toggle-item", authorize(...FEE_MANAGE_ROLES), async (req, res) => {
  try {
    const { feeId } = req.params;
    const { itemId, paidDate, paymentMode = "Cash" } = req.body;

    const fee = await Fee.findById(feeId);
    if (!fee) return res.status(404).json({ error: "Fee plan not found" });

    const item = fee.items.id(itemId);
    if (!item || item.mode !== "ONE_TIME") {
      return res
        .status(404)
        .json({ error: "One-time fee item not found for toggling" });
    }

    if (item.status === "Paid" || item.status === "Partial") {
      clearPayments(item);
    } else {
      const paidOn = paidDate ? new Date(paidDate) : new Date();
      const lateFee = getOneTimeLateFee(item, fee.academicYear, paidOn);
      const payableAmount = getDiscountedAmount(item.amount, item.concessionAmount) + lateFee;
      item.payments = [];
      item.includeLateFees = true;
      item.lateFeePaidAmount = lateFee;
      item.lateFeeDueAmount = lateFee;
      addPayment(item, fee, item.label, {
        amount: payableAmount,
        paidDate: paidOn,
        paymentMode,
        note: "Full fee payment",
      });
    }

    recomputeTotals(fee);
    await fee.save();
    res.json(fee);
  } catch (err) {
    console.error("Error toggling item", err);
    res.status(500).json({ error: "Failed to toggle item status" });
  }
});

// Record one-time fee payment with support for partial payment, concession and mode.
router.patch("/:feeId/item-payment", authorize(...FEE_MANAGE_ROLES), async (req, res) => {
  try {
    const { feeId } = req.params;
    const { itemId, concessionAmount, includeLateFees } = req.body;

    const fee = await Fee.findById(feeId);
    if (!fee) return res.status(404).json({ error: "Fee plan not found" });

    const item = fee.items.id(itemId);
    if (!item || item.mode !== "ONE_TIME") {
      return res.status(404).json({ error: "One-time fee item not found" });
    }

    if (concessionAmount !== undefined) {
      item.concessionAmount = normalizeMoney(concessionAmount);
    }
    if (includeLateFees !== undefined) {
      item.includeLateFees = normalizeBoolean(includeLateFees, true);
    }

    addPayment(item, fee, item.label, req.body);
    recomputeTotals(fee);
    await fee.save();
    res.json(fee);
  } catch (err) {
    console.error("Error recording fee item payment", err);
    res.status(err.status || 500).json({ error: err.message || "Failed to record fee item payment" });
  }
});

// Update discount / fine exemptions for selected months or items
router.patch("/:feeId/exemptions", authorize(...FEE_MANAGE_ROLES), async (req, res) => {
  try {
    const { feeId } = req.params;
    const { targets = [], concessionAmount, includeLateFees } = req.body;

    if (!Array.isArray(targets) || targets.length === 0) {
      return res.status(400).json({ error: "Select at least one fee entry to update exemptions." });
    }

    const fee = await Fee.findById(feeId);
    if (!fee) return res.status(404).json({ error: "Fee plan not found" });

    for (const target of targets) {
      const item = fee.items.id(target.itemId);
      if (!item) continue;

      if (target.kind === "MONTH" && item.mode === "MONTHLY") {
        const month = item.months.find((m) => m.name === target.monthName);
        if (!month) continue;
        if (concessionAmount !== undefined && concessionAmount !== "") {
          month.concessionAmount = Math.min(normalizeMoney(month.amount), normalizeMoney(concessionAmount));
          month.concessionDate = new Date();
        }
        if (includeLateFees !== undefined) {
          month.includeLateFees = normalizeBoolean(includeLateFees, true);
        }
      } else if (item.mode === "ONE_TIME") {
        if (concessionAmount !== undefined && concessionAmount !== "") {
          item.concessionAmount = Math.min(normalizeMoney(item.amount), normalizeMoney(concessionAmount));
          item.concessionDate = new Date();
        }
        if (includeLateFees !== undefined) {
          item.includeLateFees = normalizeBoolean(includeLateFees, true);
        }
      }
    }

    recomputeTotals(fee);
    await fee.save();
    res.json(fee);
  } catch (err) {
    console.error("Error updating fee exemptions", err);
    res.status(500).json({ error: err.message || "Failed to update fee exemptions" });
  }
});

// Deallocate selected unpaid fee items or months
router.post("/:feeId/deallocate", authorize(...FEE_DELETE_ROLES), async (req, res) => {
  try {
    const { feeId } = req.params;
    const { targets = [] } = req.body;

    if (!Array.isArray(targets) || targets.length === 0) {
      return res.status(400).json({ error: "Select at least one fee entry to deallocate." });
    }

    const fee = await Fee.findById(feeId);
    if (!fee) return res.status(404).json({ error: "Fee plan not found" });

    const blocked = [];
    for (const target of targets) {
      const item = fee.items.id(target.itemId);
      if (!item) continue;
      if (target.kind === "MONTH" && item.mode === "MONTHLY") {
        const month = item.months.find((m) => m.name === target.monthName);
        if (
          month &&
          (getPaymentsTotal(month) > 0 || normalizeMoney(month.amountPaid) > 0 || month.status === "Paid" || month.status === "Partial")
        ) {
          blocked.push(`${item.label} (${month.name})`);
        }
      } else if (item.mode === "ONE_TIME") {
        if (getPaymentsTotal(item) > 0 || normalizeMoney(item.amountPaid) > 0 || item.status === "Paid" || item.status === "Partial") {
          blocked.push(item.label);
        }
      }
    }

    if (blocked.length > 0) {
      return res.status(400).json({
        error: `Cannot deallocate paid fees (${blocked.join(", ")}). Revert payment first.`,
      });
    }

    for (const target of targets) {
      const item = fee.items.id(target.itemId);
      if (!item) continue;

      if (target.kind === "MONTH" && item.mode === "MONTHLY") {
        item.months = item.months.filter((m) => m.name !== target.monthName);
      } else if (item.mode === "ONE_TIME") {
        fee.items = fee.items.filter((entry) => String(entry._id) !== String(item._id));
      }
    }

    fee.items = fee.items.filter((item) => item.mode !== "MONTHLY" || (item.months && item.months.length > 0));

    recomputeTotals(fee);
    await fee.save();
    res.json(fee);
  } catch (err) {
    console.error("Error deallocating fee entries", err);
    res.status(500).json({ error: err.message || "Failed to deallocate selected fees" });
  }
});

// Delete entire plan (reset)
router.delete("/:feeId", authorize(...FEE_DELETE_ROLES), async (req, res) => {
  try {
    await Fee.findByIdAndDelete(req.params.feeId);
    res.json({ success: true });
  } catch (err) {
    console.error("Error deleting fee plan", err);
    res.status(500).json({ error: "Failed to delete fee plan" });
  }
});

module.exports = router;
