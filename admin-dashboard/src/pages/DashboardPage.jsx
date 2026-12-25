import { createElement, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bus,
  Cake,
  Calendar,
  FileDown,
  GraduationCap,
  HelpCircle,
  MessageCircle,
  MessageSquare,
  PhoneCall,
  Printer,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { erpAPI, feesAPI, studentsAPI, transportAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";
import { getCurrentAcademicYear } from "../utils/academicYear";

function toLocalDateKey(value) {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function getLast7DateKeys(todayDate) {
  const keys = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(todayDate);
    d.setDate(todayDate.getDate() - offset);
    keys.push(toLocalDateKey(d));
  }
  return keys;
}

function formatDayLabel(dateKey) {
  const [y, m, d] = String(dateKey || "").split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const dateObj = new Date(y, m - 1, d);
  const monthShort = dateObj.toLocaleString("en-GB", { month: "short" });
  return `${String(d).padStart(2, "0")} ${monthShort}, ${y}`;
}

function DashboardPage() {
  const currentUser = getStoredUser();
  const canViewFees = canUseRole(["fees.view"], currentUser);
  const activeYear = getCurrentAcademicYear();

  const [analytics, setAnalytics] = useState(null);
  const [students, setStudents] = useState([]);
  const [fees, setFees] = useState([]);
  const [transportFees, setTransportFees] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [showBirthdays, setShowBirthdays] = useState(false);
  const [dataStatus, setDataStatus] = useState("Syncing...");

  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const monthPrefix = todayKey.slice(0, 7);

  useEffect(() => {
    let active = true;
    Promise.all([
      studentsAPI.getAll().catch(() => ({ data: [] })),
      erpAPI.analytics({ today: todayKey }),
      canViewFees ? feesAPI.getAll().catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
      canViewFees ? transportAPI.getFees({}).catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
      canViewFees ? erpAPI.list("expenses").catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
    ])
      .then(([studentRes, analyticsRes, feesRes, transportRes, expRes]) => {
        if (!active) return;
        setStudents(studentRes.data || []);
        setAnalytics(analyticsRes.data);
        setFees(feesRes.data || []);
        setTransportFees(transportRes.data || []);
        setExpenses(expRes.data || []);
        setDataStatus("");
      })
      .catch(() => {
        if (active) setDataStatus("Offline mode");
      });

    return () => {
      active = false;
    };
  }, [canViewFees, todayKey]);

  const last7Keys = useMemo(() => getLast7DateKeys(new Date()), [todayKey]);

  // Compute Academic Fee card, Transport Fee card, 7-day table, monthly collection, and today's transactions
  const feeBreakdown = useMemo(() => {
    const activeAcademicPlans = fees.filter((p) => p.academicYear === activeYear);
    const scopedAcademicPlans = activeAcademicPlans.length > 0 ? activeAcademicPlans : fees;

    const activeTransportPlans = transportFees.filter((p) => p.academicYear === activeYear);
    const scopedTransportPlans =
      activeTransportPlans.length > 0 ? activeTransportPlans : transportFees;

    let academicYearlyFee = 0;
    let academicPaid = 0;
    let academicDiscount = 0;
    let academicDue = 0;
    let academicTodayCollection = 0;
    let academicTodayDiscount = 0;

    let transportYearlyFee = 0;
    let transportPaid = 0;
    let transportDiscount = 0;
    let transportDue = 0;
    let transportTodayCollection = 0;
    let transportTodayDiscount = 0;

    let currentSessionCollection = 0;
    let currentMonthCollection = 0;
    const dailyMap = new Map(last7Keys.map((k) => [k, { academic: 0, transport: 0 }]));
    const todayTxns = [];

    const addDailyAmount = (dateKey, kind, amt) => {
      const bucket = dailyMap.get(dateKey);
      if (!bucket) return;
      if (kind === "academic") bucket.academic += amt;
      else bucket.transport += amt;
    };

    // Yearly & Discount metrics for Academic Plans (scoped to active session if present)
    for (const plan of scopedAcademicPlans) {
      let planDiscount = Number(plan.discount || 0);
      for (const item of plan.items || []) {
        if (item.mode === "MONTHLY") {
          for (const m of item.months || []) {
            planDiscount += Number(m.concessionAmount || 0);
          }
        } else {
          planDiscount += Number(item.concessionAmount || 0);
        }
      }
      academicDiscount += planDiscount;
      academicYearlyFee += Number(plan.totalFee || 0) + planDiscount;
      academicPaid += Number(plan.paidAmount || 0);
      academicDue += Number(plan.dueAmount || 0);
    }

    // Payment logs & today discounts across all Academic plans
    const collectAcademicEntry = (plan, label, entry) => {
      const concession = Number(entry?.concessionAmount || 0);
      if (concession > 0) {
        const cKey = toLocalDateKey(entry.concessionDate);
        if (cKey === todayKey) academicTodayDiscount += concession;
      }

      const payments = Array.isArray(entry?.payments) ? entry.payments : [];
      if (payments.length > 0) {
        for (const p of payments) {
          const amt = Number(p.amount || 0);
          if (!amt || !p.paidDate) continue;
          const localKey = toLocalDateKey(p.paidDate);
          if (!localKey) continue;
          addDailyAmount(localKey, "academic", amt);
          if (localKey === todayKey) {
            academicTodayCollection += amt;
            todayTxns.push({
              id: `${plan._id}-${label}-${p.receiptNo || localKey}-${amt}`,
              studentId: plan.student,
              academicYear: plan.academicYear,
              studentName: plan.studentName || "Student",
              className: plan.className || "-",
              head: label,
              receiptNo: p.receiptNo || "-",
              mode: p.paymentMode || "Cash",
              amount: amt,
            });
          }
          if (localKey.startsWith(monthPrefix)) {
            currentMonthCollection += amt;
          }
        }
      } else if (entry?.status === "Paid" && entry?.paidDate) {
        const amt = Number(entry.amountPaid || entry.amount || 0);
        const localKey = toLocalDateKey(entry.paidDate);
        if (localKey && amt > 0) {
          addDailyAmount(localKey, "academic", amt);
          if (localKey === todayKey) {
            academicTodayCollection += amt;
            todayTxns.push({
              id: `${plan._id}-${label}-legacy-${amt}`,
              studentId: plan.student,
              academicYear: plan.academicYear,
              studentName: plan.studentName || "Student",
              className: plan.className || "-",
              head: label,
              receiptNo: entry.receiptNo || "-",
              mode: entry.paymentMode || "Cash",
              amount: amt,
            });
          }
          if (localKey.startsWith(monthPrefix)) {
            currentMonthCollection += amt;
          }
        }
      }
    };

    for (const plan of fees) {
      if (plan.academicYear === activeYear) {
        currentSessionCollection += Number(plan.paidAmount || 0);
      }
      for (const item of plan.items || []) {
        if (item.mode === "MONTHLY") {
          for (const m of item.months || []) {
            collectAcademicEntry(plan, `${item.label} (${m.name})`, m);
          }
        } else {
          collectAcademicEntry(plan, item.label || "Fee", item);
        }
      }
    }

    // Transport Fee yearly totals
    for (const tf of scopedTransportPlans) {
      const tfDiscount = Number(tf.discount || 0);
      transportDiscount += tfDiscount;
      transportYearlyFee += Number(tf.totalFee || 0) + tfDiscount;
      transportPaid += Number(tf.paidAmount || 0);
      transportDue += Number(tf.dueAmount || 0);
    }

    // Transport payment logs across all transport plans
    for (const tf of transportFees) {
      if (tf.academicYear === activeYear) {
        currentSessionCollection += Number(tf.paidAmount || 0);
      }
      for (const m of tf.months || []) {
        if (m.status === "Paid" && m.paidDate) {
          const amt = Number(m.amount || 0) + Number(m.lateFeePaidAmount || 0);
          const localKey = toLocalDateKey(m.paidDate);
          if (localKey && amt > 0) {
            addDailyAmount(localKey, "transport", amt);
            if (localKey === todayKey) {
              transportTodayCollection += amt;
              todayTxns.push({
                id: `${tf._id}-tr-${m.name}`,
                studentId: tf.student,
                academicYear: tf.academicYear,
                studentName: tf.studentName || "Student",
                className: tf.className || "-",
                head: `Transport (${m.name})`,
                receiptNo: `TR-${tf.vehicleNo || "BUS"}`,
                mode: "Cash",
                amount: amt,
              });
            }
            if (localKey.startsWith(monthPrefix)) {
              currentMonthCollection += amt;
            }
          }
        }
      }
    }

    const dailyRows = last7Keys.map((dateKey) => {
      const bucket = dailyMap.get(dateKey) || { academic: 0, transport: 0 };
      return {
        dateKey,
        label: formatDayLabel(dateKey),
        academic: bucket.academic,
        transport: bucket.transport,
        total: bucket.academic + bucket.transport,
        isToday: dateKey === todayKey,
      };
    });

    const dailyTotals = dailyRows.reduce(
      (acc, r) => ({
        academic: acc.academic + r.academic,
        transport: acc.transport + r.transport,
        total: acc.total + r.total,
      }),
      { academic: 0, transport: 0, total: 0 }
    );

    const totalCollection = academicPaid + transportPaid;
    const totalExpected = academicYearlyFee + transportYearlyFee;
    const totalDue = academicDue + transportDue;
    const todayCollection = academicTodayCollection + transportTodayCollection;

    return {
      academic: {
        yearlyFee: academicYearlyFee || Number(analytics?.totals?.totalFee || 0),
        paid: academicPaid || Number(analytics?.totals?.paidAmount || 0),
        discount: academicDiscount,
        due: academicDue || Number(analytics?.totals?.dueAmount || 0),
        todayCollection: academicTodayCollection || Number(analytics?.totals?.todayCollection || 0),
        todayDiscount: academicTodayDiscount,
      },
      transport: {
        yearlyFee: transportYearlyFee,
        paid: transportPaid,
        discount: transportDiscount,
        due: transportDue,
        todayCollection: transportTodayCollection,
        todayDiscount: transportTodayDiscount,
      },
      dailyRows,
      dailyTotals,
      totalExpected: totalExpected || Number(analytics?.totals?.totalFee || 0),
      totalCollection: totalCollection || Number(analytics?.totals?.paidAmount || 0),
      totalDue: totalDue || Number(analytics?.totals?.dueAmount || 0),
      currentSessionCollection,
      currentMonthCollection:
        currentMonthCollection || Number(analytics?.totals?.currentMonthCollection || 0),
      todayCollection: todayCollection || Number(analytics?.totals?.todayCollection || 0),
      todayTxns,
    };
  }, [activeYear, analytics, fees, last7Keys, monthPrefix, todayKey, transportFees]);

  const totalExpenses = useMemo(() => {
    const expSum = expenses
      .filter((r) => !r.payload?.entryType || r.payload?.entryType === "expense")
      .reduce((sum, r) => sum + Number(r.payload?.amount || 0), 0);
    return expSum || Number(analytics?.totals?.totalExpenses || 0);
  }, [analytics, expenses]);

  // Class-wise Total Report combining Student counts + Active Year Fee Totals + Transport
  const classReportRows = useMemo(() => {
    const byClass = new Map();
    const ensureClass = (name) => {
      const key = name || "Unassigned";
      if (!byClass.has(key)) {
        byClass.set(key, {
          className: key,
          totalStudents: 0,
          activeStudents: 0,
          totalFee: 0,
          collected: 0,
          due: 0,
        });
      }
      return byClass.get(key);
    };

    const studentClassMap = new Map();
    for (const s of students) {
      const row = ensureClass(s.className);
      row.totalStudents += 1;
      const isDisabled = ["disabled", "inactive"].includes(
        String(s.status || "").toLowerCase()
      );
      if (!isDisabled) row.activeStudents += 1;
      studentClassMap.set(String(s._id), s.className || "Unassigned");
    }

    for (const p of fees) {
      if (p.academicYear !== activeYear) continue;
      const cls = p.className || studentClassMap.get(String(p.student)) || "Unassigned";
      const row = ensureClass(cls);
      row.totalFee += Number(p.totalFee || 0);
      row.collected += Number(p.paidAmount || 0);
      row.due += Number(p.dueAmount || 0);
    }

    for (const tf of transportFees) {
      if (tf.academicYear !== activeYear) continue;
      const cls = tf.className || studentClassMap.get(String(tf.student)) || "Unassigned";
      const row = ensureClass(cls);
      row.totalFee += Number(tf.totalFee || 0);
      row.collected += Number(tf.paidAmount || 0);
      row.due += Number(tf.dueAmount || 0);
    }

    return Array.from(byClass.values()).sort((a, b) =>
      a.className.localeCompare(b.className, undefined, { numeric: true, sensitivity: "base" })
    );
  }, [activeYear, fees, students, transportFees]);

  const classReportTotals = useMemo(
    () =>
      classReportRows.reduce(
        (acc, r) => ({
          totalStudents: acc.totalStudents + r.totalStudents,
          activeStudents: acc.activeStudents + r.activeStudents,
          totalFee: acc.totalFee + r.totalFee,
          collected: acc.collected + r.collected,
          due: acc.due + r.due,
        }),
        { totalStudents: 0, activeStudents: 0, totalFee: 0, collected: 0, due: 0 }
      ),
    [classReportRows]
  );

  const attendanceSeries = analytics?.charts?.attendance?.map((item) => item.value) || [];
  const revenueSeries = analytics?.charts?.revenue?.map((item) => item.value) || [];
  const activities = analytics?.activities || [];

  const activeStudentsCount =
    students.length > 0
      ? students.filter(
          (s) => !["disabled", "inactive"].includes(String(s.status || "").toLowerCase())
        ).length
      : Number(analytics?.totals?.activeStudents ?? analytics?.totals?.students ?? 0);

  const localBirthdayStudents = useMemo(() => {
    const todayMonthDay = todayKey.slice(5, 10);
    if (students.length > 0) {
      return students
        .filter((s) => !["disabled", "inactive"].includes(String(s.status || "").toLowerCase()))
        .filter((s) => {
          const dk = toLocalDateKey(s.dob);
          return dk && dk.slice(5, 10) === todayMonthDay;
        })
        .map((s) => ({
          id: s._id || s.id,
          name: s.name || "Student",
          className: s.className || "",
          section: s.section || "",
          admissionNo: s.admissionNo || "",
        }));
    }
    return analytics?.birthdayStudents || [];
  }, [analytics, students, todayKey]);

  const quickOperationalTiles = [
    {
      label: "Total Student",
      value: activeStudentsCount,
      icon: GraduationCap,
      tone: "navy",
      to: "/students",
    },
    {
      label: "Student Present Today",
      value: Number(analytics?.totals?.studentPresentToday || 0),
      icon: UserCheck,
      tone: "green",
      to: "/attendance",
    },
    {
      label: "Staff Present Today",
      value: Number(analytics?.totals?.staffPresentToday || 0),
      icon: Users,
      tone: "blue",
      to: "/staff-attendance",
    },
    {
      label: "Student Birthday",
      value: localBirthdayStudents.length,
      icon: Cake,
      tone: "amber",
      onClick: () => setShowBirthdays((prev) => !prev),
    },
    {
      label: "SMS Balance",
      value: Number(analytics?.totals?.smsBalance || 0),
      icon: MessageSquare,
      tone: "indigo",
      to: "/school-settings",
    },
    {
      label: "WhatsApp Balance",
      value: Number(analytics?.totals?.whatsappBalance || 0),
      icon: MessageCircle,
      tone: "green",
      to: "/manage/settings/whatsapp",
    },
    {
      label: "Pending Enquiry",
      value: Number(analytics?.totals?.pendingEnquiryCount || 0),
      icon: HelpCircle,
      tone: "amber",
      to: "/website-leads",
    },
    {
      label: "Pending Phone Action",
      value: Number(analytics?.totals?.pendingPhoneActions || 0),
      icon: PhoneCall,
      tone: "rose",
      to: "/erp/reception",
    },
  ];

  function exportAttendanceReport() {
    const labels = analytics?.charts?.attendance?.map((item) => item.label) || [];
    const rows = [
      ["Month", "Attendance %"],
      ...attendanceSeries.map((value, index) => [labels[index] || `M${index + 1}`, value]),
    ];
    downloadCsv("attendance-analytics.csv", rows);
  }

  function exportClassReport() {
    const rows = [
      ["Class", "Active Students", "Total Students", "Total Fee", "Collected", "Due", "Collection %"],
      ...classReportRows.map((r) => [
        r.className,
        r.activeStudents,
        r.totalStudents,
        r.totalFee,
        r.collected,
        r.due,
        r.totalFee ? `${Math.round((r.collected / r.totalFee) * 100)}%` : "0%",
      ]),
      [
        "Grand Total",
        classReportTotals.activeStudents,
        classReportTotals.totalStudents,
        classReportTotals.totalFee,
        classReportTotals.collected,
        classReportTotals.due,
        classReportTotals.totalFee
          ? `${Math.round((classReportTotals.collected / classReportTotals.totalFee) * 100)}%`
          : "0%",
      ],
    ];
    downloadCsv(`school-total-report-${activeYear}.csv`, rows);
  }

  return (
    <div className="dashboard-grid pro-dashboard">
      {dataStatus && <div className="inline-alert dashboard-alert">{dataStatus}</div>}

      {/* Top 2 Detailed Fee Breakdown Cards (Academic Fee & Transport Fee) */}
      {canViewFees && (
        <section className="dashboard-fee-pair">
          <article className="dashboard-fee-box">
            <header className="dashboard-fee-box-head">
              <div className="dashboard-fee-box-title">
                <span className="dashboard-fee-head-icon">
                  <GraduationCap size={18} />
                </span>
                <h3>Academic Fee</h3>
              </div>
              <span className="dashboard-fee-session-pill">{activeYear}</span>
            </header>
            <div className="dashboard-fee-box-rows">
              <div className="dashboard-fee-row">
                <span>Total Yearly Fee:</span>
                <strong className="tone-navy">{formatCurrencyDecimal(feeBreakdown.academic.yearlyFee)}</strong>
              </div>
              <div className="dashboard-fee-row">
                <span>Total Paid:</span>
                <strong className="tone-green">{formatCurrencyDecimal(feeBreakdown.academic.paid)}</strong>
              </div>
              <div className="dashboard-fee-row">
                <span>Total Discount:</span>
                <strong className="tone-blue">{formatCurrencyDecimal(feeBreakdown.academic.discount)}</strong>
              </div>
              <div className="dashboard-fee-row">
                <span>Total Due:</span>
                <strong className="tone-red">{formatCurrencyDecimal(feeBreakdown.academic.due)}</strong>
              </div>
              <div className="dashboard-fee-row">
                <span>Today Collection:</span>
                <strong className="tone-green">{formatCurrencyDecimal(feeBreakdown.academic.todayCollection)}</strong>
              </div>
              <div className="dashboard-fee-row">
                <span>Today Discount:</span>
                <strong className="tone-green">{formatCurrencyDecimal(feeBreakdown.academic.todayDiscount)}</strong>
              </div>
            </div>
          </article>

          <article className="dashboard-fee-box">
            <header className="dashboard-fee-box-head">
              <div className="dashboard-fee-box-title">
                <span className="dashboard-fee-head-icon">
                  <Bus size={18} />
                </span>
                <h3>Transport Fee</h3>
              </div>
              <span className="dashboard-fee-session-pill">{activeYear}</span>
            </header>
            <div className="dashboard-fee-box-rows">
              <div className="dashboard-fee-row">
                <span>Total Yearly Fee:</span>
                <strong className="tone-navy">{formatCurrencyDecimal(feeBreakdown.transport.yearlyFee)}</strong>
              </div>
              <div className="dashboard-fee-row">
                <span>Total Paid:</span>
                <strong className="tone-green">{formatCurrencyDecimal(feeBreakdown.transport.paid)}</strong>
              </div>
              <div className="dashboard-fee-row">
                <span>Total Discount:</span>
                <strong className="tone-blue">{formatCurrencyDecimal(feeBreakdown.transport.discount)}</strong>
              </div>
              <div className="dashboard-fee-row">
                <span>Total Due:</span>
                <strong className="tone-red">{formatCurrencyDecimal(feeBreakdown.transport.due)}</strong>
              </div>
              <div className="dashboard-fee-row">
                <span>Today Collection:</span>
                <strong className="tone-green">{formatCurrencyDecimal(feeBreakdown.transport.todayCollection)}</strong>
              </div>
              <div className="dashboard-fee-row">
                <span>Today Discount:</span>
                <strong className="tone-green">{formatCurrencyDecimal(feeBreakdown.transport.todayDiscount)}</strong>
              </div>
            </div>
          </article>
        </section>
      )}

      {/* Last 7 Days Collection Table (Date, Academic Fee, Transport Fee, Total) */}
      {canViewFees && (
        <section className="dashboard-seven-day-card">
          <div className="dashboard-seven-day-meta">
            <div className="dashboard-seven-day-badges">
              <span className="dashboard-meta-chip">
                <Calendar size={14} /> Current Month Collection:{" "}
                <strong>{formatCurrencyDecimal(feeBreakdown.currentMonthCollection)}</strong>
              </span>
              <span className="dashboard-meta-chip muted">
                <Wallet size={14} /> Expenses: <strong>{formatCurrency(totalExpenses)}</strong>
              </span>
              <span className="dashboard-meta-chip muted">
                <TrendingUp size={14} /> Net Collection:{" "}
                <strong>{formatCurrency(feeBreakdown.totalCollection - totalExpenses)}</strong>
              </span>
            </div>
            <Link to="/fees/collections" className="fees-collect-pill">
              Fee Collection Ledger
            </Link>
          </div>

          <div className="responsive-table dashboard-seven-day-table-wrap">
            <table className="fees-purple-table dashboard-seven-day-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Academic Fee</th>
                  <th>Transport Fee</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {feeBreakdown.dailyRows.map((row) => (
                  <tr key={row.dateKey} className={row.isToday ? "dashboard-today-highlight-row" : ""}>
                    <td className="fees-cell-strong">
                      {row.label}
                      {row.isToday && <span className="dashboard-today-tag">Today</span>}
                    </td>
                    <td>{formatAmountDecimal(row.academic)}</td>
                    <td>{formatAmountDecimal(row.transport)}</td>
                    <td className={row.total > 0 ? "collect-text-green" : "fees-cell-strong"}>
                      {formatAmountDecimal(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="collect-grand-total-row">
                  <td>Last 7 Days Total</td>
                  <td>{formatAmountDecimal(feeBreakdown.dailyTotals.academic)}</td>
                  <td>{formatAmountDecimal(feeBreakdown.dailyTotals.transport)}</td>
                  <td className="collect-text-green">{formatAmountDecimal(feeBreakdown.dailyTotals.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* 8 Quick Operational Metric Tiles */}
      <section className="dashboard-quick-tiles">
        {quickOperationalTiles.map((tile) => {
          const inner = (
            <>
              <div className="dashboard-quick-tile-top">
                <span className={`dashboard-quick-tile-icon tone-${tile.tone}`}>
                  {createElement(tile.icon, { size: 18 })}
                </span>
                <span className="dashboard-quick-tile-label">{tile.label}</span>
              </div>
              <strong className="dashboard-quick-tile-value">
                {Number(tile.value || 0).toLocaleString("en-IN")}
              </strong>
            </>
          );

          if (tile.onClick) {
            return (
              <button
                type="button"
                key={tile.label}
                onClick={tile.onClick}
                className={`dashboard-quick-tile tone-${tile.tone} is-clickable`}
              >
                {inner}
              </button>
            );
          }

          return (
            <Link
              to={tile.to}
              key={tile.label}
              className={`dashboard-quick-tile tone-${tile.tone} is-clickable`}
            >
              {inner}
            </Link>
          );
        })}
      </section>

      {showBirthdays && (
        <section className="dashboard-birthday-drawer">
          <div className="section-heading" style={{ marginBottom: 10 }}>
            <div>
              <span className="eyebrow">Today&apos;s Birthdays ({formatDayLabel(todayKey)})</span>
              <h3>Students Celebrating Birthday Today</h3>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setShowBirthdays(false)}
            >
              <X size={14} /> Close
            </button>
          </div>
          {localBirthdayStudents.length === 0 ? (
            <EmptyState text="No active student has a birthday today." />
          ) : (
            <div className="dashboard-birthday-list">
              {localBirthdayStudents.map((b, idx) => (
                <Link
                  key={b.id || idx}
                  to={b.id ? `/students/${b.id}` : "/students"}
                  className="dashboard-birthday-chip"
                >
                  <Cake size={15} />
                  <div>
                    <strong>{b.name}</strong>
                    <small>
                      {b.className || "-"}
                      {b.section ? ` (${b.section})` : ""}
                      {b.admissionNo ? ` • Adm: ${b.admissionNo}` : ""}
                    </small>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Total Report Table */}
      <section className="dashboard-report-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Total School Report ({activeYear})</span>
            <h3>Class-Wise Strength &amp; Fee Collection Summary</h3>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} className="no-print">
            <button className="secondary-button" type="button" onClick={exportClassReport}>
              <FileDown size={14} /> Export CSV
            </button>
            <button className="primary-button" type="button" onClick={() => window.print()}>
              <Printer size={14} /> Print Report
            </button>
          </div>
        </div>

        <div className="responsive-table">
          <table className="fees-purple-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Active Students</th>
                <th>Total Students</th>
                {canViewFees && (
                  <>
                    <th>Total Fee</th>
                    <th>Collected</th>
                    <th>Due Balance</th>
                    <th>Collection %</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {classReportRows.length === 0 ? (
                <tr>
                  <td colSpan={canViewFees ? 7 : 3} className="collect-empty-cell">
                    No class records available.
                  </td>
                </tr>
              ) : (
                classReportRows.map((row) => {
                  const pct = row.totalFee
                    ? Math.round((row.collected / row.totalFee) * 100)
                    : 0;
                  return (
                    <tr key={row.className}>
                      <td className="fees-cell-strong">{row.className}</td>
                      <td>{row.activeStudents}</td>
                      <td>{row.totalStudents}</td>
                      {canViewFees && (
                        <>
                          <td>{formatCurrency(row.totalFee)}</td>
                          <td className="collect-text-green">
                            {formatCurrency(row.collected)}
                          </td>
                          <td className={row.due > 0 ? "collect-text-red" : "collect-text-green"}>
                            {formatCurrency(row.due)}
                          </td>
                          <td>{pct}%</td>
                        </>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
            {classReportRows.length > 0 && (
              <tfoot>
                <tr className="collect-grand-total-row">
                  <td>Grand Total</td>
                  <td>{classReportTotals.activeStudents}</td>
                  <td>{classReportTotals.totalStudents}</td>
                  {canViewFees && (
                    <>
                      <td>{formatCurrency(classReportTotals.totalFee)}</td>
                      <td className="collect-text-green">
                        {formatCurrency(classReportTotals.collected)}
                      </td>
                      <td className="collect-text-red">
                        {formatCurrency(classReportTotals.due)}
                      </td>
                      <td>
                        {classReportTotals.totalFee
                          ? Math.round(
                              (classReportTotals.collected / classReportTotals.totalFee) * 100
                            )
                          : 0}
                        %
                      </td>
                    </>
                  )}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {canViewFees && (
        <section className="dashboard-today-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Today ({todayKey})</span>
              <h3>Today&apos;s Collection</h3>
            </div>
            <Link to="/fees/collections" className="fees-collect-pill">
              All Collections
            </Link>
          </div>
          {feeBreakdown.todayTxns.length === 0 ? (
            <EmptyState text="No payments collected today yet." />
          ) : (
            <div className="responsive-table" style={{ maxHeight: 240, overflow: "auto" }}>
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Fee</th>
                    <th>Mode</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {feeBreakdown.todayTxns.map((tx) => (
                    <tr key={tx.id}>
                      <td className="fees-cell-strong">
                        <Link
                          to={`/fees/${tx.studentId}/${tx.academicYear}`}
                          className="fees-student-link"
                        >
                          {tx.studentName}
                        </Link>
                      </td>
                      <td>{tx.head}</td>
                      <td>{tx.mode}</td>
                      <td className="collect-text-green">{formatCurrency(tx.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="chart-card wide">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Attendance</span>
            <h3>Monthly Trend</h3>
          </div>
          <button className="ghost-button no-print" onClick={exportAttendanceReport} type="button">
            Export CSV
          </button>
        </div>
        {attendanceSeries.some(Boolean) ? (
          <LineChart data={attendanceSeries} color="#16a34a" suffix="%" />
        ) : (
          <EmptyState text="No attendance records." />
        )}
      </section>

      {canViewFees && (
        <section className="chart-card dashboard-chart-half">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Fees</span>
              <h3>Monthly Collection</h3>
            </div>
          </div>
          {revenueSeries.some(Boolean) ? (
            <BarChart data={revenueSeries} />
          ) : (
            <EmptyState text="No fee records." />
          )}
        </section>
      )}

      <section className="activity-panel">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Activity</span>
            <h3>Recent Updates</h3>
          </div>
        </div>
        {activities.map((activity, idx) => (
          <div className="activity-item" key={activity._id || idx}>
            <span />
            <p>
              {activity.action
                ? `${activity.action} in ${activity.module}`
                : activity.title || "Activity recorded"}
            </p>
          </div>
        ))}
        {activities.length === 0 && <EmptyState text="No activity." />}
      </section>
    </div>
  );
}

function downloadCsv(filename, rows) {
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function formatCurrencyDecimal(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value || 0);
}

function formatAmountDecimal(value) {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value || 0);
}

function EmptyState({ text }) {
  return <div className="empty-state">{text}</div>;
}

function LineChart({ data, color, suffix }) {
  if (!data.length) return null;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const points = data
    .map((value, index) => {
      const x = (index / (data.length - 1)) * 100;
      const y = 100 - ((value - min) / (max - min || 1)) * 80 - 10;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="svg-chart">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img">
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="3"
          points={points}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="chart-legend">
        {data.map((value, index) => (
          <span key={index}>
            {value}
            {suffix}
          </span>
        ))}
      </div>
    </div>
  );
}

function BarChart({ data }) {
  if (!data.length) return null;
  const max = Math.max(...data);
  return (
    <div className="bar-chart">
      {data.map((value, index) => (
        <span
          key={index}
          style={{ height: `${max ? (value / max) * 100 : 10}%` }}
          title={`Rs. ${value}`}
        />
      ))}
    </div>
  );
}

export default DashboardPage;
