const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

const ORDINALS = {
  1: "First",
  2: "Second",
  3: "Third",
  4: "Fourth",
  5: "Fifth",
  6: "Sixth",
  7: "Seventh",
  8: "Eighth",
  9: "Ninth",
  10: "Tenth",
  11: "Eleventh",
  12: "Twelfth",
  13: "Thirteenth",
  14: "Fourteenth",
  15: "Fifteenth",
  16: "Sixteenth",
  17: "Seventeenth",
  18: "Eighteenth",
  19: "Nineteenth",
  20: "Twentieth",
  21: "Twenty-first",
  22: "Twenty-second",
  23: "Twenty-third",
  24: "Twenty-fourth",
  25: "Twenty-fifth",
  26: "Twenty-sixth",
  27: "Twenty-seventh",
  28: "Twenty-eighth",
  29: "Twenty-ninth",
  30: "Thirtieth",
  31: "Thirty-first",
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function numberToWords(value) {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num) || num < 0) return "";
  if (num === 0) return "Zero";

  function twoDigits(n) {
    if (n < 20) return ONES[n];
    const ten = Math.floor(n / 10);
    const one = n % 10;
    return [TENS[ten], ONES[one]].filter(Boolean).join(" ");
  }

  function threeDigits(n) {
    const hundred = Math.floor(n / 100);
    const rest = n % 100;
    const parts = [];
    if (hundred) parts.push(`${ONES[hundred]} Hundred`);
    if (rest) parts.push(twoDigits(rest));
    return parts.join(" ");
  }

  const parts = [];
  const thousands = Math.floor(num / 1000);
  const remainder = num % 1000;
  if (thousands) parts.push(`${threeDigits(thousands)} Thousand`);
  if (remainder) parts.push(threeDigits(remainder));
  return parts.join(" ").trim();
}

function parseDateParts(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;

  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      month: Number(isoMatch[2]),
      day: Number(isoMatch[3]),
    };
  }

  const dmyMatch = raw.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmyMatch) {
    return {
      day: Number(dmyMatch[1]),
      month: Number(dmyMatch[2]),
      year: Number(dmyMatch[3]),
    };
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    day: parsed.getDate(),
    month: parsed.getMonth() + 1,
    year: parsed.getFullYear(),
  };
}

export function formatDateDDMMYYYY(value) {
  const parts = parseDateParts(value);
  if (!parts) return "";
  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  return `${dd}-${mm}-${parts.year}`;
}

export function dateToWords(value) {
  const parts = parseDateParts(value);
  if (!parts) return "";
  const dayWord = ORDINALS[parts.day] || numberToWords(parts.day);
  const monthWord = MONTHS[parts.month - 1] || "";
  const yearWord = numberToWords(parts.year);
  return [dayWord, monthWord, yearWord].filter(Boolean).join(" ");
}

export function toNumericOrZero(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

export function hasNumericValue(value) {
  return value !== "" && value !== null && value !== undefined && Number.isFinite(Number(value));
}

export function formatWeightage(value) {
  if (!hasNumericValue(value)) return "";
  return Number(value).toFixed(2);
}

export function normalizeSubjectRow(row = {}) {
  const name = row.name ?? row.subject ?? "";
  const subjectCode = row.subjectCode ?? row.code ?? "";
  const theoryMax = row.theoryMax ?? "";
  const practicalMax = row.practicalMax ?? row.writtenMax ?? "";
  const theoryMin = row.theoryMin ?? row.passingMarks ?? "";
  const practicalMin = row.practicalMin ?? "";
  const theory = row.theory ?? "";
  const practical = row.practical ?? row.written ?? "";
  const quarterlyWeight = row.quarterlyWeight ?? "";
  const halfYearlyWeight = row.halfYearlyWeight ?? "";
  const passingMarks = row.passingMarks ?? "";
  const remark = row.remark ?? "";

  return {
    subjectCode: String(subjectCode),
    name: String(name),
    theoryMax,
    practicalMax,
    writtenMax: practicalMax,
    theoryMin,
    practicalMin,
    passingMarks,
    theory,
    practical,
    written: practical,
    quarterlyWeight,
    halfYearlyWeight,
    remark: String(remark),
  };
}

export function calculateSubjectMetrics(rawRow = {}) {
  const row = normalizeSubjectRow(rawRow);
  const theoryMax = toNumericOrZero(row.theoryMax);
  const practicalMax = toNumericOrZero(row.practicalMax);
  const maxTotal = theoryMax + practicalMax;

  const theoryMin = toNumericOrZero(row.theoryMin);
  const practicalMin = toNumericOrZero(row.practicalMin);
  const legacyPassing = toNumericOrZero(row.passingMarks);

  const rawTheory = toNumericOrZero(row.theory);
  const rawPractical = toNumericOrZero(row.practical);
  const qtrWeight = toNumericOrZero(row.quarterlyWeight);
  const hyWeight = toNumericOrZero(row.halfYearlyWeight);

  const roundedTheory = Math.round(rawTheory);
  const roundedPractical = Math.round(rawPractical + qtrWeight + hyWeight);
  const grandTotal = roundedTheory + roundedPractical;

  const hasAnyMark =
    hasNumericValue(row.theory) ||
    hasNumericValue(row.practical) ||
    hasNumericValue(row.quarterlyWeight) ||
    hasNumericValue(row.halfYearlyWeight);

  let passed = false;
  if (hasAnyMark) {
    if (hasNumericValue(row.theoryMin) || hasNumericValue(row.practicalMin)) {
      passed = roundedTheory >= theoryMin && roundedPractical >= practicalMin;
    } else if (hasNumericValue(row.passingMarks)) {
      passed = grandTotal >= legacyPassing;
    } else {
      passed = maxTotal > 0 ? grandTotal >= Math.ceil(maxTotal * 0.33) : grandTotal > 0;
    }
  }

  const autoRemark = !hasAnyMark
    ? ""
    : !passed
      ? "FAIL"
      : maxTotal > 0 && (grandTotal / maxTotal) * 100 >= 75
        ? "DISTN"
        : "";

  const displayName = row.subjectCode.trim()
    ? `(${row.subjectCode.trim()}) ${row.name}`.trim()
    : row.name;

  return {
    ...row,
    displayName,
    theoryMax,
    practicalMax,
    maxTotal,
    theoryMin,
    practicalMin,
    rawTheory,
    rawPractical,
    qtrWeight,
    hyWeight,
    roundedTheory,
    roundedPractical,
    grandTotal,
    passed,
    remarkText: row.remark.trim() || autoRemark,
  };
}

export function calculateMarksheetTotals(subjects = []) {
  const rows = subjects.map(calculateSubjectMetrics);
  const maxTheoryTotal = rows.reduce((sum, row) => sum + row.theoryMax, 0);
  const maxPracticalTotal = rows.reduce((sum, row) => sum + row.practicalMax, 0);
  const maximum = maxTheoryTotal + maxPracticalTotal;

  const obtainedTheoryTotal = rows.reduce((sum, row) => sum + row.roundedTheory, 0);
  const obtainedPracticalTotal = rows.reduce((sum, row) => sum + row.roundedPractical, 0);
  const obtained = obtainedTheoryTotal + obtainedPracticalTotal;

  const percentage = maximum ? (obtained / maximum) * 100 : 0;
  const passed = rows.length > 0 && rows.every((row) => row.passed);

  const grade =
    percentage >= 90
      ? "A+"
      : percentage >= 75
        ? "A"
        : percentage >= 60
          ? "B"
          : percentage >= 45
            ? "C"
            : "D";

  const division = !passed
    ? "-"
    : percentage >= 60
      ? "First"
      : percentage >= 45
        ? "Second"
        : percentage >= 33
          ? "Third"
          : "-";

  return {
    rows,
    maxTheoryTotal,
    maxPracticalTotal,
    maximum,
    obtainedTheoryTotal,
    obtainedPracticalTotal,
    obtained,
    percentage,
    grade,
    division,
    status: passed ? "Pass" : "Fail",
    examResultLabel: passed ? "PASS" : "FAIL",
    totalInWords: numberToWords(obtained),
  };
}
