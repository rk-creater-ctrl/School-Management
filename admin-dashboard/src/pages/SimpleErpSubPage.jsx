import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CloudUpload, Download, Plus, RefreshCw, RotateCcw, Trash2, Upload } from "lucide-react";
import { erpAPI, feesAPI, staffDirectoryAPI, studentsAPI, systemAPI, transportAPI } from "../api";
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
  const [r2Status, setR2Status] = useState(null);
  const [backupLogs, setBackupLogs] = useState([]);
  const [restoreSource, setRestoreSource] = useState("r2");
  const [restoreFilePayload, setRestoreFilePayload] = useState(null);
  const [restoreFileName, setRestoreFileName] = useState("");
  const [restorePassword, setRestorePassword] = useState("");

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
      const res = await systemAPI.getBackups().catch(() => ({ data: { backups: [], r2Status: null } }));
      setR2Status(res.data?.r2Status || null);
      setBackupLogs(res.data?.backups || []);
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
      setStatusMessage("");
      const res = await systemAPI.downloadLocalBackup();
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `school-erp-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage("Text-only ERP JSON backup downloaded.");
    } catch (err) {
      setError(err.response?.data?.error || err.message || "Backup download failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRunCloudflareBackup() {
    try {
      setSaving(true);
      setError("");
      setStatusMessage("");
      const res = await systemAPI.runCloudflareBackup();
      setStatusMessage(res.data?.message || "Weekly backup uploaded to Cloudflare R2.");
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Cloudflare R2 backup failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDownloadR2Backup() {
    try {
      setSaving(true);
      setError("");
      const res = await systemAPI.downloadR2Backup();
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `erp-weekly-latest-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage("Downloaded latest Cloudflare R2 backup.");
    } catch (err) {
      setError(err.response?.data?.error || "Unable to download backup from Cloudflare R2.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSelectRestoreFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || !parsed.collections) {
        setError("Invalid backup file. Must be an ERP JSON backup.");
        return;
      }
      setRestoreFilePayload(parsed);
      setRestoreFileName(file.name);
      setRestoreSource("json");
      setError("");
      setStatusMessage(`Loaded ${file.name} (${parsed.stats?.totalRecords || 0} records). Enter superadmin password to restore.`);
    } catch {
      setError("Could not parse JSON backup file.");
    }
  }

  async function handleRestoreBackup(event) {
    event.preventDefault();
    if (!restorePassword) {
      setError("Enter your superadmin password to restore data.");
      return;
    }
    if (restoreSource === "json" && !restoreFilePayload) {
      setError("Select a .json backup file first.");
      return;
    }
    if (!window.confirm("Restore selected ERP records from backup? Existing matching records will be updated while keeping your uploaded images intact.")) {
      return;
    }

    try {
      setSaving(true);
      setError("");
      const res = await systemAPI.restoreBackup({
        source: restoreSource,
        payload: restoreSource === "json" ? restoreFilePayload : undefined,
        superadminPassword: restorePassword,
      });
      setRestorePassword("");
      setStatusMessage(res.data?.message || "Backup restored successfully.");
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Backup restore failed.");
    } finally {
      setSaving(false);
    }
  }

  if (isBackupRestore) {
    const sizeKb = r2Status?.sizeBytes ? `${Math.max(1, Math.round(r2Status.sizeBytes / 1024))} KB` : "-";
    return (
      <div className="erp-tools-shell">
        <div className="fees-page-top">
          <div>
            <h2 style={{ margin: 0, color: "#0b1f44" }}>Backup &amp; Restore (Cloudflare R2 Weekly Auto-Sync)</h2>
            <p style={{ margin: "4px 0 0", color: "#475569", fontSize: 13 }}>
              Automatically exports text &amp; core school records every week to Cloudflare R2 (replaces the older backup file; existing images in R2 are never duplicated).
            </p>
          </div>
          <button type="button" className="secondary-button" onClick={reload} disabled={saving}>
            <RefreshCw size={14} /> Refresh Status
          </button>
        </div>

        {error && <div className="inline-alert">{error}</div>}
        {statusMessage && <div className="inline-success">{statusMessage}</div>}

        <section className="fees-search-card" style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
            <div style={{ padding: 12, borderRadius: 10, border: "1px solid #d7e1ef", background: "#f8fafc" }}>
              <small style={{ color: "#475569", fontWeight: 700, display: "block" }}>Cloudflare R2 File (Overwritten Weekly)</small>
              <strong style={{ color: "#0b1f44", fontSize: 13.5 }}>{r2Status?.r2ObjectKey || "backups/erp-weekly-latest.json"}</strong>
            </div>
            <div style={{ padding: 12, borderRadius: 10, border: "1px solid #d7e1ef", background: "#f8fafc" }}>
              <small style={{ color: "#475569", fontWeight: 700, display: "block" }}>Last Cloudflare Backup</small>
              <strong style={{ color: "#15803d", fontSize: 13.5 }}>
                {r2Status?.lastBackupAt ? new Date(r2Status.lastBackupAt).toLocaleString("en-IN") : "Not run yet"}
              </strong>
            </div>
            <div style={{ padding: 12, borderRadius: 10, border: "1px solid #d7e1ef", background: "#f8fafc" }}>
              <small style={{ color: "#475569", fontWeight: 700, display: "block" }}>Next Weekly Auto-Backup</small>
              <strong style={{ color: "#1d4ed8", fontSize: 13.5 }}>
                {r2Status?.nextAutoBackupAt ? new Date(r2Status.nextAutoBackupAt).toLocaleString("en-IN") : "Scheduled every 7 days"}
              </strong>
            </div>
            <div style={{ padding: 12, borderRadius: 10, border: "1px solid #d7e1ef", background: "#f8fafc" }}>
              <small style={{ color: "#475569", fontWeight: 700, display: "block" }}>Text Data Size &amp; Records</small>
              <strong style={{ color: "#0b1f44", fontSize: 13.5 }}>
                {r2Status?.totalRecords || 0} records ({sizeKb})
              </strong>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="button" className="fees-purple-btn" disabled={saving} onClick={handleRunCloudflareBackup}>
              <CloudUpload size={15} /> {saving ? "Syncing..." : "Backup to Cloudflare Now (Replace Old)"}
            </button>
            <button type="button" className="secondary-button" disabled={saving || !r2Status?.r2Exists} onClick={handleDownloadR2Backup}>
              <Download size={15} /> Download Latest from Cloudflare (.json)
            </button>
            <button type="button" className="secondary-button" disabled={saving} onClick={handleDownloadBackupJson}>
              <Download size={15} /> Download Local JSON Snapshot
            </button>
          </div>
        </section>

        <section className="fees-search-card">
          <h3 className="erp-card-title">Restore School Data</h3>
          <p style={{ color: "#475569", fontSize: 13, marginTop: 4 }}>
            Restore records from the latest Cloudflare R2 backup or upload an exported `.json` backup file. User passwords and uploaded images stay safe.
          </p>
          <form onSubmit={handleRestoreBackup} style={{ display: "grid", gap: 12, maxWidth: 640 }}>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600, color: "#0b1f44" }}>
                <input
                  type="radio"
                  name="restoreSource"
                  checked={restoreSource === "r2"}
                  onChange={() => setRestoreSource("r2")}
                />
                Restore from Latest Cloudflare R2 Backup
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600, color: "#0b1f44" }}>
                <input
                  type="radio"
                  name="restoreSource"
                  checked={restoreSource === "json"}
                  onChange={() => setRestoreSource("json")}
                />
                Restore from Uploaded .JSON File {restoreFileName ? `(${restoreFileName})` : ""}
              </label>
            </div>

            {restoreSource === "json" && (
              <label className="upload-strip" style={{ maxWidth: 360 }}>
                <Upload size={16} />
                <span>{restoreFileName || "Choose backup .json file"}</span>
                <input type="file" accept="application/json,.json" onChange={handleSelectRestoreFile} />
              </label>
            )}

            <div className="erp-inline-form">
              <label className="fees-light-field" style={{ maxWidth: 280 }}>
                <span>Superadmin Password *</span>
                <input
                  type="password"
                  required
                  value={restorePassword}
                  onChange={(e) => setRestorePassword(e.target.value)}
                  placeholder="Confirm password to restore"
                />
              </label>
              <button type="submit" className="primary-button" disabled={saving}>
                <RotateCcw size={15} /> {saving ? "Restoring..." : "Restore Backup"}
              </button>
            </div>
          </form>
        </section>

        {backupLogs.length > 0 && (
          <section className="fees-results-card">
            <h3 className="erp-card-title">Recent Cloudflare Backup History</h3>
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Trigger</th>
                    <th>Provider</th>
                    <th>Records</th>
                    <th>Size</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {backupLogs.map((job) => (
                    <tr key={job._id || job.id}>
                      <td>{new Date(job.completedAt || job.createdAt).toLocaleString("en-IN")}</td>
                      <td>{job.trigger || "manual"}</td>
                      <td>{job.storageProvider || "cloudflare-r2"}</td>
                      <td>{job.totalRecords || "-"}</td>
                      <td>{job.sizeBytes ? `${Math.max(1, Math.round(job.sizeBytes / 1024))} KB` : "-"}</td>
                      <td className="collect-text-green">{job.status}</td>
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
          <h2 style={{ margin: 0, color: "#0b1f44" }}>{config.title}</h2>
          <p style={{ margin: "4px 0 0", color: "#475569", fontSize: 13 }}>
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
