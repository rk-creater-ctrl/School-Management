import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BookOpen, Plus, RotateCcw, Search, X } from "lucide-react";
import { erpAPI, staffDirectoryAPI, studentsAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";

const libraryTabs = [
  { id: "members", label: "Issue Return" },
  { id: "add-student", label: "Add Student" },
  { id: "add-staff", label: "Add Staff Member" },
];

function LibraryManagerPage() {
  const { tab = "members" } = useParams();
  const navigate = useNavigate();
  const activeTab = libraryTabs.some((t) => t.id === tab) ? tab : "members";

  const currentUser = getStoredUser();
  const canManage = canUseRole(["library.manage", "library.edit"], currentUser);

  const [records, setRecords] = useState([]);
  const [students, setStudents] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [searchText, setSearchText] = useState("");
  const [selectedClass, setSelectedClass] = useState("");

  // Issue Book Modal
  const [issueMember, setIssueMember] = useState(null);
  const [issueBookId, setIssueBookId] = useState("");
  const [issueBookName, setIssueBookName] = useState("");

  const fetchAll = useCallback(async () => {
    const [libRes, stuRes, stfRes] = await Promise.all([
      erpAPI.list("library").catch(() => ({ data: [] })),
      studentsAPI.getAll().catch(() => ({ data: [] })),
      staffDirectoryAPI.getAll().catch(() => ({ data: [] })),
    ]);

    return {
      records: libRes.data || [],
      students: stuRes.data || [],
      staff: stfRes.data || [],
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setRecords(data.records);
        setStudents(data.students);
        setStaff(data.staff);
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(err.response?.data?.error || "Failed to load library records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchAll]);

  async function reload() {
    const data = await fetchAll();
    setRecords(data.records);
  }

  const members = useMemo(
    () => records.filter((r) => r.payload?.entryType === "member"),
    [records]
  );

  const books = useMemo(
    () =>
      records.filter(
        (r) => !r.payload?.entryType || r.payload?.entryType === "book"
      ),
    [records]
  );

  const memberByTargetId = useMemo(() => {
    const map = new Map();
    for (const m of members) {
      if (m.payload?.targetId) map.set(String(m.payload.targetId), m);
    }
    return map;
  }, [members]);

  const classOptions = useMemo(
    () =>
      [...new Set(students.map((s) => s.className).filter(Boolean))].sort((a, b) =>
        String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" })
      ),
    [students]
  );

  async function handleToggleStudentMember(student) {
    const existing = memberByTargetId.get(String(student._id));
    try {
      setSaving(true);
      setError("");
      if (existing) {
        await erpAPI.remove("library", existing._id);
        setStatusMessage(`Removed ${student.name} from library members.`);
      } else {
        const cardNo = `LIB-U-${String(members.length + 1).padStart(2, "0")}`;
        await erpAPI.create("library", {
          title: student.name,
          groupName: "Student",
          referenceNo: cardNo,
          status: "Active",
          payload: {
            entryType: "member",
            memberType: "Student",
            targetId: student._id,
            admissionNo: student.admissionNo || "",
            mobileNo: student.mobileNo || "",
          },
        });
        setStatusMessage(`Assigned Library Card ${cardNo} to ${student.name}.`);
      }
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update student membership.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStaffMember(member) {
    const targetId = member._id || member.id;
    const existing = memberByTargetId.get(String(targetId));
    try {
      setSaving(true);
      setError("");
      if (existing) {
        await erpAPI.remove("library", existing._id);
        setStatusMessage(`Removed ${member.name} from library members.`);
      } else {
        const cardNo = `LIB-S-${String(members.length + 1).padStart(2, "0")}`;
        await erpAPI.create("library", {
          title: member.name,
          groupName: "Teacher",
          referenceNo: cardNo,
          status: "Active",
          payload: {
            entryType: "member",
            memberType: "Teacher",
            targetId,
            email: member.email || "",
            mobileNo: member.phone || "",
          },
        });
        setStatusMessage(`Assigned Library Card ${cardNo} to ${member.name}.`);
      }
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update staff membership.");
    } finally {
      setSaving(false);
    }
  }

  async function handleIssueBookSubmit(event) {
    event.preventDefault();
    if (!issueMember || (!issueBookId && !issueBookName.trim())) return;

    try {
      setSaving(true);
      setError("");
      if (issueBookId) {
        const existingBook = books.find((b) => b._id === issueBookId);
        await erpAPI.update("library", issueBookId, {
          status: "Due",
          payload: {
            ...(existingBook?.payload || {}),
            issuedTo: `${issueMember.title} (${issueMember.referenceNo})`,
            issuedMemberId: issueMember._id,
          },
        });
      } else {
        await erpAPI.create("library", {
          title: issueBookName.trim(),
          groupName: "Issued Book",
          status: "Due",
          payload: {
            entryType: "book",
            issuedTo: `${issueMember.title} (${issueMember.referenceNo})`,
            issuedMemberId: issueMember._id,
          },
        });
      }
      setIssueMember(null);
      setIssueBookId("");
      setIssueBookName("");
      setStatusMessage("Book issued successfully.");
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to issue book.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReturnBook(book) {
    try {
      setSaving(true);
      await erpAPI.update("library", book._id, {
        status: "Returned",
        payload: {
          ...(book.payload || {}),
          issuedTo: "",
          issuedMemberId: "",
        },
      });
      setStatusMessage(`${book.title} marked as Returned.`);
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to return book.");
    } finally {
      setSaving(false);
    }
  }

  const filteredStudents = useMemo(() => {
    const term = searchText.trim().toLowerCase();
    return students.filter((s) => {
      if (selectedClass && s.className !== selectedClass) return false;
      if (term) {
        return [s.name, s.admissionNo, s.mobileNo]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(term));
      }
      return true;
    });
  }, [searchText, selectedClass, students]);

  const filteredStaff = useMemo(() => {
    const term = searchText.trim().toLowerCase();
    return staff.filter((m) => {
      if (!term) return true;
      return [m.name, m.email, m.phone]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term));
    });
  }, [searchText, staff]);

  return (
    <div className="erp-tools-shell">
      <div className="fees-page-top">
        <div className="erp-tools-tabs">
          <Link to="/modules/library" className="erp-tool-tab" style={{ textDecoration: "none" }}>
            Book List
          </Link>
          {libraryTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`erp-tool-tab ${activeTab === t.id ? "active" : ""}`}
              onClick={() => {
                setError("");
                setStatusMessage("");
                navigate(`/library/${t.id}`);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="inline-alert">{error}</div>}
      {statusMessage && <div className="inline-success">{statusMessage}</div>}

      {activeTab === "members" && (
        <div className="erp-stack">
          <section className="fees-results-card">
            <div className="fees-results-toolbar">
              <h3 className="erp-card-title" style={{ margin: 0 }}>
                Members ({members.length})
              </h3>
              <div className="erp-search-input">
                <Search size={14} />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search member..."
                />
              </div>
            </div>

            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Member Id</th>
                    <th>Library Card No</th>
                    <th>Admission No</th>
                    <th>Name</th>
                    <th>Member Type</th>
                    <th>Mobile No</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="collect-empty-cell">
                        Loading library members...
                      </td>
                    </tr>
                  ) : members.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="collect-empty-cell">
                        No library members yet. Use Add Student or Add Staff Member tabs.
                      </td>
                    </tr>
                  ) : (
                    members
                      .filter((m) =>
                        !searchText.trim()
                          ? true
                          : `${m.title} ${m.referenceNo} ${m.payload?.admissionNo}`
                              .toLowerCase()
                              .includes(searchText.trim().toLowerCase())
                      )
                      .map((m, idx) => (
                        <tr key={m._id}>
                          <td>{idx + 1}</td>
                          <td className="fees-cell-strong">{m.referenceNo}</td>
                          <td>{m.payload?.admissionNo || "-"}</td>
                          <td className="fees-cell-strong">{m.title}</td>
                          <td>{m.payload?.memberType || m.groupName || "Member"}</td>
                          <td>{m.payload?.mobileNo || "-"}</td>
                          <td>
                            {canManage && (
                              <button
                                type="button"
                                className="fees-purple-btn"
                                onClick={() => setIssueMember(m)}
                              >
                                <BookOpen size={13} /> Issue Book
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

          <section className="fees-results-card">
            <h3 className="erp-card-title">Currently Issued Books</h3>
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Book Title</th>
                    <th>Issued To</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {books.filter((b) => b.status === "Due" || b.payload?.issuedTo).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="collect-empty-cell">
                        No books currently issued out.
                      </td>
                    </tr>
                  ) : (
                    books
                      .filter((b) => b.status === "Due" || b.payload?.issuedTo)
                      .map((b) => (
                        <tr key={b._id}>
                          <td className="fees-cell-strong">{b.title}</td>
                          <td>{b.payload?.issuedTo || "-"}</td>
                          <td>
                            <span className="collect-status-pill partial">{b.status}</span>
                          </td>
                          <td>
                            {canManage && (
                              <button
                                type="button"
                                className="collect-row-pay-btn"
                                disabled={saving}
                                onClick={() => handleReturnBook(b)}
                              >
                                Mark Returned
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

      {activeTab === "add-student" && (
        <section className="fees-results-card">
          <div className="erp-filter-bar" style={{ marginBottom: 12 }}>
            <label className="fees-light-field" style={{ maxWidth: 220 }}>
              <span>Class</span>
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
            <label className="fees-light-field" style={{ maxWidth: 280 }}>
              <span>Search Student</span>
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Name, Admission No, Mobile..."
              />
            </label>
          </div>

          <div className="responsive-table">
            <table className="fees-purple-table">
              <thead>
                <tr>
                  <th>Library Card No</th>
                  <th>Admission No</th>
                  <th>Student Name</th>
                  <th>Class</th>
                  <th>Mobile No</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s) => {
                  const existing = memberByTargetId.get(String(s._id));
                  return (
                    <tr
                      key={s._id}
                      style={existing ? { background: "#dcfce7" } : undefined}
                    >
                      <td className="fees-cell-strong">{existing?.referenceNo || "-"}</td>
                      <td>{s.admissionNo || "-"}</td>
                      <td className="fees-cell-strong">{s.name}</td>
                      <td>{s.className}</td>
                      <td>{s.mobileNo || "-"}</td>
                      <td>
                        {canManage && (
                          <button
                            type="button"
                            className={existing ? "collect-row-revert-btn" : "fees-purple-btn"}
                            disabled={saving}
                            onClick={() => handleToggleStudentMember(s)}
                            title={existing ? "Remove Membership" : "Add Library Card"}
                          >
                            {existing ? <RotateCcw size={13} /> : <Plus size={13} />}
                          </button>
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

      {activeTab === "add-staff" && (
        <section className="fees-results-card">
          <div className="fees-results-toolbar">
            <h3 className="erp-card-title" style={{ margin: 0 }}>
              Staff Member List
            </h3>
            <input
              type="text"
              className="fees-table-filter"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search staff..."
            />
          </div>

          <div className="responsive-table">
            <table className="fees-purple-table">
              <thead>
                <tr>
                  <th>Library Card No</th>
                  <th>Staff Name</th>
                  <th>Email</th>
                  <th>Joining Date</th>
                  <th>Mobile No</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map((m) => {
                  const existing = memberByTargetId.get(String(m._id || m.id));
                  return (
                    <tr
                      key={m._id || m.id}
                      style={existing ? { background: "#dcfce7" } : undefined}
                    >
                      <td className="fees-cell-strong">{existing?.referenceNo || "-"}</td>
                      <td className="fees-cell-strong">{m.name}</td>
                      <td>{m.email || "-"}</td>
                      <td>{m.joiningDate || "-"}</td>
                      <td>{m.phone || "-"}</td>
                      <td>
                        {canManage && (
                          <button
                            type="button"
                            className={existing ? "collect-row-revert-btn" : "fees-purple-btn"}
                            disabled={saving}
                            onClick={() => handleToggleStaffMember(m)}
                            title={existing ? "Remove Membership" : "Add Library Card"}
                          >
                            {existing ? <RotateCcw size={13} /> : <Plus size={13} />}
                          </button>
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

      {issueMember && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-card collect-modal-light" onSubmit={handleIssueBookSubmit}>
            <div className="collect-modal-header">
              <h3>
                Issue Book to {issueMember.title} ({issueMember.referenceNo})
              </h3>
              <button
                type="button"
                className="icon-button"
                onClick={() => setIssueMember(null)}
              >
                <X size={16} />
              </button>
            </div>

            {books.filter((b) => b.status !== "Due").length > 0 && (
              <label className="fees-light-field">
                <span>Select Available Book from Library</span>
                <select
                  value={issueBookId}
                  onChange={(e) => setIssueBookId(e.target.value)}
                >
                  <option value="">Or type book title below</option>
                  {books
                    .filter((b) => b.status !== "Due")
                    .map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.title} ({b.groupName || "Book"})
                      </option>
                    ))}
                </select>
              </label>
            )}

            {!issueBookId && (
              <label className="fees-light-field">
                <span>Book Title *</span>
                <input
                  type="text"
                  required={!issueBookId}
                  value={issueBookName}
                  onChange={(e) => setIssueBookName(e.target.value)}
                  placeholder="Enter book title to issue"
                />
              </label>
            )}

            <div className="collect-modal-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setIssueMember(null)}
              >
                Cancel
              </button>
              <button type="submit" className="fees-purple-btn" disabled={saving}>
                Issue Book
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default LibraryManagerPage;
