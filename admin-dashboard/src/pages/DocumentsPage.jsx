import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, FileText, IdCard, Printer, ScrollText, Trash2, Upload, Users } from "lucide-react";
import { erpAPI, studentsAPI, uploadsAPI } from "../api";
import MarksheetTemplate from "../components/MarksheetTemplate";
import { getSchoolNameForClass, resolveMediaUrl } from "../utils/branding";
import { mergeClassOptions } from "../utils/classes";
import { calculateMarksheetTotals, normalizeSubjectRow } from "../utils/marksheet";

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
  const [activeTab, setActiveTab] = useState("marksheet");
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
    address: "",
    parentName: "",
    parentRelation: "Father",
    parentMobile: "",
    parentCardNo: "",
    parentValidUntil: "",
    examName: "",
    academicYear: "",
    certificateNo: "",
    issueDate: new Date().toISOString().slice(0, 10),
    conduct: "Good",
  });
  const [subjects, setSubjects] = useState(defaultSubjects);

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
    setSubjects((current) => current.filter((_, rowIndex) => rowIndex !== index));
  }

  async function handleMarksheetPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const res = await uploadsAPI.profilePhoto(file);
      setMarksheetPhoto(res.data?.fileUrl || URL.createObjectURL(file));
    } catch {
      setMarksheetPhoto(URL.createObjectURL(file));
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
          <h2>Generate marksheets, ID cards, parent cards, and certificates.</h2>
          <p>Create printable school records with student details, marks, photo, parent details, mobile number, DOB, and 10 digit student code.</p>
        </div>
        <div className="module-actions">
          <button className={activeTab === "marksheet" ? "primary-button" : "secondary-button"} onClick={() => setActiveTab("marksheet")}>
            <FileText size={18} /> Marksheet
          </button>
          <button className={activeTab === "idcard" ? "primary-button" : "secondary-button"} onClick={() => setActiveTab("idcard")}>
            <IdCard size={18} /> ID Card
          </button>
          <button className={activeTab === "parentcard" ? "primary-button" : "secondary-button"} onClick={() => setActiveTab("parentcard")}>
            <Users size={18} /> Parent Card
          </button>
          <button className={activeTab === "character" ? "primary-button" : "secondary-button"} onClick={() => setActiveTab("character")}>
            <ScrollText size={18} /> Character Certificate
          </button>
          <button className="secondary-button" onClick={printDocument}>
            <Printer size={18} /> Print
          </button>
        </div>
      </section>

      <section className="document-workspace">
        <aside className="chart-card no-print">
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
          {activeTab === "marksheet" ? (
            <Marksheet
              student={documentStudent}
              subjects={subjects}
              totals={totals}
              settings={schoolSettings}
              photo={marksheetPhoto}
            />
          ) : activeTab === "idcard" ? (
            <IdCardPreview student={documentStudent} photo={idPhoto} />
          ) : activeTab === "parentcard" ? (
            <ParentCardPreview student={documentStudent} photo={parentPhoto} />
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
        <div className="photo-box">{photo ? <img src={photo} alt="" /> : <span>Photo</span>}</div>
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
        <strong>Principal / Authorized Signature</strong>
      </footer>
    </article>
  );
}

export default DocumentsPage;
