import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Check, FileDown, MessageCircle, Plus, Printer, Trash2, X } from "lucide-react";
import { erpAPI, staffDirectoryAPI, studentsAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";
import { getSchoolNameForClass, getSchoolLogoForClass, resolveMediaUrl } from "../utils/branding";
import { mergeClassOptions } from "../utils/classes";
import { formatCurrency } from "../utils/feeReports";

const erpModuleSections = {
  reception: {
    module: "reception",
    title: "Reception — Visitor & Call Register",
    groupLabel: "Purpose / Visitor Type",
    amountLabel: "",
  },
  leave: {
    module: "leave",
    title: "Leave Requests & Approvals",
    groupLabel: "Applicant Role (Student / Staff)",
    amountLabel: "",
  },
  timetable: {
    module: "timetable",
    title: "Class Timetable & Period Schedule",
    groupLabel: "Class & Section",
    amountLabel: "",
  },
  communicate: {
    module: "communication",
    title: "Send SMS / Alerts & Broadcast Log",
    groupLabel: "Target Audience",
    amountLabel: "",
  },
  expenses: {
    module: "expenses",
    title: "School Expenses & Daily Cashbook",
    groupLabel: "Expense Category",
    amountLabel: "Amount (₹)",
  },
  hostel: {
    module: "hostel",
    title: "Hostel Rooms & Boarders",
    groupLabel: "Room No / Wing",
    amountLabel: "Monthly Fee (₹)",
  },
};

function OperationsHubPage({ mode = "erp" }) {
  const { section = "reception", reportType = "summary" } = useParams();
  const [searchParams] = useSearchParams();
  const currentUser = getStoredUser();

  const [students, setStudents] = useState([]);
  const [staff, setStaff] = useState([]);
  const [records, setRecords] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [schoolSettings, setSchoolSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  // Filters for ID cards / reports
  const [selectedClass, setSelectedClass] = useState("");
  const [idModeOverride, setIdModeOverride] = useState("");
  const idMode = idModeOverride || (searchParams.get("type") === "staff" ? "staff" : "student");

  // Entry form for ERP modules
  const [entryForm, setEntryForm] = useState({
    title: "",
    groupName: "",
    ownerName: "",
    date: new Date().toISOString().slice(0, 10),
    amount: "",
    note: "",
    extra: "",
  });

  const activeConfig = erpModuleSections[section] || erpModuleSections.reception;

  const fetchHubData = useCallback(async () => {
    const isIdCards = mode === "erp" && section === "id-cards";
    const isReport = mode === "reports";

    if (isIdCards || isReport) {
      const [studentsRes, staffRes, settingsRes, analyticsRes] = await Promise.all([
        studentsAPI.getAll().catch(() => ({ data: [] })),
        staffDirectoryAPI.getAll().catch(() => ({ data: [] })),
        erpAPI.list("schoolSettings").catch(() => ({ data: [] })),
        isReport ? erpAPI.analytics().catch(() => ({ data: null })) : Promise.resolve({ data: null }),
      ]);
      return {
        students: studentsRes.data || [],
        staff: staffRes.data || [],
        settings: settingsRes.data?.[0]?.payload || {},
        analytics: analyticsRes?.data || null,
        records: [],
      };
    }

    const [recRes, studentsRes] = await Promise.all([
      erpAPI.list(activeConfig.module).catch(() => ({ data: [] })),
      section === "communicate"
        ? studentsAPI.getAll().catch(() => ({ data: [] }))
        : Promise.resolve({ data: [] }),
    ]);

    return {
      records: recRes.data || [],
      students: studentsRes.data || [],
      staff: [],
      settings: {},
      analytics: null,
    };
  }, [activeConfig.module, mode, section]);

  useEffect(() => {
    let active = true;
    fetchHubData()
      .then((data) => {
        if (!active) return;
        setRecords(data.records);
        setStudents(data.students);
        setStaff(data.staff);
        setSchoolSettings(data.settings);
        setAnalytics(data.analytics);
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(err.response?.data?.error || "Failed to load module records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchHubData]);

  async function reloadRecords() {
    const data = await fetchHubData();
    setRecords(data.records);
  }

  const canManageSection = useMemo(() => {
    if (currentUser?.role === "superadmin") return true;
    if (section === "expenses") return canUseRole(["fees.manage"], currentUser);
    if (section === "leave") return canUseRole(["attendance.manage", "staff_attendance.manage"], currentUser);
    if (section === "timetable") return canUseRole(["classes.manage", "teachers.manage"], currentUser);
    if (section === "communicate") return canUseRole(["notices.manage"], currentUser);
    return canUseRole(["admissions.manage"], currentUser);
  }, [currentUser, section]);

  async function handleCreateEntry(event) {
    event.preventDefault();
    if (!entryForm.title.trim()) return;
    try {
      setSaving(true);
      setError("");
      await erpAPI.create(activeConfig.module, {
        title: entryForm.title.trim(),
        groupName: entryForm.groupName.trim(),
        ownerName: entryForm.ownerName.trim() || currentUser?.name || "",
        status: section === "leave" ? "Pending" : section === "communicate" ? "Sent" : "Active",
        note: entryForm.note.trim(),
        payload: {
          date: entryForm.date,
          amount: Number(entryForm.amount || 0),
          extra: entryForm.extra.trim(),
        },
      });
      setEntryForm({
        title: "",
        groupName: "",
        ownerName: "",
        date: new Date().toISOString().slice(0, 10),
        amount: "",
        note: "",
        extra: "",
      });
      setStatusMessage("Entry saved.");
      await reloadRecords();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save entry.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateStatus(id, nextStatus) {
    try {
      setSaving(true);
      await erpAPI.update(activeConfig.module, id, { status: nextStatus });
      await reloadRecords();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update status.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEntry(id) {
    try {
      setSaving(true);
      await erpAPI.remove(activeConfig.module, id);
      await reloadRecords();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to delete entry.");
    } finally {
      setSaving(false);
    }
  }

  const classOptions = useMemo(
    () => mergeClassOptions([], students),
    [students]
  );

  const classStrengthRows = useMemo(() => {
    const map = new Map();
    for (const s of students) {
      const key = `${s.className || "Unassigned"}|||${s.section || "-"}`;
      if (!map.has(key)) {
        map.set(key, {
          className: s.className || "Unassigned",
          section: s.section || "-",
          total: 0,
          boys: 0,
          girls: 0,
          rte: 0,
        });
      }
      const row = map.get(key);
      row.total += 1;
      const g = String(s.gender || "").toLowerCase();
      if (g === "male" || g === "boy") row.boys += 1;
      if (g === "female" || g === "girl") row.girls += 1;
      if (s.rte === true || String(s.rte || "").toLowerCase() === "yes") row.rte += 1;
    }
    return Array.from(map.values()).sort((a, b) =>
      a.className.localeCompare(b.className, undefined, { numeric: true, sensitivity: "base" })
    );
  }, [students]);

  function exportStrengthCsv() {
    const headers = ["Class", "Section", "Total Students", "Boys", "Girls", "RTE"];
    const lines = [
      headers.join(","),
      ...classStrengthRows.map((r) =>
        [r.className, r.section, r.total, r.boys, r.girls, r.rte].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "student-strength-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  /* ---------- Render Reports ---------- */
  if (mode === "reports") {
    return (
      <div className="erp-tools-shell">
        <div className="fees-page-top no-print">
          <div>
            <h2 style={{ margin: 0, color: "#0b1f44" }}>
              {reportType === "attendance"
                ? "Attendance Summary Report"
                : "Student Strength & School Summary"}
            </h2>
          </div>
          <div className="fees-page-top-actions">
            {reportType !== "attendance" && (
              <button type="button" className="secondary-button" onClick={exportStrengthCsv}>
                <FileDown size={14} /> Export CSV
              </button>
            )}
            <button type="button" className="fees-purple-btn" onClick={() => window.print()}>
              <Printer size={14} /> Print Report
            </button>
          </div>
        </div>

        {reportType === "attendance" ? (
          <section className="fees-results-card">
            <h3 style={{ margin: "0 0 12px" }}>Monthly Attendance Percentage</h3>
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Average Attendance %</th>
                  </tr>
                </thead>
                <tbody>
                  {(analytics?.charts?.attendance || []).map((row) => (
                    <tr key={row.label}>
                      <td className="fees-cell-strong">{row.label}</td>
                      <td>{row.value}%</td>
                    </tr>
                  ))}
                  {(!analytics?.charts?.attendance ||
                    analytics.charts.attendance.length === 0) && (
                    <tr>
                      <td colSpan={2} className="collect-empty-cell">
                        {loading ? "Loading attendance summary..." : "No attendance data recorded."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="fees-results-card">
            <h3 style={{ margin: "0 0 12px" }}>
              Class &amp; Section Wise Student Strength ({students.length} total)
            </h3>
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Section</th>
                    <th>Boys</th>
                    <th>Girls</th>
                    <th>RTE</th>
                    <th>Total Students</th>
                  </tr>
                </thead>
                <tbody>
                  {classStrengthRows.map((row) => (
                    <tr key={`${row.className}-${row.section}`}>
                      <td className="fees-cell-strong">{row.className}</td>
                      <td>{row.section}</td>
                      <td>{row.boys}</td>
                      <td>{row.girls}</td>
                      <td>{row.rte}</td>
                      <td className="fees-cell-strong">{row.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    );
  }

  /* ---------- Render ID Cards ---------- */
  if (section === "id-cards") {
    const filteredCards =
      idMode === "student"
        ? (selectedClass ? students.filter((s) => s.className === selectedClass) : students).slice(0, 48)
        : staff;

    return (
      <div className="erp-tools-shell">
        <section className="fees-search-card no-print">
          <div className="erp-filter-bar">
            <label className="fees-light-field">
              <span>Card Type</span>
              <select value={idMode} onChange={(e) => setIdModeOverride(e.target.value)}>
                <option value="student">Student ID Cards</option>
                <option value="staff">Staff ID Cards</option>
              </select>
            </label>

            {idMode === "student" && (
              <label className="fees-light-field">
                <span>Filter Class</span>
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                >
                  <option value="">All Classes</option>
                  {classOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              className="fees-purple-btn"
              onClick={() => window.print()}
            >
              <Printer size={14} /> Print ID Cards
            </button>
          </div>
        </section>

        <section className="erp-id-card-grid">
          {filteredCards.map((person) => {
            const isStudent = idMode === "student";
            const schoolName = isStudent
              ? getSchoolNameForClass(schoolSettings, person.className)
              : schoolSettings?.schoolName || "SAVVY MOTHER INTERNATIONAL SCHOOL";
            const logoUrl = resolveMediaUrl(
              getSchoolLogoForClass(schoolSettings, isStudent ? person.className : "10th") ||
                schoolSettings?.logoUrl ||
                ""
            );
            const photoUrl = resolveMediaUrl(
              isStudent ? person.photoUrl || "" : person.profilePhotoUrl || ""
            );

            return (
              <article key={person._id || person.id} className="erp-id-card">
                <header className="erp-id-card-head">
                  {logoUrl && <img src={logoUrl} alt="" className="erp-id-logo" />}
                  <div>
                    <h4>{schoolName}</h4>
                    <span>{isStudent ? "STUDENT IDENTITY CARD" : "STAFF IDENTITY CARD"}</span>
                  </div>
                </header>
                <div className="erp-id-card-body">
                  <div className="erp-id-photo">
                    {photoUrl ? (
                      <img src={photoUrl} alt={person.name} />
                    ) : (
                      <span>{String(person.name || "ID").slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="erp-id-details">
                    <strong>{person.name}</strong>
                    {isStudent ? (
                      <>
                        <span>
                          Class: {person.className || "-"}{" "}
                          {person.section ? `(${person.section})` : ""}
                        </span>
                        <span>Adm No: {person.admissionNo || "-"}</span>
                        <span>Father: {person.fatherName || "-"}</span>
                        <span>Mobile: {person.mobileNo || "-"}</span>
                      </>
                    ) : (
                      <>
                        <span>Role: {person.designation || person.role}</span>
                        <span>Emp Code: {person.employeeCode || "-"}</span>
                        <span>Phone: {person.phone || "-"}</span>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    );
  }

  /* ---------- Render Generic Simple Operational Section ---------- */
  const totalAmount = records.reduce(
    (sum, r) => sum + Number(r.payload?.amount || 0),
    0
  );

  return (
    <div className="erp-tools-shell">
      <div className="fees-page-top no-print">
        <div>
          <h2 style={{ margin: 0, color: "#0b1f44" }}>{activeConfig.title}</h2>
        </div>
        {activeConfig.amountLabel && (
          <div style={{ color: "#0f2744", fontWeight: 700, fontSize: 15 }}>
            Total: {formatCurrency(totalAmount)}
          </div>
        )}
      </div>

      {error && <div className="inline-alert">{error}</div>}
      {statusMessage && <div className="inline-success">{statusMessage}</div>}

      {canManageSection && (
        <section className="fees-search-card no-print">
          <form className="erp-inline-form" onSubmit={handleCreateEntry}>
            <label className="fees-light-field">
              <span>
                {section === "expenses"
                  ? "Expense Item *"
                  : section === "leave"
                  ? "Applicant Name & Leave Reason *"
                  : section === "timetable"
                  ? "Subject & Period Time *"
                  : section === "communicate"
                  ? "Message Title / Subject *"
                  : section === "hostel"
                  ? "Student / Boarder Name *"
                  : "Visitor / Caller Name *"}
              </span>
              <input
                type="text"
                required
                value={entryForm.title}
                onChange={(e) =>
                  setEntryForm((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="Enter title..."
              />
            </label>

            <label className="fees-light-field">
              <span>{activeConfig.groupLabel}</span>
              {section === "timetable" ? (
                <select
                  value={entryForm.groupName}
                  onChange={(e) =>
                    setEntryForm((prev) => ({ ...prev, groupName: e.target.value }))
                  }
                >
                  <option value="">Select Class</option>
                  {classOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={entryForm.groupName}
                  onChange={(e) =>
                    setEntryForm((prev) => ({ ...prev, groupName: e.target.value }))
                  }
                  placeholder={
                    section === "expenses"
                      ? "Stationery / Fuel / Maintenance"
                      : "Optional group"
                  }
                />
              )}
            </label>

            <label className="fees-light-field">
              <span>Date</span>
              <input
                type="date"
                value={entryForm.date}
                onChange={(e) =>
                  setEntryForm((prev) => ({ ...prev, date: e.target.value }))
                }
              />
            </label>

            {activeConfig.amountLabel && (
              <label className="fees-light-field">
                <span>{activeConfig.amountLabel}</span>
                <input
                  type="number"
                  min="0"
                  value={entryForm.amount}
                  onChange={(e) =>
                    setEntryForm((prev) => ({ ...prev, amount: e.target.value }))
                  }
                  placeholder="0"
                />
              </label>
            )}

            <label className="fees-light-field">
              <span>Details / Phone / Note</span>
              <input
                type="text"
                value={entryForm.note}
                onChange={(e) =>
                  setEntryForm((prev) => ({ ...prev, note: e.target.value }))
                }
                placeholder="Message, mobile, or payment mode..."
              />
            </label>

              <button type="submit" className="fees-purple-btn" disabled={saving}>
              <Plus size={14} /> Add Entry
            </button>
            {section === "communicate" && (
              <button
                type="button"
                className="primary-button"
                disabled={saving || students.length === 0}
                onClick={async () => {
                  const pool = selectedClass
                    ? students.filter((s) => s.className === selectedClass)
                    : students;
                  const phones = pool
                    .map((s) => String(s.mobileNo || s.mobile || "").replace(/\D/g, ""))
                    .filter((p) => p.length >= 10);
                  const msg = entryForm.note.trim() || entryForm.title.trim();
                  if (!phones.length || !msg) {
                    setError("Enter a message and ensure students in the selected class have mobile numbers.");
                    return;
                  }
                  try {
                    setSaving(true);
                    setError("");
                    const res = await erpAPI.sendSms({
                      phones,
                      message: msg,
                      audience: selectedClass || "All Classes",
                      title: entryForm.title.trim() || "SMS Broadcast",
                    });
                    setStatusMessage(`SMS sent to ${res.data?.count || phones.length} numbers via Fast2SMS.`);
                    await reloadRecords();
                  } catch (err) {
                    setError(err.response?.data?.error || "Failed to send SMS.");
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                Send Live SMS ({(selectedClass ? students.filter((s) => s.className === selectedClass) : students).filter((s) => String(s.mobileNo || "").replace(/\D/g, "").length >= 10).length})
              </button>
            )}
          </form>
        </section>
      )}

      {section === "communicate" && students.length > 0 && (
        <section className="fees-search-card no-print">
          <div className="erp-filter-bar">
            <strong style={{ color: "#0f172a", fontSize: 13.5 }}>
              Quick Parent WhatsApp Broadcast ({students.length} students loaded)
            </strong>
            <label className="fees-light-field" style={{ maxWidth: 240 }}>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
              >
                <option value="">All Classes</option>
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="responsive-table" style={{ maxHeight: 220, overflow: "auto", marginTop: 10 }}>
            <table className="fees-purple-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Class</th>
                  <th>Mobile</th>
                  <th>Quick Send</th>
                </tr>
              </thead>
              <tbody>
                {(selectedClass ? students.filter((s) => s.className === selectedClass) : students)
                  .slice(0, 40)
                  .map((s) => {
                    const digits = String(s.mobileNo || "").replace(/\D/g, "");
                    const msg = entryForm.note.trim() || `Notice from School Office regarding ${s.name}.`;
                    return (
                      <tr key={s._id}>
                        <td className="fees-cell-strong">{s.name}</td>
                        <td>{s.className}</td>
                        <td>{s.mobileNo || "-"}</td>
                        <td>
                          {digits ? (
                            <a
                              href={`https://wa.me/91${digits.slice(-10)}?text=${encodeURIComponent(msg)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="collect-row-pay-btn"
                              style={{ textDecoration: "none" }}
                            >
                              <MessageCircle size={13} /> WhatsApp
                            </a>
                          ) : (
                            "-"
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="fees-results-card">
        <div className="responsive-table">
          <table className="fees-purple-table">
            <thead>
              <tr>
                <th>Title / Description</th>
                <th>{activeConfig.groupLabel}</th>
                <th>Date</th>
                {activeConfig.amountLabel && <th>{activeConfig.amountLabel}</th>}
                <th>Details / Note</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="collect-empty-cell">
                    Loading...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="collect-empty-cell">
                    No records added yet. Use the quick form above to add one.
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr key={rec._id}>
                    <td className="fees-cell-strong">{rec.title}</td>
                    <td>{rec.groupName || "-"}</td>
                    <td>{rec.payload?.date || String(rec.createdAt || "").slice(0, 10) || "-"}</td>
                    {activeConfig.amountLabel && (
                      <td>{formatCurrency(rec.payload?.amount || 0)}</td>
                    )}
                    <td>{rec.note || "-"}</td>
                    <td>
                      <span
                        className={`collect-status-pill ${
                          rec.status === "Rejected"
                            ? "pending"
                            : rec.status === "Approved" || rec.status === "Sent" || rec.status === "Active"
                            ? "paid"
                            : "partial"
                        }`}
                      >
                        {rec.status || "Active"}
                      </span>
                    </td>
                    <td>
                      {canManageSection && (
                        <div className="collect-row-actions">
                          {section === "leave" && (
                            <>
                              <button
                                type="button"
                                className="collect-row-pay-btn"
                                title="Approve"
                                onClick={() => handleUpdateStatus(rec._id, "Approved")}
                              >
                                <Check size={13} />
                              </button>
                              <button
                                type="button"
                                className="collect-row-revert-btn"
                                title="Reject"
                                onClick={() => handleUpdateStatus(rec._id, "Rejected")}
                              >
                                <X size={13} />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="collect-row-revert-btn"
                            title="Delete"
                            onClick={() => handleDeleteEntry(rec._id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default OperationsHubPage;
