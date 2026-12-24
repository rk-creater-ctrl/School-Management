import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Plus, Printer, RotateCcw, Save, Trash2 } from "lucide-react";
import { erpAPI, staffDirectoryAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";
import { resolveMediaUrl } from "../utils/branding";

const staffToolTabs = [
  { id: "details", label: "Update Staff Details" },
  { id: "kyc", label: "Update Aadhaar / PAN" },
  { id: "other", label: "Update Other Details" },
  { id: "print", label: "Print Staff Form" },
  { id: "biometric", label: "Biometric Update" },
  { id: "disabled", label: "Disabled Staff" },
  { id: "settings", label: "Staff Settings" },
];

function StaffToolsPage() {
  const { tool = "details" } = useParams();
  const navigate = useNavigate();
  const activeTool = staffToolTabs.some((t) => t.id === tool) ? tool : "details";

  const currentUser = getStoredUser();
  const canEditStaff = canUseRole(["staff.edit", "staff.manage"], currentUser);

  const [staff, setStaff] = useState([]);
  const [settingsRecords, setSettingsRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [searchText, setSearchText] = useState("");
  const [drafts, setDrafts] = useState({});
  const [printStaffId, setPrintStaffId] = useState("");

  const [newSettingType, setNewSettingType] = useState("department");
  const [newSettingTitle, setNewSettingTitle] = useState("");

  const fetchStaffData = useCallback(async () => {
    const [staffRes, cfgRes] = await Promise.all([
      staffDirectoryAPI.getAll(),
      erpAPI.list("staffConfig").catch(() => ({ data: [] })),
    ]);
    return {
      staff: staffRes.data || [],
      settings: cfgRes.data || [],
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchStaffData()
      .then((data) => {
        if (!active) return;
        setStaff(data.staff);
        setSettingsRecords(data.settings);
        if (data.staff.length > 0) {
          setPrintStaffId((prev) => prev || data.staff[0]._id || data.staff[0].id);
        }
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(err.response?.data?.error || "Failed to load staff records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchStaffData]);

  async function reloadData() {
    try {
      const data = await fetchStaffData();
      setStaff(data.staff);
      setSettingsRecords(data.settings);
      setDrafts({});
    } catch (err) {
      setError(err.response?.data?.error || "Failed to refresh staff data.");
    }
  }

  const visibleStaff = useMemo(() => {
    const needle = searchText.trim().toLowerCase();
    return staff.filter((member) => {
      const isDisabled = ["inactive", "suspended", "disabled"].includes(
        String(member.status || "").toLowerCase()
      );
      if (activeTool === "disabled" && !isDisabled) return false;
      if (needle) {
        return [
          member.name,
          member.employeeCode,
          member.department,
          member.designation,
          member.phone,
          member.email,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(needle));
      }
      return true;
    });
  }, [activeTool, searchText, staff]);

  const dirtyIds = useMemo(
    () =>
      Object.keys(drafts).filter(
        (id) => drafts[id] && Object.keys(drafts[id]).length > 0
      ),
    [drafts]
  );

  function getValue(member, field) {
    const id = member._id || member.id;
    if (drafts[id] && drafts[id][field] !== undefined) return drafts[id][field];
    return member[field] ?? "";
  }

  function updateField(id, field, value) {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: value },
    }));
  }

  async function saveRow(member) {
    const id = member._id || member.id;
    const patch = drafts[id];
    if (!patch || Object.keys(patch).length === 0) return;

    try {
      setSaving(true);
      setError("");
      await staffDirectoryAPI.updateProfile(id, {
        ...patch,
      });
      if (
        patch.bankName !== undefined ||
        patch.accountNo !== undefined ||
        patch.ifscCode !== undefined ||
        patch.role !== undefined ||
        patch.status !== undefined
      ) {
        await staffDirectoryAPI.update(id, {
          name: patch.name ?? member.name,
          email: patch.email ?? member.email,
          username: member.username,
          phone: patch.phone ?? member.phone,
          role: patch.role ?? member.role,
          status: patch.status ?? member.status,
          employeeCode: patch.employeeCode ?? member.employeeCode,
          department: patch.department ?? member.department,
          designation: patch.designation ?? member.designation,
          bankName: patch.bankName ?? member.bankName,
          accountNo: patch.accountNo ?? member.accountNo,
          ifscCode: patch.ifscCode ?? member.ifscCode,
        });
      }
      setStatusMessage(`Updated ${member.name}.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || `Failed to update ${member.name}.`);
    } finally {
      setSaving(false);
    }
  }

  async function saveAllDirty() {
    if (dirtyIds.length === 0) return;
    try {
      setSaving(true);
      setError("");
      for (const id of dirtyIds) {
        const member = staff.find((m) => (m._id || m.id) === id);
        if (!member) continue;
        const patch = drafts[id];
        await staffDirectoryAPI.updateProfile(id, patch);
        if (
          patch.bankName !== undefined ||
          patch.accountNo !== undefined ||
          patch.ifscCode !== undefined
        ) {
          await staffDirectoryAPI.update(id, {
            name: patch.name ?? member.name,
            email: patch.email ?? member.email,
            username: member.username,
            phone: patch.phone ?? member.phone,
            role: member.role,
            status: member.status,
            bankName: patch.bankName ?? member.bankName,
            accountNo: patch.accountNo ?? member.accountNo,
            ifscCode: patch.ifscCode ?? member.ifscCode,
          });
        }
      }
      setStatusMessage(`Saved changes for ${dirtyIds.length} staff members.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save batch changes.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReactivateStaff(member) {
    try {
      setSaving(true);
      setError("");
      await staffDirectoryAPI.update(member._id || member.id, {
        ...member,
        status: "active",
      });
      setStatusMessage(`${member.name} re-activated.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to reactivate staff.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddSetting(event) {
    event.preventDefault();
    if (!newSettingTitle.trim()) return;
    try {
      setSaving(true);
      await erpAPI.create("staffConfig", {
        title: newSettingTitle.trim(),
        groupName: newSettingType,
        status: "Active",
        payload: { settingType: newSettingType },
      });
      setNewSettingTitle("");
      setStatusMessage("Staff setting saved.");
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to add setting.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSetting(id) {
    try {
      setSaving(true);
      await erpAPI.remove("staffConfig", id);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to remove setting.");
    } finally {
      setSaving(false);
    }
  }

  const selectedPrintStaff =
    staff.find((m) => (m._id || m.id) === printStaffId) || staff[0] || null;

  return (
    <div className="erp-tools-shell">
      <div className="erp-tools-tabs no-print">
        {staffToolTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`erp-tool-tab ${activeTool === tab.id ? "active" : ""}`}
            onClick={() => {
              setStatusMessage("");
              setError("");
              navigate(`/staff/tools/${tab.id}`);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && <div className="inline-alert no-print">{error}</div>}
      {statusMessage && <div className="inline-success no-print">{statusMessage}</div>}

      {activeTool === "print" ? (
        <section className="fees-results-card">
          <div className="erp-filter-bar no-print" style={{ marginBottom: 14 }}>
            <label className="fees-light-field">
              <span>Select Staff Member</span>
              <select
                value={printStaffId}
                onChange={(e) => setPrintStaffId(e.target.value)}
              >
                {staff.map((m) => (
                  <option key={m._id || m.id} value={m._id || m.id}>
                    {m.name} ({m.designation || m.role})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="fees-purple-btn"
              onClick={() => window.print()}
            >
              <Printer size={14} /> Print Staff Form
            </button>
          </div>

          {selectedPrintStaff ? (
            <article className="erp-print-form-sheet">
              <header className="erp-print-form-head">
                <h2>STAFF JOINING &amp; PROFILE FORM</h2>
                <p>Employee Code: {selectedPrintStaff.employeeCode || "-"}</p>
              </header>
              <div className="erp-print-form-top">
                <div className="erp-print-form-photo">
                  {selectedPrintStaff.profilePhotoUrl ? (
                    <img
                      src={resolveMediaUrl(selectedPrintStaff.profilePhotoUrl)}
                      alt={selectedPrintStaff.name}
                    />
                  ) : (
                    <span>PHOTO</span>
                  )}
                </div>
                <table className="erp-print-kv-table">
                  <tbody>
                    <tr>
                      <th>Full Name</th>
                      <td>{selectedPrintStaff.name}</td>
                      <th>Role / Category</th>
                      <td>{selectedPrintStaff.role} ({selectedPrintStaff.payrollCategory})</td>
                    </tr>
                    <tr>
                      <th>Department</th>
                      <td>{selectedPrintStaff.department || "-"}</td>
                      <th>Designation</th>
                      <td>{selectedPrintStaff.designation || "-"}</td>
                    </tr>
                    <tr>
                      <th>Mobile No</th>
                      <td>{selectedPrintStaff.phone || "-"}</td>
                      <th>Email</th>
                      <td>{selectedPrintStaff.email || "-"}</td>
                    </tr>
                    <tr>
                      <th>Joining Date</th>
                      <td>{selectedPrintStaff.joiningDate || "-"}</td>
                      <th>Qualification</th>
                      <td>{selectedPrintStaff.qualification || "-"}</td>
                    </tr>
                    <tr>
                      <th>Aadhaar No</th>
                      <td>{selectedPrintStaff.aadharNo || "-"}</td>
                      <th>PAN No</th>
                      <td>{selectedPrintStaff.panNo || "-"}</td>
                    </tr>
                    <tr>
                      <th>Bank Name</th>
                      <td>{selectedPrintStaff.bankName || "-"}</td>
                      <th>Account / IFSC</th>
                      <td>
                        {selectedPrintStaff.accountNo || "-"} / {selectedPrintStaff.ifscCode || "-"}
                      </td>
                    </tr>
                    <tr>
                      <th>Address</th>
                      <td colSpan={3}>{selectedPrintStaff.address || "-"}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <footer className="erp-print-form-sign">
                <span>Staff Signature</span>
                <span>Principal / Authorized Signatory</span>
              </footer>
            </article>
          ) : (
            <div className="collect-empty-cell">No staff members found.</div>
          )}
        </section>
      ) : activeTool === "settings" ? (
        <section className="fees-results-card">
          <div className="erp-card-head">
            <h3>Staff Settings (Departments &amp; Designations)</h3>
          </div>
          {canEditStaff && (
            <form className="erp-inline-form" onSubmit={handleAddSetting}>
              <label className="fees-light-field">
                <span>Type</span>
                <select
                  value={newSettingType}
                  onChange={(e) => setNewSettingType(e.target.value)}
                >
                  <option value="department">Department</option>
                  <option value="designation">Designation</option>
                  <option value="shift">Shift Timing</option>
                </select>
              </label>
              <label className="fees-light-field">
                <span>Name / Label</span>
                <input
                  type="text"
                  required
                  value={newSettingTitle}
                  onChange={(e) => setNewSettingTitle(e.target.value)}
                  placeholder="e.g. Science Dept / PGT / Morning Shift"
                />
              </label>
              <button type="submit" className="fees-purple-btn" disabled={saving}>
                <Plus size={14} /> Add
              </button>
            </form>
          )}

          <div className="responsive-table">
            <table className="fees-purple-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Label</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {settingsRecords.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="collect-empty-cell">
                      No custom staff settings yet. Add a department or designation above.
                    </td>
                  </tr>
                ) : (
                  settingsRecords.map((item) => (
                    <tr key={item._id}>
                      <td>{item.payload?.settingType || item.groupName || "department"}</td>
                      <td className="fees-cell-strong">{item.title}</td>
                      <td>{item.status || "Active"}</td>
                      <td>
                        {canEditStaff && (
                          <button
                            type="button"
                            className="collect-row-revert-btn"
                            onClick={() => handleDeleteSetting(item._id)}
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
      ) : (
        <>
          <section className="fees-search-card">
            <div className="erp-filter-bar">
              <label className="fees-light-field">
                <span>Search Staff</span>
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search by name, code, department, phone..."
                />
              </label>

              {canEditStaff && dirtyIds.length > 0 && (
                <button
                  type="button"
                  className="collect-row-pay-btn erp-save-all-btn"
                  disabled={saving}
                  onClick={saveAllDirty}
                >
                  <Save size={14} /> Save All ({dirtyIds.length})
                </button>
              )}
            </div>
          </section>

          <section className="fees-results-card">
            <div className="fees-results-toolbar">
              <strong>
                {staffToolTabs.find((t) => t.id === activeTool)?.label}
              </strong>
              <span className="fees-results-count">
                {loading ? "Loading..." : `${visibleStaff.length} staff members`}
              </span>
            </div>

            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Staff Name</th>
                    {activeTool === "details" && (
                      <>
                        <th>Phone</th>
                        <th>Email</th>
                        <th>Department</th>
                        <th>Designation</th>
                      </>
                    )}
                    {activeTool === "kyc" && (
                      <>
                        <th>Aadhaar No</th>
                        <th>PAN No</th>
                        <th>Bank Name</th>
                        <th>Account No</th>
                        <th>IFSC</th>
                      </>
                    )}
                    {activeTool === "other" && (
                      <>
                        <th>Qualification</th>
                        <th>Experience (Yrs)</th>
                        <th>Joining Date</th>
                        <th>Blood Group</th>
                        <th>Emergency Phone</th>
                        <th>Address</th>
                      </>
                    )}
                    {activeTool === "biometric" && (
                      <>
                        <th>Department</th>
                        <th>Biometric / RFID Code</th>
                      </>
                    )}
                    {activeTool === "disabled" && (
                      <>
                        <th>Department</th>
                        <th>Phone</th>
                        <th>Status</th>
                      </>
                    )}
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleStaff.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="collect-empty-cell">
                        No staff records matched.
                      </td>
                    </tr>
                  ) : (
                    visibleStaff.map((member) => {
                      const id = member._id || member.id;
                      const isDirty = Boolean(
                        drafts[id] && Object.keys(drafts[id]).length > 0
                      );

                      return (
                        <tr key={id}>
                          <td>{member.employeeCode || "-"}</td>
                          <td className="fees-cell-strong">{member.name}</td>

                          {activeTool === "details" && (
                            <>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "phone")}
                                  onChange={(e) =>
                                    updateField(id, "phone", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="email"
                                  className="erp-table-input"
                                  value={getValue(member, "email")}
                                  onChange={(e) =>
                                    updateField(id, "email", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "department")}
                                  onChange={(e) =>
                                    updateField(id, "department", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "designation")}
                                  onChange={(e) =>
                                    updateField(id, "designation", e.target.value)
                                  }
                                />
                              </td>
                            </>
                          )}

                          {activeTool === "kyc" && (
                            <>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "aadharNo")}
                                  onChange={(e) =>
                                    updateField(id, "aadharNo", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "panNo")}
                                  onChange={(e) =>
                                    updateField(id, "panNo", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "bankName")}
                                  onChange={(e) =>
                                    updateField(id, "bankName", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "accountNo")}
                                  onChange={(e) =>
                                    updateField(id, "accountNo", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "ifscCode")}
                                  onChange={(e) =>
                                    updateField(id, "ifscCode", e.target.value)
                                  }
                                />
                              </td>
                            </>
                          )}

                          {activeTool === "other" && (
                            <>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "qualification")}
                                  onChange={(e) =>
                                    updateField(id, "qualification", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="number"
                                  className="erp-table-input"
                                  value={getValue(member, "experienceYears")}
                                  onChange={(e) =>
                                    updateField(id, "experienceYears", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="date"
                                  className="erp-table-input"
                                  value={getValue(member, "joiningDate")}
                                  onChange={(e) =>
                                    updateField(id, "joiningDate", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "bloodGroup")}
                                  onChange={(e) =>
                                    updateField(id, "bloodGroup", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "emergencyContact")}
                                  onChange={(e) =>
                                    updateField(id, "emergencyContact", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "address")}
                                  onChange={(e) =>
                                    updateField(id, "address", e.target.value)
                                  }
                                />
                              </td>
                            </>
                          )}

                          {activeTool === "biometric" && (
                            <>
                              <td>{member.department || "-"}</td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(member, "biometricCode")}
                                  onChange={(e) =>
                                    updateField(id, "biometricCode", e.target.value)
                                  }
                                  placeholder="Biometric ID"
                                />
                              </td>
                            </>
                          )}

                          {activeTool === "disabled" && (
                            <>
                              <td>{member.department || "-"}</td>
                              <td>{member.phone || "-"}</td>
                              <td>
                                <span className="collect-status-pill pending">
                                  {member.status}
                                </span>
                              </td>
                            </>
                          )}

                          <td>
                            {activeTool === "disabled" ? (
                              canEditStaff && (
                                <button
                                  type="button"
                                  className="collect-row-pay-btn"
                                  disabled={saving}
                                  onClick={() => handleReactivateStaff(member)}
                                >
                                  <RotateCcw size={13} /> Activate
                                </button>
                              )
                            ) : (
                              canEditStaff && (
                                <button
                                  type="button"
                                  className={
                                    isDirty ? "collect-row-pay-btn" : "fees-purple-btn"
                                  }
                                  disabled={saving || !isDirty}
                                  onClick={() => saveRow(member)}
                                >
                                  <Save size={13} /> {isDirty ? "Save" : "Saved"}
                                </button>
                              )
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
        </>
      )}
    </div>
  );
}

export default StaffToolsPage;
