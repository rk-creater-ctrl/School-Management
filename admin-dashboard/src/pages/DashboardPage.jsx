import { createElement, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Bell,
  Bus,
  Calendar,
  CheckCircle2,
  CircleDollarSign,
  FileDown,
  Globe2,
  GraduationCap,
  IndianRupee,
  Package,
  Printer,
  ReceiptText,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { erpAPI, feesAPI, studentsAPI, transportAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";
import { getCurrentAcademicYear } from "../utils/academicYear";

const commandActions = [
  { label: "Collect Fees", path: "/fees", icon: IndianRupee, roles: ["fees.view"] },
  { label: "Students", path: "/students", icon: GraduationCap, roles: ["students.view"] },
  { label: "Staff", path: "/staff", icon: Users, roles: ["staff.view"] },
  { label: "Website Leads", path: "/website-leads", icon: Globe2, roles: ["website_leads.view"] },
  { label: "Fee Collections", path: "/fees/collections", icon: ReceiptText, roles: ["fees.manage"] },
  { label: "Expenses", path: "/expenses/add", icon: Wallet, roles: ["fees.view"] },
  { label: "Transport", path: "/modules/transport", icon: Bus, roles: ["transport.view"] },
  { label: "Inventory", path: "/modules/inventory", icon: Package, roles: ["inventory.view"] },
  { label: "Notifications", path: "/notifications", icon: Bell, roles: ["notifications.view"] },
];

function DashboardPage() {
  const navigate = useNavigate();
  const currentUser = getStoredUser();
  const canViewFees = canUseRole(["fees.view"], currentUser);
  const activeYear = getCurrentAcademicYear();

  const [analytics, setAnalytics] = useState(null);
  const [students, setStudents] = useState([]);
  const [fees, setFees] = useState([]);
  const [transportFees, setTransportFees] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [dataStatus, setDataStatus] = useState("Syncing...");

  useEffect(() => {
    let active = true;
    Promise.all([
      studentsAPI.getAll().catch(() => ({ data: [] })),
      erpAPI.analytics(),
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
  }, [canViewFees]);

  const now = new Date();
  const todayKey = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  const monthPrefix = todayKey.slice(0, 7);

  // Compute live fee totals, today's collection, current month collection, and today's transactions
  const feeBreakdown = useMemo(() => {
    let totalExpected = 0;
    let totalCollection = 0;
    let totalDue = 0;
    let currentSessionCollection = 0;
    let currentMonthCollection = 0;
    let todayCollection = 0;
    const todayTxns = [];

    const collectPayments = (plan, label, entry) => {
      const payments = Array.isArray(entry?.payments) ? entry.payments : [];
      if (payments.length > 0) {
        for (const p of payments) {
          const amt = Number(p.amount || 0);
          if (!amt || !p.paidDate) continue;
          const d = new Date(p.paidDate);
          if (Number.isNaN(d.getTime())) continue;
          const localKey = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 10);
          if (localKey === todayKey) {
            todayCollection += amt;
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
        const d = new Date(entry.paidDate);
        if (!Number.isNaN(d.getTime()) && amt > 0) {
          const localKey = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 10);
          if (localKey === todayKey) {
            todayCollection += amt;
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
      totalExpected += Number(plan.totalFee || 0);
      totalCollection += Number(plan.paidAmount || 0);
      totalDue += Number(plan.dueAmount || 0);
      if (plan.academicYear === activeYear) {
        currentSessionCollection += Number(plan.paidAmount || 0);
      }

      for (const item of plan.items || []) {
        if (item.mode === "MONTHLY") {
          for (const m of item.months || []) {
            collectPayments(plan, `${item.label} (${m.name})`, m);
          }
        } else {
          collectPayments(plan, item.label || "Fee", item);
        }
      }
    }

    for (const tf of transportFees) {
      totalExpected += Number(tf.totalFee || 0);
      totalCollection += Number(tf.paidAmount || 0);
      totalDue += Number(tf.dueAmount || 0);
      if (tf.academicYear === activeYear) {
        currentSessionCollection += Number(tf.paidAmount || 0);
      }
      for (const m of tf.months || []) {
        if (m.status === "Paid" && m.paidDate) {
          const amt = Number(m.amount || 0) + Number(m.lateFeePaidAmount || 0);
          const d = new Date(m.paidDate);
          if (!Number.isNaN(d.getTime()) && amt > 0) {
            const localKey = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
              .toISOString()
              .slice(0, 10);
            if (localKey === todayKey) {
              todayCollection += amt;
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

    return {
      totalExpected: totalExpected || Number(analytics?.totals?.totalFee || 0),
      totalCollection: totalCollection || Number(analytics?.totals?.paidAmount || 0),
      totalDue: totalDue || Number(analytics?.totals?.dueAmount || 0),
      currentSessionCollection,
      currentMonthCollection:
        currentMonthCollection || Number(analytics?.totals?.currentMonthCollection || 0),
      todayCollection: todayCollection || Number(analytics?.totals?.todayCollection || 0),
      todayTxns,
    };
  }, [activeYear, analytics, fees, monthPrefix, todayKey, transportFees]);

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
  const campusHealth = attendanceSeries.length
    ? Math.round(attendanceSeries.reduce((sum, value) => sum + value, 0) / attendanceSeries.length)
    : 0;
  const activities = analytics?.activities || [];

  const activeStudentsCount =
    students.length > 0
      ? students.filter(
          (s) => !["disabled", "inactive"].includes(String(s.status || "").toLowerCase())
        ).length
      : Number(analytics?.totals?.activeStudents ?? analytics?.totals?.students ?? 0);
  const disabledStudentsCount =
    students.length > 0
      ? Math.max(0, students.length - activeStudentsCount)
      : Number(analytics?.totals?.disabledStudents ?? 0);
  const classesCount =
    students.length > 0
      ? new Set(students.map((s) => s.className).filter(Boolean)).size
      : Number(analytics?.totals?.classes || 0);

  const financialCards = canViewFees
    ? [
        {
          label: "Today's Collection",
          value: formatCurrency(feeBreakdown.todayCollection),
          delta: `${feeBreakdown.todayTxns.length} receipts today`,
          icon: IndianRupee,
          tone: "green",
        },
        {
          label: "Current Collection (This Month)",
          value: formatCurrency(feeBreakdown.currentMonthCollection),
          delta: `Session (${activeYear}): ${formatCurrency(feeBreakdown.currentSessionCollection)}`,
          icon: Calendar,
          tone: "blue",
        },
        {
          label: "Total Collection",
          value: formatCurrency(feeBreakdown.totalCollection),
          delta: `Out of ${formatCurrency(feeBreakdown.totalExpected)} billed`,
          icon: CircleDollarSign,
          tone: "purple",
        },
        {
          label: "Total Due / Balance",
          value: formatCurrency(feeBreakdown.totalDue),
          delta: `${fees.length + transportFees.length} fee plans tracked`,
          icon: AlertCircle,
          tone: "rose",
        },
      ]
    : [];

  const operationalCards = [
    ...(canViewFees
      ? [
          {
            label: "Total Fee Expected",
            value: formatCurrency(feeBreakdown.totalExpected),
            delta: "Tuition + Exam + Transport",
            icon: ReceiptText,
            tone: "blue",
          },
          {
            label: "Total Expenses",
            value: formatCurrency(totalExpenses),
            delta: `Net: ${formatCurrency(feeBreakdown.totalCollection - totalExpenses)}`,
            icon: Wallet,
            tone: "amber",
          },
        ]
      : []),
    {
      label: "Students",
      value: activeStudentsCount.toLocaleString(),
      delta: `${disabledStudentsCount} disabled • ${classesCount} classes`,
      icon: GraduationCap,
      tone: "green",
    },
    {
      label: "Attendance & Staff",
      value: `${campusHealth}%`,
      delta: `${analytics?.totals?.teachers || 0} teachers • ${analytics?.totals?.admissionsCount || 0} enquiries`,
      icon: CheckCircle2,
      tone: "amber",
    },
  ];

  const visibleCommands = commandActions.filter((item) => canUseRole(item.roles, currentUser));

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
      <section className="dashboard-command no-print">
        <div className="command-title">
          <span className="eyebrow">Dashboard • {activeYear}</span>
          <h2>School Control Panel</h2>
        </div>
        <div className="command-actions">
          {visibleCommands.map((item) => (
            <button
              className="command-button"
              key={item.label}
              type="button"
              onClick={() => navigate(item.path)}
            >
              {createElement(item.icon, { size: 18 })}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </section>

      {dataStatus && <div className="inline-alert dashboard-alert">{dataStatus}</div>}

      {financialCards.length > 0 && (
        <section className="dashboard-kpi-grid">
          {financialCards.map((card) => (
            <article className={`metric-card tone-${card.tone}`} key={card.label}>
              <div className="metric-icon">{createElement(card.icon, { size: 20 })}</div>
              <span>{card.label}</span>
              <strong>{card.value}</strong>
              <small>
                <TrendingUp size={14} /> {card.delta}
              </small>
            </article>
          ))}
        </section>
      )}

      <section className="dashboard-kpi-grid">
        {operationalCards.map((card) => (
          <article className={`metric-card tone-${card.tone}`} key={card.label}>
            <div className="metric-icon">{createElement(card.icon, { size: 20 })}</div>
            <span>{card.label}</span>
            <strong>{card.value}</strong>
            <small>
              <TrendingUp size={14} /> {card.delta}
            </small>
          </article>
        ))}
      </section>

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
        <section className="chart-card">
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
