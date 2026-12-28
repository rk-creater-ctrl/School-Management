import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Download, Printer, ReceiptText } from "lucide-react";
import { Link } from "react-router-dom";
import { feesAPI, transportAPI } from "../api";
import {
  createCollectionSummary,
  formatCurrency,
  getPaidFeeCollectionRows,
  getPaidTransportRows,
} from "../utils/feeReports";

const tabs = [
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
];

const collectionTypes = [
  { id: "total", label: "Total Collection" },
  { id: "tuition", label: "Tuition Fees" },
  { id: "transport", label: "Transport Collection" },
];

const paymentModes = ["All", "Cash", "UPI", "Bank", "Cheque", "Card", "Online"];

function FeeCollectionsPage() {
  const [fees, setFees] = useState([]);
  const [transportFees, setTransportFees] = useState([]);
  const [activeTab, setActiveTab] = useState("weekly");
  const [collectionType, setCollectionType] = useState("total");
  const [modeFilter, setModeFilter] = useState("All");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [status, setStatus] = useState("Loading collections...");

  useEffect(() => {
    Promise.all([feesAPI.getAll(), transportAPI.getFees()])
      .then(([feeRes, transportRes]) => {
        setFees(feeRes.data || []);
        setTransportFees(transportRes.data || []);
        setStatus("");
      })
      .catch(() => setStatus("Collection data unavailable."));
  }, []);

  const paidRows = useMemo(() => getPaidFeeCollectionRows(fees), [fees]);
  const paidTransportRows = useMemo(() => getPaidTransportRows(transportFees), [transportFees]);
  const combinedPaidRows = useMemo(
    () => [...paidRows, ...paidTransportRows].sort((a, b) => new Date(b.paidDate) - new Date(a.paidDate)),
    [paidRows, paidTransportRows]
  );

  const filteredPaidRows = useMemo(() => {
    let rows = filterRowsByCollectionType(combinedPaidRows, collectionType);
    if (modeFilter !== "All") {
      const mLower = modeFilter.toLowerCase();
      rows = rows.filter((row) => String(row.paymentMode || "Cash").toLowerCase().includes(mLower));
    }
    if (fromDate) {
      const fromTs = new Date(`${fromDate}T00:00:00`).getTime();
      rows = rows.filter((row) => new Date(row.paidDate).getTime() >= fromTs);
    }
    if (toDate) {
      const toTs = new Date(`${toDate}T23:59:59`).getTime();
      rows = rows.filter((row) => new Date(row.paidDate).getTime() <= toTs);
    }
    return rows;
  }, [collectionType, combinedPaidRows, fromDate, modeFilter, toDate]);

  const summary = useMemo(() => createCollectionSummary(filteredPaidRows), [filteredPaidRows]);
  const activeRows = summary[activeTab] || [];

  const modeTotals = useMemo(() => {
    let cash = 0;
    let upiOnline = 0;
    let bankCheque = 0;
    let total = 0;
    for (const row of filteredPaidRows) {
      const amt = Number(row.amount || 0);
      total += amt;
      const mode = String(row.paymentMode || "Cash").toLowerCase();
      if (mode.includes("upi") || mode.includes("online") || mode.includes("qr") || mode.includes("card")) {
        upiOnline += amt;
      } else if (mode.includes("bank") || mode.includes("cheque") || mode.includes("neft") || mode.includes("rtgs")) {
        bankCheque += amt;
      } else {
        cash += amt;
      }
    }
    return { cash, upiOnline, bankCheque, total };
  }, [filteredPaidRows]);

  const totalCollection = combinedPaidRows.reduce((sum, row) => sum + row.amount, 0);
  const tuitionCollection = paidRows.filter((row) => row.source === "Tuition").reduce((sum, row) => sum + row.amount, 0);
  const transportCollection = paidTransportRows.reduce((sum, row) => sum + row.amount, 0);

  function exportCollections() {
    const rows = [
      ["Receipt No", "Source", "Student", "Class", "Academic Year", "Fee", "Period", "Base Amount", "Concession", "Late Fee", "Amount", "Payment Mode", "Paid Date"],
      ...filteredPaidRows.map((row) => [
        row.receiptNo,
        row.source || "",
        row.studentName || "",
        row.className || "",
        row.academicYear || "",
        row.label || "",
        row.period || "",
        row.baseAmount || row.amount,
        row.concessionAmount || 0,
        row.lateFeeAmount || 0,
        row.amount,
        row.paymentMode || "",
        row.paidDate ? new Date(row.paidDate).toLocaleDateString("en-IN") : "",
      ]),
    ];
    downloadCsv("fee-collections.csv", rows);
  }

  return (
    <div className="collections-page">
      <section className="module-hero no-print">
        <div>
          <span className="eyebrow">Fees</span>
          <h2>Collection Reports</h2>
          <p>Track total, tuition, transport, Cash/UPI/Bank splits, and date-range ledgers.</p>
        </div>
        <div className="module-actions">
          <button className="secondary-button" onClick={exportCollections}><Download size={18} /> Export CSV</button>
          <button className="primary-button" onClick={() => window.print()}><Printer size={18} /> Print Report</button>
        </div>
      </section>

      {status && <div className="inline-alert">{status}</div>}

      <section className="stats-grid compact collection-summary-grid">
        <article className="metric-card">
          <div className="metric-icon"><ReceiptText size={20} /></div>
          <span>Total Collection</span>
          <strong>{formatCurrency(totalCollection)}</strong>
          <small>{combinedPaidRows.length} paid entries</small>
        </article>
        <article className="metric-card">
          <div className="metric-icon"><ReceiptText size={20} /></div>
          <span>Tuition Fees</span>
          <strong>{formatCurrency(tuitionCollection)}</strong>
          <small>{paidRows.filter((row) => row.source === "Tuition").length} tuition payments</small>
        </article>
        <article className="metric-card">
          <div className="metric-icon"><ReceiptText size={20} /></div>
          <span>Transport Collection</span>
          <strong>{formatCurrency(transportCollection)}</strong>
          <small>{paidTransportRows.length} transport payments</small>
        </article>
        <article className="metric-card">
          <div className="metric-icon"><CalendarDays size={20} /></div>
          <span>This Month</span>
          <strong>{formatCurrency(currentMonthCollection(combinedPaidRows))}</strong>
          <small>Current calendar month</small>
        </article>
      </section>

      <section className="fees-search-card no-print">
        <div className="erp-filter-bar">
          <label className="fees-light-field" style={{ maxWidth: 180 }}>
            <span>From Date</span>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label className="fees-light-field" style={{ maxWidth: 180 }}>
            <span>To Date</span>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
          <label className="fees-light-field" style={{ maxWidth: 180 }}>
            <span>Payment Mode</span>
            <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
              {paymentModes.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </label>
          {(fromDate || toDate || modeFilter !== "All") && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setFromDate("");
                setToDate("");
                setModeFilter("All");
              }}
            >
              Reset Filters
            </button>
          )}
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
          <span className="dashboard-meta-chip">
            Filtered Total: <strong>{formatCurrency(modeTotals.total)}</strong> ({filteredPaidRows.length} receipts)
          </span>
          <span className="dashboard-meta-chip muted">
            Cash: <strong>{formatCurrency(modeTotals.cash)}</strong>
          </span>
          <span className="dashboard-meta-chip muted">
            UPI / Online / Card: <strong>{formatCurrency(modeTotals.upiOnline)}</strong>
          </span>
          <span className="dashboard-meta-chip muted">
            Bank / Cheque: <strong>{formatCurrency(modeTotals.bankCheque)}</strong>
          </span>
        </div>
      </section>

      <section className="chart-card wide">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Collection</span>
            <h3>{collectionTypes.find((item) => item.id === collectionType)?.label} - {tabs.find((tab) => tab.id === activeTab)?.label}</h3>
          </div>
          <div className="report-tabs collection-type-tabs">
            {collectionTypes.map((item) => (
              <button className={collectionType === item.id ? "active" : ""} key={item.id} onClick={() => setCollectionType(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <div className="report-tabs">
            {tabs.map((tab) => (
              <button className={activeTab === tab.id ? "active" : ""} key={tab.id} onClick={() => setActiveTab(tab.id)}>
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="collection-grid">
          {activeRows.map((row) => (
            <article className="collection-card" key={row.label}>
              <span>{row.label}</span>
              <strong>{formatCurrency(row.amount)}</strong>
              <small>{row.count} payments</small>
            </article>
          ))}
          {activeRows.length === 0 && <div className="empty-state">No collection entries.</div>}
        </div>
      </section>

      <section className="chart-card wide">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Ledger</span>
            <h3>{collectionTypes.find((item) => item.id === collectionType)?.label} Paid Entries</h3>
          </div>
        </div>
        <div className="responsive-table">
          <table>
            <thead>
              <tr>
                <th>Receipt</th>
                <th>Source</th>
                <th>Student</th>
                <th>Class</th>
                <th>Fee</th>
                <th>Period</th>
                <th>Base</th>
                <th>Concession</th>
                <th>Late Fee</th>
                <th>Amount</th>
                <th>Mode</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {filteredPaidRows.map((row) => (
                <tr key={row.id}>
                  <td>{row.receiptNo}</td>
                  <td>{row.source}</td>
                  <td>
                    {row.source === "Transport" ? (
                      <Link to={`/modules/transport/vehicles/${row.vehicleId}/students/${row.studentId}?year=${encodeURIComponent(row.academicYear)}`}>
                        {row.studentName || "-"}
                      </Link>
                    ) : (
                      <Link to={`/fees/${row.studentId}/${row.academicYear}`}>{row.studentName || "-"}</Link>
                    )}
                  </td>
                  <td>{row.className || "-"}</td>
                  <td>{row.label}</td>
                  <td>{row.period}</td>
                  <td>{formatCurrency(row.baseAmount || row.amount)}</td>
                  <td>{row.concessionAmount ? formatCurrency(row.concessionAmount) : "-"}</td>
                  <td>{row.lateFeeAmount ? formatCurrency(row.lateFeeAmount) : "-"}</td>
                  <td>{formatCurrency(row.amount)}</td>
                  <td>{row.paymentMode || "-"}</td>
                  <td>{new Date(row.paidDate).toLocaleDateString("en-IN")}</td>
                </tr>
              ))}
              {filteredPaidRows.length === 0 && (
                <tr>
                  <td colSpan="12">No paid fee entries.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function filterRowsByCollectionType(rows, collectionType) {
  if (collectionType === "tuition") return rows.filter((row) => row.source === "Tuition");
  if (collectionType === "transport") return rows.filter((row) => row.source === "Transport");
  return rows;
}

function currentMonthCollection(rows) {
  const now = new Date();
  return rows.reduce((sum, row) => {
    const date = new Date(row.paidDate);
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear()
      ? sum + row.amount
      : sum;
  }, 0);
}

function downloadCsv(filename, rows) {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default FeeCollectionsPage;
