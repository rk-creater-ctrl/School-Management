const AcademicYear = require("../models/AcademicYear");
const Fee = require("../models/Fee");
const ModuleRecord = require("../models/ModuleRecord");
const Student = require("../models/Student");
const {
  canonicalClassKey,
  normalizePlanType,
  mergeClassFeeStructures,
  resolveClassFeeStructure,
  buildTuitionItemsForPlanType,
  createBaseOneTimeItem,
} = require("./feeStructureCatalog");

function getCurrentAcademicYearLabel(date = new Date()) {
  const startYear = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${startYear}-${startYear + 1}`;
}

async function getActiveAcademicYearLabel() {
  try {
    const active = await AcademicYear.findOne({ status: "Active" });
    if (active?.label) return active.label;
  } catch {
    // fallback below
  }
  return getCurrentAcademicYearLabel();
}

async function loadMergedFeeStructures() {
  const records = await ModuleRecord.find({ module: "feesConfig" }).catch(() => []);
  return mergeClassFeeStructures(records || []);
}

function defaultComputeTotals(fee) {
  let total = 0;
  let paid = 0;

  for (const item of fee.items || []) {
    if (item.mode === "MONTHLY") {
      for (const m of item.months || []) {
        const amt = Math.max(0, Number(m.amount || 0) - Number(m.concessionAmount || 0));
        total += amt;
        paid += Number(m.amountPaid || 0);
      }
    } else if (item.mode === "ONE_TIME") {
      const amt = Math.max(0, Number(item.amount || 0) - Number(item.concessionAmount || 0));
      total += amt;
      paid += Number(item.amountPaid || 0);
    }
  }

  fee.totalFee = total;
  fee.paidAmount = paid;
  fee.dueAmount = Math.max(0, total - paid);
}

function buildExtraHeadItems(extraHeads = [], lateFeeAmount = 10) {
  return (extraHeads || [])
    .filter((head) => head && head.title && Number(head.amount || 0) > 0)
    .map((head) =>
      createBaseOneTimeItem({
        label: String(head.title).trim(),
        type: String(head.type || "OTHER").toUpperCase(),
        amount: Number(head.amount || 0),
        applicableMonth: String(head.applicableMonth || "").trim(),
        scheduleMode: "HEAD",
        lateFeeAmount,
      })
    );
}

async function createAndSaveStudentFeePlan({
  student,
  academicYear,
  structures,
  planType,
  recomputeTotals = defaultComputeTotals,
}) {
  if (!student?._id || !academicYear) return null;
  const merged = structures || (await loadMergedFeeStructures());
  const structure = resolveClassFeeStructure(student.className, merged);
  if (!structure) return null;

  const chosenPlanType = normalizePlanType(planType, structure.defaultPlanType || "INSTALLMENTS");
  const tuitionItems = buildTuitionItemsForPlanType(chosenPlanType, structure);
  if (tuitionItems.length === 0) return null;

  const extraItems = buildExtraHeadItems(structure.extraHeads, structure.lateFeeAmount);

  const fee = new Fee({
    student: student._id,
    studentName: student.name,
    admissionNo: student.admissionNo,
    className: student.className,
    academicYear,
    billingPlanType: chosenPlanType,
    scheduleSnapshot: {
      monthlyAmount: structure.monthlyAmount,
      annualAmount: structure.annualAmount,
      installments: structure.installments,
      lateFeeAmount: structure.lateFeeAmount,
    },
    items: [...tuitionItems, ...extraItems],
  });

  recomputeTotals(fee);
  await fee.save();
  return fee;
}

async function ensureStudentFeePlan(student, academicYear, recomputeTotals = defaultComputeTotals) {
  if (!student?._id || !academicYear) return null;
  const existing = await Fee.findOne({
    student: student._id,
    academicYear,
  });
  if (existing) return existing;

  const structures = await loadMergedFeeStructures();
  return createAndSaveStudentFeePlan({
    student,
    academicYear,
    structures,
    recomputeTotals,
  });
}

async function ensureMissingPlansForYear({
  academicYear,
  targetClassName = "",
  planTypeOverride = "",
  recomputeTotals = defaultComputeTotals,
  structures: providedStructures,
} = {}) {
  const year = academicYear || (await getActiveAcademicYearLabel());
  const [students, existingFees, mergedStructures] = await Promise.all([
    Student.find(),
    Fee.find({ academicYear: year }),
    providedStructures ? Promise.resolve(providedStructures) : loadMergedFeeStructures(),
  ]);

  const existingByStudentId = new Set(
    (existingFees || []).map((f) => String(f.student?._id || f.student || ""))
  );
  const targetClassKey = targetClassName ? canonicalClassKey(targetClassName) : "";

  let createdCount = 0;
  for (const student of students || []) {
    if (String(student.status || "active").toLowerCase() === "disabled") continue;
    if (targetClassKey && canonicalClassKey(student.className) !== targetClassKey) continue;
    if (existingByStudentId.has(String(student._id))) continue;

    const created = await createAndSaveStudentFeePlan({
      student,
      academicYear: year,
      structures: mergedStructures,
      planType: planTypeOverride || undefined,
      recomputeTotals,
    });
    if (created) {
      createdCount += 1;
      existingByStudentId.add(String(student._id));
    }
  }

  return { academicYear: year, createdCount };
}

function hasTuitionPayments(fee) {
  for (const item of fee?.items || []) {
    if (item.type !== "TUITION") continue;
    if (item.mode === "MONTHLY") {
      const paid = (item.months || []).some(
        (m) =>
          m.status === "Paid" ||
          m.status === "Partial" ||
          Number(m.amountPaid || 0) > 0 ||
          (m.payments || []).length > 0
      );
      if (paid) return true;
    } else if (item.mode === "ONE_TIME") {
      if (
        item.status === "Paid" ||
        item.status === "Partial" ||
        Number(item.amountPaid || 0) > 0 ||
        (item.payments || []).length > 0
      ) {
        return true;
      }
    }
  }
  return false;
}

async function applyClassStructureToUnpaidStudents({
  academicYear,
  structure,
  recomputeTotals = defaultComputeTotals,
}) {
  const year = academicYear || (await getActiveAcademicYearLabel());
  const targetKey = canonicalClassKey(structure?.className || "");
  if (!targetKey) return { created: 0, updated: 0, skippedPaid: 0 };

  const [students, existingFees] = await Promise.all([
    Student.find(),
    Fee.find({ academicYear: year }),
  ]);

  const feeByStudent = new Map(
    (existingFees || []).map((f) => [String(f.student?._id || f.student || ""), f])
  );

  let created = 0;
  let updated = 0;
  let skippedPaid = 0;

  for (const student of students || []) {
    if (String(student.status || "active").toLowerCase() === "disabled") continue;
    if (canonicalClassKey(student.className) !== targetKey) continue;

    const existing = feeByStudent.get(String(student._id));
    if (!existing) {
      const plan = await createAndSaveStudentFeePlan({
        student,
        academicYear: year,
        structures: [structure],
        planType: structure.defaultPlanType,
        recomputeTotals,
      });
      if (plan) created += 1;
      continue;
    }

    if (hasTuitionPayments(existing)) {
      skippedPaid += 1;
      continue;
    }

    const nextTuitionItems = buildTuitionItemsForPlanType(
      structure.defaultPlanType,
      structure
    );
    const nonTuitionItems = (existing.items || []).filter((i) => i.type !== "TUITION");
    const extraHeadItems = buildExtraHeadItems(structure.extraHeads, structure.lateFeeAmount);
    const existingLabels = new Set(
      nonTuitionItems.map((i) => String(i.label || "").trim().toLowerCase())
    );
    const filteredExtras = extraHeadItems.filter(
      (head) => !existingLabels.has(String(head.label || "").trim().toLowerCase())
    );

    existing.billingPlanType = normalizePlanType(structure.defaultPlanType, "INSTALLMENTS");
    existing.scheduleSnapshot = {
      monthlyAmount: structure.monthlyAmount,
      annualAmount: structure.annualAmount,
      installments: structure.installments,
      lateFeeAmount: structure.lateFeeAmount,
    };
    existing.items = [...nextTuitionItems, ...nonTuitionItems, ...filteredExtras];
    recomputeTotals(existing);
    await existing.save();
    updated += 1;
  }

  return { created, updated, skippedPaid };
}

module.exports = {
  getCurrentAcademicYearLabel,
  getActiveAcademicYearLabel,
  loadMergedFeeStructures,
  createAndSaveStudentFeePlan,
  ensureStudentFeePlan,
  ensureMissingPlansForYear,
  hasTuitionPayments,
  applyClassStructureToUnpaidStudents,
};
