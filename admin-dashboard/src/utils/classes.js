export const STANDARD_CLASS_OPTIONS = [
  "Play Group",
  "Nursery",
  "LKG",
  "UKG",
  "1st",
  "2nd",
  "3rd",
  "4th",
  "5th",
  "6th",
  "7th",
  "8th",
  "9th",
  "10th",
  "11th",
  "12th",
];

export function mergeClassOptions(dynamicClasses = [], students = []) {
  const names = new Set([
    ...STANDARD_CLASS_OPTIONS,
    ...(dynamicClasses || []).filter(Boolean),
    ...(students || []).map((s) => s.className).filter(Boolean),
  ]);

  return Array.from(names).sort((a, b) =>
    String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" })
  );
}
