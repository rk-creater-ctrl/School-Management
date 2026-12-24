import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, Plus, Save, Trash2 } from "lucide-react";
import { erpAPI, staffDirectoryAPI, staffPayrollAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";
import { formatCurrency } from "../utils/feeReports";

const salaryTabs = [
  { id: "advance", label: "Advance Salary" },
  { id: "update", label: "Salary Update" },
  { id: "allocate", label: "Allocate Payroll Head" },
  { id: "heads", label: "Payroll Head" },
];

function SalaryToolsPage() {
  const { tool = "advance" } = useParams();
  const navigate = useNavigate();
  const activeTool = salaryTabs.some((t) => t.id === tool) ? tool : "advance";

  const currentUser = getStoredUser();
  const canManage = canUseRole(["staff.manage", "fees.manage"], currentUser);

  const [staff, setStaff] = useState([]);
  const [advanceRecords, setAdvanceRecords] = useState([]);
  const [headRecords, setHeadRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  // Salary inline edits
  const [salaryDrafts, setSalaryDrafts] = useState({});

  // Advance form
  const [advanceForm, setAdvanceForm] = useState({
    staffId: "",
    amount: "",
    date: new Date().toISOString().slice(0, 10),
    note: "",
  });

  // Payroll head form
  const [headForm, setHeadForm] = useState({
    title: "",
    headType: "Earning",
    amount: "",
    calcMode: "Fixed",
  });

  // Allocate head form
  const [allocStaffId, setAllocStaffId] = useState("");
  const [selectedHeadIds, setSelectedHeadIds] = useState([]);

  const fetchAll = useCallback(async () => {
    const [staffRes, payrollRes, headsRes] = await Promise.all([
      staffDirectoryAPI.getAll(),
      erpAPI.list("payroll").catch(() => ({ data: [] })),
      erpAPI.list("payrollHeads").catch(() => ({ data: [] })),
    ]);

    return {
      staff: staffRes.data || [],
      advances: (payrollRes.data || []).filter(
        (r) => r.payload?.entryKind === "advance"
      ),
      heads: (headsRes.data || []).filter(
        (r) => r.payload?.entryKind === "head"
      ),
      allocations: (headsRes.data || []).filter(
        (r) => r.payload?.entryKind === "allocation"
      ),
    };
  }, []);

  const [allocations, setAllocations] = useState([]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setStaff(data.staff);
        setAdvanceRecords(data.advances);
        setHeadRecords(data.heads);
        setAllocations(data.allocations);
        if (data.staff.length > 0) {
          setAdvanceForm((prev) => ({
            ...prev,
            staffId: prev.staffId || data.staff[0]._id || data.staff[0].id,
          }));
          setAllocStaffId((prev) => prev || data.staff[0]._id || data.staff[0].id);
        }
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(err.response?.data?.error || "Failed to load salary data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchAll]);

  async function reloadData() {
    try {
      const data = await fetchAll();
      setStaff(data.staff);
      setAdvanceRecords(data.advances);
      setHeadRecords(data.heads);
      setAllocations(data.allocations);
      setSalaryDrafts({});
    } catch (err) {
      setError(err.response?.data?.error || "Failed to refresh data.");
    }
  }

  function getSalaryValue(member, field) {
    const id = member._id || member.id;
    if (salaryDrafts[id] && salaryDrafts[id][field] !== undefined) {
      return salaryDrafts[id][field];
    }
    return member[field] ?? "";
  }

  function updateSalaryDraft(id, field, value) {
    setSalaryDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: value },
    }));
  }

  const dirtySalaryIds = useMemo(
    () =>
      Object.keys(salaryDrafts).filter(
        (id) => salaryDrafts[id] && Object.keys(salaryDrafts[id]).length > 0
      ),
    [salaryDrafts]
  );

  async function saveSalaryRow(member) {
    const id = member._id || member.id;
    const patch = salaryDrafts[id];
    if (!patch) return;

    try {
      setSaving(true);
      setError("");
      await staffPayrollAPI.saveSettings(id, {
        monthlySalary: Number(patch.monthlySalary ?? member.monthlySalary ?? 0),
        payrollCategory: patch.payrollCategory ?? member.payrollCategory ?? "Skilled",
        includeSundaySalary:
          patch.includeSundaySalary !== undefined
            ? patch.includeSundaySalary
            : member.includeSundaySalary !== false,
        bankName: patch.bankName ?? member.bankName ?? "",
        accountNo: patch.accountNo ?? member.accountNo ?? "",
        ifscCode: patch.ifscCode ?? member.ifscCode ?? "",
      });
      setStatusMessage(`Salary updated for ${member.name}.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || `Failed to update salary for ${member.name}.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateAdvance(event) {
    event.preventDefault();
    const member = staff.find((m) => (m._id || m.id) === advanceForm.staffId);
    if (!member || !advanceForm.amount) return;

    try {
      setSaving(true);
      setError("");
      await erpAPI.create("payroll", {
        title: `${member.name} Advance`,
        ownerName: member.name,
        groupName: member.department || "Staff",
        status: "Pending",
        note: advanceForm.note,
        payload: {
          entryKind: "advance",
          staffId: member._id || member.id,
          amount: Number(advanceForm.amount),
          date: advanceForm.date,
        },
      });
      setAdvanceForm((prev) => ({ ...prev, amount: "", note: "" }));
      setStatusMessage("Advance salary recorded.");
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to record advance.");
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkAdvanceSettled(record) {
    try {
      setSaving(true);
      await erpAPI.update("payroll", record._id, {
        status: record.status === "Settled" ? "Pending" : "Settled",
      });
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update advance status.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePayrollRecord(id, moduleName) {
    try {
      setSaving(true);
      await erpAPI.remove(moduleName, id);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to delete entry.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateHead(event) {
    event.preventDefault();
    if (!headForm.title.trim()) return;
    try {
      setSaving(true);
      setError("");
      await erpAPI.create("payrollHeads", {
        title: headForm.title.trim(),
        groupName: headForm.headType,
        status: "Active",
        payload: {
          entryKind: "head",
          headType: headForm.headType,
          amount: Number(headForm.amount || 0),
          calcMode: headForm.calcMode,
        },
      });
      setHeadForm({ title: "", headType: "Earning", amount: "", calcMode: "Fixed" });
      setStatusMessage("Payroll head saved.");
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to add payroll head.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAllocation(event) {
    event.preventDefault();
    const member = staff.find((m) => (m._id || m.id) === allocStaffId);
    if (!member) return;

    const chosenHeads = headRecords
      .filter((h) => selectedHeadIds.includes(h._id))
      .map((h) => ({
        id: h._id,
        title: h.title,
        headType: h.payload?.headType || "Earning",
        amount: Number(h.payload?.amount || 0),
        calcMode: h.payload?.calcMode || "Fixed",
      }));

    const existing = allocations.find((a) => a.payload?.staffId === allocStaffId);

    try {
      setSaving(true);
      setError("");
      if (existing) {
        await erpAPI.update("payrollHeads", existing._id, {
          title: `${member.name} Payroll Heads`,
          payload: {
            entryKind: "allocation",
            staffId: allocStaffId,
            heads: chosenHeads,
          },
        });
      } else {
        await erpAPI.create("payrollHeads", {
          title: `${member.name} Payroll Heads`,
          ownerName: member.name,
          status: "Active",
          payload: {
            entryKind: "allocation",
            staffId: allocStaffId,
            heads: chosenHeads,
          },
        });
      }
      setStatusMessage(`Allocated ${chosenHeads.length} payroll heads to ${member.name}.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to allocate payroll heads.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="erp-tools-shell">
      <div className="erp-tools-tabs no-print">
        {salaryTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`erp-tool-tab ${activeTool === tab.id ? "active" : ""}`}
            onClick={() => {
              setStatusMessage("");
              setError("");
              navigate(`/salary/${tab.id}`);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && <div className="inline-alert">{error}</div>}
      {statusMessage && <div className="inline-success">{statusMessage}</div>}

      {activeTool === "advance" && (
        <div className="erp-stack">
          {canManage && (
            <section className="fees-search-card">
              <form className="erp-inline-form" onSubmit={handleCreateAdvance}>
                <label className="fees-light-field">
                  <span>Staff Member</span>
                  <select
                    value={advanceForm.staffId}
                    onChange={(e) =>
                      setAdvanceForm((prev) => ({ ...prev, staffId: e.target.value }))
                    }
                  >
                    {staff.map((m) => (
                      <option key={m._id || m.id} value={m._id || m.id}>
                        {m.name} ({m.designation || m.role})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fees-light-field">
                  <span>Advance Amount (₹)</span>
                  <input
                    type="number"
                    min="1"
                    required
                    value={advanceForm.amount}
                    onChange={(e) =>
                      setAdvanceForm((prev) => ({ ...prev, amount: e.target.value }))
                    }
                    placeholder="e.g. 5000"
                  />
                </label>

                <label className="fees-light-field">
                  <span>Date</span>
                  <input
                    type="date"
                    value={advanceForm.date}
                    onChange={(e) =>
                      setAdvanceForm((prev) => ({ ...prev, date: e.target.value }))
                    }
                  />
                </label>

                <label className="fees-light-field">
                  <span>Note</span>
                  <input
                    type="text"
                    value={advanceForm.note}
                    onChange={(e) =>
                      setAdvanceForm((prev) => ({ ...prev, note: e.target.value }))
                    }
                    placeholder="Optional reason"
                  />
                </label>

                <button type="submit" className="fees-purple-btn" disabled={saving}>
                  <Plus size={14} /> Give Advance
                </button>
              </form>
            </section>
          )}

          <section className="fees-results-card">
            <div className="fees-results-toolbar">
              <strong>Advance Salary Ledger</strong>
              <span className="fees-results-count">{advanceRecords.length} records</span>
            </div>
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Staff Name</th>
                    <th>Department</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Note</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {advanceRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="collect-empty-cell">
                        No advance salary records yet.
                      </td>
                    </tr>
                  ) : (
                    advanceRecords.map((rec) => (
                      <tr key={rec._id}>
                        <td className="fees-cell-strong">{rec.ownerName || rec.title}</td>
                        <td>{rec.groupName || "-"}</td>
                        <td>{rec.payload?.date || "-"}</td>
                        <td>{formatCurrency(rec.payload?.amount || 0)}</td>
                        <td>{rec.note || "-"}</td>
                        <td>
                          <span
                            className={`collect-status-pill ${
                              rec.status === "Settled" ? "paid" : "pending"
                            }`}
                          >
                            {rec.status || "Pending"}
                          </span>
                        </td>
                        <td>
                          {canManage && (
                            <div className="collect-row-actions">
                              <button
                                type="button"
                                className="collect-row-pay-btn"
                                onClick={() => handleMarkAdvanceSettled(rec)}
                              >
                                <Check size={13} />{" "}
                                {rec.status === "Settled" ? "Reopen" : "Settle"}
                              </button>
                              <button
                                type="button"
                                className="collect-row-revert-btn"
                                onClick={() => handleDeletePayrollRecord(rec._id, "payroll")}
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
      )}

      {activeTool === "update" && (
        <section className="fees-results-card">
          <div className="fees-results-toolbar">
            <strong>Quick Salary &amp; Bank Update</strong>
            {canManage && dirtySalaryIds.length > 0 && (
              <span className="fees-results-count">
                {dirtySalaryIds.length} unsaved edits
              </span>
            )}
          </div>
          <div className="responsive-table">
            <table className="fees-purple-table">
              <thead>
                <tr>
                  <th>Staff Name</th>
                  <th>Designation</th>
                  <th>Category</th>
                  <th>Monthly Salary (₹)</th>
                  <th>Sunday Salary</th>
                  <th>Bank Account</th>
                  <th>IFSC</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="collect-empty-cell">
                      Loading staff...
                    </td>
                  </tr>
                ) : (
                  staff.map((member) => {
                    const id = member._id || member.id;
                    const isDirty = Boolean(
                      salaryDrafts[id] && Object.keys(salaryDrafts[id]).length > 0
                    );

                    return (
                      <tr key={id}>
                        <td className="fees-cell-strong">{member.name}</td>
                        <td>{member.designation || member.role}</td>
                        <td>
                          <select
                            className="erp-table-input"
                            value={getSalaryValue(member, "payrollCategory") || "Skilled"}
                            onChange={(e) =>
                              updateSalaryDraft(id, "payrollCategory", e.target.value)
                            }
                          >
                            <option value="Skilled">Skilled</option>
                            <option value="Half-skilled">Half-skilled</option>
                            <option value="Unskilled">Unskilled</option>
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            className="erp-table-input"
                            value={getSalaryValue(member, "monthlySalary")}
                            onChange={(e) =>
                              updateSalaryDraft(id, "monthlySalary", e.target.value)
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="checkbox"
                            checked={Boolean(getSalaryValue(member, "includeSundaySalary"))}
                            onChange={(e) =>
                              updateSalaryDraft(id, "includeSundaySalary", e.target.checked)
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            className="erp-table-input"
                            value={getSalaryValue(member, "accountNo")}
                            onChange={(e) =>
                              updateSalaryDraft(id, "accountNo", e.target.value)
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            className="erp-table-input"
                            value={getSalaryValue(member, "ifscCode")}
                            onChange={(e) =>
                              updateSalaryDraft(id, "ifscCode", e.target.value)
                            }
                          />
                        </td>
                        <td>
                          {canManage && (
                            <button
                              type="button"
                              className={
                                isDirty ? "collect-row-pay-btn" : "fees-purple-btn"
                              }
                              disabled={saving || !isDirty}
                              onClick={() => saveSalaryRow(member)}
                            >
                              <Save size={13} /> {isDirty ? "Save" : "Saved"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTool === "heads" && (
        <div className="erp-stack">
          {canManage && (
            <section className="fees-search-card">
              <form className="erp-inline-form" onSubmit={handleCreateHead}>
                <label className="fees-light-field">
                  <span>Payroll Head Name</span>
                  <input
                    type="text"
                    required
                    value={headForm.title}
                    onChange={(e) =>
                      setHeadForm((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="e.g. HRA / TA / PF"
                  />
                </label>
                <label className="fees-light-field">
                  <span>Type</span>
                  <select
                    value={headForm.headType}
                    onChange={(e) =>
                      setHeadForm((prev) => ({ ...prev, headType: e.target.value }))
                    }
                  >
                    <option value="Earning">Earning (+)</option>
                    <option value="Deduction">Deduction (-)</option>
                  </select>
                </label>
                <label className="fees-light-field">
                  <span>Default Value</span>
                  <input
                    type="number"
                    min="0"
                    value={headForm.amount}
                    onChange={(e) =>
                      setHeadForm((prev) => ({ ...prev, amount: e.target.value }))
                    }
                    placeholder="Amount or %"
                  />
                </label>
                <label className="fees-light-field">
                  <span>Mode</span>
                  <select
                    value={headForm.calcMode}
                    onChange={(e) =>
                      setHeadForm((prev) => ({ ...prev, calcMode: e.target.value }))
                    }
                  >
                    <option value="Fixed">Fixed (₹)</option>
                    <option value="Percentage">Percentage (%)</option>
                  </select>
                </label>
                <button type="submit" className="fees-purple-btn" disabled={saving}>
                  <Plus size={14} /> Add Head
                </button>
              </form>
            </section>
          )}

          <section className="fees-results-card">
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Head Name</th>
                    <th>Type</th>
                    <th>Default Value</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {headRecords.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="collect-empty-cell">
                        No payroll heads defined yet.
                      </td>
                    </tr>
                  ) : (
                    headRecords.map((head) => (
                      <tr key={head._id}>
                        <td className="fees-cell-strong">{head.title}</td>
                        <td>{head.payload?.headType || "Earning"}</td>
                        <td>
                          {head.payload?.calcMode === "Percentage"
                            ? `${head.payload?.amount || 0}%`
                            : formatCurrency(head.payload?.amount || 0)}
                        </td>
                        <td>
                          {canManage && (
                            <button
                              type="button"
                              className="collect-row-revert-btn"
                              onClick={() =>
                                handleDeletePayrollRecord(head._id, "payrollHeads")
                              }
                            >
                              <Trash2 size={13} />
                            </button>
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
      )}

      {activeTool === "allocate" && (
        <div className="erp-stack">
          <section className="fees-search-card">
            <form className="erp-stack" onSubmit={handleSaveAllocation}>
              <label className="fees-light-field" style={{ maxWidth: 340 }}>
                <span>Select Staff Member</span>
                <select
                  value={allocStaffId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setAllocStaffId(nextId);
                    const existing = allocations.find(
                      (a) => a.payload?.staffId === nextId
                    );
                    setSelectedHeadIds(
                      (existing?.payload?.heads || []).map((h) => h.id)
                    );
                  }}
                >
                  {staff.map((m) => (
                    <option key={m._id || m.id} value={m._id || m.id}>
                      {m.name} ({m.designation || m.role})
                    </option>
                  ))}
                </select>
              </label>

              <div className="erp-checkbox-grid">
                {headRecords.map((head) => (
                  <label key={head._id} className="collect-check-label">
                    <input
                      type="checkbox"
                      checked={selectedHeadIds.includes(head._id)}
                      onChange={() =>
                        setSelectedHeadIds((prev) =>
                          prev.includes(head._id)
                            ? prev.filter((id) => id !== head._id)
                            : [...prev, head._id]
                        )
                      }
                    />
                    <span>
                      {head.title} ({head.payload?.headType}:{" "}
                      {head.payload?.calcMode === "Percentage"
                        ? `${head.payload?.amount || 0}%`
                        : `₹${head.payload?.amount || 0}`}
                      )
                    </span>
                  </label>
                ))}
                {headRecords.length === 0 && (
                  <p className="collect-empty-cell">
                    Add heads in Payroll Head first to allocate them here.
                  </p>
                )}
              </div>

              {canManage && headRecords.length > 0 && (
                <div>
                  <button type="submit" className="fees-purple-btn" disabled={saving}>
                    <Save size={14} /> Save Staff Allocation
                  </button>
                </div>
              )}
            </form>
          </section>

          <section className="fees-results-card">
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Staff Member</th>
                    <th>Allocated Heads</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {allocations.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="collect-empty-cell">
                        No payroll heads allocated yet.
                      </td>
                    </tr>
                  ) : (
                    allocations.map((alloc) => (
                      <tr key={alloc._id}>
                        <td className="fees-cell-strong">
                          {alloc.ownerName || alloc.title}
                        </td>
                        <td>
                          {(alloc.payload?.heads || [])
                            .map((h) => `${h.title} (${h.headType})`)
                            .join(", ") || "-"}
                        </td>
                        <td>
                          {canManage && (
                            <button
                              type="button"
                              className="collect-row-revert-btn"
                              onClick={() =>
                                handleDeletePayrollRecord(alloc._id, "payrollHeads")
                              }
                            >
                              <Trash2 size={13} />
                            </button>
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
      )}
    </div>
  );
}

export default SalaryToolsPage;
