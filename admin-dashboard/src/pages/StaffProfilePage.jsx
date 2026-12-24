import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Ban,
  Check,
  Edit3,
  KeyRound,
  Plus,
  Printer,
  RotateCcw,
  Save,
  UserRound,
  X,
} from "lucide-react";
import { authAPI, erpAPI, staffDirectoryAPI, staffPayrollAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";
import { resolveMediaUrl } from "../utils/branding";
import { formatCurrency } from "../utils/feeReports";

const staffProfileTabs = [
  { id: "profile", label: "Profile" },
  { id: "payroll", label: "Payroll" },
  { id: "advance", label: "Advance Salary" },
  { id: "leaves", label: "Leaves" },
  { id: "attendance", label: "Attendance" },
  { id: "timeline", label: "Timeline" },
];

const monthNamesShort = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function StaffProfilePage() {
  const { id } = useParams();
  const currentUser = getStoredUser();
  const canEdit = canUseRole(["staff.edit", "staff.manage"], currentUser);
  const canEditPassword = canUseRole(["users.manage", "staff.manage"], currentUser);

  const [activeTab, setActiveTab] = useState("profile");
  const [staff, setStaff] = useState(null);
  const [payrollData, setPayrollData] = useState(null);
  const [advances, setAdvances] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [timelineData, setTimelineData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileDraft, setProfileDraft] = useState({});
  const [payrollSearch, setPayrollSearch] = useState("");
  const [attendanceYear, setAttendanceYear] = useState(() =>
    String(new Date().getFullYear())
  );
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [timelineNote, setTimelineNote] = useState("");

  const fetchStaffProfile = useCallback(async () => {
    const [
      profileRes,
      payrollRes,
      advRes,
      leaveRes,
      attRes,
      progressRes,
    ] = await Promise.all([
      staffDirectoryAPI.getProfile(id),
      staffPayrollAPI.getEmployee(id).catch(() => ({ data: null })),
      erpAPI.list("payroll").catch(() => ({ data: [] })),
      erpAPI.list("leave").catch(() => ({ data: [] })),
      erpAPI.list("staffAttendance").catch(() => ({ data: [] })),
      staffDirectoryAPI.getProgress(id).catch(() => ({ data: null })),
    ]);

    const profile = profileRes.data;
    const empCode = String(profile?.employeeCode || "").toLowerCase();
    const empName = String(profile?.name || "").toLowerCase();

    return {
      profile,
      payroll: payrollRes.data?.employee || null,
      advances: (advRes.data || []).filter(
        (r) =>
          r.payload?.entryKind === "advance" &&
          (String(r.payload?.staffId) === String(id) ||
            String(r.ownerName || "").toLowerCase() === empName)
      ),
      leaves: (leaveRes.data || []).filter(
        (r) =>
          String(r.payload?.staffId) === String(id) ||
          String(r.ownerName || "").toLowerCase() === empName ||
          String(r.title || "").toLowerCase().includes(empName)
      ),
      attendance: (attRes.data || []).filter(
        (r) =>
          (empCode && String(r.payload?.staffCode || "").toLowerCase() === empCode) ||
          String(r.payload?.staffName || r.title || "").toLowerCase() === empName
      ),
      timeline: progressRes.data?.records || [],
    };
  }, [id]);

  useEffect(() => {
    let active = true;
    fetchStaffProfile()
      .then((data) => {
        if (!active) return;
        setStaff(data.profile);
        setProfileDraft(data.profile || {});
        setPayrollData(data.payroll);
        setAdvances(data.advances);
        setLeaves(data.leaves);
        setAttendanceRecords(data.attendance);
        setTimelineData(data.timeline);
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(err.response?.data?.error || "Failed to load staff profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchStaffProfile]);

  async function reloadProfile() {
    const data = await fetchStaffProfile();
    setStaff(data.profile);
    setProfileDraft(data.profile || {});
    setPayrollData(data.payroll);
    setAdvances(data.advances);
    setLeaves(data.leaves);
    setAttendanceRecords(data.attendance);
    setTimelineData(data.timeline);
  }

  async function handleSaveProfile(event) {
    event.preventDefault();
    try {
      setSaving(true);
      setError("");
      await staffDirectoryAPI.updateProfile(id, profileDraft);
      setEditingProfile(false);
      setStatusMessage("Staff profile saved.");
      await reloadProfile();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus() {
    if (!staff) return;
    const nextStatus = staff.status === "active" ? "inactive" : "active";
    try {
      setSaving(true);
      await staffDirectoryAPI.update(id, {
        ...staff,
        status: nextStatus,
      });
      setStatusMessage(
        `${staff.name} is now ${nextStatus === "active" ? "Active" : "Inactive"}.`
      );
      await reloadProfile();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update staff status.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordReset(event) {
    event.preventDefault();
    if (newPassword.trim().length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    try {
      setSaving(true);
      await authAPI.updateUser(id, { password: newPassword.trim() });
      setPasswordModalOpen(false);
      setNewPassword("");
      setStatusMessage("Login password updated.");
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update password.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddTimeline(event) {
    event.preventDefault();
    if (!timelineNote.trim() || !staff) return;
    try {
      setSaving(true);
      await erpAPI.create("staff", {
        title: timelineNote.trim(),
        ownerName: staff.name,
        groupName: staff.department || "Staff",
        status: "Completed",
        note: timelineNote.trim(),
        payload: { staffId: id, date: new Date().toISOString().slice(0, 10) },
      });
      setTimelineNote("");
      setStatusMessage("Timeline note added.");
    } catch (err) {
      setError(err.response?.data?.error || "Failed to add timeline note.");
    } finally {
      setSaving(false);
    }
  }

  const payrollPayments = useMemo(() => {
    const list = payrollData?.payments || [];
    const term = payrollSearch.trim().toLowerCase();
    if (!term) return list;
    return list.filter((p) =>
      `${p.monthName} ${p.year} ${p.status} ${p.paymentMode}`.toLowerCase().includes(term)
    );
  }, [payrollData, payrollSearch]);

  const payrollTotals = useMemo(() => {
    const list = payrollData?.payments || [];
    return list.reduce(
      (acc, p) => {
        acc.netPaid += Number(p.paidAmount || 0);
        acc.gross += Number(p.monthlySalary || 0);
        acc.earning += Number(p.bonus || 0);
        acc.deduction += Number(p.deductions || 0);
        return acc;
      },
      { netPaid: 0, gross: 0, earning: 0, deduction: 0 }
    );
  }, [payrollData]);

  const attendanceSummary = useMemo(() => {
    const yearRecords = attendanceRecords.filter((r) =>
      String(r.payload?.date || r.createdAt || "").startsWith(attendanceYear)
    );
    return {
      present: yearRecords.filter((r) => r.status === "Present").length,
      late: yearRecords.filter((r) => r.status === "Late").length,
      absent: yearRecords.filter((r) => r.status === "Absent").length,
      halfDay: yearRecords.filter((r) => r.status === "HalfDay").length,
      holiday: yearRecords.filter((r) => r.status === "Holiday").length,
      byMonthDay: yearRecords.reduce((map, r) => {
        const dt = String(r.payload?.date || "").slice(0, 10);
        if (dt) map.set(dt, r.status);
        return map;
      }, new Map()),
    };
  }, [attendanceRecords, attendanceYear]);

  if (loading) {
    return (
      <div className="collect-fee-shell">
        <div className="collect-fee-loading">Loading staff profile...</div>
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="collect-fee-shell">
        <div className="inline-alert">{error || "Staff profile not found."}</div>
      </div>
    );
  }

  const photoUrl = resolveMediaUrl(staff.profilePhotoUrl || "");

  return (
    <div className="staff-profile-shell">
      <div className="collect-fee-topbar no-print">
        <Link to="/staff" className="collect-fee-back">
          ← Back to Staff Details
        </Link>
        <div className="collect-fee-top-controls">
          <button
            type="button"
            className="secondary-button"
            onClick={() => window.print()}
          >
            <Printer size={14} /> Print Profile
          </button>
        </div>
      </div>

      {error && <div className="inline-alert no-print">{error}</div>}
      {statusMessage && <div className="inline-success no-print">{statusMessage}</div>}

      <div className="staff-profile-layout">
        {/* Left Profile Column */}
        <aside className="staff-profile-left">
          <article className="staff-profile-purple-card">
            <div className="staff-profile-banner">
              <div className="staff-profile-avatar">
                {photoUrl ? (
                  <img src={photoUrl} alt={staff.name} />
                ) : (
                  <UserRound size={44} />
                )}
              </div>
              <h2>{staff.name}</h2>
              <p>
                {staff.designation || staff.role}{" "}
                {staff.department ? `• ${staff.department}` : ""}
              </p>
              <span
                className={`collect-status-pill ${
                  staff.status === "active" ? "paid" : "pending"
                }`}
              >
                {staff.status || "active"}
              </span>
            </div>

            {canEdit && (
              <div className="staff-profile-quick-actions no-print">
                {canEditPassword && (
                  <button
                    type="button"
                    title="Change Password"
                    onClick={() => setPasswordModalOpen(true)}
                  >
                    <KeyRound size={14} />
                  </button>
                )}
                <button
                  type="button"
                  title={staff.status === "active" ? "Disable Staff" : "Activate Staff"}
                  onClick={handleToggleStatus}
                >
                  {staff.status === "active" ? <Ban size={14} /> : <RotateCcw size={14} />}
                </button>
                <button
                  type="button"
                  title="Edit Profile"
                  onClick={() => {
                    setActiveTab("profile");
                    setEditingProfile((v) => !v);
                  }}
                >
                  <Edit3 size={14} />
                </button>
              </div>
            )}

            <dl className="staff-profile-kv-list">
              <div>
                <dt>Staff ID</dt>
                <dd>{staff.employeeCode || "-"}</dd>
              </div>
              <div>
                <dt>Role</dt>
                <dd>{staff.role}</dd>
              </div>
              <div>
                <dt>Designation</dt>
                <dd>{staff.designation || "-"}</dd>
              </div>
              <div>
                <dt>Department</dt>
                <dd>{staff.department || "-"}</dd>
              </div>
              <div>
                <dt>Basic Salary</dt>
                <dd>{formatCurrency(staff.monthlySalary || 0)}</dd>
              </div>
              <div>
                <dt>Aadhaar No</dt>
                <dd>{staff.aadharNo || "-"}</dd>
              </div>
              <div>
                <dt>PAN No</dt>
                <dd>{staff.panNo || "-"}</dd>
              </div>
              <div>
                <dt>Biometric ID</dt>
                <dd>{staff.biometricCode || "-"}</dd>
              </div>
              <div>
                <dt>Date Of Joining</dt>
                <dd>{staff.joiningDate || "-"}</dd>
              </div>
            </dl>
          </article>
        </aside>

        {/* Right Tabs Column */}
        <section className="staff-profile-right">
          <nav className="staff-profile-tabs no-print">
            {staffProfileTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`staff-tab-btn ${activeTab === tab.id ? "active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {activeTab === "profile" && (
            <div className="staff-profile-section-stack">
              {editingProfile ? (
                <form className="erp-stack" onSubmit={handleSaveProfile}>
                  <div className="collect-modal-grid">
                    <label className="fees-light-field">
                      <span>Full Name</span>
                      <input
                        type="text"
                        value={profileDraft.name || ""}
                        onChange={(e) =>
                          setProfileDraft((p) => ({ ...p, name: e.target.value }))
                        }
                      />
                    </label>
                    <label className="fees-light-field">
                      <span>Mobile No</span>
                      <input
                        type="text"
                        value={profileDraft.phone || ""}
                        onChange={(e) =>
                          setProfileDraft((p) => ({ ...p, phone: e.target.value }))
                        }
                      />
                    </label>
                    <label className="fees-light-field">
                      <span>Emergency Contact</span>
                      <input
                        type="text"
                        value={profileDraft.emergencyContact || ""}
                        onChange={(e) =>
                          setProfileDraft((p) => ({
                            ...p,
                            emergencyContact: e.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="fees-light-field">
                      <span>Email</span>
                      <input
                        type="email"
                        value={profileDraft.email || ""}
                        onChange={(e) =>
                          setProfileDraft((p) => ({ ...p, email: e.target.value }))
                        }
                      />
                    </label>
                    <label className="fees-light-field">
                      <span>Gender</span>
                      <select
                        value={profileDraft.gender || ""}
                        onChange={(e) =>
                          setProfileDraft((p) => ({ ...p, gender: e.target.value }))
                        }
                      >
                        <option value="">Select</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </label>
                    <label className="fees-light-field">
                      <span>Joining Date</span>
                      <input
                        type="date"
                        value={profileDraft.joiningDate || ""}
                        onChange={(e) =>
                          setProfileDraft((p) => ({ ...p, joiningDate: e.target.value }))
                        }
                      />
                    </label>
                    <label className="fees-light-field">
                      <span>Qualification</span>
                      <input
                        type="text"
                        value={profileDraft.qualification || ""}
                        onChange={(e) =>
                          setProfileDraft((p) => ({
                            ...p,
                            qualification: e.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="fees-light-field">
                      <span>Experience (Years)</span>
                      <input
                        type="number"
                        value={profileDraft.experienceYears || ""}
                        onChange={(e) =>
                          setProfileDraft((p) => ({
                            ...p,
                            experienceYears: e.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>

                  <label className="fees-light-field">
                    <span>Address</span>
                    <input
                      type="text"
                      value={profileDraft.address || ""}
                      onChange={(e) =>
                        setProfileDraft((p) => ({ ...p, address: e.target.value }))
                      }
                    />
                  </label>

                  <div className="collect-modal-footer">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setEditingProfile(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="fees-purple-btn" disabled={saving}>
                      <Save size={14} /> Save Profile
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <table className="staff-info-table">
                    <tbody>
                      <tr>
                        <th>Mobile No</th>
                        <td>{staff.phone || "-"}</td>
                      </tr>
                      <tr>
                        <th>Emergency Contact Number</th>
                        <td>{staff.emergencyContact || "-"}</td>
                      </tr>
                      <tr>
                        <th>Email</th>
                        <td>{staff.email || "-"}</td>
                      </tr>
                      <tr>
                        <th>Gender</th>
                        <td>{staff.gender || "-"}</td>
                      </tr>
                      <tr>
                        <th>Blood Group</th>
                        <td>{staff.bloodGroup || "-"}</td>
                      </tr>
                      <tr>
                        <th>Qualification</th>
                        <td>{staff.qualification || "-"}</td>
                      </tr>
                      <tr>
                        <th>Work Experience</th>
                        <td>
                          {staff.experienceYears !== ""
                            ? `${staff.experienceYears} years`
                            : "-"}
                        </td>
                      </tr>
                      <tr>
                        <th>About / Note</th>
                        <td>{staff.about || "-"}</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="staff-subcard">
                    <h4>Address Detail</h4>
                    <table className="staff-info-table">
                      <tbody>
                        <tr>
                          <th>Current Address</th>
                          <td>{staff.address || "-"}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="staff-subcard">
                    <h4>Bank Account Details</h4>
                    <table className="staff-info-table">
                      <tbody>
                        <tr>
                          <th>Bank Name</th>
                          <td>{staff.bankName || "-"}</td>
                        </tr>
                        <tr>
                          <th>Bank Account Number</th>
                          <td>{staff.accountNo || "-"}</td>
                        </tr>
                        <tr>
                          <th>IFSC Code</th>
                          <td>{staff.ifscCode || "-"}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === "payroll" && (
            <div className="erp-stack">
              <div className="staff-kpi-row">
                <div className="staff-kpi-box">
                  <span>Total Net Salary Paid</span>
                  <strong>{formatCurrency(payrollTotals.netPaid)}</strong>
                </div>
                <div className="staff-kpi-box">
                  <span>Total Gross Salary</span>
                  <strong>{formatCurrency(payrollTotals.gross)}</strong>
                </div>
                <div className="staff-kpi-box">
                  <span>Total Earning / Bonus</span>
                  <strong>{formatCurrency(payrollTotals.earning)}</strong>
                </div>
                <div className="staff-kpi-box">
                  <span>Total Deduction</span>
                  <strong>{formatCurrency(payrollTotals.deduction)}</strong>
                </div>
              </div>

              <div className="fees-results-toolbar">
                <input
                  type="text"
                  className="fees-table-filter"
                  value={payrollSearch}
                  onChange={(e) => setPayrollSearch(e.target.value)}
                  placeholder="Search..."
                />
                <Link to="/modules/staff" className="fees-collect-pill">
                  Open Full Payroll
                </Link>
              </div>

              <div className="responsive-table">
                <table className="fees-purple-table">
                  <thead>
                    <tr>
                      <th>Payslip</th>
                      <th>Month - Year</th>
                      <th>Date</th>
                      <th>Mode</th>
                      <th>Status</th>
                      <th>Net Salary (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payrollPayments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="collect-empty-cell">
                          No payslip data available yet.
                        </td>
                      </tr>
                    ) : (
                      payrollPayments.map((p, idx) => (
                        <tr key={p.monthKey || idx}>
                          <td>{p.monthKey || "-"}</td>
                          <td>
                            {p.monthName} {p.year}
                          </td>
                          <td>
                            {p.paidDate
                              ? new Date(p.paidDate).toLocaleDateString("en-IN")
                              : "-"}
                          </td>
                          <td>{p.paymentMode || "Cash"}</td>
                          <td>
                            <span
                              className={`collect-status-pill ${
                                p.status === "Paid" ? "paid" : "pending"
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="fees-cell-strong">
                            {formatCurrency(p.paidAmount || p.payableAmount || 0)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "advance" && (
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Advance Amount</th>
                    <th>Balance for Deduction</th>
                    <th>Advance Date</th>
                    <th>Status</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {advances.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="collect-empty-cell">
                        No advance salary entries recorded for {staff.name}.
                      </td>
                    </tr>
                  ) : (
                    advances.map((adv) => (
                      <tr key={adv._id}>
                        <td className="fees-cell-strong">
                          {formatCurrency(adv.payload?.amount || 0)}
                        </td>
                        <td>
                          {adv.status === "Settled"
                            ? "₹0"
                            : formatCurrency(adv.payload?.amount || 0)}
                        </td>
                        <td>{adv.payload?.date || "-"}</td>
                        <td>
                          <span
                            className={`collect-status-pill ${
                              adv.status === "Settled" ? "paid" : "pending"
                            }`}
                          >
                            {adv.status || "Pending"}
                          </span>
                        </td>
                        <td>{adv.note || "-"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "leaves" && (
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Leave Title / Type</th>
                    <th>Leave Date</th>
                    <th>Status</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {leaves.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="collect-empty-cell">
                        No leave records found for {staff.name}.
                      </td>
                    </tr>
                  ) : (
                    leaves.map((lv) => (
                      <tr key={lv._id}>
                        <td className="fees-cell-strong">{lv.title}</td>
                        <td>{lv.payload?.date || "-"}</td>
                        <td>
                          <span
                            className={`collect-status-pill ${
                              lv.status === "Approved"
                                ? "paid"
                                : lv.status === "Rejected"
                                ? "pending"
                                : "partial"
                            }`}
                          >
                            {lv.status || "Pending"}
                          </span>
                        </td>
                        <td>{lv.note || "-"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "attendance" && (
            <div className="erp-stack">
              <div className="staff-kpi-row">
                <div className="staff-kpi-box">
                  <span>Total Present</span>
                  <strong>{attendanceSummary.present}</strong>
                </div>
                <div className="staff-kpi-box">
                  <span>Total Late</span>
                  <strong>{attendanceSummary.late}</strong>
                </div>
                <div className="staff-kpi-box">
                  <span>Total Absent</span>
                  <strong>{attendanceSummary.absent}</strong>
                </div>
                <div className="staff-kpi-box">
                  <span>Total Half Day</span>
                  <strong>{attendanceSummary.halfDay}</strong>
                </div>
                <div className="staff-kpi-box">
                  <span>Total Holiday</span>
                  <strong>{attendanceSummary.holiday}</strong>
                </div>
              </div>

              <div className="erp-filter-bar">
                <label className="fees-light-field" style={{ maxWidth: 160 }}>
                  <span>Year</span>
                  <select
                    value={attendanceYear}
                    onChange={(e) => setAttendanceYear(e.target.value)}
                  >
                    {[0, 1, 2].map((offset) => {
                      const yr = String(new Date().getFullYear() - offset);
                      return (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <span style={{ fontSize: 12, color: "#475569" }}>
                  Present: P | Absent: A | Late: L | Half Day: HD | Leave: LV
                </span>
              </div>

              <div className="responsive-table">
                <table className="fees-purple-table staff-att-matrix">
                  <thead>
                    <tr>
                      <th>Date | Month</th>
                      {monthNamesShort.map((m) => (
                        <th key={m}>{m}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((dayNum) => (
                      <tr key={dayNum}>
                        <td className="fees-cell-strong">
                          {String(dayNum).padStart(2, "0")}
                        </td>
                        {monthNamesShort.map((_, mIdx) => {
                          const key = `${attendanceYear}-${String(mIdx + 1).padStart(
                            2,
                            "0"
                          )}-${String(dayNum).padStart(2, "0")}`;
                          const st = attendanceSummary.byMonthDay.get(key);
                          const code =
                            st === "Present"
                              ? "P"
                              : st === "Absent"
                              ? "A"
                              : st === "HalfDay"
                              ? "HD"
                              : st === "Leave"
                              ? "LV"
                              : st === "Late"
                              ? "L"
                              : "";
                          return (
                            <td
                              key={mIdx}
                              className={
                                code === "P"
                                  ? "collect-text-green"
                                  : code === "A"
                                  ? "collect-text-red"
                                  : ""
                              }
                            >
                              {code}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "timeline" && (
            <div className="erp-stack">
              {canEdit && (
                <form className="erp-inline-form" onSubmit={handleAddTimeline}>
                  <label className="fees-light-field">
                    <span>Add Timeline Update</span>
                    <input
                      type="text"
                      value={timelineNote}
                      onChange={(e) => setTimelineNote(e.target.value)}
                      placeholder="Add achievement, evaluation, or remark..."
                    />
                  </label>
                  <button type="submit" className="fees-purple-btn" disabled={saving}>
                    <Plus size={14} /> Add
                  </button>
                </form>
              )}

              {timelineData.length === 0 ? (
                <div className="collect-empty-cell">No timeline work records found.</div>
              ) : (
                <div className="responsive-table">
                  <table className="fees-purple-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Class / Subject</th>
                        <th>Work Logged</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {timelineData.map((rec) => (
                        <tr key={rec._id}>
                          <td>{String(rec.date || "").slice(0, 10)}</td>
                          <td>
                            {rec.className} {rec.subject ? `- ${rec.subject}` : ""}
                          </td>
                          <td>{rec.taughtToday || rec.chapter || rec.homeworkText || "-"}</td>
                          <td>
                            <span className="collect-status-pill paid">
                              <Check size={11} /> {rec.reviewStatus || rec.periodStatus || "Logged"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {passwordModalOpen && (
        <div className="modal-backdrop no-print" role="dialog" aria-modal="true">
          <form className="modal-card collect-modal-light" onSubmit={handlePasswordReset}>
            <div className="collect-modal-header">
              <h3>Change Password ({staff.name})</h3>
              <button
                type="button"
                className="icon-button"
                onClick={() => setPasswordModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <label className="fees-light-field">
              <span>New Password</span>
              <input
                type="password"
                required
                minLength={4}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </label>
            <div className="collect-modal-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setPasswordModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="fees-purple-btn" disabled={saving}>
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default StaffProfilePage;
