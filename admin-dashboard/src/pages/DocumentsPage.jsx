import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BadgeCheck, FileBadge, FileCheck2, FileText, IdCard, Printer, ScrollText, Trash2, Upload, Users } from "lucide-react";
import { erpAPI, studentsAPI, uploadsAPI } from "../api";
import MarksheetTemplate from "../components/MarksheetTemplate";
import { getCurrentAcademicYear } from "../utils/academicYear";
import { getSchoolLogoForClass, getSchoolNameForClass, resolveMediaUrl } from "../utils/branding";
import { mergeClassOptions } from "../utils/classes";
import { calculateMarksheetTotals, normalizeSubjectRow } from "../utils/marksheet";

const validTabs = new Set(["marksheet", "admitcard", "idcard", "parentcard", "tc", "character"]);

const createDefaultMarksheetSubject = () => ({
  subjectCode: "",
  name: "",
  theoryMax: "75",
  practicalMax: "25",
  theoryMin: "25",
  practicalMin: "8",
  theory: "",
  practical: "",
  quarterlyWeight: "",
  halfYearlyWeight: "",
  remark: "",
});

const defaultSubjects = Array.from({ length: 6 }, createDefaultMarksheetSubject);

function DocumentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTabParam = String(searchParams.get("tab") || "marksheet").toLowerCase();
  const [activeTab, setActiveTab] = useState(validTabs.has(initialTabParam) ? initialTabParam : "marksheet");
  const [batchClass, setBatchClass] = useState("");
  const [batchMode, setBatchMode] = useState(false);

  const [marksheetPhoto, setMarksheetPhoto] = useState("");
  const [idPhoto, setIdPhoto] = useState("");
  const [parentPhoto, setParentPhoto] = useState("");
  const [schoolSettings, setSchoolSettings] = useState({});
  const [savedStudents, setSavedStudents] = useState([]);
  const [savedResults, setSavedResults] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [selectedResultId, setSelectedResultId] = useState("");
  const [student, setStudent] = useState({
    name: "",
    fatherName: "",
    motherName: "",
    schoolName: "",
    mobile: "",
    dob: "",
    studentCode: "",
    className: "",
    section: "",
    rollNo: "",
    sNo: "",
    enrolmentNo: "",
    sssmid: "",
    apaarId: "",
    scholarNo: "",
    schoolCode: "",
    diseCode: "",
    medium: "ENGLISH",
    envGrade: "",
    examMonth: "",
    examDateRange: "",
    examCenter: "",
    admitNotes: "Bring this Admit Card & School ID Card daily to the examination hall.",
    address: "",
    parentName: "",
    parentRelation: "Father",
    parentMobile: "",
    parentCardNo: "",
    parentValidUntil: "",
    examName: "",
    academicYear: getCurrentAcademicYear(),
    certificateNo: "",
    tcNo: "",
    tcReason: "Parent Request / Transfer",
    tcPromotionStatus: "Promoted to next class",
    issueDate: new Date().toISOString().slice(0, 10),
    conduct: "Good",
  });
  const [subjects, setSubjects] = useState(defaultSubjects);

  useEffect(() => {
    const param = String(searchParams.get("tab") || "").toLowerCase();
    if (validTabs.has(param) && param !== activeTab) {
      setActiveTab(param);
    }
  }, [activeTab, searchParams]);

  function selectTab(nextTab) {
    setActiveTab(nextTab);
    setSearchParams({ tab: nextTab });
    if (nextTab !== "marksheet" && nextTab !== "admitcard") {
      setBatchMode(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.allSettled([erpAPI.list("schoolSettings"), studentsAPI.getAll(), erpAPI.list("exams")])
      .then(([settingsRes, studentsRes, examsRes]) => {
        if (!active) return;
        if (settingsRes.status === "fulfilled") setSchoolSettings(settingsRes.value.data?.[0]?.payload || {});
        if (studentsRes.status === "fulfilled") setSavedStudents(studentsRes.value.data || []);
        if (examsRes.status === "fulfilled") {
          setSavedResults((examsRes.value.data || []).filter((record) => record.payload?.recordType === "result"));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const totals = useMemo(() => calculateMarksheetTotals(subjects), [subjects]);
  const printedSchoolName = useMemo(
    () => student.schoolName.trim() || getSchoolNameForClass(schoolSettings, student.className),
    [schoolSettings, student.className, student.schoolName]
  );
  const documentStudent = useMemo(
    () => ({ ...student, schoolName: printedSchoolName }),
    [printedSchoolName, student]
  );

  const batchStudents = useMemo(() => {
    if (!batchMode || !batchClass) return [];
    return savedStudents.filter(
      (s) =>
        s.className === batchClass &&
        !["disabled", "inactive"].includes(String(s.status || "").toLowerCase())
    );
  }, [batchClass, batchMode, savedStudents]);

  function updateStudent(field, value) {
    setStudent((current) => ({ ...current, [field]: value }));
  }

  function selectSavedStudent(studentId) {
    setSelectedStudentId(studentId);
    setSelectedResultId("");
    const saved = savedStudents.find((item) => String(item._id || item.id) === studentId);
    if (!saved) return;
    setStudent((current) => ({
      ...current,
      name: saved.name || "",
      fatherName: saved.fatherName || "",
      motherName: saved.motherName || "",
      mobile: saved.mobileNo || saved.guardian?.phone || "",
      dob: saved.dob ? String(saved.dob).slice(0, 10) : "",
      studentCode: saved.studentCode || saved.admissionNo || "",
      className: saved.className || "",
      section: saved.section || "",
      rollNo: saved.rollNo || "",
      enrolmentNo: saved.enrolmentNo || saved.admissionNo || "",
      sssmid: saved.sssmid || saved.childId || "",
      apaarId: saved.apaarId || "",
      scholarNo: saved.scholarNo || saved.studentCode || "",
      medium: saved.medium || schoolSettings.defaultMedium || current.medium || "ENGLISH",
      address: saved.address || "",
      parentName: saved.guardian?.name || saved.fatherName || saved.motherName || "",
      parentRelation: saved.guardian?.relation || "Father",
      parentMobile: saved.guardian?.phone || saved.mobileNo || "",
    }));
    setMarksheetPhoto(saved.photoUrl || "");
    setIdPhoto(saved.photoUrl || "");
  }

  function selectSavedResult(resultId) {
    setSelectedResultId(resultId);
    const result = savedResults.find((item) => String(item._id || item.id) === resultId);
    if (!result) return;
    const meta = result.payload?.meta || {};
    setStudent((current) => ({
      ...current,
      examName: result.payload.examName || "",
      examMonth: meta.examMonth || current.examMonth || "",
      academicYear: result.payload.academicYear || "",
      sNo: meta.sNo ?? current.sNo,
      medium: meta.medium || current.medium,
      envGrade: meta.envGrade ?? current.envGrade,
    }));
    if (meta.studentPhotoUrl) {
      setMarksheetPhoto(meta.studentPhotoUrl);
    }
    setSubjects((result.payload.subjects || []).map((row) => normalizeSubjectRow(row)));
  }

  function updateSubject(index, field, value) {
    setSubjects((current) =>
      current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const next = { ...row, [field]: value };
        if (field === "practical") next.written = value;
        if (field === "practicalMax") next.writtenMax = value;
        return next;
      })
    );
  }

  function addSubject() {
    setSubjects((current) => [...current, createDefaultMarksheetSubject()]);
  }

  function removeSubject(index) {
    setSubjects((current) => (current.length > 1 ? current.filter((_, rowIndex) => rowIndex !== index) : current));
  }

  async function handleMarksheetPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const localUrl = URL.createObjectURL(file);
    setMarksheetPhoto(localUrl);
    try {
      const res = await uploadsAPI.profilePhoto(file);
      if (res.data?.fileUrl) setMarksheetPhoto(res.data.fileUrl);
    } catch {
      // Keep local preview if upload fails
    }
  }

  function handlePhoto(event, setPhoto) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPhoto(URL.createObjectURL(file));
  }

  function printDocument() {
    window.print();
  }

  return (
    <div className="documents-page">
      <section className="module-hero no-print">
        <div>
          <span className="eyebrow">Documents</span>
          <h2>Marksheets, Admit Cards, ID Cards &amp; Certificates</h2>
          <p>Print single records or batch-print Admit Cards and Marksheets for an entire class.</p>
        </div>
        <div className="module-actions">
          <button className={activeTab === "marksheet" ? "primary-button" : "secondary-button"} onClick={() => selectTab("marksheet")}>
            <FileText size={17} /> Marksheet
          </button>
          <button className={activeTab === "admitcard" ? "primary-button" : "secondary-button"} onClick={() => selectTab("admitcard")}>
            <FileCheck2 size={17} /> Admit Card
          </button>
          <button className={activeTab === "idcard" ? "primary-button" : "secondary-button"} onClick={() => selectTab("idcard")}>
            <IdCard size={17} /> ID Card
          </button>
          <button className={activeTab === "parentcard" ? "primary-button" : "secondary-button"} onClick={() => selectTab("parentcard")}>
            <Users size={17} /> Parent Card
          </button>
          <button className={activeTab === "tc" ? "primary-button" : "secondary-button"} onClick={() => selectTab("tc")}>
            <FileBadge size={17} /> Transfer Cert (TC)
          </button>
          <button className={activeTab === "character" ? "primary-button" : "secondary-button"} onClick={() => selectTab("character")}>
            <ScrollText size={17} /> Character Cert
          </button>
          <button className="primary-button" onClick={printDocument}>
            <Printer size={17} /> Print
          </button>
        </div>
      </section>

      <section className="document-workspace">
        <aside className="chart-card no-print">
          {(activeTab === "marksheet" || activeTab === "admitcard") && (
            <div style={{ marginBottom: 14, padding: 12, borderRadius: 10, border: "1px solid #bfdbfe", background: "#eff6ff" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, color: "#0b1f44", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={batchMode}
                  onChange={(e) => setBatchMode(e.target.checked)}
                />
                <span>Batch Print Entire Class ({activeTab === "admitcard" ? "Admit Cards" : "Marksheets"})</span>
              </label>
              {batchMode && (
                <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                  <label className="field">
                    <span>Select Class to Batch Print</span>
                    <select value={batchClass} onChange={(e) => setBatchClass(e.target.value)}>
                      <option value="">Select Class</option>
                      {mergeClassOptions([], savedStudents).map((cls) => (
                        <option key={cls} value={cls}>{cls}</option>
                      ))}
                    </select>
                  </label>
                  <small style={{ color: "#1d4ed8", fontWeight: 600 }}>
                    {batchClass ? `${batchStudents.length} active students ready to print.` : "Choose a class above."}
                  </small>
                </div>
              )}
            </div>
          )}

          <div className="section-heading">
            <div>
              <span className="eyebrow">Student details</span>
              <h3>Record</h3>
            </div>
          </div>
          <div className="form-grid">
            <label className="field full-width">
              <span>Saved student</span>
              <select value={selectedStudentId} onChange={(event) => selectSavedStudent(event.target.value)}>
                <option value="">Select a student</option>
                {savedStudents.map((item) => <option key={item._id || item.id} value={item._id || item.id}>{item.name} | {item.className} | {item.admissionNo || item.rollNo || "No code"}</option>)}
              </select>
            </label>
            <Field label="Name" value={student.name} onChange={(value) => updateStudent("name", value)} />
            <Field label="Father's name" value={student.fatherName} onChange={(value) => updateStudent("fatherName", value)} />
            <Field label="Mother's name" value={student.motherName} onChange={(value) => updateStudent("motherName", value)} />
            <Field label="School name override" value={student.schoolName} onChange={(value) => updateStudent("schoolName", value)} />
            <Field label="Mobile number" value={student.mobile} onChange={(value) => updateStudent("mobile", value)} maxLength={10} />
            <Field label="DOB" type="date" value={student.dob} onChange={(value) => updateStudent("dob", value)} />
            <Field label="10 digit student code" value={student.studentCode} onChange={(value) => updateStudent("studentCode", value)} maxLength={10} />
            <label className="field">
              <span>Class</span>
              <select
                value={student.className}
                onChange={(event) => updateStudent("className", event.target.value)}
              >
                <option value="">Select Class</option>
                {mergeClassOptions(
                  student.className ? [student.className] : [],
                  savedStudents
                ).map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </label>
            <Field label="Roll no." value={student.rollNo} onChange={(value) => updateStudent("rollNo", value)} />
          </div>

          {activeTab === "admitcard" && (
            <div className="form-grid" style={{ marginTop: 12 }}>
              <Field label="Exam Name" value={student.examName} onChange={(value) => updateStudent("examName", value)} />
              <Field label="Exam Dates / Schedule" value={student.examDateRange} onChange={(value) => updateStudent("examDateRange", value)} />
              <Field label="Exam Center / Room" value={student.examCenter} onChange={(value) => updateStudent("examCenter", value)} />
              <Field label="Academic Session" value={student.academicYear} onChange={(value) => updateStudent("academicYear", value)} />
              <Field label="Instructions / Note" value={student.admitNotes} onChange={(value) => updateStudent("admitNotes", value)} />
            </div>
          )}

          {activeTab === "marksheet" && (
            <>
              <div className="form-grid" style={{ marginTop: 12 }}>
                <Field label="Exam month / label" value={student.examMonth} onChange={(value) => updateStudent("examMonth", value)} />
                <Field label="Academic session" value={student.academicYear} onChange={(value) => updateStudent("academicYear", value)} />
                <Field label="Section" value={student.section} onChange={(value) => updateStudent("section", value)} />
                <Field label="S. No." value={student.sNo} onChange={(value) => updateStudent("sNo", value)} />
                <Field label="Enrolment No." value={student.enrolmentNo} onChange={(value) => updateStudent("enrolmentNo", value)} />
                <Field label="SSSMID" value={student.sssmid} onChange={(value) => updateStudent("sssmid", value)} />
                <Field label="APPAR ID" value={student.apaarId} onChange={(value) => updateStudent("apaarId", value)} />
                <Field label="Scholar No." value={student.scholarNo} onChange={(value) => updateStudent("scholarNo", value)} />
                <Field label="DISE Code" value={student.diseCode} onChange={(value) => updateStudent("diseCode", value)} />
                <Field label="School Code" value={student.schoolCode} onChange={(value) => updateStudent("schoolCode", value)} />
                <Field label="Medium" value={student.medium} onChange={(value) => updateStudent("medium", value)} />
                <Field label="Env. Edu. Grade" value={student.envGrade} onChange={(value) => updateStudent("envGrade", value)} />
              </div>

              <label className="upload-strip">
                <Upload size={17} />
                <span>{marksheetPhoto ? "Change student photo" : "Upload student photo"}</span>
                <input type="file" accept="image/*" onChange={handleMarksheetPhoto} />
              </label>
              {marksheetPhoto && (
                <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 10 }}>
                  <img
                    src={resolveMediaUrl(marksheetPhoto)}
                    alt="Student"
                    style={{ width: 46, height: 52, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)" }}
                  />
                  <button className="ghost-button" type="button" onClick={() => setMarksheetPhoto("")}>Remove photo</button>
                </div>
              )}

              <label className="field" style={{ marginTop: 12 }}>
                <span>Saved marksheet</span>
                <select value={selectedResultId} disabled={!selectedStudentId} onChange={(event) => selectSavedResult(event.target.value)}>
                  <option value="">Select saved exam result</option>
                  {savedResults.filter((item) => item.payload?.studentId === selectedStudentId).map((item) => <option key={item._id || item.id} value={item._id || item.id}>{item.payload.examName} | {item.payload.academicYear}</option>)}
                </select>
              </label>
              <div className="section-heading compact-heading">
                <div>
                  <span className="eyebrow">Marks</span>
                  <h3>Subjects</h3>
                </div>
                <button className="ghost-button" type="button" onClick={addSubject}>Add</button>
              </div>
              <div className="subject-editor">
                {subjects.map((row, index) => (
                  <div className="subject-row-marksheet" key={index}>
                    <input value={row.subjectCode || ""} onChange={(event) => updateSubject(index, "subjectCode", event.target.value)} placeholder="Code" />
                    <input value={row.name ?? row.subject ?? ""} onChange={(event) => updateSubject(index, "name", event.target.value)} placeholder="Subject" />
                    <input value={row.theoryMax ?? ""} onChange={(event) => updateSubject(index, "theoryMax", event.target.value)} placeholder="Max TH" type="number" />
                    <input value={row.practicalMax ?? ""} onChange={(event) => updateSubject(index, "practicalMax", event.target.value)} placeholder="Max PR" type="number" />
                    <input value={row.theoryMin ?? ""} onChange={(event) => updateSubject(index, "theoryMin", event.target.value)} placeholder="Min TH" type="number" />
                    <input value={row.practicalMin ?? ""} onChange={(event) => updateSubject(index, "practicalMin", event.target.value)} placeholder="Min PR" type="number" />
                    <input value={row.theory ?? ""} onChange={(event) => updateSubject(index, "theory", event.target.value)} placeholder="TH Obt" type="number" step="any" />
                    <input value={row.practical ?? ""} onChange={(event) => updateSubject(index, "practical", event.target.value)} placeholder="PR (I)" type="number" step="any" />
                    <input value={row.quarterlyWeight ?? ""} onChange={(event) => updateSubject(index, "quarterlyWeight", event.target.value)} placeholder="5% Qtr" type="number" step="0.01" />
                    <input value={row.halfYearlyWeight ?? ""} onChange={(event) => updateSubject(index, "halfYearlyWeight", event.target.value)} placeholder="5% HY" type="number" step="0.01" />
                    <input value={row.remark ?? ""} onChange={(event) => updateSubject(index, "remark", event.target.value)} placeholder="Remark" />
                    <button className="icon-button" type="button" onClick={() => removeSubject(index)} aria-label="Remove subject"><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeTab === "idcard" && (
            <label className="upload-strip">
              <Upload size={17} />
              <span>Upload photo</span>
              <input type="file" accept="image/*" onChange={(event) => handlePhoto(event, setIdPhoto)} />
            </label>
          )}

          {activeTab === "parentcard" && (
            <>
              <div className="section-heading compact-heading">
                <div>
                  <span className="eyebrow">Parent card</span>
                  <h3>Guardian details</h3>
                </div>
              </div>
              <div className="form-grid">
                <Field label="Parent / guardian name" value={student.parentName} onChange={(value) => updateStudent("parentName", value)} />
                <Field label="Relation" value={student.parentRelation} onChange={(value) => updateStudent("parentRelation", value)} />
                <Field label="Parent mobile" value={student.parentMobile} onChange={(value) => updateStudent("parentMobile", value)} maxLength={10} />
                <Field label="Parent card no." value={student.parentCardNo} onChange={(value) => updateStudent("parentCardNo", value.toUpperCase())} />
                <Field label="Valid until" type="date" value={student.parentValidUntil} onChange={(value) => updateStudent("parentValidUntil", value)} />
                <Field label="Address" value={student.address} onChange={(value) => updateStudent("address", value)} />
              </div>
              <label className="upload-strip">
                <Upload size={17} />
                <span>Upload parent photo</span>
                <input type="file" accept="image/*" onChange={(event) => handlePhoto(event, setParentPhoto)} />
              </label>
            </>
          )}

          {activeTab === "tc" && (
            <div className="form-grid" style={{ marginTop: 12 }}>
              <Field label="TC No." value={student.tcNo} onChange={(value) => updateStudent("tcNo", value.toUpperCase())} />
              <Field label="Issue date" type="date" value={student.issueDate} onChange={(value) => updateStudent("issueDate", value)} />
              <Field label="Academic year" value={student.academicYear} onChange={(value) => updateStudent("academicYear", value)} />
              <Field label="Promotion / Result Status" value={student.tcPromotionStatus} onChange={(value) => updateStudent("tcPromotionStatus", value)} />
              <Field label="Reason for leaving" value={student.tcReason} onChange={(value) => updateStudent("tcReason", value)} />
              <Field label="Conduct" value={student.conduct} onChange={(value) => updateStudent("conduct", value)} />
            </div>
          )}

          {activeTab === "character" && (
            <div className="form-grid">
              <Field label="Certificate no." value={student.certificateNo} onChange={(value) => updateStudent("certificateNo", value.toUpperCase())} />
              <Field label="Issue date" type="date" value={student.issueDate} onChange={(value) => updateStudent("issueDate", value)} />
              <Field label="Conduct" value={student.conduct} onChange={(value) => updateStudent("conduct", value)} />
              <Field label="Academic year" value={student.academicYear} onChange={(value) => updateStudent("academicYear", value)} />
            </div>
          )}
        </aside>

        <main className="document-preview">
          {batchMode && (activeTab === "marksheet" || activeTab === "admitcard") ? (
            <div style={{ display: "grid", gap: 20 }}>
              {batchStudents.length === 0 ? (
                <div className="empty-state">Select a class with active students to batch print.</div>
              ) : (
                batchStudents.map((stu, idx) => {
                  const sid = String(stu._id || stu.id);
                  const latestRes = savedResults.find((r) => r.payload?.studentId === sid);
                  const stuSubjects = latestRes?.payload?.subjects?.length
                    ? latestRes.payload.subjects.map((row) => normalizeSubjectRow(row))
                    : subjects;
                  const stuTotals = calculateMarksheetTotals(stuSubjects);
                  const stuObj = {
                    ...student,
                    name: stu.name || "",
                    fatherName: stu.fatherName || "",
                    motherName: stu.motherName || "",
                    mobile: stu.mobileNo || stu.guardian?.phone || "",
                    dob: stu.dob ? String(stu.dob).slice(0, 10) : "",
                    studentCode: stu.studentCode || stu.admissionNo || "",
                    className: stu.className || "",
                    section: stu.section || "",
                    rollNo: stu.rollNo || String(idx + 1),
                    enrolmentNo: stu.enrolmentNo || stu.admissionNo || "",
                    sssmid: stu.sssmid || stu.childId || "",
                    apaarId: stu.apaarId || "",
                    scholarNo: stu.scholarNo || stu.studentCode || "",
                    medium: stu.medium || schoolSettings.defaultMedium || student.medium || "ENGLISH",
                    schoolName: getSchoolNameForClass(schoolSettings, stu.className),
                  };

                  return (
                    <div key={sid} style={{ pageBreakAfter: "always", breakAfter: "page" }}>
                      {activeTab === "admitcard" ? (
                        <AdmitCardPreview student={stuObj} settings={schoolSettings} photo={stu.photoUrl || ""} />
                      ) : (
                        <Marksheet
                          student={stuObj}
                          subjects={stuSubjects}
                          totals={stuTotals}
                          settings={schoolSettings}
                          photo={stu.photoUrl || ""}
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : activeTab === "marksheet" ? (
            <Marksheet
              student={documentStudent}
              subjects={subjects}
              totals={totals}
              settings={schoolSettings}
              photo={marksheetPhoto}
            />
          ) : activeTab === "admitcard" ? (
            <AdmitCardPreview student={documentStudent} settings={schoolSettings} photo={marksheetPhoto || idPhoto} />
          ) : activeTab === "idcard" ? (
            <IdCardPreview student={documentStudent} photo={idPhoto} />
          ) : activeTab === "parentcard" ? (
            <ParentCardPreview student={documentStudent} photo={parentPhoto} />
          ) : activeTab === "tc" ? (
            <TransferCertificate student={documentStudent} settings={schoolSettings} />
          ) : (
            <CharacterCertificate student={documentStudent} />
          )}
        </main>
      </section>
    </div>
  );
}

function Field({ label, value, onChange, type = "text", maxLength }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type={type} value={value} maxLength={maxLength} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function AdmitCardPreview({ student, settings, photo }) {
  const logo = resolveMediaUrl(getSchoolLogoForClass(settings, student.className) || settings?.logoUrl || "");
  return (
    <article className="marksheet-paper character-certificate print-area" style={{ maxWidth: 760 }}>
      <header className="document-header" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {logo && <img src={logo} alt="School Logo" style={{ width: 54, height: 54, objectFit: "contain" }} />}
          <div>
            <h2>{student.schoolName}</h2>
            <p>EXAMINATION ADMIT CARD ({student.academicYear || "-"})</p>
          </div>
        </div>
        <div className="photo-box" style={{ width: 72, height: 84, flexShrink: 0 }}>
          {photo ? <img src={resolveMediaUrl(photo)} alt="" /> : <span>Photo</span>}
        </div>
      </header>

      <div className="document-meta">
        <span>Student Name: <strong>{student.name || "-"}</strong></span>
        <span>Roll No: <strong>{student.rollNo || "-"}</strong></span>
        <span>Class / Sec: <strong>{student.className || "-"} {student.section ? `(${student.section})` : ""}</strong></span>
        <span>Father&apos;s Name: <strong>{student.fatherName || "-"}</strong></span>
        <span>Adm / Code: <strong>{student.studentCode || student.enrolmentNo || "-"}</strong></span>
        <span>Exam: <strong>{student.examName || student.examMonth || "Annual Examination"}</strong></span>
        <span>Schedule: <strong>{student.examDateRange || "-"}</strong></span>
        <span>Center / Room: <strong>{student.examCenter || student.schoolName}</strong></span>
      </div>

      {student.admitNotes && (
        <section className="certificate-body" style={{ paddingTop: 6, paddingBottom: 6 }}>
          <p style={{ fontSize: 13 }}><strong>Instructions:</strong> {student.admitNotes}</p>
        </section>
      )}

      <footer className="certificate-signature">
        <span>Class Teacher Signature</span>
        <strong>Principal / Seal Signature</strong>
      </footer>
    </article>
  );
}

function TransferCertificate({ student, settings }) {
  const logo = resolveMediaUrl(getSchoolLogoForClass(settings, student.className) || settings?.logoUrl || "");
  return (
    <article className="marksheet-paper character-certificate print-area">
      <header className="document-header">
        {logo ? <img src={logo} alt="School Logo" style={{ width: 54, height: 54, objectFit: "contain" }} /> : <FileBadge size={34} />}
        <div>
          <h2>{student.schoolName}</h2>
          <p>TRANSFER CERTIFICATE (T.C.)</p>
        </div>
      </header>

      <div className="document-meta">
        <span>T.C. No: <strong>{student.tcNo || student.certificateNo || "-"}</strong></span>
        <span>Admission No / Code: <strong>{student.studentCode || student.enrolmentNo || "-"}</strong></span>
        <span>Issue Date: <strong>{student.issueDate || "-"}</strong></span>
        <span>Academic Session: <strong>{student.academicYear || "-"}</strong></span>
      </div>

      <section className="certificate-body">
        <p>
          1. Name of Student: <strong>{student.name || "-"}</strong> &nbsp;|&nbsp;
          Father&apos;s Name: <strong>{student.fatherName || "-"}</strong> &nbsp;|&nbsp;
          Mother&apos;s Name: <strong>{student.motherName || "-"}</strong>
        </p>
        <p>
          2. Date of Birth (as per Admission Register): <strong>{student.dob || "-"}</strong>
        </p>
        <p>
          3. Class in which student last studied: <strong>{student.className || "-"}</strong> &nbsp;|&nbsp;
          Promotion / Result Status: <strong>{student.tcPromotionStatus || "Promoted"}</strong>
        </p>
        <p>
          4. General Conduct: <strong>{student.conduct || "Good"}</strong> &nbsp;|&nbsp;
          Reason for Leaving: <strong>{student.tcReason || "Parent Request"}</strong>
        </p>
        <p>
          5. All school dues have been cleared up to date.
        </p>
      </section>

      <footer className="certificate-signature">
        <span>Prepared By / Office</span>
        <strong>Principal / Seal Signature</strong>
      </footer>
    </article>
  );
}

function Marksheet({ student, subjects, totals, settings, photo }) {
  return (
    <MarksheetTemplate
      student={student}
      subjects={subjects}
      totals={totals}
      settings={settings}
      meta={{
        schoolName: student.schoolName,
        studentPhotoUrl: photo,
        sNo: student.sNo,
        examMonth: student.examMonth || student.examName,
        academicYear: student.academicYear,
        diseCode: student.diseCode,
        schoolCode: student.schoolCode,
        medium: student.medium,
        envGrade: student.envGrade,
        enrolmentNo: student.enrolmentNo,
        sssmid: student.sssmid,
        apaarId: student.apaarId,
        scholarNo: student.scholarNo,
      }}
    />
  );
}

function IdCardPreview({ student, photo }) {
  return (
    <article className="id-card-preview print-area">
      <div className="id-card-band">{student.schoolName}</div>
      <div className="id-card-body">
        <div className="photo-box">{photo ? <img src={resolveMediaUrl(photo)} alt="" /> : <span>Photo</span>}</div>
        <h2>{student.name}</h2>
        <p>{student.className}</p>
        <div className="id-card-lines">
          <span>Father: <strong>{student.fatherName}</strong></span>
          <span>Code: <strong>{student.studentCode}</strong></span>
          <span>DOB: <strong>{student.dob}</strong></span>
          <span>Mobile: <strong>{student.mobile}</strong></span>
        </div>
      </div>
    </article>
  );
}

function ParentCardPreview({ student, photo }) {
  const parentName = student.parentName || student.fatherName || student.motherName || "Parent / Guardian";
  const parentMobile = student.parentMobile || student.mobile || "-";

  return (
    <article className="id-card-preview parent-card-preview print-area">
      <div className="id-card-band parent-card-band">
        <span>{student.schoolName || "School Name"}</span>
        <small>Parent / Guardian Card</small>
      </div>
      <div className="id-card-body parent-card-body">
        <div className="parent-card-tag">Authorized Parent</div>
        <div className="photo-box parent-photo-box">{photo ? <img src={photo} alt="" /> : <span>Photo</span>}</div>
        <h2>{parentName}</h2>
        <p>{student.parentRelation || "Parent / Guardian"}</p>
        <div className="id-card-lines parent-card-lines">
          <span>Student: <strong>{student.name || "-"}</strong></span>
          <span>Class: <strong>{student.className || "-"}</strong></span>
          <span>Roll No: <strong>{student.rollNo || "-"}</strong></span>
          <span>Student Code: <strong>{student.studentCode || "-"}</strong></span>
          <span>Mobile: <strong>{parentMobile}</strong></span>
          <span>Card No: <strong>{student.parentCardNo || "-"}</strong></span>
          <span>Valid Until: <strong>{student.parentValidUntil || "-"}</strong></span>
        </div>
        <div className="parent-card-address">
          <span>Address</span>
          <strong>{student.address || "-"}</strong>
        </div>
      </div>
    </article>
  );
}

function CharacterCertificate({ student }) {
  return (
    <article className="marksheet-paper character-certificate print-area">
      <header className="document-header">
        <BadgeCheck size={34} />
        <div>
          <h2>{student.schoolName}</h2>
          <p>Character Certificate</p>
        </div>
      </header>

      <div className="document-meta">
        <span>Certificate No: <strong>{student.certificateNo || "-"}</strong></span>
        <span>Issue Date: <strong>{student.issueDate || "-"}</strong></span>
        <span>Academic Year: <strong>{student.academicYear || "-"}</strong></span>
        <span>Student Code: <strong>{student.studentCode || "-"}</strong></span>
      </div>

      <section className="certificate-body">
        <p>
          This is to certify that <strong>{student.name || "the student"}</strong>,
          son/daughter of <strong>{student.fatherName || "-"}</strong>, was a student of
          class <strong>{student.className || "-"}</strong> in this school.
        </p>
        <p>
          As per the school records, the student's date of birth is
          <strong> {student.dob || "-"}</strong>. The student's conduct and character
          during the period of study was <strong>{student.conduct || "Good"}</strong>.
        </p>
        <p>We wish the student success in future studies and life.</p>
      </section>

      <footer className="certificate-signature">
        <span>Date: <strong>{student.issueDate || "-"}</strong></span>
        <strong>Principal / Seal Signature</strong>
      </footer>
    </article>
  );
}

export default DocumentsPage;
