import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Bus,
  Check,
  CreditCard,
  Minus,
  Percent,
  Plus,
  Printer,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { erpAPI, feesAPI, studentsAPI, transportAPI } from "../api";
import AcademicYearSelect from "../components/AcademicYearSelect";
import { extractFeeLedgerRows, formatCurrency } from "../utils/feeReports";
import { requireRolePassword, requireSuperadminPassword } from "../utils/superadminGuard";
import { canUseRole, getStoredUser } from "../permissions";
import { downloadReceiptHtml, printReceiptOnly } from "../utils/receiptPrint";
import { getSchoolLogoForClass, getSchoolNameForClass, resolveMediaUrl } from "../utils/branding";

const paymentMethodOptions = [
  "Cash",
  "Online",
  "UPI",
  "Card",
  "Bank Transfer",
  "Cheque",
  "Other",
];

const defaultReceiptSchoolAddress =
  "BAISA ROAD, NEAR RAILWAY BRIDGE, KATRA (KUTHULIA), WARD 46, REWA (M.P.)";
const defaultReceiptSchoolEmail = "SAVVYMOTHERSCHOOL@GMAIL.COM";
const defaultReceiptSchoolPhone = "9425621360";

const feeMonths = [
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

const transportMonthsOrder = [
  "April",
  "May",
  "June",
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

const calendarMonthIndex = {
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

const monthShortNames = {
  April: "APR",
  May: "MAY",
  June: "JUN",
  July: "JUL",
  August: "AUG",
  September: "SEP",
  October: "OCT",
  November: "NOV",
  December: "DEC",
  January: "JAN",
  February: "FEB",
  March: "MAR",
};

const nextYearMonths = new Set(["January", "February", "March"]);
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_LATE_FEE_PER_DAY = 10;
const LATE_FEE_START_DAY = 10;
const LATE_FEE_END_DAY = 30;

function FeeDetailPage() {
  const { studentId, year } = useParams();
  const navigate = useNavigate();
  const currentUser = getStoredUser();
  const isSuperadmin = currentUser?.role === "superadmin";
  const canManageFees = canUseRole(["fees.edit", "fees.manage"], currentUser);
  const canManageTransport = canUseRole(["transport.manage", "fees.manage"], currentUser);

  const [student, setStudent] = useState(null);
  const [plan, setPlan] = useState(null);
  const [allStudentPlans, setAllStudentPlans] = useState([]);
  const [transportFees, setTransportFees] = useState([]);
  const [allStudentTransportFees, setAllStudentTransportFees] = useState([]);
  const [transportVehicles, setTransportVehicles] = useState([]);
  const [classStructures, setClassStructures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  // Selected rows in session table
  const [selectedRowIds, setSelectedRowIds] = useState([]);

  // Toolbar payment date & mode
  const [collectDate, setCollectDate] = useState(() => todayInputDate());
  const [collectMode, setCollectMode] = useState("Cash");

  // Receipt modal
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  // Action modals
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payModalRows, setPayModalRows] = useState([]);
  const [payModalDraft, setPayModalDraft] = useState({
    paidDate: todayInputDate(),
    paymentMode: "Cash",
    chequeNo: "",
    accountNo: "",
    includeLateFees: true,
    note: "",
    customAmount: "",
  });

  const [exemptionModalOpen, setExemptionModalOpen] = useState(false);
  const [exemptionDiscount, setExemptionDiscount] = useState("0");
  const [exemptionExemptFine, setExemptionExemptFine] = useState(true);

  const [tuitionModalOpen, setTuitionModalOpen] = useState(false);
  const [monthlyAmount, setMonthlyAmount] = useState("");
  const [lateFeeAmount, setLateFeeAmount] = useState("10");

  const [addFeeModalOpen, setAddFeeModalOpen] = useState(false);
  const [otherLabel, setOtherLabel] = useState("");
  const [otherType, setOtherType] = useState("EXAM");
  const [otherAmount, setOtherAmount] = useState("");
  const [otherMonth, setOtherMonth] = useState("");

  const [lateFeeModalOpen, setLateFeeModalOpen] = useState(false);
  const [lateFeeSetting, setLateFeeSetting] = useState("10");

  const [transportModalOpen, setTransportModalOpen] = useState(false);
  const [transportForm, setTransportForm] = useState({
    vehicleId: "",
    monthlyFee: "",
    pickupPoint: "",
    startDate: todayInputDate(),
  });

  const fetchAllData = useCallback(async () => {
    const [
      studentRes,
      planRes,
      studentPlansRes,
      transportFeesRes,
      vehiclesRes,
      structuresRes,
    ] = await Promise.all([
      studentsAPI.getById(studentId).catch(async () => {
        const all = await studentsAPI.getAll();
        return {
          data: (all.data || []).find((x) => x._id === studentId) || null,
        };
      }),
      feesAPI
        .getForStudentYear(studentId, year)
        .catch((err) => (err.response?.status === 404 ? null : Promise.reject(err))),
      feesAPI.getByStudent(studentId).catch(() => ({ data: [] })),
      transportAPI.getFees({}).catch(() => ({ data: [] })),
      transportAPI.getVehicles({ academicYear: year }).catch(() => ({ data: [] })),
      feesAPI.getStructures().catch(() => ({ data: [] })),
    ]);

    const nextStudent = studentRes?.data || null;
    const nextPlan = planRes?.data || null;
    const nextTuitionItem =
      nextPlan?.items?.find((i) => i.type === "TUITION" && i.mode === "MONTHLY") || null;

    const allTransportForStudent = (transportFeesRes?.data || []).filter(
      (entry) => String(entry.student) === String(studentId)
    );
    const yearTransportForStudent = allTransportForStudent.filter(
      (entry) => entry.academicYear === year
    );

    return {
      nextStudent,
      nextPlan,
      nextTuitionItem,
      studentPlans: studentPlansRes?.data || [],
      allTransportForStudent,
      yearTransportForStudent,
      vehicles: vehiclesRes?.data || [],
      classStructures: structuresRes?.data || [],
    };
  }, [studentId, year]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await fetchAllData();
      setStudent(data.nextStudent);
      setPlan(data.nextPlan);
      setAllStudentPlans(data.studentPlans);
      setAllStudentTransportFees(data.allTransportForStudent);
      setTransportFees(data.yearTransportForStudent);
      setTransportVehicles(data.vehicles);
      setClassStructures(data.classStructures || []);
      setLateFeeSetting(
        data.nextTuitionItem?.lateFeeAmount ? String(data.nextTuitionItem.lateFeeAmount) : "10"
      );
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to load student fee details.");
    } finally {
      setLoading(false);
    }
  }, [fetchAllData]);

  useEffect(() => {
    let active = true;
    fetchAllData()
      .then((data) => {
        if (!active) return;
        setStudent(data.nextStudent);
        setPlan(data.nextPlan);
        setAllStudentPlans(data.studentPlans);
        setAllStudentTransportFees(data.allTransportForStudent);
        setTransportFees(data.yearTransportForStudent);
        setTransportVehicles(data.vehicles);
        setClassStructures(data.classStructures || []);
        setLateFeeSetting(
          data.nextTuitionItem?.lateFeeAmount ? String(data.nextTuitionItem.lateFeeAmount) : "10"
        );
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(err.response?.data?.error || "Failed to load student fee details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchAllData]);

  const tuitionItem = useMemo(
    () =>
      plan?.items?.find((i) => i.type === "TUITION" && i.mode === "MONTHLY") || null,
    [plan]
  );

  const hasAnyTuition = useMemo(
    () => Boolean(plan?.items?.some((i) => i.type === "TUITION")),
    [plan]
  );

  const activeBillingMode = useMemo(() => {
    if (plan?.billingPlanType) return plan.billingPlanType;
    if (tuitionItem) return "MONTHLY";
    const yearItem = plan?.items?.find((i) => i.type === "TUITION" && i.scheduleMode === "YEARLY");
    if (yearItem) return "YEARLY";
    const instItem = plan?.items?.find(
      (i) => i.type === "TUITION" && i.scheduleMode === "INSTALLMENTS"
    );
    if (instItem) return "INSTALLMENTS";
    return "INSTALLMENTS";
  }, [plan, tuitionItem]);

  const matchedClassStructure = useMemo(() => {
    const classKey = String(student?.className || plan?.className || "")
      .toLowerCase()
      .replace(/[^a-z0-9+]+/g, "");
    return (
      classStructures.find(
        (entry) =>
          String(entry.className || "")
            .toLowerCase()
            .replace(/[^a-z0-9+]+/g, "") === classKey
      ) ||
      plan?.scheduleSnapshot ||
      null
    );
  }, [classStructures, plan, student]);

  // Build normalized rows for the "Fees Session : <year>" table
  const sessionRows = useMemo(() => {
    const groupLabel = student?.className || plan?.className || "-";
    const rows = [];

    if (plan?.items?.length) {
      for (const item of plan.items) {
        if (item.mode === "MONTHLY") {
          for (const month of item.months || []) {
            const baseAmount = Number(month.amount || 0);
            const discountAmount = Number(month.concessionAmount || 0);
            const included = month.includeLateFees !== false;
            const rawFine = computeMonthRawFine(month, item, year);
            const fineAmount =
              month.status === "Paid"
                ? Math.max(Number(month.lateFeePaidAmount || 0), rawFine)
                : rawFine;
            const fineExemption = included ? 0 : rawFine;
            const payableFine = included
              ? month.status === "Paid"
                ? Number(month.lateFeePaidAmount || month.lateFeeDueAmount || rawFine)
                : rawFine
              : 0;
            const payableAmount = Math.max(0, baseAmount - discountAmount) + payableFine;
            const paidAmount = getEntryPaidAmount(month, payableAmount);
            const balanceAmount = Math.max(0, payableAmount - paidAmount);
            const latestPayment = getLatestPayment(month);

            rows.push({
              rowId: `month:${item._id}:${month.name}`,
              sourceKind: "FEE",
              entryKind: "MONTH",
              feeId: plan._id,
              itemId: item._id,
              monthName: month.name,
              sortOrder: getSessionSortOrder(month.name, 0),
              feesGroup: groupLabel,
              feesHead: `${item.label || "Tuition Fee"} ${monthShortNames[month.name] || month.name}`,
              dueDate: formatDueDateLabel(month.name, year),
              status: month.status || (balanceAmount <= 0 && paidAmount > 0 ? "Paid" : "Pending"),
              amount: baseAmount,
              receiptNo: latestPayment?.receiptNo || month.receiptNo || "",
              paymentMode: latestPayment?.paymentMode || month.paymentMode || "",
              paidDate: latestPayment?.paidDate || month.paidDate || null,
              discountAmount,
              fineAmount,
              fineExemption,
              payableAmount,
              paidAmount,
              balanceAmount,
              includeLateFees: included,
              entryRef: month,
            });
          }
        } else if (item.mode === "ONE_TIME") {
          const baseAmount = Number(item.amount || 0);
          const discountAmount = Number(item.concessionAmount || 0);
          const included = item.includeLateFees !== false;
          const rawFine = computeOneTimeRawFine(item, year);
          const fineAmount =
            item.status === "Paid"
              ? Math.max(Number(item.lateFeePaidAmount || 0), rawFine)
              : rawFine;
          const fineExemption = included ? 0 : rawFine;
          const payableFine = included
            ? item.status === "Paid"
              ? Number(item.lateFeePaidAmount || item.lateFeeDueAmount || rawFine)
              : rawFine
            : 0;
          const payableAmount = Math.max(0, baseAmount - discountAmount) + payableFine;
          const paidAmount = getEntryPaidAmount(item, payableAmount);
          const balanceAmount = Math.max(0, payableAmount - paidAmount);
          const latestPayment = getLatestPayment(item);

          rows.push({
            rowId: `item:${item._id}`,
            sourceKind: "FEE",
            entryKind: "ITEM",
            feeId: plan._id,
            itemId: item._id,
            monthName: item.applicableMonth || "",
            sortOrder: getSessionSortOrder(item.applicableMonth || "March", 5),
            feesGroup: groupLabel,
            feesHead: item.label || "Fee",
            dueDate: item.applicableMonth
              ? formatDueDateLabel(item.applicableMonth, year)
              : formatDueDateLabel("April", year),
            status: item.status || (balanceAmount <= 0 && paidAmount > 0 ? "Paid" : "Pending"),
            amount: baseAmount,
            receiptNo: latestPayment?.receiptNo || item.receiptNo || "",
            paymentMode: latestPayment?.paymentMode || item.paymentMode || "",
            paidDate: latestPayment?.paidDate || item.paidDate || null,
            discountAmount,
            fineAmount,
            fineExemption,
            payableAmount,
            paidAmount,
            balanceAmount,
            includeLateFees: included,
            entryRef: item,
          });
        }
      }
    }

    for (const tf of transportFees) {
      for (const month of tf.months || []) {
        const baseAmount = Number(month.amount || 0);
        const fineAmount =
          month.status === "Paid"
            ? Number(month.lateFeePaidAmount || month.lateFeeDueAmount || 0)
            : Number(month.lateFeeDueAmount || 0);
        const payableAmount = baseAmount + fineAmount;
        const paidAmount = month.status === "Paid" ? payableAmount : 0;
        const balanceAmount = Math.max(0, payableAmount - paidAmount);

        rows.push({
          rowId: `transport:${tf._id}:${month.name}`,
          sourceKind: "TRANSPORT",
          entryKind: "TRANSPORT_MONTH",
          feeId: tf._id,
          vehicleId: tf.vehicle,
          monthName: month.name,
          sortOrder: getSessionSortOrder(month.name, 20),
          feesGroup: `Transport (${tf.vehicleNo || "Bus"})`,
          feesHead: `Transport Fee ${monthShortNames[month.name] || month.name}`,
          dueDate: formatDueDateLabel(month.name, year),
          status: month.status || "Pending",
          amount: baseAmount,
          receiptNo: month.status === "Paid" ? `TR-${tf.vehicleNo || "BUS"}-${monthShortNames[month.name] || month.name}` : "",
          paymentMode: month.status === "Paid" ? "Cash" : "",
          paidDate: month.paidDate || null,
          discountAmount: 0,
          fineAmount,
          fineExemption: 0,
          payableAmount,
          paidAmount,
          balanceAmount,
          includeLateFees: true,
          entryRef: month,
        });
      }
    }

    return rows.sort((a, b) => a.sortOrder - b.sortOrder);
  }, [plan, student, transportFees, year]);

  const validRowIdsSet = useMemo(
    () => new Set(sessionRows.map((row) => row.rowId)),
    [sessionRows]
  );

  const activeSelectedRowIds = useMemo(
    () => selectedRowIds.filter((id) => validRowIdsSet.has(id)),
    [selectedRowIds, validRowIdsSet]
  );

  const sessionTotals = useMemo(() => {
    return sessionRows.reduce(
      (acc, row) => {
        acc.amount += row.amount;
        acc.discount += row.discountAmount;
        acc.fine += row.fineAmount;
        acc.fineExemption += row.fineExemption;
        acc.paid += row.paidAmount;
        acc.balance += row.balanceAmount;
        acc.dueFine += row.balanceAmount > 0 ? Math.max(0, row.fineAmount - row.fineExemption) : 0;
        return acc;
      },
      {
        amount: 0,
        discount: 0,
        fine: 0,
        fineExemption: 0,
        paid: 0,
        balance: 0,
        dueFine: 0,
      }
    );
  }, [sessionRows]);

  // Grouped receipts for Academic Fee Receipt card
  const ledgerRows = useMemo(() => extractFeeLedgerRows(plan), [plan]);

  const receiptEntries = useMemo(() => {
    const paidRows = ledgerRows.filter(
      (row) => row.status === "Paid" && Number(row.paidAmount || row.amount || 0) > 0
    );
    const byReceipt = new Map();

    for (const row of paidRows) {
      const key = row.receiptNo || `${toDateKey(row.paidDate)}-${row.id}`;
      if (!byReceipt.has(key)) {
        byReceipt.set(key, {
          receiptNo: row.receiptNo || "-",
          paidDate: row.paidDate,
          paymentMode: row.paymentMode || "Cash",
          academicYear: row.academicYear || year,
          lines: [],
        });
      }
      byReceipt.get(key).lines.push(row);
    }

    return Array.from(byReceipt.values())
      .map((group) => {
        const sortedLines = [...group.lines].sort(
          (a, b) => getMonthPosition(a.period) - getMonthPosition(b.period)
        );
        const totalPaid = sortedLines.reduce(
          (sum, line) => sum + Number(line.paidAmount || line.amount || 0),
          0
        );
        const firstLine = sortedLines[0];
        return {
          ...firstLine,
          receiptNo: group.receiptNo,
          paidDate: group.paidDate,
          paymentMode: group.paymentMode,
          academicYear: group.academicYear,
          lines: sortedLines,
          paidAmount: totalPaid,
          periodRange: getReceiptPeriodRange(sortedLines, group.academicYear),
        };
      })
      .sort((a, b) => new Date(b.paidDate || 0) - new Date(a.paidDate || 0));
  }, [ledgerRows, year]);

  // Session Wise Fee Summary rows across all academic years
  const sessionSummaryRows = useMemo(() => {
    const yearsMap = new Map();

    for (const p of allStudentPlans) {
      const sy = p.academicYear || year;
      if (!yearsMap.has(sy)) {
        yearsMap.set(sy, {
          academicYear: sy,
          className: p.className || student?.className || "-",
          section: student?.section || "-",
          totalFee: 0,
          fineDue: 0,
          feePaid: 0,
          finePaid: 0,
          discount: 0,
          fineExemption: 0,
          totalPaid: 0,
          balance: 0,
        });
      }
      const summary = yearsMap.get(sy);

      for (const item of p.items || []) {
        if (item.mode === "MONTHLY") {
          for (const m of item.months || []) {
            const base = Number(m.amount || 0);
            const disc = Number(m.concessionAmount || 0);
            const inc = m.includeLateFees !== false;
            const rawFine = computeMonthRawFine(m, item, sy);
            const chargedFine = inc
              ? m.status === "Paid"
                ? Number(m.lateFeePaidAmount || m.lateFeeDueAmount || rawFine)
                : rawFine
              : 0;
            const exemption = inc ? 0 : rawFine;
            const payable = Math.max(0, base - disc) + chargedFine;
            const paid = getEntryPaidAmount(m, payable);
            const paidFine = m.status === "Paid" ? chargedFine : 0;
            const paidBase = Math.max(0, paid - paidFine);
            const bal = Math.max(0, payable - paid);
            const unpaidFine = m.status === "Paid" ? 0 : chargedFine;

            summary.totalFee += base;
            summary.discount += disc;
            summary.fineExemption += exemption;
            summary.fineDue += unpaidFine;
            summary.finePaid += paidFine;
            summary.feePaid += paidBase;
            summary.totalPaid += paid;
            summary.balance += bal;
          }
        } else if (item.mode === "ONE_TIME") {
          const base = Number(item.amount || 0);
          const disc = Number(item.concessionAmount || 0);
          const inc = item.includeLateFees !== false;
          const rawFine = computeOneTimeRawFine(item, sy);
          const chargedFine = inc
            ? item.status === "Paid"
              ? Number(item.lateFeePaidAmount || item.lateFeeDueAmount || rawFine)
              : rawFine
            : 0;
          const exemption = inc ? 0 : rawFine;
          const payable = Math.max(0, base - disc) + chargedFine;
          const paid = getEntryPaidAmount(item, payable);
          const paidFine = item.status === "Paid" ? chargedFine : 0;
          const paidBase = Math.max(0, paid - paidFine);
          const bal = Math.max(0, payable - paid);
          const unpaidFine = item.status === "Paid" ? 0 : chargedFine;

          summary.totalFee += base;
          summary.discount += disc;
          summary.fineExemption += exemption;
          summary.fineDue += unpaidFine;
          summary.finePaid += paidFine;
          summary.feePaid += paidBase;
          summary.totalPaid += paid;
          summary.balance += bal;
        }
      }
    }

    for (const tf of allStudentTransportFees) {
      const sy = tf.academicYear || year;
      if (!yearsMap.has(sy)) {
        yearsMap.set(sy, {
          academicYear: sy,
          className: tf.className || student?.className || "-",
          section: student?.section || "-",
          totalFee: 0,
          fineDue: 0,
          feePaid: 0,
          finePaid: 0,
          discount: 0,
          fineExemption: 0,
          totalPaid: 0,
          balance: 0,
        });
      }
      const summary = yearsMap.get(sy);
      for (const m of tf.months || []) {
        const base = Number(m.amount || 0);
        const fine =
          m.status === "Paid"
            ? Number(m.lateFeePaidAmount || m.lateFeeDueAmount || 0)
            : Number(m.lateFeeDueAmount || 0);
        const paid = m.status === "Paid" ? base + fine : 0;
        const bal = m.status === "Paid" ? 0 : base + fine;
        summary.totalFee += base;
        if (m.status === "Paid") {
          summary.feePaid += base;
          summary.finePaid += fine;
        } else {
          summary.fineDue += fine;
        }
        summary.totalPaid += paid;
        summary.balance += bal;
      }
    }

    return Array.from(yearsMap.values()).sort((a, b) =>
      String(b.academicYear).localeCompare(String(a.academicYear), undefined, { numeric: true })
    );
  }, [allStudentPlans, allStudentTransportFees, student, year]);

  const summaryGrandTotal = useMemo(() => {
    return sessionSummaryRows.reduce(
      (acc, r) => ({
        totalFee: acc.totalFee + r.totalFee,
        fineDue: acc.fineDue + r.fineDue,
        feePaid: acc.feePaid + r.feePaid,
        finePaid: acc.finePaid + r.finePaid,
        discount: acc.discount + r.discount,
        fineExemption: acc.fineExemption + r.fineExemption,
        totalPaid: acc.totalPaid + r.totalPaid,
        balance: acc.balance + r.balance,
      }),
      {
        totalFee: 0,
        fineDue: 0,
        feePaid: 0,
        finePaid: 0,
        discount: 0,
        fineExemption: 0,
        totalPaid: 0,
        balance: 0,
      }
    );
  }, [sessionSummaryRows]);

  const selectedRows = useMemo(
    () => sessionRows.filter((row) => activeSelectedRowIds.includes(row.rowId)),
    [activeSelectedRowIds, sessionRows]
  );

  const allSelected =
    sessionRows.length > 0 && activeSelectedRowIds.length === sessionRows.length;

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedRowIds([]);
    } else {
      setSelectedRowIds(sessionRows.map((row) => row.rowId));
    }
  }

  function toggleRowSelection(rowId) {
    setSelectedRowIds((prev) =>
      prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId]
    );
  }

  function openPayModal(targetRows) {
    const unpaidRows = targetRows.filter((row) => row.balanceAmount > 0);
    if (unpaidRows.length === 0) {
      setStatusMessage("Select at least one Pending or Partial fee row with balance > 0.");
      return;
    }
    setStatusMessage("");
    setPayModalRows(unpaidRows);
    setPayModalDraft({
      paidDate: collectDate || todayInputDate(),
      paymentMode: collectMode || "Cash",
      chequeNo: "",
      accountNo: "",
      includeLateFees: true,
      note: "",
      customAmount:
        unpaidRows.length === 1 ? String(unpaidRows[0].balanceAmount) : "",
    });
    setPayModalOpen(true);
  }

  async function handleConfirmPayment(event) {
    event.preventDefault();
    const allowed = await requireRolePassword("collect student fees", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    try {
      setBusy(true);
      setError("");
      setStatusMessage("");

      const sharedReceiptNo = createGroupedReceiptNo(plan || { academicYear: year, student: studentId }, {
        key: payModalRows.length === 1 ? payModalRows[0].monthName || "FEE" : "BATCH",
      });

      const isSingle = payModalRows.length === 1;
      for (const row of payModalRows) {
        if (row.sourceKind === "TRANSPORT") {
          if (row.status !== "Paid") {
            await transportAPI.toggleMonth(
              row.feeId,
              row.monthName,
              payModalDraft.paidDate || todayInputDate()
            );
          }
          continue;
        }

        const fineDiff =
          !payModalDraft.includeLateFees && row.includeLateFees
            ? Math.max(0, row.fineAmount - row.fineExemption)
            : 0;
        const fullDueForRow = Math.max(0, row.balanceAmount - fineDiff);
        const amountToPay = isSingle
          ? Math.max(0, Number(payModalDraft.customAmount || fullDueForRow))
          : fullDueForRow;

        if (amountToPay <= 0) continue;

        if (row.entryKind === "MONTH") {
          await feesAPI.recordMonthPayment(row.feeId, {
            itemId: row.itemId,
            monthName: row.monthName,
            amount: amountToPay,
            paidDate: payModalDraft.paidDate || todayInputDate(),
            paymentMode: payModalDraft.paymentMode || "Cash",
            receiptNo: sharedReceiptNo,
            chequeNo: payModalDraft.chequeNo,
            accountNo: payModalDraft.accountNo,
            includeLateFees: payModalDraft.includeLateFees,
            note: payModalDraft.note || `${row.feesHead} collection`,
          });
        } else {
          await feesAPI.recordItemPayment(row.feeId, {
            itemId: row.itemId,
            amount: amountToPay,
            paidDate: payModalDraft.paidDate || todayInputDate(),
            paymentMode: payModalDraft.paymentMode || "Cash",
            receiptNo: sharedReceiptNo,
            chequeNo: payModalDraft.chequeNo,
            accountNo: payModalDraft.accountNo,
            includeLateFees: payModalDraft.includeLateFees,
            note: payModalDraft.note || `${row.feesHead} collection`,
          });
        }
      }

      setPayModalOpen(false);
      setSelectedRowIds([]);
      setStatusMessage("Payment recorded successfully.");
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to record payment.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevertRow(row) {
    const allowed = await requireRolePassword("revert this fee payment", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    try {
      setBusy(true);
      setError("");
      if (row.sourceKind === "TRANSPORT") {
        await transportAPI.toggleMonth(row.feeId, row.monthName, null);
      } else if (row.entryKind === "MONTH") {
        await feesAPI.toggleMonth(row.feeId, row.itemId, row.monthName, null, "Cash");
      } else {
        await feesAPI.toggleItem(row.feeId, row.itemId, null);
      }
      setStatusMessage(`${row.feesHead} marked as Pending.`);
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to revert payment.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteReceipt(receiptEntry) {
    const allowed = await requireRolePassword("delete this receipt and revert payments", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    const matchingRows = sessionRows.filter(
      (row) =>
        row.sourceKind === "FEE" &&
        row.status === "Paid" &&
        ((receiptEntry.receiptNo && row.receiptNo === receiptEntry.receiptNo) ||
          (receiptEntry.lines || []).some(
            (line) =>
              line.label === row.entryRef?.label ||
              line.period === row.monthName
          ))
    );

    if (matchingRows.length === 0) {
      setStatusMessage("Could not match receipt lines in this session.");
      return;
    }

    try {
      setBusy(true);
      setError("");
      for (const row of matchingRows) {
        if (row.entryKind === "MONTH") {
          await feesAPI.toggleMonth(row.feeId, row.itemId, row.monthName, null, "Cash");
        } else {
          await feesAPI.toggleItem(row.feeId, row.itemId, null);
        }
      }
      setStatusMessage(`Receipt ${receiptEntry.receiptNo} deleted and fee rows reset.`);
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to delete receipt.");
    } finally {
      setBusy(false);
    }
  }

  function openExemptionsModal() {
    const feeRows = selectedRows.filter((row) => row.sourceKind === "FEE");
    if (feeRows.length === 0) {
      setStatusMessage("Please check one or more Tuition/Other fee rows first to apply Fee Exemptions.");
      return;
    }
    setStatusMessage("");
    setExemptionDiscount(String(feeRows[0]?.discountAmount || 0));
    setExemptionExemptFine(!feeRows[0]?.includeLateFees);
    setExemptionModalOpen(true);
  }

  async function handleSaveExemptions(event) {
    event.preventDefault();
    if (!plan) return;
    const allowed = await requireRolePassword("update fee exemptions", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    const feeRows = selectedRows.filter((row) => row.sourceKind === "FEE");
    if (feeRows.length === 0) return;

    try {
      setBusy(true);
      setError("");
      await feesAPI.updateExemptions(plan._id, {
        targets: feeRows.map((row) => ({
          kind: row.entryKind,
          itemId: row.itemId,
          monthName: row.monthName,
        })),
        concessionAmount: Number(exemptionDiscount || 0),
        includeLateFees: !exemptionExemptFine,
      });
      setExemptionModalOpen(false);
      setStatusMessage("Discount & fine exemptions updated.");
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to apply exemptions.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeallocateSelected() {
    if (selectedRows.length === 0) {
      setStatusMessage("Select one or more unpaid fee rows first to deallocate.");
      return;
    }

    const allowed = await requireRolePassword("deallocate selected fee entries", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    try {
      setBusy(true);
      setError("");

      const feeTargets = selectedRows
        .filter((row) => row.sourceKind === "FEE")
        .map((row) => ({
          kind: row.entryKind,
          itemId: row.itemId,
          monthName: row.monthName,
        }));

      if (feeTargets.length > 0 && plan) {
        await feesAPI.deallocate(plan._id, { targets: feeTargets });
      }

      const transportTargets = selectedRows.filter((row) => row.sourceKind === "TRANSPORT");
      const uniqueVehicleIds = [
        ...new Set(transportTargets.map((row) => row.vehicleId).filter(Boolean)),
      ];
      for (const vehicleId of uniqueVehicleIds) {
        await transportAPI.removeStudent(vehicleId, studentId, { academicYear: year });
      }

      setSelectedRowIds([]);
      setStatusMessage("Selected fee entries deallocated.");
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to deallocate selected fees.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTuition(event) {
    event.preventDefault();
    const allowed = await requireRolePassword("create tuition plan", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    if (!monthlyAmount || Number(monthlyAmount) <= 0) {
      setError("Monthly tuition amount must be greater than 0.");
      return;
    }

    try {
      setBusy(true);
      setError("");
      await feesAPI.createTuition({
        studentId,
        academicYear: year,
        monthlyAmount: Number(monthlyAmount),
        lateFeeAmount: Number(lateFeeAmount || 10),
      });
      setTuitionModalOpen(false);
      setMonthlyAmount("");
      setLateFeeAmount("10");
      setStatusMessage("Tuition fee plan created.");
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to create tuition plan.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddOtherFee(event) {
    event.preventDefault();
    const allowed = await requireRolePassword("add fee head", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    if (!otherLabel.trim() || !otherAmount || (otherType === "EXAM" && !otherMonth)) {
      setError(
        otherType === "EXAM"
          ? "Fee name, amount, and exam month are required."
          : "Fee name and amount are required."
      );
      return;
    }

    try {
      setBusy(true);
      setError("");
      await feesAPI.addItem({
        studentId,
        academicYear: year,
        label: otherLabel.trim(),
        type: otherType,
        amount: Number(otherAmount),
        applicableMonth: otherMonth || "",
      });
      setAddFeeModalOpen(false);
      setOtherLabel("");
      setOtherType("EXAM");
      setOtherAmount("");
      setOtherMonth("");
      setStatusMessage("Fee head added to session.");
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to add fee item.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveLateFeeSetting(event) {
    event.preventDefault();
    if (!plan || !tuitionItem) return;
    const allowed = await requireRolePassword("update late fee rate", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    try {
      setBusy(true);
      setError("");
      await feesAPI.updateTuitionLateFee(
        plan._id,
        tuitionItem._id,
        Number(lateFeeSetting || 10)
      );
      setLateFeeModalOpen(false);
      setStatusMessage("Late fee rate updated.");
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to update late fee rate.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAllocateTransport(event) {
    event.preventDefault();
    if (!transportForm.vehicleId || !transportForm.monthlyFee) {
      setError("Vehicle and monthly transport fee are required.");
      return;
    }

    const allowed = await requireRolePassword("allocate transport fee", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    try {
      setBusy(true);
      setError("");
      await transportAPI.assignStudent(transportForm.vehicleId, {
        studentId,
        academicYear: year,
        monthlyFee: Number(transportForm.monthlyFee),
        pickupPoint: transportForm.pickupPoint,
        startDate: transportForm.startDate || todayInputDate(),
      });
      setTransportModalOpen(false);
      setTransportForm({
        vehicleId: "",
        monthlyFee: "",
        pickupPoint: "",
        startDate: todayInputDate(),
      });
      setStatusMessage("Transport allocated for this academic session.");
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to allocate transport.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePlan() {
    if (!plan) return;
    const allowed = await requireSuperadminPassword("delete this fee plan");
    if (!allowed) return;
    try {
      await feesAPI.removePlan(plan._id);
      navigate("/fees");
    } catch (err) {
      console.error(err);
      setError("Failed to delete fee plan.");
    }
  }

  async function handleSwitchBillingMode(nextPlanType) {
    if (!plan?._id || nextPlanType === activeBillingMode) return;
    const allowed = await requireRolePassword(
      `switch fee schedule to ${nextPlanType.toLowerCase()}`,
      ["superadmin", "accountant"]
    );
    if (!allowed) return;

    try {
      setBusy(true);
      setError("");
      await feesAPI.switchPlan(plan._id, nextPlanType);
      setStatusMessage(`Fee schedule switched to ${nextPlanType}.`);
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to switch fee schedule.");
    } finally {
      setBusy(false);
    }
  }

  function handlePrintFeeCard() {
    window.print();
  }

  if (loading) {
    return (
      <div className="collect-fee-shell">
        <div className="collect-fee-topbar no-print">
          <Link to="/fees" className="collect-fee-back">
            ← Back to Collect Fees
          </Link>
        </div>
        <div className="collect-fee-loading">Loading student fee ledger...</div>
      </div>
    );
  }

  const studentPhoto = resolveMediaUrl(student?.photoUrl || "");
  const studentMobile =
    student?.mobileNo || student?.mobile || student?.guardian?.phone || "";
  const studentScholarNo =
    student?.scholarNo || student?.studentCode || student?.admissionNo || "-";
  const studentRte =
    typeof student?.rte === "boolean"
      ? student.rte
        ? "Yes"
        : "No"
      : String(student?.rte || "No");
  const studentAdmType =
    student?.admissionType || student?.admType || "Regular";
  const classSectionLabel = student?.section
    ? `${student?.className || "-"} (${student.section})`
    : student?.className || "-";

  return (
    <div className="collect-fee-shell">
      <div className="collect-fee-topbar no-print">
        <Link to="/fees" className="collect-fee-back">
          ← Back to Collect Fees
        </Link>
        <div className="collect-fee-top-controls">
          <AcademicYearSelect
            className="fees-year-picker"
            value={year}
            onChange={(nextYear) => navigate(`/fees/${studentId}/${nextYear}`)}
          />
          {canManageFees && !hasAnyTuition && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => setTuitionModalOpen(true)}
            >
              <Plus size={14} /> Tuition Plan
            </button>
          )}
          {canManageFees && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => setAddFeeModalOpen(true)}
            >
              <Plus size={14} /> Add Fee
            </button>
          )}
          {canManageFees && tuitionItem && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => setLateFeeModalOpen(true)}
            >
              <Settings size={14} /> Late Fee (₹{tuitionItem.lateFeeAmount || 10}/day)
            </button>
          )}
          {isSuperadmin && plan && (
            <button
              type="button"
              className="collect-btn-red"
              onClick={handleDeletePlan}
            >
              Delete Plan
            </button>
          )}
        </div>
      </div>

      {error && <div className="inline-alert no-print">{error}</div>}
      {statusMessage && <div className="inline-success no-print">{statusMessage}</div>}

      {/* Top 2-Card Grid: Student Profile + Academic Fee Receipt */}
      <section className="collect-top-grid">
        <article className="collect-student-card">
          <header className="collect-card-purple-head">
            <h2>{String(student?.name || "Student").toUpperCase()}</h2>
            <span>{classSectionLabel}</span>
          </header>
          <div className="collect-student-body">
            <div className="collect-student-photo-wrap">
              {studentPhoto ? (
                <img src={studentPhoto} alt={student?.name || "Student"} />
              ) : (
                <div className="collect-student-photo-fallback">
                  {getSchoolInitials(student?.name || "ST")}
                </div>
              )}
            </div>
            <dl className="collect-student-meta">
              <div>
                <dt>Father&apos;s Name:</dt>
                <dd>{String(student?.fatherName || "-").toUpperCase()}</dd>
              </div>
              <div>
                <dt>Mother&apos;s Name:</dt>
                <dd>{String(student?.motherName || "-").toUpperCase()}</dd>
              </div>
              <div>
                <dt>Mobile No.:</dt>
                <dd>{studentMobile || "-"}</dd>
              </div>
              <div>
                <dt>Scholar No.:</dt>
                <dd>{studentScholarNo}</dd>
              </div>
              <div>
                <dt>RTE:</dt>
                <dd>{studentRte}</dd>
              </div>
              <div>
                <dt>Admission Type:</dt>
                <dd>
                  <span className="collect-adm-badge">{studentAdmType}</span>
                </dd>
              </div>
            </dl>
          </div>
        </article>

        <article className="collect-receipt-card no-print">
          <header className="collect-card-purple-head">
            <h2>Academic Fee Receipt</h2>
          </header>
          <div className="collect-receipt-table-wrap">
            <table className="collect-receipt-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Receipt No</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {receiptEntries.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="collect-empty-cell">
                      No receipts generated for {year}.
                    </td>
                  </tr>
                ) : (
                  receiptEntries.map((receipt) => (
                    <tr key={receipt.receiptNo + String(receipt.paidDate)}>
                      <td>
                        <div className="collect-receipt-actions">
                          <button
                            type="button"
                            className="collect-icon-amber"
                            title="Print Receipt"
                            onClick={() => setSelectedReceipt(receipt)}
                          >
                            <Printer size={13} />
                          </button>
                          {canManageFees && (
                            <button
                              type="button"
                              className="collect-icon-crimson"
                              title="Delete Receipt / Revert"
                              disabled={busy}
                              onClick={() => handleDeleteReceipt(receipt)}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="collect-receipt-no">{receipt.receiptNo}</td>
                      <td>{formatDisplayDate(receipt.paidDate)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      {/* Action Bar */}
      <section className="collect-action-bar no-print">
        <div className="collect-action-left">
          {canManageFees && (
            <button
              type="button"
              className="collect-btn-purple"
              disabled={busy}
              onClick={() => openPayModal(selectedRows)}
            >
              <CreditCard size={14} /> Pay Selected Fees
            </button>
          )}
          <button
            type="button"
            className="collect-btn-red"
            onClick={handlePrintFeeCard}
          >
            <Printer size={14} /> Print FeeCard
          </button>
          {canManageTransport && (
            <button
              type="button"
              className="collect-btn-purple"
              disabled={busy}
              onClick={() => setTransportModalOpen(true)}
            >
              <Bus size={14} /> + Allocate Transport
            </button>
          )}
          {canManageFees && (
            <button
              type="button"
              className="collect-btn-red"
              disabled={busy}
              onClick={handleDeallocateSelected}
            >
              <Minus size={14} /> Deallocate Fee
            </button>
          )}
          {canManageFees && (
            <button
              type="button"
              className="collect-btn-purple"
              disabled={busy}
              onClick={openExemptionsModal}
            >
              <Percent size={14} /> Fee Exemptions
            </button>
          )}
        </div>

        <div className="collect-action-right">
          <input
            type="date"
            className="collect-inline-input"
            value={collectDate}
            onChange={(e) => setCollectDate(e.target.value)}
            aria-label="Collection date"
          />
          <select
            className="collect-inline-input"
            value={collectMode}
            onChange={(e) => setCollectMode(e.target.value)}
            aria-label="Collection payment mode"
          >
            {paymentMethodOptions.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="collect-btn-purple"
            onClick={handlePrintFeeCard}
          >
            <Printer size={14} /> Print
          </button>
        </div>
      </section>

      {/* Main Session Ledger Table */}
      <section className="collect-session-card">
        <header className="collect-session-head">
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <h3>Fees Session : {year}</h3>
            {plan?._id && canManageFees && (
              <div className="receipt-orientation-toggle no-print" role="group" aria-label="Fee schedule mode">
                <span>Fee Plan</span>
                {[
                  {
                    id: "INSTALLMENTS",
                    label: "4 Installments",
                    hint: matchedClassStructure?.annualAmount
                      ? ` (${formatCurrency(matchedClassStructure.annualAmount)})`
                      : "",
                  },
                  {
                    id: "MONTHLY",
                    label: "Monthly (10m)",
                    hint: matchedClassStructure?.monthlyAmount
                      ? ` (${formatCurrency(matchedClassStructure.monthlyAmount)}/m)`
                      : "",
                  },
                  {
                    id: "YEARLY",
                    label: "Yearly",
                    hint: matchedClassStructure?.annualAmount
                      ? ` (${formatCurrency(matchedClassStructure.annualAmount)})`
                      : "",
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={busy}
                    className={activeBillingMode === opt.id ? "active" : ""}
                    onClick={() => handleSwitchBillingMode(opt.id)}
                  >
                    {opt.label}
                    {opt.hint}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="collect-session-head-meta no-print">
            {activeSelectedRowIds.length > 0 && (
              <span>{activeSelectedRowIds.length} selected</span>
            )}
            <span>
              Total Paid: ₹{sessionTotals.paid.toFixed(2)} | Balance: ₹
              {sessionTotals.balance.toFixed(2)}
            </span>
          </div>
        </header>

        <div className="responsive-table">
          <table className="collect-session-table">
            <thead>
              <tr>
                <th className="no-print">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all fee rows"
                  />
                </th>
                <th>Fees Group</th>
                <th>Fees Head</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Amount (₹)</th>
                <th>Mode</th>
                <th>Date</th>
                <th>Discount (₹)</th>
                <th>Fine (₹)</th>
                <th>Fine Exemption</th>
                <th>Paid (₹)</th>
                <th>Balance (₹)</th>
                <th className="no-print">Action</th>
              </tr>
            </thead>
            <tbody>
              {sessionRows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="collect-empty-cell">
                    No fee items allocated for {year}.{" "}
                    {canManageFees && "Use '+ Tuition Plan' or '+ Add Fee' above to allocate fees."}
                  </td>
                </tr>
              ) : (
                sessionRows.map((row) => {
                  const isChecked = activeSelectedRowIds.includes(row.rowId);
                  const isPaid = row.status === "Paid";
                  const isPartial = row.status === "Partial";

                  return (
                    <tr
                      key={row.rowId}
                      className={isChecked ? "collect-row-checked" : ""}
                    >
                      <td className="no-print">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleRowSelection(row.rowId)}
                          aria-label={`Select ${row.feesHead}`}
                        />
                      </td>
                      <td>{row.feesGroup}</td>
                      <td>{row.feesHead}</td>
                      <td>{row.dueDate}</td>
                      <td>
                        <span
                          className={`collect-status-pill ${String(row.status || "Pending").toLowerCase()}`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td>
                        <div className="collect-amount-stack">
                          <span>{row.amount.toFixed(2)}</span>
                          {row.receiptNo && (
                            <small className="collect-sub-receipt">
                              ↳ {row.receiptNo}
                            </small>
                          )}
                        </div>
                      </td>
                      <td>
                        {row.paidAmount > 0 ? (
                          <span className="collect-sub-detail">
                            {row.paymentMode || "Cash"}
                          </span>
                        ) : (
                          ""
                        )}
                      </td>
                      <td>
                        {row.paidDate ? (
                          <span className="collect-sub-detail">
                            {formatNumericDate(row.paidDate)}
                          </span>
                        ) : (
                          ""
                        )}
                      </td>
                      <td>{row.discountAmount.toFixed(2)}</td>
                      <td>{row.fineAmount.toFixed(2)}</td>
                      <td>{row.fineExemption.toFixed(2)}</td>
                      <td>{row.paidAmount.toFixed(2)}</td>
                      <td>
                        {row.balanceAmount > 0 ? (
                          <span className="collect-balance-due">
                            {row.balanceAmount.toFixed(2)}
                          </span>
                        ) : (
                          ""
                        )}
                      </td>
                      <td className="no-print">
                        {canManageFees ? (
                          isPaid || isPartial ? (
                            <div className="collect-row-actions">
                              <button
                                type="button"
                                className="collect-row-revert-btn"
                                title="Mark Pending / Revert"
                                disabled={busy}
                                onClick={() => handleRevertRow(row)}
                              >
                                <X size={13} />
                              </button>
                              {isPartial && row.balanceAmount > 0 && (
                                <button
                                  type="button"
                                  className="collect-row-pay-btn"
                                  title="Pay Remaining"
                                  disabled={busy}
                                  onClick={() => openPayModal([row])}
                                >
                                  <Check size={13} />
                                </button>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="collect-row-pay-btn"
                              title="Collect Fee"
                              disabled={busy}
                              onClick={() => openPayModal([row])}
                            >
                              Pay
                            </button>
                          )
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {sessionRows.length > 0 && (
              <tfoot>
                <tr className="collect-grand-total-row">
                  <td colSpan={5} className="collect-grand-label">
                    Grand Total
                  </td>
                  <td>
                    ₹{sessionTotals.amount.toFixed(2)}{" "}
                    <span className="collect-grand-plus">
                      +₹{sessionTotals.dueFine.toFixed(2)}
                    </span>
                  </td>
                  <td />
                  <td />
                  <td>₹{sessionTotals.discount.toFixed(2)}</td>
                  <td>₹{sessionTotals.fine.toFixed(2)}</td>
                  <td>₹{sessionTotals.fineExemption.toFixed(2)}</td>
                  <td>₹{sessionTotals.paid.toFixed(2)}</td>
                  <td>
                    <span
                      className={
                        sessionTotals.balance > 0
                          ? "collect-grand-balance-red"
                          : "collect-grand-balance-clear"
                      }
                    >
                      ₹{sessionTotals.balance.toFixed(2)}
                    </span>
                  </td>
                  <td className="no-print" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* Session Wise Fee Summary */}
      <section className="collect-summary-card">
        <header className="collect-session-head">
          <h3>Session Wise Fee Summary</h3>
        </header>
        <div className="responsive-table">
          <table className="collect-summary-table">
            <thead>
              <tr>
                <th>Session</th>
                <th>Class</th>
                <th>Section</th>
                <th>Total Fee</th>
                <th>Fine Due</th>
                <th>Fee Paid</th>
                <th>Fine Paid</th>
                <th>Discount</th>
                <th>Fine Exemption</th>
                <th>Total Paid</th>
                <th>Balance</th>
              </tr>
            </thead>
            <tbody>
              {sessionSummaryRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="collect-empty-cell">
                    No session history available.
                  </td>
                </tr>
              ) : (
                sessionSummaryRows.map((row) => (
                  <tr
                    key={row.academicYear}
                    className={row.academicYear === year ? "collect-summary-active" : ""}
                  >
                    <td>
                      <Link
                        className="collect-session-link"
                        to={`/fees/${studentId}/${row.academicYear}`}
                      >
                        {row.academicYear}
                      </Link>
                    </td>
                    <td>{row.className}</td>
                    <td>{row.section}</td>
                    <td>{row.totalFee.toFixed(2)}</td>
                    <td className="collect-text-red">{row.fineDue.toFixed(2)}</td>
                    <td>{row.feePaid.toFixed(2)}</td>
                    <td className="collect-text-blue">{row.finePaid.toFixed(2)}</td>
                    <td>{row.discount.toFixed(2)}</td>
                    <td>{row.fineExemption.toFixed(2)}</td>
                    <td className="collect-text-bold">{row.totalPaid.toFixed(2)}</td>
                    <td
                      className={
                        row.balance > 0 ? "collect-text-red" : "collect-text-green"
                      }
                    >
                      {row.balance.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {sessionSummaryRows.length > 0 && (
              <tfoot>
                <tr className="collect-summary-grand">
                  <td colSpan={3}>Grand Total</td>
                  <td>{summaryGrandTotal.totalFee.toFixed(2)}</td>
                  <td className="collect-text-red">{summaryGrandTotal.fineDue.toFixed(2)}</td>
                  <td>{summaryGrandTotal.feePaid.toFixed(2)}</td>
                  <td className="collect-text-blue">{summaryGrandTotal.finePaid.toFixed(2)}</td>
                  <td>{summaryGrandTotal.discount.toFixed(2)}</td>
                  <td>{summaryGrandTotal.fineExemption.toFixed(2)}</td>
                  <td className="collect-text-bold">{summaryGrandTotal.totalPaid.toFixed(2)}</td>
                  <td
                    className={
                      summaryGrandTotal.balance > 0 ? "collect-text-red" : "collect-text-green"
                    }
                  >
                    {summaryGrandTotal.balance.toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* Modals */}
      {payModalOpen && (
        <div className="modal-backdrop no-print" role="dialog" aria-modal="true">
          <form className="modal-card collect-modal-light" onSubmit={handleConfirmPayment}>
            <div className="collect-modal-header">
              <div>
                <span className="eyebrow">Collect Fees</span>
                <h3>
                  Pay {payModalRows.length}{" "}
                  {payModalRows.length === 1 ? "Selected Fee" : "Selected Fees"}
                </h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setPayModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="collect-modal-preview">
              {payModalRows.map((row) => (
                <div key={row.rowId} className="collect-modal-line">
                  <span>{row.feesHead}</span>
                  <strong>₹{row.balanceAmount.toFixed(2)}</strong>
                </div>
              ))}
            </div>

            <div className="collect-modal-grid">
              <label className="fees-light-field">
                <span>Payment Date</span>
                <input
                  type="date"
                  value={payModalDraft.paidDate}
                  onChange={(e) =>
                    setPayModalDraft((prev) => ({ ...prev, paidDate: e.target.value }))
                  }
                />
              </label>

              <label className="fees-light-field">
                <span>Payment Mode</span>
                <select
                  value={payModalDraft.paymentMode}
                  onChange={(e) =>
                    setPayModalDraft((prev) => ({ ...prev, paymentMode: e.target.value }))
                  }
                >
                  {paymentMethodOptions.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </label>

              {payModalRows.length === 1 && payModalRows[0].sourceKind === "FEE" && (
                <label className="fees-light-field">
                  <span>Amount to Collect (₹)</span>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={payModalDraft.customAmount}
                    onChange={(e) =>
                      setPayModalDraft((prev) => ({ ...prev, customAmount: e.target.value }))
                    }
                  />
                </label>
              )}

              <label className="fees-light-field">
                <span>Cheque / Ref No.</span>
                <input
                  type="text"
                  placeholder="Optional"
                  value={payModalDraft.chequeNo}
                  onChange={(e) =>
                    setPayModalDraft((prev) => ({ ...prev, chequeNo: e.target.value }))
                  }
                />
              </label>

              <label className="fees-light-field">
                <span>Account No.</span>
                <input
                  type="text"
                  placeholder="Optional"
                  value={payModalDraft.accountNo}
                  onChange={(e) =>
                    setPayModalDraft((prev) => ({ ...prev, accountNo: e.target.value }))
                  }
                />
              </label>
            </div>

            <label className="collect-check-label">
              <input
                type="checkbox"
                checked={Boolean(payModalDraft.includeLateFees)}
                onChange={(e) =>
                  setPayModalDraft((prev) => ({
                    ...prev,
                    includeLateFees: e.target.checked,
                  }))
                }
              />
              <span>Include accrued late fees / fine where applicable</span>
            </label>

            <label className="fees-light-field">
              <span>Note</span>
              <input
                type="text"
                placeholder="Optional receipt note"
                value={payModalDraft.note}
                onChange={(e) =>
                  setPayModalDraft((prev) => ({ ...prev, note: e.target.value }))
                }
              />
            </label>

            <div className="collect-modal-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setPayModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="collect-btn-purple" disabled={busy}>
                {busy ? "Recording..." : "Confirm Payment"}
              </button>
            </div>
          </form>
        </div>
      )}

      {exemptionModalOpen && (
        <div className="modal-backdrop no-print" role="dialog" aria-modal="true">
          <form className="modal-card collect-modal-light" onSubmit={handleSaveExemptions}>
            <div className="collect-modal-header">
              <div>
                <span className="eyebrow">Discount &amp; Waivers</span>
                <h3>Fee Exemptions ({selectedRows.length} rows)</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setExemptionModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <label className="fees-light-field">
              <span>Discount Amount per Selected Row (₹)</span>
              <input
                type="number"
                min="0"
                step="1"
                value={exemptionDiscount}
                onChange={(e) => setExemptionDiscount(e.target.value)}
              />
            </label>

            <label className="collect-check-label">
              <input
                type="checkbox"
                checked={exemptionExemptFine}
                onChange={(e) => setExemptionExemptFine(e.target.checked)}
              />
              <span>Exempt Late Fee / Fine on selected rows</span>
            </label>

            <div className="collect-modal-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setExemptionModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="collect-btn-purple" disabled={busy}>
                {busy ? "Saving..." : "Apply Exemptions"}
              </button>
            </div>
          </form>
        </div>
      )}

      {tuitionModalOpen && (
        <div className="modal-backdrop no-print" role="dialog" aria-modal="true">
          <form className="modal-card collect-modal-light" onSubmit={handleCreateTuition}>
            <div className="collect-modal-header">
              <div>
                <span className="eyebrow">Tuition Structure</span>
                <h3>Create Tuition Plan ({year})</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setTuitionModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <label className="fees-light-field">
              <span>Monthly Tuition Amount (₹)</span>
              <input
                type="number"
                min="1"
                required
                value={monthlyAmount}
                onChange={(e) => setMonthlyAmount(e.target.value)}
                placeholder="e.g. 2765"
              />
            </label>

            <label className="fees-light-field">
              <span>Late Fee Per Day (10th–30th, ₹)</span>
              <input
                type="number"
                min="0"
                value={lateFeeAmount}
                onChange={(e) => setLateFeeAmount(e.target.value)}
              />
            </label>

            <div className="collect-modal-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setTuitionModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="collect-btn-purple" disabled={busy}>
                {busy ? "Creating..." : "Create Plan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {addFeeModalOpen && (
        <div className="modal-backdrop no-print" role="dialog" aria-modal="true">
          <form className="modal-card collect-modal-light" onSubmit={handleAddOtherFee}>
            <div className="collect-modal-header">
              <div>
                <span className="eyebrow">Additional Fee Head</span>
                <h3>Add Fee Item ({year})</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setAddFeeModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <label className="fees-light-field">
              <span>Fee Head Name</span>
              <input
                type="text"
                required
                value={otherLabel}
                onChange={(e) => setOtherLabel(e.target.value)}
                placeholder="e.g. QUARTERLY EXAM FEE"
              />
            </label>

            <div className="collect-modal-grid">
              <label className="fees-light-field">
                <span>Fee Type</span>
                <select
                  value={otherType}
                  onChange={(e) => setOtherType(e.target.value)}
                >
                  <option value="EXAM">EXAM</option>
                  <option value="ACTIVITY">ACTIVITY</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </label>

              <label className="fees-light-field">
                <span>Amount (₹)</span>
                <input
                  type="number"
                  min="1"
                  required
                  value={otherAmount}
                  onChange={(e) => setOtherAmount(e.target.value)}
                  placeholder="e.g. 350"
                />
              </label>
            </div>

            <label className="fees-light-field">
              <span>Applicable Due Month {otherType === "EXAM" ? "(Required)" : "(Optional)"}</span>
              <select
                value={otherMonth}
                onChange={(e) => setOtherMonth(e.target.value)}
                required={otherType === "EXAM"}
              >
                <option value="">Select Month</option>
                {feeMonths.map((month) => (
                  <option key={month} value={month}>
                    {month}
                  </option>
                ))}
              </select>
            </label>

            <div className="collect-modal-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setAddFeeModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="collect-btn-purple" disabled={busy}>
                {busy ? "Adding..." : "Add Fee"}
              </button>
            </div>
          </form>
        </div>
      )}

      {lateFeeModalOpen && (
        <div className="modal-backdrop no-print" role="dialog" aria-modal="true">
          <form className="modal-card collect-modal-light" onSubmit={handleSaveLateFeeSetting}>
            <div className="collect-modal-header">
              <div>
                <span className="eyebrow">Fine Configuration</span>
                <h3>Late Fee Per Day</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setLateFeeModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <p style={{ margin: 0, fontSize: 13, color: "#475569" }}>
              Calculated automatically from 10th to 30th of each overdue month.
            </p>

            <label className="fees-light-field">
              <span>Late Fee Per Day (₹)</span>
              <input
                type="number"
                min="0"
                value={lateFeeSetting}
                onChange={(e) => setLateFeeSetting(e.target.value)}
              />
            </label>

            <div className="collect-modal-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setLateFeeModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="collect-btn-purple" disabled={busy}>
                {busy ? "Saving..." : "Update Late Fee"}
              </button>
            </div>
          </form>
        </div>
      )}

      {transportModalOpen && (
        <div className="modal-backdrop no-print" role="dialog" aria-modal="true">
          <form className="modal-card collect-modal-light" onSubmit={handleAllocateTransport}>
            <div className="collect-modal-header">
              <div>
                <span className="eyebrow">Transport Allocation</span>
                <h3>Allocate Transport ({year})</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setTransportModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <label className="fees-light-field">
              <span>Select Vehicle</span>
              <select
                required
                value={transportForm.vehicleId}
                onChange={(e) =>
                  setTransportForm((prev) => ({ ...prev, vehicleId: e.target.value }))
                }
              >
                <option value="">Select Vehicle</option>
                {transportVehicles.map((vehicle) => (
                  <option key={vehicle._id} value={vehicle._id}>
                    {vehicle.vehicleNo} ({vehicle.vehicleType || "Bus"})
                  </option>
                ))}
              </select>
            </label>

            <div className="collect-modal-grid">
              <label className="fees-light-field">
                <span>Monthly Transport Fee (₹)</span>
                <input
                  type="number"
                  min="1"
                  required
                  value={transportForm.monthlyFee}
                  onChange={(e) =>
                    setTransportForm((prev) => ({ ...prev, monthlyFee: e.target.value }))
                  }
                  placeholder="e.g. 900"
                />
              </label>

              <label className="fees-light-field">
                <span>Start Date</span>
                <input
                  type="date"
                  value={transportForm.startDate}
                  onChange={(e) =>
                    setTransportForm((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                />
              </label>
            </div>

            <label className="fees-light-field">
              <span>Pickup / Stop Name</span>
              <input
                type="text"
                value={transportForm.pickupPoint}
                onChange={(e) =>
                  setTransportForm((prev) => ({ ...prev, pickupPoint: e.target.value }))
                }
                placeholder="Optional pickup point"
              />
            </label>

            <div className="collect-modal-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setTransportModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="collect-btn-purple" disabled={busy}>
                {busy ? "Allocating..." : "Allocate Transport"}
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedReceipt && (
        <ReceiptModal
          receipt={selectedReceipt}
          student={student}
          onClose={() => setSelectedReceipt(null)}
        />
      )}
    </div>
  );
}

/* ---------- Date & Fine Calculation Helpers ---------- */

function getAcademicYearParts(academicYear) {
  const parts = String(academicYear || "").match(/\d{4}/g) || [];
  const startYear = Number(parts[0]) || new Date().getFullYear();
  const endYear = Number(parts[1]) || startYear + 1;
  return { startYear, endYear };
}

function normalizeDate(date) {
  const next = date ? new Date(date) : new Date();
  next.setHours(0, 0, 0, 0);
  return next;
}

function getMonthDateRange(monthName, academicYear) {
  const { startYear, endYear } = getAcademicYearParts(academicYear);
  const calendarMonth = calendarMonthIndex[monthName] ?? 3;
  const calendarYear = nextYearMonths.has(monthName) ? endYear : startYear;
  return {
    from: normalizeDate(new Date(calendarYear, calendarMonth, 1)),
    to: normalizeDate(new Date(calendarYear, calendarMonth + 1, 0)),
  };
}

function isFeeMonthDueNow(monthName, academicYear, asOf = new Date()) {
  if (!(monthName in calendarMonthIndex)) return true;
  return getMonthDateRange(monthName, academicYear).from <= normalizeDate(asOf);
}

function computeMonthRawFine(month, item, academicYear, asOf = new Date()) {
  const dueNow = isFeeMonthDueNow(month.name, academicYear, asOf);
  const isPaid = month.status === "Paid";
  if (!dueNow && !isPaid) return 0;

  const perDay = Number(month.lateFeeAmount ?? item?.lateFeeAmount ?? DEFAULT_LATE_FEE_PER_DAY) || 0;
  if (perDay <= 0) return 0;

  const startDay = Number(month.lateFeeStartDay || item?.lateFeeStartDay || LATE_FEE_START_DAY);
  const { startYear, endYear } = getAcademicYearParts(academicYear);
  const calMonth = calendarMonthIndex[month.name] ?? 3;
  const calYear = nextYearMonths.has(month.name) ? endYear : startYear;
  const lateDate = normalizeDate(new Date(calYear, calMonth, startDay));
  const lastDate = new Date(calYear, calMonth + 1, 0).getDate();
  const lateEndDate = normalizeDate(new Date(calYear, calMonth, Math.min(LATE_FEE_END_DAY, lastDate)));

  const compareDate = normalizeDate(isPaid && month.paidDate ? month.paidDate : asOf);
  if (compareDate < lateDate) return 0;
  const capped = compareDate > lateEndDate ? lateEndDate : compareDate;
  return (Math.floor((capped - lateDate) / DAY_MS) + 1) * perDay;
}

function computeOneTimeRawFine(item, academicYear, asOf = new Date()) {
  if (!item?.applicableMonth) return 0;
  return computeMonthRawFine(
    {
      name: item.applicableMonth,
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

function getEntryPaidAmount(entry, payableAmount) {
  const paymentsTotal = (entry?.payments || []).reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0
  );
  if (paymentsTotal > 0) return paymentsTotal;
  const storedPaid = Number(entry?.amountPaid || 0);
  if (storedPaid > 0) return storedPaid;
  return entry?.status === "Paid" ? payableAmount : 0;
}

function getLatestPayment(entry) {
  const payments = Array.isArray(entry?.payments) ? entry.payments : [];
  if (!payments.length) return null;
  return [...payments].sort(
    (a, b) => new Date(b.paidDate || 0) - new Date(a.paidDate || 0)
  )[0];
}

function getSessionSortOrder(monthName, offset = 0) {
  const idx = transportMonthsOrder.indexOf(monthName);
  return (idx >= 0 ? idx : 99) * 100 + offset;
}

function formatDueDateLabel(monthName, academicYear) {
  const { startYear, endYear } = getAcademicYearParts(academicYear);
  const calMonthIdx = (calendarMonthIndex[monthName] ?? 3) + 1;
  const yearNum = nextYearMonths.has(monthName) ? endYear : startYear;
  return `10-${String(calMonthIdx).padStart(2, "0")}-${yearNum}`;
}

function formatNumericDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${day}-${month}-${d.getFullYear()}`;
}

function formatDisplayDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .replace(/ /g, "-");
}

function todayInputDate(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function toDateInputValue(value) {
  return value ? todayInputDate(new Date(value)) : todayInputDate();
}

function parseDateInput(value) {
  if (!value) return new Date();
  const [yearPart, monthPart, dayPart] = value.split("-").map(Number);
  if (!yearPart || !monthPart || !dayPart) return new Date(value);
  return new Date(yearPart, monthPart - 1, dayPart);
}

function createGroupedReceiptNo(plan, group) {
  const year = String(plan?.academicYear || "YEAR")
    .replace(/\D/g, "")
    .slice(0, 8);
  const admission = String(plan?.admissionNo || plan?.student || "STD")
    .replace(/\W/g, "")
    .slice(-6)
    .toUpperCase();
  const code = String(group?.key || group?.label || "FEE")
    .replace(/\W/g, "")
    .slice(0, 8)
    .toUpperCase();
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  return `R-${year}-${admission}-${code}-${stamp}`;
}

function getMonthPosition(monthName) {
  return feeMonths.indexOf(monthName);
}

function toDateKey(date) {
  if (!date) return "";
  return new Date(date).toISOString().slice(0, 10);
}

function formatReceiptDate(date) {
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getReceiptPeriodRange(lines, academicYear) {
  const tuitionLines = lines.filter((line) => getMonthPosition(line.period) >= 0);
  if (!tuitionLines.length) {
    return lines.map((line) => line.period).filter(Boolean).join(", ") || "-";
  }

  const sorted = [...tuitionLines].sort(
    (a, b) => getMonthPosition(a.period) - getMonthPosition(b.period)
  );
  const firstRange = getMonthDateRange(sorted[0].period, academicYear);
  const lastRange = getMonthDateRange(sorted[sorted.length - 1].period, academicYear);
  return `${formatReceiptDate(firstRange.from)} to ${formatReceiptDate(lastRange.to)}`;
}

function getSchoolInitials(schoolName) {
  return (
    String(schoolName || "School")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() || "")
      .join("") || "S"
  );
}

function formatReceiptDdMmYyyy(date) {
  const validDate = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const dd = String(validDate.getDate()).padStart(2, "0");
  const mm = String(validDate.getMonth() + 1).padStart(2, "0");
  const yyyy = validDate.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function useReceiptSchoolBranding(className = "") {
  const [settings, setSettings] = useState({});

  useEffect(() => {
    let active = true;
    erpAPI
      .list("schoolSettings")
      .then((res) => {
        if (active) {
          setSettings(res.data?.[0]?.payload || {});
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  return useMemo(() => {
    const nextName = getSchoolNameForClass(settings, className);
    const nextLogo = getSchoolLogoForClass(settings, className, nextName);
    return {
      logoUrl: nextLogo,
      schoolName: nextName || "School",
      address:
        String(settings.address || settings.schoolAddress || "").trim() ||
        defaultReceiptSchoolAddress,
      email:
        String(settings.email || settings.schoolEmail || "").trim() ||
        defaultReceiptSchoolEmail,
      phone:
        String(
          settings.phone || settings.mobile || settings.contactNumber || ""
        ).trim() || defaultReceiptSchoolPhone,
    };
  }, [settings, className]);
}

function mergeReceiptNotes(receipt, receiptLines) {
  return [receipt.note, ...receiptLines.map((line) => line.note)]
    .map((note) => String(note || "").trim())
    .filter(Boolean)
    .filter((note, index, notes) => notes.indexOf(note) === index)
    .join("; ");
}

function createReceiptDraft(receipt, receiptLines) {
  const lines = receiptLines.map((line) => ({
    id: line.id,
    label: line.label || "Fee",
    period: line.period || "-",
    baseAmount: Number(line.baseAmount || line.amount || 0),
    concessionAmount: Number(line.concessionAmount || 0),
    lateFeeAmount: Number(line.lateFeeAmount || 0),
    amount: Number(line.amount || 0),
  }));

  return {
    receiptNo: receipt.receiptNo || "",
    paidDate: toDateInputValue(receipt.paidDate),
    paymentMode: receipt.paymentMode || "Cash",
    chequeNo: receipt.chequeNo || receipt.checkNo || "",
    accountNo: receipt.accountNo || receipt.accountNumber || "",
    collectedBy:
      receipt.collectedBy || receipt.receivedBy || receipt.createdByName || "",
    discountAmount: String(
      receiptLines.reduce((sum, line) => sum + Number(line.concessionAmount || 0), 0)
    ),
    includeLateFees: false,
    note: mergeReceiptNotes(receipt, receiptLines),
    lines,
  };
}

function createReceiptDefaultBlocks(draft) {
  const lines = draft.lines || [];

  return [
    {
      id: `summary-${Date.now()}-1`,
      type: "table",
      columns: ["Fee Name", "Amount", "Discount", "Paid"],
      rows: lines.map((line, index) => ({
        id: `line-${line.id || index}`,
        cells: [
          `${line.label}${line.period && line.period !== "-" ? ` ${line.period}` : ""}`,
          formatCurrency(line.baseAmount),
          formatCurrency(line.concessionAmount || 0),
          formatCurrency(line.amount),
        ],
      })),
    },
  ];
}

function ReceiptModal({ onClose, receipt, student }) {
  const receiptClassName = student?.className || receipt.className || "";
  const receiptSection = student?.section || receipt.section || "";
  const { logoUrl, schoolName, address, email, phone } =
    useReceiptSchoolBranding(receiptClassName);

  const receiptLines = useMemo(
    () => (receipt.lines?.length ? receipt.lines : [receipt]),
    [receipt]
  );

  const [printOrientation, setPrintOrientation] = useState("portrait");
  const [draft] = useState(() => createReceiptDraft(receipt, receiptLines));
  const receiptRef = useRef(null);
  const paidDate = parseDateInput(draft.paidDate);
  const receiptMobileNo =
    student?.mobileNo || student?.mobile || receipt.mobileNo || receipt.mobile || "";
  const receiptScholarNo =
    student?.scholarNo ||
    student?.admissionNo ||
    receipt.scholarNo ||
    receipt.admissionNo ||
    "-";
  const receiptClassDisplay = receiptSection
    ? `${receiptClassName || "-"} (${receiptSection})`
    : receiptClassName || "-";
  const totalBaseAmount = draft.lines.reduce(
    (sum, line) => sum + Number(line.baseAmount || 0),
    0
  );
  const totalFineAmount = draft.lines.reduce(
    (sum, line) => sum + Number(line.lateFeeAmount || 0),
    0
  );
  const totalDiscountAmount = Number(draft.discountAmount || 0);
  const totalPaidAmount = draft.lines.reduce(
    (sum, line) => sum + Number(line.amount || 0),
    0
  );
  const storedUserName = String(getStoredUser()?.name || "").trim();
  const collectedByName = String(draft.collectedBy || storedUserName || "").trim();
  const remarksSummary = [
    draft.note,
    collectedByName ? `Collected By: ${collectedByName.toUpperCase()}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
  const [blocks, setBlocks] = useState(() => createReceiptDefaultBlocks(draft));

  function addTextBlock() {
    setBlocks((cur) => [
      ...cur,
      {
        type: "text",
        id: crypto.randomUUID?.() || String(Date.now()) + Math.random(),
        text: "",
      },
    ]);
  }

  function addTableBlock() {
    setBlocks((cur) => [
      ...cur,
      {
        type: "table",
        id: crypto.randomUUID?.() || String(Date.now()) + Math.random(),
        columns: ["Particulars", "Amount"],
        rows: [{ id: String(Date.now()), cells: ["", ""] }],
      },
    ]);
  }

  function updateBlock(blockId, updater) {
    setBlocks((cur) => cur.map((b) => (b.id === blockId ? updater(b) : b)));
  }

  function removeBlock(blockId) {
    setBlocks((cur) => cur.filter((b) => b.id !== blockId));
  }

  function handleDownloadReceipt() {
    downloadReceiptHtml(receiptRef.current, {
      filename: draft.receiptNo || "receipt",
      orientation: printOrientation,
    });
  }

  function renderBlocksForReceiptCopy() {
    return (
      <>
        {blocks.map((block) => {
          if (block.type === "text") {
            return (
              <section key={block.id} className="receipt-extra-note">
                <span>Note: </span>
                <p style={{ whiteSpace: "pre-wrap" }}>{block.text || " "}</p>
              </section>
            );
          }

          if (block.type === "table") {
            return (
              <table key={block.id} className="receipt-lines">
                <thead>
                  <tr>
                    {block.columns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((r) => (
                    <tr key={r.id}>
                      {r.cells.map((cell, idx) => (
                        <td key={idx}>{cell || ""}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          }

          return null;
        })}

        <div className="receipt-summary-footer">
          <div className="receipt-totals-block">
            <div className="receipt-total-row">
              <span>Total Amount:</span>
              <strong>{formatCurrency(totalBaseAmount)}</strong>
            </div>
            <div className="receipt-total-row">
              <span>Total Fine:</span>
              <strong>{formatCurrency(totalFineAmount)}</strong>
            </div>
            <div className="receipt-total-row">
              <span>Total Discount:</span>
              <strong>{formatCurrency(totalDiscountAmount)}</strong>
            </div>
            <div className="receipt-total-row is-grand">
              <strong>Total Paid:</strong>
              <strong>{formatCurrency(totalPaidAmount)}</strong>
            </div>
          </div>

          <div className="receipt-remarks-row">
            <strong>Remarks:</strong>{" "}
            <span>{remarksSummary || "-"}</span>
          </div>

          <div className="receipt-signature-line">
            <span>Authorized Signature</span>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="receipt-modal">
        <div className="section-heading no-print">
          <div>
            <span className="eyebrow">Receipt</span>
            <h3>{draft.receiptNo}</h3>
          </div>
          <button className="icon-button" type="button" onClick={onClose}>
            x
          </button>
        </div>

        <div className="no-print" style={{ paddingBottom: 12 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            <button className="secondary-button" type="button" onClick={addTextBlock}>
              + Add Text
            </button>
            <button className="secondary-button" type="button" onClick={addTableBlock}>
              + Add Table
            </button>
          </div>

          {blocks.map((block) => (
            <div
              key={block.id}
              style={{
                border: "1px solid #e5e7eb",
                borderRadius: 10,
                padding: 12,
                marginBottom: 10,
                background: "#fff",
                color: "#111827",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>{block.type === "text" ? "Text Block" : "Table Block"}</strong>
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() => removeBlock(block.id)}
                >
                  Remove
                </button>
              </div>

              {block.type === "text" && (
                <label style={{ display: "block", marginTop: 8 }}>
                  <span style={{ display: "block", fontSize: 13, marginBottom: 6, color: "#6b7280" }}>
                    Text
                  </span>
                  <textarea
                    rows={3}
                    value={block.text}
                    onChange={(e) =>
                      updateBlock(block.id, (b) => ({ ...b, text: e.target.value }))
                    }
                    style={{ width: "100%" }}
                  />
                </label>
              )}

              {block.type === "table" && (
                <div style={{ marginTop: 8 }}>
                  {block.rows.map((row, rowIdx) => (
                    <div
                      key={row.id}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1fr) minmax(88px, 120px) 38px",
                        gap: 8,
                        marginBottom: 8,
                        alignItems: "center",
                      }}
                    >
                      <input
                        value={row.cells[0]}
                        placeholder="Particulars"
                        onChange={(e) =>
                          updateBlock(block.id, (b) => ({
                            ...b,
                            rows: b.rows.map((rr, i) =>
                              i === rowIdx ? { ...rr, cells: [e.target.value, rr.cells[1]] } : rr
                            ),
                          }))
                        }
                      />
                      <input
                        value={row.cells[1]}
                        placeholder="Amount"
                        onChange={(e) =>
                          updateBlock(block.id, (b) => ({
                            ...b,
                            rows: b.rows.map((rr, i) =>
                              i === rowIdx ? { ...rr, cells: [rr.cells[0], e.target.value] } : rr
                            ),
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="ghost-button"
                        onClick={() =>
                          updateBlock(block.id, (b) => ({
                            ...b,
                            rows: b.rows.filter((_, i) => i !== rowIdx),
                          }))
                        }
                      >
                        x
                      </button>
                    </div>
                  ))}
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() =>
                      updateBlock(block.id, (b) => ({
                        ...b,
                        rows: [...b.rows, { id: String(Date.now()), cells: ["", ""] }],
                      }))
                    }
                  >
                    + Add Row
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className={`receipt-a4-page ${printOrientation}`} ref={receiptRef}>
          <div className="receipt-two-up">
            {[
              { label: "(STUDENT COPY)" },
              { label: "(SCHOOL COPY)" },
            ].map((copy) => (
              <article key={copy.label} className="receipt-copy">
                <article className={`receipt-print-area ${printOrientation}`}>
                  <div className="receipt-copy-head">
                    <span>MOB. NO. {phone}</span>
                    <strong>{copy.label}</strong>
                  </div>

                  <header className="receipt-header">
                    <div className="receipt-school-brand">
                      {logoUrl ? (
                        <img src={logoUrl} alt={`${schoolName} logo`} />
                      ) : (
                        <div className="receipt-logo-fallback">
                          {getSchoolInitials(schoolName)}
                        </div>
                      )}
                      <div className="receipt-school-text">
                        <h2>{schoolName}</h2>
                        <p className="receipt-school-description">{address}</p>
                        <p className="receipt-school-email">EMAIL: {String(email || "").toUpperCase()}</p>
                      </div>
                    </div>
                  </header>

                  <div className="receipt-title-pill">
                    Fee Receipt {receipt.academicYear || ""}
                  </div>

                  <section className="receipt-info-grid">
                    <div>
                      <span>Receipt No.</span>
                      <strong>{draft.receiptNo || "-"}</strong>
                    </div>
                    <div>
                      <span>Date</span>
                      <strong>{formatReceiptDdMmYyyy(paidDate)}</strong>
                    </div>
                    <div>
                      <span>Student Name</span>
                      <strong>{String(student?.name || receipt.studentName || "-").toUpperCase()}</strong>
                    </div>
                    <div>
                      <span>Class</span>
                      <strong>{receiptClassDisplay}</strong>
                    </div>
                    <div>
                      <span>Father&apos;s Name</span>
                      <strong>{String(student?.fatherName || receipt.fatherName || "-").toUpperCase()}</strong>
                    </div>
                    <div>
                      <span>Scholar No.</span>
                      <strong>{receiptScholarNo}</strong>
                    </div>
                    <div>
                      <span>Mobile No.</span>
                      <strong>{receiptMobileNo || "-"}</strong>
                    </div>
                  </section>

                  {renderBlocksForReceiptCopy()}
                </article>
              </article>
            ))}
          </div>
        </div>

        <div className="receipt-actions no-print">
          <div className="receipt-orientation-toggle" role="group" aria-label="Print layout">
            <span>Print layout</span>
            <button
              className={printOrientation === "portrait" ? "active" : ""}
              type="button"
              onClick={() => setPrintOrientation("portrait")}
            >
              Portrait
            </button>
            <button
              className={printOrientation === "landscape" ? "active" : ""}
              type="button"
              onClick={() => setPrintOrientation("landscape")}
            >
              Landscape
            </button>
          </div>

          <button className="secondary-button" type="button" onClick={handleDownloadReceipt}>
            Download Receipt
          </button>
          <button className="secondary-button" type="button" onClick={onClose}>
            Close
          </button>
          <button
            className="primary-button"
            type="button"
            onClick={() => printReceiptOnly(printOrientation)}
          >
            Print Receipt
          </button>
        </div>
      </div>
    </div>
  );
}

export default FeeDetailPage;
