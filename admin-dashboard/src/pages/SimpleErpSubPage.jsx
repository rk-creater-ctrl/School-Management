import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Download, Plus, Trash2 } from "lucide-react";
import { erpAPI, feesAPI, staffDirectoryAPI, studentsAPI, transportAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";
import { formatCurrency } from "../utils/feeReports";

const pageConfigs = {
  "academics/sections": {
    module: "academics",
    kind: "section",
    title: "Sections Master",
    subtitle: "Create and organize class sections (A, B, C, etc.).",
    field1Label: "Section Name *",
    field1Placeholder: "e.g. A / B / C",
    field2Label: "Class Applicable",
    field2Placeholder: "All / 10 th",
    manageRoles: ["classes.manage", "classes.edit"],
  },
  "academics/subjects": {
    module: "academics",
    kind: "subject",
    title: "Subjects Master",
    subtitle: "Manage theory & practical subjects taught in school.",
    field1Label: "Subject Name *",
    field1Placeholder: "e.g. English / Mathematics",
    field2Label: "Subject Code / Type",
    field2Placeholder: "e.g. 411 / Theory",
    manageRoles: ["classes.manage", "classes.edit"],
  },
  "academics/subject-groups": {
    module: "academics",
    kind: "subjectGroup",
    title: "Subject Groups",
    subtitle: "Group subjects by class stream or grade level.",
    field1Label: "Group Name *",
    field1Placeholder: "e.g. Primary / Class 9-10 CBSE",
    field2Label: "Subjects Included",
    field2Placeholder: "Hindi, English, Maths, Science, SST",
    manageRoles: ["classes.manage", "classes.edit"],
  },
  "academics/teacher-schedule": {
    module: "academics",
    kind: "teacherSchedule",
    title: "Teachers Schedule",
    subtitle: "Assign period schedules for each teacher.",
    field1Label: "Teacher & Subject *",
    field1Placeholder: "e.g. Anupama Mam - English",
    field2Label: "Class & Period Time",
    field2Placeholder: "e.g. 10 th (A) | 09:00 AM",
    manageRoles: ["classes.manage", "teachers.manage"],
  },
  "academics/class-teachers": {
    module: "academics",
    kind: "classTeacher",
    title: "Allocate Class Teacher",
    subtitle: "Assign class teachers to each class & section.",
    field1Label: "Class & Section *",
    field1Placeholder: "e.g. 10 th (A)",
    field2Label: "Class Teacher Name",
    field2Placeholder: "Teacher Name",
    manageRoles: ["classes.manage", "teachers.manage"],
  },
  "lesson-plan/lessons": {
    module: "lms",
    kind: "lesson",
    title: "Lessons Master",
    subtitle: "Manage chapters and units per class & subject.",
    field1Label: "Lesson / Chapter Title *",
    field1Placeholder: "e.g. Ch 1 - Real Numbers",
    field2Label: "Class & Subject",
    field2Placeholder: "e.g. 10 th - Maths",
    manageRoles: ["lms.manage", "teachers.manage"],
  },
  "lesson-plan/topics": {
    module: "lms",
    kind: "topic",
    title: "Topics Master",
    subtitle: "Break lessons into teachable daily topics.",
    field1Label: "Topic Name *",
    field1Placeholder: "e.g. Euclid Division Lemma",
    field2Label: "Lesson / Subject",
    field2Placeholder: "Ch 1 - Maths",
    manageRoles: ["lms.manage", "teachers.manage"],
  },
  "lesson-plan/syllabus": {
    module: "lms",
    kind: "syllabusStatus",
    title: "Manage Syllabus Status",
    subtitle: "Track completed & pending syllabus topics.",
    field1Label: "Subject & Chapter *",
    field1Placeholder: "e.g. Science Ch 3",
    field2Label: "Completion % / Teacher",
    field2Placeholder: "e.g. 75% Completed",
    manageRoles: ["lms.manage", "teachers.manage"],
  },
  "lesson-plan/copy": {
    module: "lms",
    kind: "lessonCopy",
    title: "Copy From Previous Session",
    subtitle: "Track syllabus templates carried forward from previous sessions.",
    field1Label: "Template Name *",
    field1Placeholder: "e.g. 2025-26 Science Plan",
    field2Label: "Target Class / Session",
    field2Placeholder: "e.g. Class 9 -> 2026-27",
    manageRoles: ["lms.manage", "teachers.manage"],
  },
  "exams/groups": {
    module: "exams",
    kind: "examGroup",
    title: "Exam Group",
    subtitle: "Configure Quarterly, Half Yearly, Annual & Unit Test groups.",
    field1Label: "Exam Group Name *",
    field1Placeholder: "e.g. Quarterly / Half Yearly / Annual",
    field2Label: "Session / Weightage",
    field2Placeholder: "e.g. 2026-27 (5%)",
    manageRoles: ["exams.manage"],
  },
  "exams/marks-all": {
    module: "exams",
    kind: "marksAllNote",
    title: "Marks (All-Subject) Entry",
    subtitle: "Open Marks & Results Workspace to enter all subjects together.",
    redirectLink: { to: "/results", label: "Open Marks & Results Workspace" },
    field1Label: "Batch / Exam Reference",
    field1Placeholder: "e.g. Annual 2026-27 Class 9th",
    field2Label: "Status Note",
    field2Placeholder: "Optional remark",
    manageRoles: ["exams.manage"],
  },
  "exams/admit-notes": {
    module: "exams",
    kind: "admitNote",
    title: "Admit Card Notes",
    subtitle: "Set instructions printed on student exam admit cards.",
    field1Label: "Instruction Title *",
    field1Placeholder: "e.g. Reporting Time / Uniform Rule",
    field2Label: "Instruction Detail",
    field2Placeholder: "Students must arrive 15 minutes before exam.",
    manageRoles: ["exams.manage"],
  },
  "exams/grades": {
    module: "exams",
    kind: "gradeRule",
    title: "Exam Grade Scale",
    subtitle: "Define percentage bands and grade labels (A+, A, B, etc.).",
    field1Label: "Grade Name *",
    field1Placeholder: "e.g. A+ (Distinction)",
    field2Label: "Percentage Range",
    field2Placeholder: "e.g. 85% - 100%",
    manageRoles: ["exams.manage"],
  },
  "certificates/issue": {
    module: "certificates",
    kind: "issuedCertificate",
    title: "Issue Certificate",
    subtitle: "Record issued Transfer, Character, or Bonafide certificates.",
    field1Label: "Student Name & Adm No *",
    field1Placeholder: "e.g. Ritik Kushwaha (653)",
    field2Label: "Certificate Type & Date",
    field2Placeholder: "e.g. TC / Bonafide - 2026-12-24",
    redirectLink: { to: "/documents", label: "Open Certificate & Document Designer" },
    manageRoles: ["documents.manage", "documents.edit"],
  },
  "certificates/issued": {
    module: "certificates",
    kind: "issuedCertificate",
    title: "Issue Certificate List",
    subtitle: "History of certificates issued to students.",
    field1Label: "Student Name & Adm No *",
    field1Placeholder: "e.g. Ritik Kushwaha (653)",
    field2Label: "Certificate Type",
    field2Placeholder: "TC / CC / Bonafide",
    redirectLink: { to: "/documents", label: "Open Document Printer" },
    manageRoles: ["documents.manage", "documents.edit"],
  },
  "inventory/issue": {
    module: "inventory",
    kind: "issueItem",
    title: "Issue Inventory Item",
    subtitle: "Issue uniforms, sports gear, or lab supplies to staff or students.",
    field1Label: "Item Name & Quantity *",
    field1Placeholder: "e.g. Cricket Bat x 2",
    field2Label: "Issued To",
    field2Placeholder: "Staff or Student Name",
    manageRoles: ["inventory.manage", "inventory.edit"],
  },
  "inventory/items": {
    module: "inventory",
    kind: "itemMaster",
    title: "Inventory Items Master",
    subtitle: "Maintain list of school stock items.",
    field1Label: "Item Name *",
    field1Placeholder: "e.g. Whiteboard Marker Box",
    field2Label: "Category / Unit",
    field2Placeholder: "Stationery / Box",
    manageRoles: ["inventory.manage"],
  },
  "inventory/categories": {
    module: "inventory",
    kind: "itemCategory",
    title: "Item Category",
    subtitle: "Organize stock into categories.",
    field1Label: "Category Name *",
    field1Placeholder: "e.g. Stationery / Furniture / Lab",
    field2Label: "Description",
    field2Placeholder: "Optional note",
    manageRoles: ["inventory.manage"],
  },
  "inventory/stores": {
    module: "inventory",
    kind: "itemStore",
    title: "Item Store",
    subtitle: "Define campus stock rooms & stores.",
    field1Label: "Store Name *",
    field1Placeholder: "e.g. Main Store Room",
    field2Label: "Store Code / Incharge",
    field2Placeholder: "STR-01",
    manageRoles: ["inventory.manage"],
  },
  "inventory/suppliers": {
    module: "inventory",
    kind: "itemSupplier",
    title: "Item Supplier",
    subtitle: "Manage vendor & supplier contact details.",
    field1Label: "Supplier / Firm Name *",
    field1Placeholder: "e.g. Agarwal Paper Mart",
    field2Label: "Phone / Address",
    field2Placeholder: "Mobile number",
    manageRoles: ["inventory.manage"],
  },
  "transport/routes": {
    module: "transport",
    kind: "route",
    title: "Transport Routes",
    subtitle: "Define school bus routes and major pickup stops.",
    field1Label: "Route Name *",
    field1Placeholder: "e.g. Urrahat - Baisa Road Route",
    field2Label: "Stops / Distance",
    field2Placeholder: "Katra, Urrahat, Silpara",
    redirectLink: { to: "/modules/transport", label: "Open Vehicles & Fleet" },
    manageRoles: ["transport.manage"],
  },
  "transport/allocate": {
    module: "transport",
    kind: "vehicleAllocation",
    title: "Allocate Vehicle to Route",
    subtitle: "Map buses/vans to routes and drivers.",
    field1Label: "Vehicle No *",
    field1Placeholder: "e.g. MP17-P-1042",
    field2Label: "Assigned Route & Driver",
    field2Placeholder: "Route 1 - Ramesh",
    redirectLink: { to: "/modules/transport", label: "Open Vehicles & Assign Students" },
    manageRoles: ["transport.manage"],
  },
  "transport/change": {
    module: "transport",
    kind: "vehicleChange",
    title: "Change Vehicle Request",
    subtitle: "Track student vehicle transfers cleanly.",
    field1Label: "Student Name & Adm No *",
    field1Placeholder: "Student Name",
    field2Label: "From -> To Vehicle",
    field2Placeholder: "Bus 1 -> Bus 2",
    redirectLink: { to: "/modules/transport", label: "Manage Bus Assignments" },
    manageRoles: ["transport.manage"],
  },
  "settings/holidays": {
    module: "schoolSettings",
    kind: "holiday",
    title: "School Holidays Calendar",
    subtitle: "Maintain academic year holiday dates.",
    field1Label: "Holiday Name *",
    field1Placeholder: "e.g. Diwali Vacation / Republic Day",
    field2Label: "Date / Duration",
    field2Placeholder: "e.g. 2026-01-26",
    manageRoles: ["settings.manage"],
  },
  "settings/whatsapp": {
    module: "schoolSettings",
    kind: "whatsappTemplate",
    title: "WhatsApp Templates",
    subtitle: "Reusable WhatsApp message templates for Fees, Attendance & Notices.",
    field1Label: "Template Title *",
    field1Placeholder: "e.g. Fee Due Reminder",
    field2Label: "Message Body",
    field2Placeholder: "Dear Parent, kindly pay pending school fee...",
    manageRoles: ["settings.manage"],
  },
};

function SimpleErpSubPage() {
  const { category = "", item = "" } = useParams();
  const routeKey = `${category}/${item}`;
  const config = pageConfigs[routeKey];

  const currentUser = getStoredUser();
  const [records, setRecords] = useState([]);
  const [extraRows, setExtraRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const [titleInput, setTitleInput] = useState("");
  const [detailInput, setDetailInput] = useState("");

  const isPrevYearTransport = routeKey === "transport/prev-year";
  const isCancelledFees = routeKey === "fees/cancelled";
  const isBackupRestore = routeKey === "settings/backup";

  const canManage = useMemo(() => {
    if (!config) return true;
    return canUseRole(config.manageRoles || ["settings.manage"], currentUser);
  }, [config, currentUser]);

  const fetchRecords = useCallback(async () => {
    if (isPrevYearTransport) {
      const res = await transportAPI.getFees({});
      return { records: [], extraRows: res.data || [] };
    }
    if (isCancelledFees) {
      const res = await feesAPI.getAll();
      const plans = res.data || [];
      const discountedOrZeroed = [];
      for (const p of plans) {
        for (const it of p.items || []) {
          if (it.mode === "MONTHLY") {
            for (const m of it.months || []) {
              if (Number(m.concessionAmount || 0) > 0 || m.includeLateFees === false) {
                discountedOrZeroed.push({
                  id: `${p._id}-${m.name}`,
                  studentId: p.student,
                  academicYear: p.academicYear,
                  studentName: p.studentName,
                  className: p.className,
                  head: `${it.label} (${m.name})`,
                  discount: Number(m.concessionAmount || 0),
                  fineWaived: m.includeLateFees === false ? "Yes" : "No",
                  status: m.status,
                });
              }
            }
          }
        }
      }
      return { records: [], extraRows: discountedOrZeroed };
    }
    if (isBackupRestore) {
      return { records: [], extraRows: [] };
    }
    if (!config) return { records: [], extraRows: [] };

    const res = await erpAPI.list(config.module);
    const list = (res.data || []).filter((r) => r.payload?.kind === config.kind);
    return { records: list, extraRows: [] };
  }, [config, isBackupRestore, isCancelledFees, isPrevYearTransport]);

  useEffect(() => {
    let active = true;
    fetchRecords()
      .then((data) => {
        if (!active) return;
        setRecords(data.records);
        setExtraRows(data.extraRows);
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(err.response?.data?.error || "Failed to load data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchRecords]);

  async function reload() {
    const data = await fetchRecords();
    setRecords(data.records);
    setExtraRows(data.extraRows);
  }

  async function handleAddRecord(event) {
    event.preventDefault();
    if (!config || !titleInput.trim()) return;
    try {
      setSaving(true);
      setError("");
      await erpAPI.create(config.module, {
        title: titleInput.trim(),
        groupName: detailInput.trim(),
        status: "Active",
        note: detailInput.trim(),
        payload: {
          kind: config.kind,
          detail: detailInput.trim(),
          createdAt: new Date().toISOString().slice(0, 10),
        },
      });
      setTitleInput("");
      setDetailInput("");
      setStatusMessage("Saved entry.");
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save entry.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRecord(id) {
    if (!config) return;
    try {
      setSaving(true);
      await erpAPI.remove(config.module, id);
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to delete entry.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDownloadBackupJson() {
    try {
      setSaving(true);
      setError("");
      const [studentsRes, feesRes, staffRes, transportRes] = await Promise.all([
        studentsAPI.getAll().catch(() => ({ data: [] })),
        feesAPI.getAll().catch(() => ({ data: [] })),
        staffDirectoryAPI.getAll().catch(() => ({ data: [] })),
        transportAPI.getFees({}).catch(() => ({ data: [] })),
      ]);
      const backupPayload = {
        exportedAt: new Date().toISOString(),
        students: studentsRes.data || [],
        fees: feesRes.data || [],
        staff: staffRes.data || [],
        transportFees: transportRes.data || [],
      };
      const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `school-erp-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage("Full ERP JSON backup downloaded.");
    } catch (err) {
      setError(err.message || "Backup download failed.");
    } finally {
      setSaving(false);
    }
  }

  if (isBackupRestore) {
    return (
      <div className="erp-tools-shell">
        {error && <div className="inline-alert">{error}</div>}
        {statusMessage && <div className="inline-success">{statusMessage}</div>}
        <section className="fees-search-card">
          <h3 className="erp-card-title">Backup &amp; Data Export</h3>
          <p style={{ color: "#475569", fontSize: 13.5 }}>
            Download a complete JSON snapshot of all Students, Fee Ledgers, Staff Directory, and Transport records stored in your School ERP.
          </p>
          <button
            type="button"
            className="fees-purple-btn"
            disabled={saving}
            onClick={handleDownloadBackupJson}
          >
            <Download size={14} /> {saving ? "Preparing Backup..." : "Download Full Backup (.json)"}
          </button>
        </section>
      </div>
    );
  }

  if (isPrevYearTransport) {
    return (
      <div className="erp-tools-shell">
        <section className="fees-results-card">
          <h3 className="erp-card-title">Transport Students Across Sessions</h3>
          <div className="responsive-table">
            <table className="fees-purple-table">
              <thead>
                <tr>
                  <th>Academic Year</th>
                  <th>Student Name</th>
                  <th>Adm No</th>
                  <th>Class</th>
                  <th>Vehicle No</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="collect-empty-cell">
                      Loading...
                    </td>
                  </tr>
                ) : extraRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="collect-empty-cell">
                      No transport student records found.
                    </td>
                  </tr>
                ) : (
                  extraRows.map((tf) => (
                    <tr key={tf._id}>
                      <td>{tf.academicYear}</td>
                      <td className="fees-cell-strong">{tf.studentName}</td>
                      <td>{tf.admissionNo || "-"}</td>
                      <td>{tf.className || "-"}</td>
                      <td>{tf.vehicleNo || "-"}</td>
                      <td>{formatCurrency(tf.totalFee || 0)}</td>
                      <td>{formatCurrency(tf.paidAmount || 0)}</td>
                      <td className="collect-text-red">{formatCurrency(tf.dueAmount || 0)}</td>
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

  if (isCancelledFees) {
    return (
      <div className="erp-tools-shell">
        <section className="fees-results-card">
          <h3 className="erp-card-title">Discounted / Fine Waived / Cancelled Fee Adjustments</h3>
          <div className="responsive-table">
            <table className="fees-purple-table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Student Name</th>
                  <th>Class</th>
                  <th>Fee Head</th>
                  <th>Discount</th>
                  <th>Fine Waived</th>
                  <th>Status</th>
                  <th>Open</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="collect-empty-cell">
                      Loading fee adjustment log...
                    </td>
                  </tr>
                ) : extraRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="collect-empty-cell">
                      No discounts or waived fee adjustments recorded.
                    </td>
                  </tr>
                ) : (
                  extraRows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.academicYear}</td>
                      <td className="fees-cell-strong">{row.studentName}</td>
                      <td>{row.className}</td>
                      <td>{row.head}</td>
                      <td>{formatCurrency(row.discount)}</td>
                      <td>{row.fineWaived}</td>
                      <td>{row.status}</td>
                      <td>
                        <Link
                          className="fees-collect-pill"
                          to={`/fees/${row.studentId}/${row.academicYear}`}
                        >
                          Open
                        </Link>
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

  if (!config) {
    return (
      <div className="erp-tools-shell">
        <section className="fees-search-card">
          <h3 className="erp-card-title">Module Section Ready</h3>
          <p style={{ color: "#475569" }}>
            Choose a module option from the left sidebar to manage your school data.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="erp-tools-shell">
      <div className="fees-page-top">
        <div>
          <h2 style={{ margin: 0, color: "#f9fafb" }}>{config.title}</h2>
          <p style={{ margin: "4px 0 0", color: "#94a3b8", fontSize: 13 }}>
            {config.subtitle}
          </p>
        </div>
        {config.redirectLink && (
          <Link
            to={config.redirectLink.to}
            className="fees-purple-btn"
            style={{ textDecoration: "none" }}
          >
            {config.redirectLink.label}
          </Link>
        )}
      </div>

      {error && <div className="inline-alert">{error}</div>}
      {statusMessage && <div className="inline-success">{statusMessage}</div>}

      {canManage && (
        <section className="fees-search-card">
          <form className="erp-inline-form" onSubmit={handleAddRecord}>
            <label className="fees-light-field">
              <span>{config.field1Label}</span>
              <input
                type="text"
                required
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder={config.field1Placeholder}
              />
            </label>
            <label className="fees-light-field">
              <span>{config.field2Label}</span>
              <input
                type="text"
                value={detailInput}
                onChange={(e) => setDetailInput(e.target.value)}
                placeholder={config.field2Placeholder}
              />
            </label>
            <button type="submit" className="fees-purple-btn" disabled={saving}>
              <Plus size={14} /> Add
            </button>
          </form>
        </section>
      )}

      <section className="fees-results-card">
        <div className="responsive-table">
          <table className="fees-purple-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{config.field1Label.replace("*", "").trim()}</th>
                <th>{config.field2Label}</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="collect-empty-cell">
                    Loading...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={5} className="collect-empty-cell">
                    No records added yet. Add an entry above.
                  </td>
                </tr>
              ) : (
                records.map((rec, idx) => (
                  <tr key={rec._id}>
                    <td>{idx + 1}</td>
                    <td className="fees-cell-strong">{rec.title}</td>
                    <td>{rec.groupName || rec.payload?.detail || rec.note || "-"}</td>
                    <td>{rec.payload?.createdAt || String(rec.createdAt || "").slice(0, 10) || "-"}</td>
                    <td>
                      {canManage && (
                        <button
                          type="button"
                          className="collect-row-revert-btn"
                          onClick={() => handleDeleteRecord(rec._id)}
                          title="Delete"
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
  );
}

export default SimpleErpSubPage;
