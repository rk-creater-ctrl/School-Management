import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Ban,
  Edit3,
  FileDown,
  IndianRupee,
  LayoutGrid,
  List,
  Plus,
  Printer,
  RotateCcw,
  Search,
  UserRound,
} from "lucide-react";
import { studentsAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";
import { requireRolePassword } from "../utils/superadminGuard";
import { getCurrentAcademicYear } from "../utils/academicYear";
import { resolveMediaUrl } from "../utils/branding";
import { mergeClassOptions } from "../utils/classes";

function StudentsPage() {
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSection, setSelectedSection] = useState("");
  const [admissionType, setAdmissionType] = useState("All");
  const [searchDetails, setSearchDetails] = useState("");
  const [quickFilter, setQuickFilter] = useState("");
  const [showDisabled, setShowDisabled] = useState(false);
  const [viewMode, setViewMode] = useState(() =>
    typeof window !== "undefined" && window.innerWidth <= 768 ? "details" : "list"
  );
  const [sortState, setSortState] = useState({ key: "name", dir: "asc" });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(max-width: 768px)");
    const syncView = (e) => {
      if (e.matches) setViewMode("details");
    };
    mq.addEventListener?.("change", syncView);
    return () => mq.removeEventListener?.("change", syncView);
  }, []);

  const navigate = useNavigate();
  const currentUser = getStoredUser();
  const canCreate = canUseRole(["students.create", "students.manage"], currentUser);
  const canEdit = canUseRole(["students.edit", "students.manage"], currentUser);
  const canViewFees = canUseRole(["fees.view"], currentUser);
  const activeYear = getCurrentAcademicYear();

  useEffect(() => {
    let active = true;
    Promise.all([
      studentsAPI.getAll(),
      studentsAPI.getClasses().catch(() => ({ data: [] })),
    ])
      .then(([studentsRes, classesRes]) => {
        if (!active) return;
        setStudents(studentsRes.data || []);
        setClasses(classesRes.data || []);
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(
          err.response?.data?.error || "Failed to load students. Is backend running?"
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleToggleDisable(student) {
    const isDisabled = ["disabled", "inactive"].includes(
      String(student.status || "").toLowerCase()
    );
    const nextStatus = isDisabled ? "active" : "disabled";

    const ok = await requireRolePassword(
      isDisabled ? "re-activate this student" : "disable this student",
      ["superadmin", "admin"]
    );
    if (!ok) return;

    let disableReason = student.disableReason || "";
    if (!isDisabled) {
      const reason = window.prompt(
        `Enter reason for disabling ${student.name} (optional):`,
        "TC Issued / Left School"
      );
      if (reason === null) return;
      disableReason = reason.trim();
    } else {
      disableReason = "";
    }

    try {
      await studentsAPI.update(student._id, {
        status: nextStatus,
        disableReason,
      });
      setStudents((prev) =>
        prev.map((s) =>
          s._id === student._id
            ? { ...s, status: nextStatus, disableReason }
            : s
        )
      );
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.error || "Failed to update student status. Please try again."
      );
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
    const set = new Set(
      pool.map((s) => String(s.section || "").trim()).filter(Boolean)
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [selectedClass, students]);

  const filteredStudents = useMemo(() => {
    const detailNeedle = searchDetails.trim().toLowerCase();
    const tableNeedle = quickFilter.trim().toLowerCase();

    const filtered = students.filter((s) => {
      const isDisabled = ["disabled", "inactive"].includes(
        String(s.status || "").toLowerCase()
      );
      if (!showDisabled && isDisabled) return false;
      if (selectedClass && s.className !== selectedClass) return false;
      if (selectedSection && String(s.section || "").trim() !== selectedSection) {
        return false;
      }

      if (admissionType !== "All") {
        const stuType = String(s.admissionType || s.admType || "New").toLowerCase();
        if (admissionType === "New" && !stuType.includes("new")) return false;
        if (
          admissionType === "Old" &&
          !stuType.includes("old") &&
          !stuType.includes("re-admission") &&
          !stuType.includes("regular")
        ) {
          return false;
        }
      }

      if (detailNeedle) {
        const haystacks = [
          s.name,
          s.admissionNo,
          s.scholarNo,
          s.fatherName,
          s.motherName,
          s.mobileNo,
          s.mobile,
          s.aadharNo,
          s.childId,
        ]
          .filter(Boolean)
          .map((v) => String(v).toLowerCase());
        if (!haystacks.some((v) => v.includes(detailNeedle))) return false;
      }

      if (tableNeedle) {
        const rowHay = [
          s.admissionNo,
          s.scholarNo,
          s.name,
          s.className,
          s.section,
          s.fatherName,
          s.motherName,
          s.mobileNo,
          s.aadharNo,
          s.childId,
          s.familyId,
        ]
          .filter(Boolean)
          .map((v) => String(v).toLowerCase());
        if (!rowHay.some((v) => v.includes(tableNeedle))) return false;
      }

      return true;
    });

    const mult = sortState.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const valA = String(a[sortState.key] || "");
      const valB = String(b[sortState.key] || "");
      return (
        valA.localeCompare(valB, undefined, { numeric: true, sensitivity: "base" }) *
        mult
      );
    });
  }, [
    admissionType,
    quickFilter,
    searchDetails,
    selectedClass,
    selectedSection,
    showDisabled,
    sortState,
    students,
  ]);

  function toggleSort(key) {
    setSortState((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    );
  }

  function exportCsv() {
    const headers = [
      "Admission No",
      "Scholar No",
      "Student Name",
      "Class",
      "Section",
      "Father Name",
      "Mother Name",
      "DOB",
      "Admission Date",
      "Gender",
      "Category",
      "Mobile No",
      "Aadhar No",
      "Child ID",
      "Family ID",
    ];
    const rows = filteredStudents.map((s) => [
      s.admissionNo || "",
      s.scholarNo || "",
      s.name || "",
      s.className || "",
      s.section || "",
      s.fatherName || "",
      s.motherName || "",
      formatShortDate(s.dob),
      formatShortDate(s.admissionDate || s.createdAt),
      s.gender || "",
      s.category || "",
      s.mobileNo || s.mobile || "",
      s.aadharNo || "",
      s.childId || "",
      s.familyId || "",
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")
      )
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "students-list.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="fees-page-shell">
      <header className="fees-page-top no-print">
        <div>
          <h1>Student List</h1>
          <p>Search by class, section, admission type, or student details.</p>
        </div>
        <div className="fees-page-top-actions">
          {canCreate && (
            <Link to="/students/new" className="fees-purple-btn" style={{ textDecoration: "none" }}>
              <Plus size={14} /> New Admission
            </Link>
          )}
        </div>
      </header>

      {error && <div className="inline-alert">{error}</div>}

      <section className="fees-search-card no-print">
        <form
          className="student-filter-row"
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          <label className="fees-light-field">
            <span>
              Class <em>*</em>
            </span>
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
              <option value="">Select</option>
              {sectionOptions.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </label>

          <label className="fees-light-field">
            <span>Admission type</span>
            <select
              value={admissionType}
              onChange={(e) => setAdmissionType(e.target.value)}
            >
              <option value="All">All</option>
              <option value="New">New</option>
              <option value="Old">Old / Re-Admission</option>
            </select>
          </label>

          <label className="fees-light-field student-filter-search">
            <span>Search by Details</span>
            <input
              type="text"
              value={searchDetails}
              onChange={(e) => setSearchDetails(e.target.value)}
              placeholder="Search By Student Name, Scholar Number, Admission No"
            />
          </label>

          <button type="submit" className="fees-purple-btn">
            <Search size={14} /> Search
          </button>
        </form>
      </section>

      <section className="fees-results-card">
        <div className="student-view-bar no-print">
          <div className="student-view-tabs">
            <button
              type="button"
              className={`student-view-tab ${viewMode === "list" ? "active" : ""}`}
              onClick={() => setViewMode("list")}
            >
              <List size={14} /> List View
            </button>
            <button
              type="button"
              className={`student-view-tab ${viewMode === "details" ? "active" : ""}`}
              onClick={() => setViewMode("details")}
            >
              <LayoutGrid size={14} /> Details View
            </button>
          </div>

          <div className="student-export-tools">
            <label className="collect-check-label" style={{ fontSize: 12.5 }}>
              <input
                type="checkbox"
                checked={showDisabled}
                onChange={(e) => setShowDisabled(e.target.checked)}
              />
              <span>Show Disabled</span>
            </label>
            <input
              type="text"
              className="fees-table-filter"
              value={quickFilter}
              onChange={(e) => setQuickFilter(e.target.value)}
              placeholder="Search..."
            />
            <button
              type="button"
              className="collect-icon-amber"
              title="Export CSV"
              onClick={exportCsv}
            >
              <FileDown size={14} />
            </button>
            <button
              type="button"
              className="collect-icon-purple"
              title="Print List"
              onClick={() => window.print()}
            >
              <Printer size={14} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="fees-results-empty">Loading students...</div>
        ) : viewMode === "details" ? (
          <div className="student-details-grid">
            {filteredStudents.length === 0 ? (
              <div className="collect-empty-cell">No students found.</div>
            ) : (
              filteredStudents.map((s) => {
                const photoUrl = resolveMediaUrl(s.photoUrl || "");
                return (
                  <article key={s._id} className="student-detail-card">
                    <div className="student-detail-top">
                      <div className="student-detail-photo">
                        {photoUrl ? (
                          <img src={photoUrl} alt={s.name} />
                        ) : (
                          <UserRound size={28} />
                        )}
                      </div>
                      <div className="student-detail-title">
                        <Link to={`/students/${s._id}`} className="fees-student-link">
                          {String(s.name || "-").toUpperCase()}
                        </Link>
                        <span>
                          {s.className || "-"}{s.section ? ` (${s.section})` : ""} • Adm: {s.admissionNo || "-"}
                        </span>
                        <small>
                          Father: {s.fatherName || "-"} | Mother: {s.motherName || "-"}
                        </small>
                        <small>Mobile: {s.mobileNo || s.mobile || "-"}</small>
                      </div>
                    </div>
                    <div className="student-detail-meta">
                      <span>DOB: {formatShortDate(s.dob)}</span>
                      <span>Category: {s.category || "-"}</span>
                      <span>Aadhar: {s.aadharNo || "-"}</span>
                      <span>Child ID: {s.childId || "-"}</span>
                    </div>
                    <div className="student-detail-actions no-print">
                      <Link to={`/students/${s._id}`} className="student-act-blue" title="View Profile">
                        <UserRound size={13} /> Profile
                      </Link>
                      {canEdit && (
                        <Link to={`/students/${s._id}/edit`} className="student-act-green" title="Edit">
                          <Edit3 size={13} /> Edit
                        </Link>
                      )}
                      {canViewFees && (
                        <Link to={`/fees/${s._id}/${activeYear}`} className="student-act-red" title="Collect Fees">
                          <IndianRupee size={13} /> Fees
                        </Link>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          className={
                            ["disabled", "inactive"].includes(String(s.status || "").toLowerCase())
                              ? "student-act-green"
                              : "student-act-slate"
                          }
                          title={
                            ["disabled", "inactive"].includes(String(s.status || "").toLowerCase())
                              ? "Re-Activate Student"
                              : "Disable Student"
                          }
                          onClick={() => handleToggleDisable(s)}
                        >
                          {["disabled", "inactive"].includes(String(s.status || "").toLowerCase()) ? (
                            <>
                              <RotateCcw size={13} /> Activate
                            </>
                          ) : (
                            <>
                              <Ban size={13} /> Disable
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : (
          <div className="responsive-table">
            <table className="fees-purple-table student-list-table">
              <thead>
                <tr>
                  <th className="no-print">Action</th>
                  <SortTh label="Admission No" sortKey="admissionNo" sortState={sortState} onSort={toggleSort} />
                  <SortTh label="Scholar No" sortKey="scholarNo" sortState={sortState} onSort={toggleSort} />
                  <SortTh label="Student Name" sortKey="name" sortState={sortState} onSort={toggleSort} />
                  <SortTh label="Class" sortKey="className" sortState={sortState} onSort={toggleSort} />
                  <SortTh label="Father's Name" sortKey="fatherName" sortState={sortState} onSort={toggleSort} />
                  <SortTh label="Mother's Name" sortKey="motherName" sortState={sortState} onSort={toggleSort} />
                  <th>DOB</th>
                  <th>Admission Date</th>
                  <th>Gender</th>
                  <th>Category</th>
                  <th>Mobile No</th>
                  <th>Adhar No</th>
                  <th>Child Id</th>
                  <th>Family Id</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={15} className="collect-empty-cell">
                      No students found.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => (
                    <tr key={s._id}>
                      <td className="no-print">
                        <div className="student-action-icons">
                          <button
                            type="button"
                            className="student-circle-btn blue"
                            title="View Profile"
                            onClick={() => navigate(`/students/${s._id}`)}
                          >
                            <UserRound size={12} />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              className="student-circle-btn green"
                              title="Edit Student"
                              onClick={() => navigate(`/students/${s._id}/edit`)}
                            >
                              <Edit3 size={12} />
                            </button>
                          )}
                          {canViewFees && (
                            <button
                              type="button"
                              className="student-circle-btn red"
                              title="Collect Fees"
                              onClick={() => navigate(`/fees/${s._id}/${activeYear}`)}
                            >
                              <IndianRupee size={12} />
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              className={`student-circle-btn ${
                                ["disabled", "inactive"].includes(
                                  String(s.status || "").toLowerCase()
                                )
                                  ? "green"
                                  : "slate"
                              }`}
                              title={
                                ["disabled", "inactive"].includes(
                                  String(s.status || "").toLowerCase()
                                )
                                  ? "Re-Activate Student"
                                  : "Disable Student"
                              }
                              onClick={() => handleToggleDisable(s)}
                            >
                              {["disabled", "inactive"].includes(
                                String(s.status || "").toLowerCase()
                              ) ? (
                                <RotateCcw size={12} />
                              ) : (
                                <Ban size={12} />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                      <td>{s.admissionNo || "-"}</td>
                      <td>{s.scholarNo || ""}</td>
                      <td className="fees-cell-strong">
                        <Link to={`/students/${s._id}`} className="fees-student-link">
                          {String(s.name || "-").toUpperCase()}
                        </Link>
                      </td>
                      <td>
                        {s.className || "-"}
                        {s.section ? `(${s.section})` : ""}
                      </td>
                      <td>{String(s.fatherName || "-").toUpperCase()}</td>
                      <td>{String(s.motherName || "").toUpperCase()}</td>
                      <td>{formatShortDate(s.dob)}</td>
                      <td>{formatShortDate(s.admissionDate || s.createdAt)}</td>
                      <td>{s.gender || "-"}</td>
                      <td>{s.category || "-"}</td>
                      <td>{s.mobileNo || s.mobile || "-"}</td>
                      <td>{s.aadharNo || ""}</td>
                      <td>{s.childId || ""}</td>
                      <td>{s.familyId || ""}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function SortTh({ label, sortKey, sortState, onSort }) {
  const active = sortState.key === sortKey;
  return (
    <th>
      <button
        type="button"
        className={`fees-sort-header ${active ? "active" : ""}`}
        onClick={() => onSort(sortKey)}
      >
        <span>{label}</span>
        <span className="fees-sort-arrows">
          {active ? (sortState.dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

function formatShortDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${day}-${month}-${d.getFullYear()}`;
}

export default StudentsPage;
