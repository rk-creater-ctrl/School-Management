import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Download, KeyRound, Plus, RotateCcw, Save, Search, Trash2, Upload } from "lucide-react";
import { authAPI, erpAPI, studentsAPI, uploadsAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";
import { resolveMediaUrl } from "../utils/branding";
import { mergeClassOptions } from "../utils/classes";

const toolTabs = [
  { id: "mobile", label: "Mobile No Update" },
  { id: "profile", label: "Student Update" },
  { id: "bank", label: "Student Bank Update" },
  { id: "class", label: "Update Class" },
  { id: "aadhar", label: "Aadhar / Child ID" },
  { id: "apaar", label: "APAAR ID / PEN No" },
  { id: "house", label: "House Update" },
  { id: "biometric", label: "Biometric Update" },
  { id: "upload-image", label: "Upload Image" },
  { id: "download-image", label: "Download Image" },
  { id: "delete-image", label: "Image Delete" },
  { id: "passwords", label: "Bulk Change Password" },
  { id: "disabled", label: "Disabled Students" },
  { id: "categories", label: "Student Categories" },
  { id: "houses", label: "Student House" },
  { id: "disable-reasons", label: "Disable Reason" },
];

function StudentToolsPage() {
  const { tool = "mobile" } = useParams();
  const navigate = useNavigate();
  const activeTool = toolTabs.some((t) => t.id === tool) ? tool : "mobile";

  const currentUser = getStoredUser();
  const canEditStudents = canUseRole(["students.edit", "students.manage"], currentUser);
  const canEditPasswords = canUseRole(["users.manage", "students.manage"], currentUser);

  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [users, setUsers] = useState([]);
  const [configRecords, setConfigRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSection, setSelectedSection] = useState("");
  const [searchText, setSearchText] = useState("");
  const [drafts, setDrafts] = useState({});
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkClassTarget, setBulkClassTarget] = useState("");
  const [bulkSectionTarget, setBulkSectionTarget] = useState("");
  const [bulkHouseTarget, setBulkHouseTarget] = useState("");
  const [passwordDrafts, setPasswordDrafts] = useState({});
  const [newConfigTitle, setNewConfigTitle] = useState("");
  const [newConfigNote, setNewConfigNote] = useState("");

  const fetchAll = useCallback(async () => {
    const [studentsRes, classesRes, cfgRes, usersRes] = await Promise.all([
      studentsAPI.getAll(),
      studentsAPI.getClasses().catch(() => ({ data: [] })),
      erpAPI.list("studentConfig").catch(() => ({ data: [] })),
      authAPI.listUsers().catch(() => ({ data: [] })),
    ]);

    return {
      students: studentsRes.data || [],
      classes: classesRes.data || [],
      configRecords: cfgRes.data || [],
      users: usersRes.data || [],
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setStudents(data.students);
        setClasses(data.classes);
        setConfigRecords(data.configRecords);
        setUsers(data.users);
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(err.response?.data?.error || "Failed to load student records.");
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
      setStudents(data.students);
      setClasses(data.classes);
      setConfigRecords(data.configRecords);
      setUsers(data.users);
      setDrafts({});
    } catch (err) {
      setError(err.response?.data?.error || "Failed to refresh student records.");
    }
  }

  const classOptions = useMemo(
    () => mergeClassOptions(classes, students),
    [classes, students]
  );

  const sectionOptions = useMemo(() => {
    const pool = selectedClass
      ? students.filter((s) => s.className === selectedClass)
      : students;
    const set = new Set(pool.map((s) => String(s.section || "").trim()).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [selectedClass, students]);

  const categoriesList = useMemo(
    () => configRecords.filter((r) => r.payload?.configType === "category"),
    [configRecords]
  );
  const housesList = useMemo(
    () => configRecords.filter((r) => r.payload?.configType === "house"),
    [configRecords]
  );
  const disableReasonsList = useMemo(
    () => configRecords.filter((r) => r.payload?.configType === "disableReason"),
    [configRecords]
  );

  const visibleStudents = useMemo(() => {
    const needle = searchText.trim().toLowerCase();
    return students.filter((s) => {
      const isDisabled = ["disabled", "inactive"].includes(String(s.status || "").toLowerCase());
      if (activeTool === "disabled") {
        if (!isDisabled) return false;
      }

      if (selectedClass && s.className !== selectedClass) return false;
      if (selectedSection && String(s.section || "").trim() !== selectedSection) return false;

      if (needle) {
        const matchFields = [
          s.name,
          s.admissionNo,
          s.scholarNo,
          s.fatherName,
          s.mobileNo,
          s.className,
        ]
          .filter(Boolean)
          .map((v) => String(v).toLowerCase());
        if (!matchFields.some((v) => v.includes(needle))) return false;
      }

      return true;
    });
  }, [activeTool, searchText, selectedClass, selectedSection, students]);

  const dirtyStudentIds = useMemo(
    () =>
      Object.keys(drafts).filter(
        (id) => drafts[id] && Object.keys(drafts[id]).length > 0
      ),
    [drafts]
  );

  function getValue(student, field) {
    if (drafts[student._id] && drafts[student._id][field] !== undefined) {
      return drafts[student._id][field];
    }
    return student[field] ?? "";
  }

  function updateField(studentId, field, value) {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [field]: value,
      },
    }));
  }

  async function saveSingleStudent(student) {
    const patch = drafts[student._id];
    if (!patch || Object.keys(patch).length === 0) return;

    try {
      setSaving(true);
      setError("");
      await studentsAPI.update(student._id, patch);
      setStatusMessage(`Updated ${student.name}.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || `Failed to update ${student.name}.`);
    } finally {
      setSaving(false);
    }
  }

  async function saveAllDirty() {
    if (dirtyStudentIds.length === 0) return;
    try {
      setSaving(true);
      setError("");
      for (const id of dirtyStudentIds) {
        await studentsAPI.update(id, drafts[id]);
      }
      setStatusMessage(`Saved changes for ${dirtyStudentIds.length} students.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save batch changes.");
    } finally {
      setSaving(false);
    }
  }

  async function applyBulkUpdate(patchBuilder, label) {
    if (selectedIds.length === 0) {
      setStatusMessage("Select at least one student first.");
      return;
    }
    const patch = patchBuilder();
    if (!patch || Object.keys(patch).length === 0) {
      setStatusMessage(`Choose a ${label} value first.`);
      return;
    }

    try {
      setSaving(true);
      setError("");
      for (const id of selectedIds) {
        await studentsAPI.update(id, patch);
      }
      setSelectedIds([]);
      setStatusMessage(`Updated ${label} for ${selectedIds.length} students.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || `Failed to update ${label}.`);
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoUpload(student, file) {
    if (!file) return;
    try {
      setSaving(true);
      setError("");
      const uploadRes = await uploadsAPI.profilePhoto(file);
      const photoUrl = uploadRes.data?.url || uploadRes.data?.fileUrl || uploadRes.data?.path;
      if (!photoUrl) throw new Error("Upload did not return image URL.");
      await studentsAPI.update(student._id, { photoUrl });
      setStatusMessage(`Photo uploaded for ${student.name}.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || err.message || "Failed to upload photo.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePhoto(student) {
    try {
      setSaving(true);
      setError("");
      await studentsAPI.update(student._id, { photoUrl: "" });
      setStatusMessage(`Photo removed for ${student.name}.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to delete photo.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleDisable(student, nextStatus) {
    try {
      setSaving(true);
      setError("");
      await studentsAPI.update(student._id, { status: nextStatus });
      setStatusMessage(
        `${student.name} marked as ${nextStatus === "active" ? "Active" : "Disabled"}.`
      );
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update student status.");
    } finally {
      setSaving(false);
    }
  }

  async function handleResetUserPassword(user) {
    const nextPassword = String(passwordDrafts[user._id || user.id] || "").trim();
    if (nextPassword.length < 4) {
      setError("Enter at least 4 characters for the new password.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      await authAPI.updateUser(user._id || user.id, { password: nextPassword });
      setPasswordDrafts((prev) => ({ ...prev, [user._id || user.id]: "" }));
      setStatusMessage(`Password updated for ${user.username || user.email}.`);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update user password.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddConfigItem(configType, event) {
    event.preventDefault();
    if (!newConfigTitle.trim()) return;
    try {
      setSaving(true);
      setError("");
      await erpAPI.create("studentConfig", {
        title: newConfigTitle.trim(),
        status: "Active",
        note: newConfigNote.trim(),
        payload: { configType, note: newConfigNote.trim() },
      });
      setNewConfigTitle("");
      setNewConfigNote("");
      setStatusMessage("Configuration item saved.");
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to add item.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfigItem(id) {
    try {
      setSaving(true);
      await erpAPI.remove("studentConfig", id);
      setStatusMessage("Removed configuration item.");
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to remove item.");
    } finally {
      setSaving(false);
    }
  }

  const isConfigTab = ["categories", "houses", "disable-reasons"].includes(activeTool);

  const studentUsers = useMemo(() => {
    const needle = searchText.trim().toLowerCase();
    return users
      .filter((u) => ["student", "parent"].includes(String(u.role || "").toLowerCase()))
      .filter((u) => {
        if (!needle) return true;
        return [u.name, u.username, u.email, u.phone]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(needle));
      });
  }, [searchText, users]);

  function toggleRowCheck(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleAllRows() {
    if (visibleStudents.length > 0 && selectedIds.length === visibleStudents.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleStudents.map((s) => s._id));
    }
  }

  return (
    <div className="erp-tools-shell">
      <div className="erp-tools-tabs no-print">
        {toolTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`erp-tool-tab ${activeTool === tab.id ? "active" : ""}`}
            onClick={() => {
              setStatusMessage("");
              setError("");
              setSelectedIds([]);
              navigate(`/students/tools/${tab.id}`);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && <div className="inline-alert">{error}</div>}
      {statusMessage && <div className="inline-success">{statusMessage}</div>}

      {isConfigTab ? (
        <section className="fees-results-card">
          <div className="erp-card-head">
            <h3>
              {activeTool === "categories"
                ? "Student Categories"
                : activeTool === "houses"
                ? "Student Houses"
                : "Disable Reasons"}
            </h3>
          </div>

          {canEditStudents && (
            <form
              className="erp-inline-form"
              onSubmit={(e) =>
                handleAddConfigItem(
                  activeTool === "categories"
                    ? "category"
                    : activeTool === "houses"
                    ? "house"
                    : "disableReason",
                  e
                )
              }
            >
              <label className="fees-light-field">
                <span>
                  {activeTool === "categories"
                    ? "Category Name"
                    : activeTool === "houses"
                    ? "House Name"
                    : "Disable Reason"}
                </span>
                <input
                  type="text"
                  required
                  value={newConfigTitle}
                  onChange={(e) => setNewConfigTitle(e.target.value)}
                  placeholder={
                    activeTool === "categories"
                      ? "e.g. General / OBC / SC / ST"
                      : activeTool === "houses"
                      ? "e.g. Red House / Tagore"
                      : "e.g. TC Issued / Transfer"
                  }
                />
              </label>

              <label className="fees-light-field">
                <span>Description / Color (Optional)</span>
                <input
                  type="text"
                  value={newConfigNote}
                  onChange={(e) => setNewConfigNote(e.target.value)}
                  placeholder="Optional note"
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
                  <th>#</th>
                  <th>Name</th>
                  <th>Note</th>
                  <th>Students Count</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(activeTool === "categories"
                  ? categoriesList
                  : activeTool === "houses"
                  ? housesList
                  : disableReasonsList
                ).map((item, idx) => {
                  const count =
                    activeTool === "categories"
                      ? students.filter(
                          (s) =>
                            String(s.category || "").toLowerCase() ===
                            String(item.title || "").toLowerCase()
                        ).length
                      : activeTool === "houses"
                      ? students.filter(
                          (s) =>
                            String(s.house || "").toLowerCase() ===
                            String(item.title || "").toLowerCase()
                        ).length
                      : "-";

                  return (
                    <tr key={item._id}>
                      <td>{idx + 1}</td>
                      <td className="fees-cell-strong">{item.title}</td>
                      <td>{item.note || item.payload?.note || "-"}</td>
                      <td>{count}</td>
                      <td>
                        {canEditStudents && (
                          <button
                            type="button"
                            className="collect-row-revert-btn"
                            onClick={() => handleDeleteConfigItem(item._id)}
                            title="Delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {(activeTool === "categories"
                  ? categoriesList
                  : activeTool === "houses"
                  ? housesList
                  : disableReasonsList
                ).length === 0 && (
                  <tr>
                    <td colSpan={5} className="collect-empty-cell">
                      No items configured yet. Add one above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : activeTool === "passwords" ? (
        <section className="fees-results-card">
          <div className="erp-card-head">
            <h3>Bulk Change Password (Student &amp; Parent Logins)</h3>
            <div className="erp-filter-row">
              <div className="erp-search-input">
                <Search size={14} />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search by name, username, email..."
                />
              </div>
            </div>
          </div>

          <div className="responsive-table">
            <table className="fees-purple-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Username</th>
                  <th>Email / Phone</th>
                  <th>New Password</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {studentUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="collect-empty-cell">
                      No student or parent login accounts found. Create logins in Users &amp; Permissions.
                    </td>
                  </tr>
                ) : (
                  studentUsers.map((user) => {
                    const uid = user._id || user.id;
                    return (
                      <tr key={uid}>
                        <td className="fees-cell-strong">{user.name}</td>
                        <td>{user.role}</td>
                        <td>{user.username || "-"}</td>
                        <td>{user.email || user.phone || "-"}</td>
                        <td>
                          <input
                            type="text"
                            className="erp-table-input"
                            value={passwordDrafts[uid] || ""}
                            onChange={(e) =>
                              setPasswordDrafts((prev) => ({
                                ...prev,
                                [uid]: e.target.value,
                              }))
                            }
                            placeholder="Enter new password"
                          />
                        </td>
                        <td>
                          {canEditPasswords && (
                            <button
                              type="button"
                              className="fees-purple-btn"
                              disabled={saving}
                              onClick={() => handleResetUserPassword(user)}
                            >
                              <KeyRound size={13} /> Update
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
      ) : (
        <>
          <section className="fees-search-card">
            <div className="erp-filter-bar">
              <label className="fees-light-field">
                <span>Class</span>
                <select
                  value={selectedClass}
                  onChange={(e) => {
                    setSelectedClass(e.target.value);
                    setSelectedSection("");
                  }}
                >
                  <option value="">All Classes</option>
                  {classOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="fees-light-field">
                <span>Section</span>
                <select
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                >
                  <option value="">All Sections</option>
                  {sectionOptions.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </label>

              <label className="fees-light-field">
                <span>Search Student</span>
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Name, Adm No, Father, Mobile..."
                />
              </label>

              {canEditStudents && dirtyStudentIds.length > 0 && (
                <button
                  type="button"
                  className="collect-row-pay-btn erp-save-all-btn"
                  disabled={saving}
                  onClick={saveAllDirty}
                >
                  <Save size={14} /> Save All Changes ({dirtyStudentIds.length})
                </button>
              )}
            </div>

            {activeTool === "class" && canEditStudents && (
              <div className="erp-bulk-action-bar">
                <span>
                  Bulk Update Checked ({selectedIds.length}):
                </span>
                <select
                  className="erp-table-input"
                  style={{ maxWidth: 200 }}
                  value={bulkClassTarget}
                  onChange={(e) => setBulkClassTarget(e.target.value)}
                >
                  <option value="">Select Target Class</option>
                  {classOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="erp-table-input"
                  value={bulkSectionTarget}
                  onChange={(e) => setBulkSectionTarget(e.target.value)}
                  placeholder="Section (e.g. A)"
                />
                <button
                  type="button"
                  className="fees-purple-btn"
                  disabled={saving}
                  onClick={() =>
                    applyBulkUpdate(
                      () => ({
                        ...(bulkClassTarget.trim()
                          ? { className: bulkClassTarget.trim() }
                          : {}),
                        ...(bulkSectionTarget.trim()
                          ? { section: bulkSectionTarget.trim() }
                          : {}),
                      }),
                      "Class / Section"
                    )
                  }
                >
                  Apply to Selected
                </button>
              </div>
            )}

            {activeTool === "house" && canEditStudents && (
              <div className="erp-bulk-action-bar">
                <span>Bulk Assign House ({selectedIds.length}):</span>
                <input
                  type="text"
                  className="erp-table-input"
                  value={bulkHouseTarget}
                  onChange={(e) => setBulkHouseTarget(e.target.value)}
                  placeholder="Enter or pick House"
                  list="erp-house-datalist"
                />
                <datalist id="erp-house-datalist">
                  {housesList.map((h) => (
                    <option key={h._id} value={h.title} />
                  ))}
                </datalist>
                <button
                  type="button"
                  className="fees-purple-btn"
                  disabled={saving}
                  onClick={() =>
                    applyBulkUpdate(
                      () =>
                        bulkHouseTarget.trim()
                          ? { house: bulkHouseTarget.trim() }
                          : null,
                      "House"
                    )
                  }
                >
                  Assign House
                </button>
              </div>
            )}
          </section>

          <section className="fees-results-card">
            <div className="fees-results-toolbar">
              <strong>
                {toolTabs.find((t) => t.id === activeTool)?.label}
              </strong>
              <span className="fees-results-count">
                {loading ? "Loading..." : `${visibleStudents.length} students`}
              </span>
            </div>

            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    {(activeTool === "class" || activeTool === "house") && (
                      <th>
                        <input
                          type="checkbox"
                          checked={
                            visibleStudents.length > 0 &&
                            selectedIds.length === visibleStudents.length
                          }
                          onChange={toggleAllRows}
                        />
                      </th>
                    )}
                    <th>Adm No</th>
                    <th>Student Name</th>
                    <th>Class (Sec)</th>

                    {activeTool === "mobile" && (
                      <>
                        <th>Father Name</th>
                        <th>Mobile No</th>
                        <th>Emergency / Guardian Phone</th>
                      </>
                    )}

                    {activeTool === "profile" && (
                      <>
                        <th>Father Name</th>
                        <th>Mother Name</th>
                        <th>DOB</th>
                        <th>Gender</th>
                        <th>Category</th>
                        <th>Address</th>
                      </>
                    )}

                    {activeTool === "bank" && (
                      <>
                        <th>Bank Name</th>
                        <th>Account No</th>
                        <th>IFSC Code</th>
                      </>
                    )}

                    {activeTool === "class" && (
                      <>
                        <th>Class</th>
                        <th>Section</th>
                        <th>Roll No</th>
                      </>
                    )}

                    {activeTool === "aadhar" && (
                      <>
                        <th>Aadhar No</th>
                        <th>Child ID</th>
                        <th>SSSM ID</th>
                        <th>Family ID</th>
                      </>
                    )}

                    {activeTool === "apaar" && (
                      <>
                        <th>APAAR ID</th>
                        <th>UDISE PEN No</th>
                        <th>Enrolment No</th>
                        <th>Scholar No</th>
                      </>
                    )}

                    {activeTool === "house" && (
                      <>
                        <th>Father Name</th>
                        <th>House</th>
                      </>
                    )}

                    {activeTool === "biometric" && (
                      <>
                        <th>Father Name</th>
                        <th>Biometric / RFID Code</th>
                      </>
                    )}

                    {(activeTool === "upload-image" ||
                      activeTool === "download-image" ||
                      activeTool === "delete-image") && (
                      <>
                        <th>Father Name</th>
                        <th>Photo Preview</th>
                      </>
                    )}

                    {activeTool === "disabled" && (
                      <>
                        <th>Father Name</th>
                        <th>Disable Reason</th>
                        <th>Status</th>
                      </>
                    )}

                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleStudents.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="collect-empty-cell">
                        No students matched this filter.
                      </td>
                    </tr>
                  ) : (
                    visibleStudents.map((student) => {
                      const isDirty = Boolean(
                        drafts[student._id] &&
                          Object.keys(drafts[student._id]).length > 0
                      );
                      const photoUrl = resolveMediaUrl(student.photoUrl || "");

                      return (
                        <tr key={student._id}>
                          {(activeTool === "class" || activeTool === "house") && (
                            <td>
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(student._id)}
                                onChange={() => toggleRowCheck(student._id)}
                              />
                            </td>
                          )}
                          <td>{student.admissionNo || "-"}</td>
                          <td className="fees-cell-strong">
                            <Link
                              to={`/students/${student._id}`}
                              className="fees-student-link"
                            >
                              {student.name}
                            </Link>
                          </td>
                          <td>
                            {student.className || "-"}{" "}
                            {student.section ? `(${student.section})` : ""}
                          </td>

                          {activeTool === "mobile" && (
                            <>
                              <td>{student.fatherName || "-"}</td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "mobileNo")}
                                  onChange={(e) =>
                                    updateField(student._id, "mobileNo", e.target.value)
                                  }
                                />
                              </td>
                              <td>{student.guardian?.phone || "-"}</td>
                            </>
                          )}

                          {activeTool === "profile" && (
                            <>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "fatherName")}
                                  onChange={(e) =>
                                    updateField(student._id, "fatherName", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "motherName")}
                                  onChange={(e) =>
                                    updateField(student._id, "motherName", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="date"
                                  className="erp-table-input"
                                  value={String(getValue(student, "dob") || "").slice(0, 10)}
                                  onChange={(e) =>
                                    updateField(student._id, "dob", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <select
                                  className="erp-table-input"
                                  value={getValue(student, "gender")}
                                  onChange={(e) =>
                                    updateField(student._id, "gender", e.target.value)
                                  }
                                >
                                  <option value="">Select</option>
                                  <option value="Male">Male</option>
                                  <option value="Female">Female</option>
                                  <option value="Other">Other</option>
                                </select>
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "category")}
                                  onChange={(e) =>
                                    updateField(student._id, "category", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "address")}
                                  onChange={(e) =>
                                    updateField(student._id, "address", e.target.value)
                                  }
                                />
                              </td>
                            </>
                          )}

                          {activeTool === "bank" && (
                            <>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "bankName")}
                                  onChange={(e) =>
                                    updateField(student._id, "bankName", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "accountNo")}
                                  onChange={(e) =>
                                    updateField(student._id, "accountNo", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "ifscCode")}
                                  onChange={(e) =>
                                    updateField(student._id, "ifscCode", e.target.value)
                                  }
                                />
                              </td>
                            </>
                          )}

                          {activeTool === "class" && (
                            <>
                              <td>
                                <select
                                  className="erp-table-input"
                                  value={getValue(student, "className")}
                                  onChange={(e) =>
                                    updateField(student._id, "className", e.target.value)
                                  }
                                >
                                  <option value="">Select Class</option>
                                  {classOptions.map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "section")}
                                  onChange={(e) =>
                                    updateField(student._id, "section", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "rollNo")}
                                  onChange={(e) =>
                                    updateField(student._id, "rollNo", e.target.value)
                                  }
                                />
                              </td>
                            </>
                          )}

                          {activeTool === "aadhar" && (
                            <>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "aadharNo")}
                                  onChange={(e) =>
                                    updateField(student._id, "aadharNo", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "childId")}
                                  onChange={(e) =>
                                    updateField(student._id, "childId", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "sssmid")}
                                  onChange={(e) =>
                                    updateField(student._id, "sssmid", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "familyId")}
                                  onChange={(e) =>
                                    updateField(student._id, "familyId", e.target.value)
                                  }
                                />
                              </td>
                            </>
                          )}

                          {activeTool === "apaar" && (
                            <>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "apaarId")}
                                  onChange={(e) =>
                                    updateField(student._id, "apaarId", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "udisePenNo")}
                                  onChange={(e) =>
                                    updateField(student._id, "udisePenNo", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "enrolmentNo")}
                                  onChange={(e) =>
                                    updateField(student._id, "enrolmentNo", e.target.value)
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "scholarNo")}
                                  onChange={(e) =>
                                    updateField(student._id, "scholarNo", e.target.value)
                                  }
                                />
                              </td>
                            </>
                          )}

                          {activeTool === "house" && (
                            <>
                              <td>{student.fatherName || "-"}</td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  list="erp-house-datalist"
                                  value={getValue(student, "house")}
                                  onChange={(e) =>
                                    updateField(student._id, "house", e.target.value)
                                  }
                                />
                              </td>
                            </>
                          )}

                          {activeTool === "biometric" && (
                            <>
                              <td>{student.fatherName || "-"}</td>
                              <td>
                                <input
                                  type="text"
                                  className="erp-table-input"
                                  value={getValue(student, "biometricCode")}
                                  onChange={(e) =>
                                    updateField(student._id, "biometricCode", e.target.value)
                                  }
                                  placeholder="Biometric / RFID ID"
                                />
                              </td>
                            </>
                          )}

                          {(activeTool === "upload-image" ||
                            activeTool === "download-image" ||
                            activeTool === "delete-image") && (
                            <>
                              <td>{student.fatherName || "-"}</td>
                              <td>
                                {photoUrl ? (
                                  <img
                                    src={photoUrl}
                                    alt={student.name}
                                    className="erp-thumb-img"
                                  />
                                ) : (
                                  <span className="erp-muted-tag">No Photo</span>
                                )}
                              </td>
                            </>
                          )}

                          {activeTool === "disabled" && (
                            <>
                              <td>{student.fatherName || "-"}</td>
                              <td>{student.disableReason || "-"}</td>
                              <td>
                                <span className="collect-status-pill pending">
                                  {student.status}
                                </span>
                              </td>
                            </>
                          )}

                          <td>
                            {activeTool === "upload-image" ? (
                              canEditStudents && (
                                <label className="fees-purple-btn erp-upload-label">
                                  <Upload size={13} /> Upload
                                  <input
                                    type="file"
                                    accept="image/*"
                                    hidden
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) handlePhotoUpload(student, f);
                                    }}
                                  />
                                </label>
                              )
                            ) : activeTool === "download-image" ? (
                              photoUrl ? (
                                <a
                                  href={photoUrl}
                                  download={`${student.admissionNo || student.name}.jpg`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="fees-collect-pill"
                                >
                                  <Download size={13} /> Download
                                </a>
                              ) : (
                                "-"
                              )
                            ) : activeTool === "delete-image" ? (
                              canEditStudents && photoUrl ? (
                                <button
                                  type="button"
                                  className="collect-btn-red"
                                  disabled={saving}
                                  onClick={() => handleDeletePhoto(student)}
                                >
                                  <Trash2 size={13} /> Delete Photo
                                </button>
                              ) : (
                                "-"
                              )
                            ) : activeTool === "disabled" ? (
                              canEditStudents && (
                                <button
                                  type="button"
                                  className="collect-row-pay-btn"
                                  disabled={saving}
                                  onClick={() => handleToggleDisable(student, "active")}
                                >
                                  <RotateCcw size={13} /> Re-Activate
                                </button>
                              )
                            ) : (
                              canEditStudents && (
                                <button
                                  type="button"
                                  className={
                                    isDirty ? "collect-row-pay-btn" : "fees-purple-btn"
                                  }
                                  disabled={saving || !isDirty}
                                  onClick={() => saveSingleStudent(student)}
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

export default StudentToolsPage;
