import { useEffect, useMemo, useState } from "react";
import { BookOpen, Bus, FileBadge, GraduationCap, Plus, ReceiptText, Save, School, ShieldCheck, X } from "lucide-react";
import { academicYearsAPI, authAPI, erpAPI, studentsAPI, uploadsAPI } from "../api";
import AcademicYearSelect from "../components/AcademicYearSelect";
import { getCurrentAcademicYear, normalizeAcademicYear } from "../utils/academicYear";
import { applySchoolBranding } from "../utils/branding";

const emptySettings = {
  schoolName: "",
  shortName: "",
  prePrimarySchoolName: "",
  primarySchoolName: "",
  diseCode: "",
  schoolCode: "",
  defaultMedium: "ENGLISH",
  logoUrl: "",
  address: "",
  city: "",
  district: "",
  state: "",
  pinCode: "",
  phone: "",
  email: "",
  website: "",
  academicYear: "",
  idCardFormat: "",
  marksheetFormat: "",
  smsBalance: 0,
  whatsappBalance: 0,
  classes: [],
  sections: [],
  subjects: [],
  feeHeads: [],
  transportRoutes: [],
};

const masterGroups = [
  { key: "classes", label: "Classes", placeholder: "Class name", icon: GraduationCap },
  { key: "sections", label: "Sections", placeholder: "Section name", icon: BookOpen },
  { key: "subjects", label: "Subjects", placeholder: "Subject name", icon: School },
  { key: "feeHeads", label: "Fee Heads", placeholder: "Fee head", icon: ReceiptText },
  { key: "transportRoutes", label: "Transport Routes", placeholder: "Route name", icon: Bus },
];

function SchoolSettingsPage() {
  const [recordId, setRecordId] = useState("");
  const [status, setStatus] = useState("Loading school settings...");
  const [logoStatus, setLogoStatus] = useState("");
  const [form, setForm] = useState(emptySettings);
  const [drafts, setDrafts] = useState(masterGroups.reduce((items, group) => ({ ...items, [group.key]: "" }), {}));

  useEffect(() => {
    let active = true;

    erpAPI
      .list("schoolSettings")
      .then((res) => {
        if (!active) return;
        const saved = res.data?.[0];
        if (saved) {
          setRecordId(saved._id || saved.id || "");
          setForm(normalizeSettings(saved.payload));
        }
        setStatus("");
      })
      .catch(() => {
        if (active) setStatus("Settings can be saved when backend is available.");
      });

    return () => {
      active = false;
    };
  }, []);

  const setupCount = useMemo(
    () => masterGroups.reduce((total, group) => total + form[group.key].length, 0),
    [form]
  );

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateDraft(key, value) {
    setDrafts((current) => ({ ...current, [key]: value }));
  }

  function addMasterItem(key) {
    const value = drafts[key].trim();
    if (!value) return;

    setForm((current) => {
      if (current[key].some((item) => item.toLowerCase() === value.toLowerCase())) return current;
      return { ...current, [key]: [...current[key], value] };
    });
    setDrafts((current) => ({ ...current, [key]: "" }));
  }

  function removeMasterItem(key, value) {
    setForm((current) => ({ ...current, [key]: current[key].filter((item) => item !== value) }));
  }

  async function uploadLogo(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setLogoStatus("Only image files are allowed.");
      return;
    }

    try {
      setLogoStatus("Uploading logo...");
      const res = await uploadsAPI.image(file);
      updateForm("logoUrl", res.data.fileUrl);
      setLogoStatus("Logo uploaded.");
    } catch (error) {
      setLogoStatus(error.response?.data?.error || "Logo upload failed.");
    }
  }

  async function saveSettings(event) {
    event.preventDefault();
    if (!form.schoolName.trim()) {
      setStatus("School name is required.");
      return;
    }
    if (!form.superadminPassword) {
      setStatus("Enter superadmin password to save settings.");
      return;
    }

    const payload = normalizeSettings(form);

    try {
      await authAPI.confirmPassword(form.superadminPassword);
      const recordPayload = {
        referenceNo: "SCHOOL-SETTINGS",
        title: payload.schoolName,
        groupName: payload.academicYear || "Master setup",
        status: "Active",
        payload,
      };
      const res = recordId
        ? await erpAPI.update("schoolSettings", recordId, recordPayload)
        : await erpAPI.create("schoolSettings", recordPayload);

      setRecordId(res.data?._id || recordId);
      setForm({ ...payload, superadminPassword: "" });
      applySchoolBranding(payload);
      setStatus("School settings saved.");
    } catch (error) {
      setStatus(error.response?.data?.error || "Unable to save settings.");
    }
  }

  return (
    <div className="settings-page">
      <section className="module-hero">
        <div>
          <span className="eyebrow">Superadmin</span>
          <h2>School Settings</h2>
        </div>
        <div className="settings-hero-actions">
          <div className="settings-summary">
            <strong>{setupCount}</strong>
            <span>Master items</span>
          </div>
          <button className="primary-button" type="submit" form="school-settings-form">
            <Save size={18} /> Save Settings
          </button>
        </div>
      </section>

      {status && <div className="inline-alert">{status}</div>}

      <form className="workspace-grid" id="school-settings-form" onSubmit={saveSettings}>
        <article className="chart-card wide">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Profile</span>
              <h3>School Identity</h3>
            </div>
            <School size={20} />
          </div>

          <div className="form-grid">
            <Field label="School name" value={form.schoolName} onChange={(value) => updateForm("schoolName", value)} required />
            <Field label="Short name" value={form.shortName} onChange={(value) => updateForm("shortName", value)} />
            <Field label="School name till UKG" value={form.prePrimarySchoolName} onChange={(value) => updateForm("prePrimarySchoolName", value)} />
            <Field label="School name from Class 1 onward" value={form.primarySchoolName} onChange={(value) => updateForm("primarySchoolName", value)} />
            <Field label="DISE code" value={form.diseCode} onChange={(value) => updateForm("diseCode", value)} />
            <Field label="School code" value={form.schoolCode} onChange={(value) => updateForm("schoolCode", value)} />
            <Field label="Default medium" value={form.defaultMedium} onChange={(value) => updateForm("defaultMedium", value)} />
            <AcademicYearSelect className="field" value={form.academicYear} onChange={(value) => updateForm("academicYear", value)} />
            <label className="field logo-upload-field">
              <span>School logo</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={uploadLogo} />
              {logoStatus && <small>{logoStatus}</small>}
              {form.logoUrl && (
                <div className="logo-preview">
                  <img src={form.logoUrl} alt="School logo" />
                  <span>{form.logoUrl}</span>
                </div>
              )}
            </label>
            <Field label="Mobile" value={form.phone} onChange={(value) => updateForm("phone", value.replace(/\D/g, "").slice(0, 10))} />
            <Field label="Email" type="email" value={form.email} onChange={(value) => updateForm("email", value)} />
            <Field label="Website" type="url" value={form.website} onChange={(value) => updateForm("website", value)} />
            <Field label="PIN code" value={form.pinCode} onChange={(value) => updateForm("pinCode", value.replace(/\D/g, "").slice(0, 6))} />
            <Field label="SMS Balance (Credits)" type="number" value={form.smsBalance} onChange={(value) => updateForm("smsBalance", Number(value || 0))} />
            <Field label="WhatsApp Balance (Credits)" type="number" value={form.whatsappBalance} onChange={(value) => updateForm("whatsappBalance", Number(value || 0))} />
          </div>

          <div className="form-grid single">
            <Field label="Address" value={form.address} onChange={(value) => updateForm("address", value)} />
            <Field label="District" value={form.district} onChange={(value) => updateForm("district", value)} />
            <Field label="City" value={form.city} onChange={(value) => updateForm("city", value)} />
            <Field label="State" value={form.state} onChange={(value) => updateForm("state", value)} />
          </div>
        </article>

        <AcademicYearManager />

        <article className="chart-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Documents</span>
              <h3>Formats</h3>
            </div>
            <FileBadge size={20} />
          </div>

          <div className="form-grid single">
            <label className="field">
              <span>ID card format</span>
              <select value={form.idCardFormat} onChange={(event) => updateForm("idCardFormat", event.target.value)}>
                <option value="">Select format</option>
                <option value="standard">Standard</option>
                <option value="compact">Compact</option>
                <option value="photo-first">Photo first</option>
              </select>
            </label>
            <label className="field">
              <span>Marksheet format</span>
              <select value={form.marksheetFormat} onChange={(event) => updateForm("marksheetFormat", event.target.value)}>
                <option value="">Select format</option>
                <option value="term">Term wise</option>
                <option value="annual">Annual</option>
                <option value="grade">Grade based</option>
              </select>
            </label>
            <Field
              label="Superadmin password"
              type="password"
              value={form.superadminPassword || ""}
              onChange={(value) => updateForm("superadminPassword", value)}
              required
            />
          </div>

          <button className="primary-button settings-save-button" type="submit">
            <Save size={18} /> Save Settings
          </button>
        </article>

        <section className="chart-card wide master-setup-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Master Setup</span>
              <h3>Academic Controls</h3>
            </div>
            <ShieldCheck size={20} />
          </div>

          <div className="master-grid">
            {masterGroups.map((group) => (
              <MasterGroup
                key={group.key}
                group={group}
                items={form[group.key]}
                draft={drafts[group.key]}
                onDraftChange={(value) => updateDraft(group.key, value)}
                onAdd={() => addMasterItem(group.key)}
                onRemove={(value) => removeMasterItem(group.key, value)}
              />
            ))}
          </div>
        </section>

        <section className="chart-card wide settings-save-panel">
          <div>
            <span className="eyebrow">Save</span>
            <h3>Save School Settings</h3>
          </div>
          <button className="primary-button" type="submit">
            <Save size={18} /> Save Settings
          </button>
        </section>
      </form>
    </div>
  );
}

function AcademicYearManager() {
  const [years, setYears] = useState([]);
  const [classes, setClasses] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [newYear, setNewYear] = useState(getCurrentAcademicYear());
  const [promotion, setPromotion] = useState({
    academicYear: getCurrentAcademicYear(),
    fromClass: "",
    toClass: "",
  });
  const [status, setStatus] = useState("Loading academic years...");

  useEffect(() => {
    loadAcademicYears();
    studentsAPI.getClasses().then((res) => setClasses(res.data || [])).catch(() => setClasses([]));
    studentsAPI.getAll().then((res) => setAllStudents(res.data || [])).catch(() => setAllStudents([]));
  }, []);

  const promoPool = useMemo(() => {
    if (!promotion.fromClass) return [];
    return allStudents.filter(
      (s) =>
        s.className === promotion.fromClass &&
        !["disabled", "inactive"].includes(String(s.status || "").toLowerCase())
    );
  }, [allStudents, promotion.fromClass]);

  useEffect(() => {
    setSelectedStudentIds(promoPool.map((s) => s._id || s.id));
  }, [promoPool]);

  async function loadAcademicYears() {
    try {
      const res = await academicYearsAPI.getAll();
      setYears(res.data || []);
      setStatus("");
    } catch (error) {
      setStatus(error.response?.data?.error || "Academic years can be managed when backend is available.");
    }
  }

  async function saveYear() {
    try {
      await academicYearsAPI.save({ academicYear: newYear, status: "Upcoming" });
      setStatus("Academic year saved.");
      await loadAcademicYears();
    } catch (error) {
      setStatus(error.response?.data?.error || "Unable to save academic year.");
    }
  }

  async function activateYear(year) {
    try {
      await academicYearsAPI.activate(year._id);
      setStatus(`${year.label} activated.`);
      await loadAcademicYears();
    } catch (error) {
      setStatus(error.response?.data?.error || "Unable to activate academic year.");
    }
  }

  async function closeYear(year) {
    try {
      await academicYearsAPI.close(year._id);
      setStatus(`${year.label} closed.`);
      await loadAcademicYears();
    } catch (error) {
      setStatus(error.response?.data?.error || "Unable to close academic year.");
    }
  }

  async function promoteClass() {
    if (!promotion.fromClass || !promotion.toClass) {
      setStatus("Select from class and to class for promotion.");
      return;
    }
    if (selectedStudentIds.length === 0) {
      setStatus("Select at least one student to promote.");
      return;
    }

    const ok = window.confirm(
      `Promote ${selectedStudentIds.length} selected students from ${promotion.fromClass} to ${promotion.toClass}?`
    );
    if (!ok) return;

    try {
      const res = await academicYearsAPI.promote({
        ...promotion,
        studentIds: selectedStudentIds,
      });
      setStatus(`${res.data.promoted || 0} students promoted.`);
      studentsAPI.getClasses().then((classRes) => setClasses(classRes.data || [])).catch(() => {});
      studentsAPI.getAll().then((stuRes) => setAllStudents(stuRes.data || [])).catch(() => {});
    } catch (error) {
      setStatus(error.response?.data?.error || "Unable to promote students.");
    }
  }

  return (
    <article className="chart-card wide academic-year-manager">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Academic Year</span>
          <h3>Session Control</h3>
        </div>
        <ShieldCheck size={20} />
      </div>

      {status && <div className="inline-alert">{status}</div>}

      <div className="academic-year-layout">
        <section className="academic-year-panel">
          <h4>Add / Prepare Year</h4>
          <div className="academic-year-actions">
            <AcademicYearSelect className="field" value={newYear} onChange={setNewYear} />
            <button className="primary-button" type="button" onClick={saveYear}>
              <Plus size={17} /> Add Year
            </button>
          </div>
          <div className="academic-year-list">
            {years.map((year) => (
              <div className="academic-year-row" key={year._id}>
                <div>
                  <strong>{year.label}</strong>
                  <span>{formatDate(year.startDate)} to {formatDate(year.endDate)}</span>
                </div>
                <span className={`transport-status status-${String(year.status).toLowerCase()}`}>{year.status}</span>
                <div className="table-action-group">
                  {year.status !== "Active" && <button className="table-action" type="button" onClick={() => activateYear(year)}>Activate</button>}
                  {year.status !== "Closed" && <button className="table-action danger" type="button" onClick={() => closeYear(year)}>Close</button>}
                </div>
              </div>
            ))}
            {!years.length && <div className="empty-state">No academic years created.</div>}
          </div>
        </section>

        <section className="academic-year-panel">
          <h4>Class Promotion</h4>
          <div className="form-grid single">
            <AcademicYearSelect className="field" value={promotion.academicYear} onChange={(value) => setPromotion((current) => ({ ...current, academicYear: value }))} />
            <label className="field">
              <span>From class</span>
              <select value={promotion.fromClass} onChange={(event) => setPromotion((current) => ({ ...current, fromClass: event.target.value }))}>
                <option value="">Select class</option>
                {classes.map((className) => <option key={className} value={className}>{className}</option>)}
              </select>
            </label>
            <label className="field">
              <span>To class</span>
              <input value={promotion.toClass} onChange={(event) => setPromotion((current) => ({ ...current, toClass: event.target.value }))} placeholder="Example: 7A" />
            </label>
            <button className="primary-button" type="button" onClick={promoteClass}>
              Promote Selected ({selectedStudentIds.length})
            </button>
          </div>
          {promotion.fromClass && (
            <div style={{ marginTop: 12, padding: 12, borderRadius: 10, border: "1px solid #d7e1ef", background: "#f8fafc" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 8 }}>
                <strong style={{ fontSize: 13, color: "#0b1f44" }}>
                  Students in {promotion.fromClass} ({selectedStudentIds.length}/{promoPool.length} selected)
                </strong>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="secondary-button" onClick={() => setSelectedStudentIds(promoPool.map((s) => s._id || s.id))}>
                    Select All
                  </button>
                  <button type="button" className="secondary-button" onClick={() => setSelectedStudentIds([])}>
                    Uncheck All
                  </button>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 8, maxHeight: 190, overflow: "auto" }}>
                {promoPool.map((s) => {
                  const sid = s._id || s.id;
                  const checked = selectedStudentIds.includes(sid);
                  return (
                    <label key={sid} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", background: "#fff", border: "1px solid #dce5f2", borderRadius: 8, fontSize: 12.5, color: "#0b1f44", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedStudentIds((prev) =>
                            checked ? prev.filter((id) => id !== sid) : [...prev, sid]
                          )
                        }
                      />
                      <span>{s.name} ({s.admissionNo || "-"})</span>
                    </label>
                  );
                })}
                {promoPool.length === 0 && <small style={{ color: "#64748b" }}>No active students in this class.</small>}
              </div>
            </div>
          )}
        </section>
      </div>
    </article>
  );
}

function Field({ label, value, onChange, type = "text", required }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type={type} value={value || ""} onChange={(event) => onChange(event.target.value)} required={required} />
    </label>
  );
}

function MasterGroup({ group, items, draft, onDraftChange, onAdd, onRemove }) {
  const Icon = group.icon;

  return (
    <div className="master-group">
      <div className="master-group-header">
        <Icon size={18} />
        <strong>{group.label}</strong>
      </div>
      <div className="master-input-row">
        <input value={draft} onChange={(event) => onDraftChange(event.target.value)} placeholder={group.placeholder} />
        <button className="icon-button" type="button" onClick={onAdd} aria-label={`Add ${group.label}`}>
          <Plus size={16} />
        </button>
      </div>
      <div className="master-chip-list">
        {items.map((item) => (
          <span className="master-chip" key={item}>
            {item}
            <button type="button" onClick={() => onRemove(item)} aria-label={`Remove ${item}`}>
              <X size={13} />
            </button>
          </span>
        ))}
        {items.length === 0 && <small>No items added.</small>}
      </div>
    </div>
  );
}

function normalizeSettings(settings = {}) {
  const normalized = { ...emptySettings, ...settings };
  delete normalized.superadminPassword;
  normalized.academicYear = normalizeAcademicYear(normalized.academicYear);
  normalized.smsBalance = Number(normalized.smsBalance || 0) || 0;
  normalized.whatsappBalance = Number(normalized.whatsappBalance || 0) || 0;
  masterGroups.forEach((group) => {
    normalized[group.key] = Array.isArray(normalized[group.key])
      ? normalized[group.key].map((item) => String(item).trim()).filter(Boolean)
      : [];
  });
  return normalized;
}

function formatDate(date) {
  if (!date) return "-";
  const next = new Date(date);
  if (Number.isNaN(next.getTime())) return "-";
  return next.toLocaleDateString("en-IN");
}

export default SchoolSettingsPage;
