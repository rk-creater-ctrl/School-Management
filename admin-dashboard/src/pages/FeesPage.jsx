// src/pages/FeesPage.jsx
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { studentsAPI } from "../api";
import AcademicYearSelect from "../components/AcademicYearSelect";
import { getCurrentAcademicYear } from "../utils/academicYear";
import { canUseRole, getStoredUser } from "../permissions";

function FeesPage() {
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [validationMessage, setValidationMessage] = useState("");

  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSection, setSelectedSection] = useState("");
  const [searchDetails, setSearchDetails] = useState("");
  const [quickFilter, setQuickFilter] = useState("");
  const [activeYear, setActiveYear] = useState(getCurrentAcademicYear());

  const [appliedQuery, setAppliedQuery] = useState(null);
  const [sortState, setSortState] = useState({ key: "name", dir: "asc" });

  const currentUser = getStoredUser();
  const canOpenCollections = canUseRole(["fees.manage"], currentUser);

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
        setError(err.response?.data?.error || "Failed to load student records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const classOptions = useMemo(() => {
    const names = new Set([
      ...(classes || []),
      ...students.map((student) => student.className).filter(Boolean),
    ]);

    return Array.from(names).sort((a, b) =>
      String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" })
    );
  }, [classes, students]);

  const sectionOptions = useMemo(() => {
    const pool =
      selectedClass && selectedClass !== "__all__"
        ? students.filter((student) => student.className === selectedClass)
        : students;
    const sections = new Set(
      pool.map((student) => String(student.section || "").trim()).filter(Boolean)
    );
    return Array.from(sections).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
    );
  }, [selectedClass, students]);

  function handleClassChange(value) {
    setSelectedClass(value);
    setSelectedSection("");
    setValidationMessage("");
  }

  function runClassSectionSearch(event) {
    if (event) event.preventDefault();
    if (!selectedClass && !searchDetails.trim()) {
      setValidationMessage("Please select a Class or enter Student Name / Scholar No to search.");
      return;
    }
    setValidationMessage("");
    setQuickFilter("");
    setAppliedQuery({
      mode: "class",
      className: selectedClass,
      section: selectedSection,
      details: searchDetails.trim(),
    });
  }

  function runDetailsSearch(event) {
    if (event) event.preventDefault();
    const details = searchDetails.trim();
    if (!details && !selectedClass) {
      setValidationMessage("Enter Student Name, Scholar Number, Admission No, or Mobile to search.");
      return;
    }
    setValidationMessage("");
    setQuickFilter("");
    setAppliedQuery({
      mode: "details",
      className: selectedClass,
      section: selectedSection,
      details,
    });
  }

  function handleSelectEnter(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      runClassSectionSearch();
    }
  }

  function toggleSort(key) {
    setSortState((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    );
  }

  const matchedStudents = useMemo(() => {
    if (!appliedQuery) return [];

    const detailNeedle = String(appliedQuery.details || "").trim().toLowerCase();
    const tableNeedle = quickFilter.trim().toLowerCase();

    const filtered = students.filter((student) => {
      if (appliedQuery.className && appliedQuery.className !== "__all__") {
        if (student.className !== appliedQuery.className) return false;
      }

      if (appliedQuery.section) {
        if (String(student.section || "").trim().toLowerCase() !== appliedQuery.section.toLowerCase()) {
          return false;
        }
      }

      if (detailNeedle) {
        const haystacks = [
          student.name,
          student.scholarNo,
          student.studentCode,
          student.admissionNo,
          student.fatherName,
          student.mobileNo,
          student.mobile,
          student.guardian?.phone,
        ]
          .filter(Boolean)
          .map((value) => String(value).toLowerCase());

        if (!haystacks.some((value) => value.includes(detailNeedle))) return false;
      }

      if (tableNeedle) {
        const rowFields = [
          student.name,
          student.admissionType || student.admType,
          student.className,
          student.section,
          student.admissionNo,
          student.scholarNo,
          student.fatherName,
          student.mobileNo || student.mobile || student.guardian?.phone,
        ]
          .filter(Boolean)
          .map((value) => String(value).toLowerCase());

        if (!rowFields.some((value) => value.includes(tableNeedle))) return false;
      }

      return true;
    });

    const dirMultiplier = sortState.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const valA = getStudentSortValue(a, sortState.key);
      const valB = getStudentSortValue(b, sortState.key);
      return (
        valA.localeCompare(valB, undefined, { numeric: true, sensitivity: "base" }) *
        dirMultiplier
      );
    });
  }, [appliedQuery, quickFilter, sortState, students]);

  return (
    <div className="fees-page-shell">
      <header className="fees-page-top">
        <div>
          <h1>Collect Fees</h1>
          <p>Select class &amp; section or search by student details, then click Search or press Enter.</p>
        </div>
        <div className="fees-page-top-actions">
          <AcademicYearSelect
            className="fees-year-picker"
            value={activeYear}
            onChange={setActiveYear}
          />
          {canOpenCollections && (
            <Link className="secondary-button fees-collections-link" to="/fees/collections">
              Collections
            </Link>
          )}
        </div>
      </header>

      {error && <div className="inline-alert">{error}</div>}
      {validationMessage && <div className="inline-alert">{validationMessage}</div>}

      <section className="fees-search-card">
        <form className="fees-search-grid" onSubmit={runClassSectionSearch}>
          <div className="fees-search-class-group">
            <div className="fees-search-fields">
              <label className="fees-light-field">
                <span>
                  Class <em>*</em>
                </span>
                <select
                  value={selectedClass}
                  onChange={(e) => handleClassChange(e.target.value)}
                  onKeyDown={handleSelectEnter}
                >
                  <option value="">Select</option>
                  <option value="__all__">All Classes</option>
                  {classOptions.map((className) => (
                    <option key={className} value={className}>
                      {className}
                    </option>
                  ))}
                </select>
              </label>

              <label className="fees-light-field">
                <span>Section</span>
                <select
                  value={selectedSection}
                  onChange={(e) => {
                    setSelectedSection(e.target.value);
                    setValidationMessage("");
                  }}
                  onKeyDown={handleSelectEnter}
                >
                  <option value="">Select</option>
                  {sectionOptions.map((section) => (
                    <option key={section} value={section}>
                      {section}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="fees-search-submit-center">
              <button className="fees-purple-btn" type="submit">
                <Search size={14} /> Search
              </button>
            </div>
          </div>

          <div className="fees-search-details-group">
            <label className="fees-light-field">
              <span>Search by Details</span>
              <input
                type="text"
                value={searchDetails}
                onChange={(e) => {
                  setSearchDetails(e.target.value);
                  setValidationMessage("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    runDetailsSearch();
                  }
                }}
                placeholder="Search By Student Name, Scholar Number, Admission No"
              />
            </label>
            <button
              className="fees-purple-btn fees-details-btn"
              type="button"
              onClick={runDetailsSearch}
            >
              <Search size={14} /> Search
            </button>
          </div>
        </form>
      </section>

      {appliedQuery && (
        <section className="fees-results-card">
          <div className="fees-results-toolbar">
            <input
              className="fees-table-filter"
              type="text"
              value={quickFilter}
              onChange={(e) => setQuickFilter(e.target.value)}
              placeholder="Search..."
            />
            <span className="fees-results-count">
              {loading
                ? "Loading..."
                : `${matchedStudents.length} ${matchedStudents.length === 1 ? "student" : "students"}`}
            </span>
          </div>

          {loading ? (
            <div className="fees-results-empty">Loading students...</div>
          ) : (
            <>
              <div className="responsive-table fees-results-table-wrap fees-desktop-table">
                <table className="fees-purple-table">
                  <thead>
                    <tr>
                      <th>Action</th>
                      <SortableTh label="Student Name" sortKey="name" sortState={sortState} onSort={toggleSort} />
                      <SortableTh label="Adm Type" sortKey="admType" sortState={sortState} onSort={toggleSort} />
                      <SortableTh label="Class" sortKey="className" sortState={sortState} onSort={toggleSort} />
                      <SortableTh label="Section" sortKey="section" sortState={sortState} onSort={toggleSort} />
                      <SortableTh label="Admission No" sortKey="admissionNo" sortState={sortState} onSort={toggleSort} />
                      <SortableTh label="Father's Name" sortKey="fatherName" sortState={sortState} onSort={toggleSort} />
                      <SortableTh label="Mobile No" sortKey="mobileNo" sortState={sortState} onSort={toggleSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {matchedStudents.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="fees-results-empty-cell">
                          No students matched this filter.
                        </td>
                      </tr>
                    ) : (
                      matchedStudents.map((student) => {
                        const collectUrl = `/fees/${student._id}/${activeYear}`;
                        const mobile =
                          student.mobileNo || student.mobile || student.guardian?.phone || "";
                        const admType =
                          student.admissionType || student.admType || "";
                        return (
                          <tr key={student._id}>
                            <td>
                              <Link className="fees-collect-pill" to={collectUrl}>
                                Collect Fees
                              </Link>
                            </td>
                            <td className="fees-cell-strong">
                              <Link className="fees-student-link" to={collectUrl}>
                                {String(student.name || "-").toUpperCase()}
                              </Link>
                            </td>
                            <td>{admType}</td>
                            <td>{student.className || "-"}</td>
                            <td>{student.section || "-"}</td>
                            <td>{student.admissionNo || student.scholarNo || "-"}</td>
                            <td>{String(student.fatherName || "-").toUpperCase()}</td>
                            <td>{mobile}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="fees-mobile-cards student-details-grid">
                {matchedStudents.length === 0 ? (
                  <div className="collect-empty-cell">No students matched this filter.</div>
                ) : (
                  matchedStudents.map((student) => {
                    const collectUrl = `/fees/${student._id}/${activeYear}`;
                    const mobile =
                      student.mobileNo || student.mobile || student.guardian?.phone || "-";
                    const admType =
                      student.admissionType || student.admType || "Regular";
                    return (
                      <article key={student._id} className="student-detail-card">
                        <div className="student-detail-title">
                          <Link className="fees-student-link" to={collectUrl}>
                            {String(student.name || "-").toUpperCase()}
                          </Link>
                          <span>
                            {student.className || "-"}
                            {student.section ? ` (${student.section})` : ""} • Adm:{" "}
                            {student.admissionNo || student.scholarNo || "-"}
                          </span>
                          <small>Father: {String(student.fatherName || "-").toUpperCase()}</small>
                          <small>Mobile: {mobile}</small>
                        </div>
                        <div className="student-detail-meta">
                          <span>Adm Type: {admType}</span>
                          <span>Session: {activeYear}</span>
                        </div>
                        <div className="student-detail-actions">
                          <Link className="student-act-red" to={collectUrl}>
                            Collect Fees
                          </Link>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function SortableTh({ label, sortKey, sortState, onSort }) {
  const isActive = sortState.key === sortKey;
  return (
    <th>
      <button
        type="button"
        className={`fees-sort-header ${isActive ? "active" : ""}`}
        onClick={() => onSort(sortKey)}
      >
        <span>{label}</span>
        <span className="fees-sort-arrows">
          {isActive ? (sortState.dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

function getStudentSortValue(student, key) {
  if (key === "admType") return String(student.admissionType || student.admType || "");
  if (key === "className") return String(student.className || "");
  if (key === "section") return String(student.section || "");
  if (key === "admissionNo") return String(student.admissionNo || student.scholarNo || "");
  if (key === "fatherName") return String(student.fatherName || "");
  if (key === "mobileNo") return String(student.mobileNo || student.mobile || student.guardian?.phone || "");
  return String(student.name || "");
}

export default FeesPage;
