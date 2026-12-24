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

const DEFAULT_LATE_FEE_PER_DAY = 10;
const LATE_FEE_START_DAY = 10;

const INSTALLMENT_MONTHS = [
  { key: "installment1", label: "1st Installment (July)", applicableMonth: "July" },
  { key: "installment2", label: "2nd Installment (August)", applicableMonth: "August" },
  { key: "installment3", label: "3rd Installment (September)", applicableMonth: "September" },
  { key: "installment4", label: "4th Installment (October)", applicableMonth: "October" },
];

const DEFAULT_CLASS_FEE_CATALOG = [
  {
    className: "Day Care",
    schoolLabel: "Bella Mente",
    defaultPlanType: "YEARLY",
    annualAmount: 10000,
    monthlyAmount: 1000,
    installments: [2500, 2500, 2500, 2500],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "Pre-Play + Day Care",
    schoolLabel: "Bella Mente",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40000,
    monthlyAmount: 4000,
    installments: [10000, 10000, 10000, 10000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "Play Group",
    schoolLabel: "Bella Mente",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40000,
    monthlyAmount: 4000,
    installments: [10000, 10000, 10000, 10000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "Nursery",
    schoolLabel: "Bella Mente",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40000,
    monthlyAmount: 4000,
    installments: [10000, 10000, 10000, 10000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "LKG",
    schoolLabel: "Bella Mente",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40000,
    monthlyAmount: 4000,
    installments: [10000, 10000, 10000, 10000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "UKG",
    schoolLabel: "Bella Mente",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40000,
    monthlyAmount: 4000,
    installments: [10000, 10000, 10000, 10000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "After School Support",
    schoolLabel: "Bella Mente",
    defaultPlanType: "YEARLY",
    annualAmount: 10000,
    monthlyAmount: 1000,
    installments: [2500, 2500, 2500, 2500],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "1st",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 35500,
    monthlyAmount: 3550,
    installments: [13000, 7500, 7500, 7500],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "2nd",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 35500,
    monthlyAmount: 3550,
    installments: [13000, 7500, 7500, 7500],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "3rd",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 35500,
    monthlyAmount: 3550,
    installments: [13000, 7500, 7500, 7500],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "4th",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 36500,
    monthlyAmount: 3650,
    installments: [13500, 7800, 7800, 7400],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "5th",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 36500,
    monthlyAmount: 3650,
    installments: [13500, 7800, 7800, 7400],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "6th",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 36500,
    monthlyAmount: 3650,
    installments: [13500, 7800, 7800, 7400],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "7th",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40500,
    monthlyAmount: 4050,
    installments: [13500, 9000, 9000, 9000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "8th",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40500,
    monthlyAmount: 4050,
    installments: [13500, 9000, 9000, 9000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "9th",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40500,
    monthlyAmount: 4050,
    installments: [13500, 9000, 9000, 9000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "10th",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40500,
    monthlyAmount: 4050,
    installments: [13500, 9000, 9000, 9000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "11th",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40500,
    monthlyAmount: 4050,
    installments: [13500, 9000, 9000, 9000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
  {
    className: "12th",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: 40500,
    monthlyAmount: 4050,
    installments: [13500, 9000, 9000, 9000],
    lateFeeAmount: DEFAULT_LATE_FEE_PER_DAY,
  },
];

function canonicalClassKey(className = "") {
  const clean = String(className || "")
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9+]+/g, " ")
    .trim();

  if (!clean) return "";
  if (clean.includes("after") && clean.includes("school")) return "after school support";
  if (clean.includes("pre") && clean.includes("day")) return "pre-play + day care";
  if (clean === "day care" || clean === "daycare") return "day care";
  if (clean.includes("play") && clean.includes("group")) return "play group";
  if (clean === "pg") return "play group";
  if (clean.includes("nursery") || clean.includes("nursary")) return "nursery";
  if (clean === "lkg" || clean.includes("junior kg") || clean.includes("jr kg") || clean === "kg1") return "lkg";
  if (clean === "ukg" || clean.includes("senior kg") || clean.includes("sr kg") || clean === "kg2") return "ukg";

  const numMatch = clean.match(/^(?:class|std|grade)?\s*(1[0-2]|[1-9])(?:\s*(?:st|nd|rd|th))?\b/);
  if (numMatch) {
    const num = Number(numMatch[1]);
    const suffix = num === 1 ? "st" : num === 2 ? "nd" : num === 3 ? "rd" : "th";
    return `${num}${suffix}`;
  }

  return clean;
}

function normalizePositiveMoney(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function normalizePlanType(value, fallback = "INSTALLMENTS") {
  const upper = String(value || "").trim().toUpperCase();
  if (["MONTHLY", "INSTALLMENTS", "YEARLY"].includes(upper)) return upper;
  return fallback;
}

function normalizeClassStructureEntry(raw = {}) {
  const installments = Array.isArray(raw.installments)
    ? [0, 1, 2, 3].map((idx) => normalizePositiveMoney(raw.installments[idx], 0))
    : [
        normalizePositiveMoney(raw.installment1, 0),
        normalizePositiveMoney(raw.installment2, 0),
        normalizePositiveMoney(raw.installment3, 0),
        normalizePositiveMoney(raw.installment4, 0),
      ];

  const sumInstallments = installments.reduce((sum, amt) => sum + amt, 0);
  const annualAmount = normalizePositiveMoney(raw.annualAmount, sumInstallments);
  const monthlyAmount = normalizePositiveMoney(
    raw.monthlyAmount,
    annualAmount > 0 ? Math.round(annualAmount / DEFAULT_MONTHS.length) : 0
  );

  return {
    className: String(raw.className || "").trim(),
    schoolLabel: String(raw.schoolLabel || "").trim() || "School",
    defaultPlanType: normalizePlanType(raw.defaultPlanType, "INSTALLMENTS"),
    annualAmount,
    monthlyAmount,
    installments:
      sumInstallments > 0
        ? installments
        : annualAmount > 0
          ? [annualAmount, 0, 0, 0]
          : [0, 0, 0, 0],
    lateFeeAmount: normalizePositiveMoney(raw.lateFeeAmount, DEFAULT_LATE_FEE_PER_DAY),
    extraHeads: Array.isArray(raw.extraHeads) ? raw.extraHeads : [],
    recordId: raw.recordId || raw._id || "",
  };
}

function mergeClassFeeStructures(savedRecords = []) {
  const map = new Map();

  for (const item of DEFAULT_CLASS_FEE_CATALOG) {
    const key = canonicalClassKey(item.className);
    map.set(key, normalizeClassStructureEntry(item));
  }

  for (const record of savedRecords || []) {
    const payload = record?.payload || {};
    if (payload.configType !== "classStructure") continue;
    const rawName = payload.className || record.title || "";
    const key = canonicalClassKey(rawName);
    if (!key) continue;

    const base = map.get(key) || { className: rawName, schoolLabel: "School" };
    map.set(
      key,
      normalizeClassStructureEntry({
        ...base,
        ...payload,
        className: payload.className || base.className || rawName,
        recordId: record._id || "",
      })
    );
  }

  return Array.from(map.values());
}

function resolveClassFeeStructure(className, mergedStructures = []) {
  const key = canonicalClassKey(className);
  if (!key) return null;

  const list = mergedStructures.length ? mergedStructures : mergeClassFeeStructures([]);
  return (
    list.find((entry) => canonicalClassKey(entry.className) === key) || null
  );
}

function createBaseOneTimeItem({ label, type = "TUITION", amount, applicableMonth = "", scheduleMode = "", installmentNo = 0, lateFeeAmount = DEFAULT_LATE_FEE_PER_DAY }) {
  return {
    label,
    type,
    mode: "ONE_TIME",
    scheduleMode,
    installmentNo,
    amount: normalizePositiveMoney(amount, 0),
    applicableMonth,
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
    lateFeeAmount: normalizePositiveMoney(lateFeeAmount, DEFAULT_LATE_FEE_PER_DAY),
    lateFeeStartDay: LATE_FEE_START_DAY,
    lateFeeDueAmount: 0,
    lateFeePaidAmount: 0,
  };
}

function buildTuitionItemsForPlanType(planType, structure) {
  const normalizedMode = normalizePlanType(planType, structure?.defaultPlanType || "INSTALLMENTS");
  const lateFeeAmount = normalizePositiveMoney(structure?.lateFeeAmount, DEFAULT_LATE_FEE_PER_DAY);

  if (normalizedMode === "MONTHLY") {
    const monthlyAmount = normalizePositiveMoney(
      structure?.monthlyAmount,
      structure?.annualAmount ? Math.round(structure.annualAmount / DEFAULT_MONTHS.length) : 0
    );
    if (!monthlyAmount) return [];

    return [
      {
        label: "Tuition Fee",
        type: "TUITION",
        mode: "MONTHLY",
        scheduleMode: "MONTHLY",
        monthlyAmount,
        lateFeeAmount,
        lateFeeStartDay: LATE_FEE_START_DAY,
        months: DEFAULT_MONTHS.map((name) => ({
          name,
          amount: monthlyAmount,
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
          lateFeeAmount,
          lateFeeStartDay: LATE_FEE_START_DAY,
          lateFeeDueAmount: 0,
          lateFeePaidAmount: 0,
        })),
      },
    ];
  }

  if (normalizedMode === "YEARLY") {
    const annualAmount = normalizePositiveMoney(
      structure?.annualAmount,
      Number(structure?.monthlyAmount || 0) * DEFAULT_MONTHS.length
    );
    if (!annualAmount) return [];

    return [
      createBaseOneTimeItem({
        label: "Annual Fee",
        type: "TUITION",
        amount: annualAmount,
        applicableMonth: "July",
        scheduleMode: "YEARLY",
        lateFeeAmount,
      }),
    ];
  }

  // Default: 4 Installments (July - October)
  const rawInstallments = Array.isArray(structure?.installments) ? structure.installments : [];
  const items = INSTALLMENT_MONTHS.map((inst, index) => {
    const amount = normalizePositiveMoney(rawInstallments[index], 0);
    if (!amount) return null;
    return createBaseOneTimeItem({
      label: inst.label,
      type: "TUITION",
      amount,
      applicableMonth: inst.applicableMonth,
      scheduleMode: "INSTALLMENTS",
      installmentNo: index + 1,
      lateFeeAmount,
    });
  }).filter(Boolean);

  if (items.length > 0) return items;

  const fallbackAnnual = normalizePositiveMoney(structure?.annualAmount, 0);
  if (fallbackAnnual > 0) {
    return [
      createBaseOneTimeItem({
        label: "Annual Fee",
        type: "TUITION",
        amount: fallbackAnnual,
        applicableMonth: "July",
        scheduleMode: "YEARLY",
        lateFeeAmount,
      }),
    ];
  }

  return [];
}

module.exports = {
  DEFAULT_MONTHS,
  INSTALLMENT_MONTHS,
  DEFAULT_CLASS_FEE_CATALOG,
  canonicalClassKey,
  normalizePlanType,
  mergeClassFeeStructures,
  resolveClassFeeStructure,
  buildTuitionItemsForPlanType,
  createBaseOneTimeItem,
};
