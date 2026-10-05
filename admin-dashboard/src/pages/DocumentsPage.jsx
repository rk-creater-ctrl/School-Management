import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, FileText, IdCard, Printer, ScrollText, Upload, Users } from "lucide-react";
import { erpAPI, studentsAPI } from "../api";
import { getSchoolNameForClass } from "../utils/branding";

const defaultSubjects = [
  { subject: "", marks: "", max: "" },
  { subject: "", marks: "", max: "" },
  { subject: "", marks: "", max: "" },
  { subject: "", marks: "", max: "" },
  { subject: "", marks: "", max: "" },
];

function DocumentsPage() {
  const [activeTab, setActiveTab] = useState("marksheet");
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
    rollNo: "",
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

  const totals = useMemo(() => {
    const obtained = subjects.reduce((sum, row) => sum + Number(row.marks || 0), 0);
    const maximum = subjects.reduce((sum, row) => sum + Number(row.max || 0), 0);
    const percent = maximum ? (obtained / maximum) * 100 : 0;
    return {
      obtained,
      maximum,
      percent,
      grade: percent >= 90 ? "A+" : percent >= 75 ? "A" : percent >= 60 ? "B" : percent >= 45 ? "C" : "D",
    };
  }, [subjects]);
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
      rollNo: saved.rollNo || "",
      address: saved.address || "",
      parentName: saved.guardian?.name || saved.fatherName || saved.motherName || "",
      parentRelation: saved.guardian?.relation || "Father",
      parentMobile: saved.guardian?.phone || saved.mobileNo || "",
    }));
  }

  function selectSavedResult(resultId) {
    setSelectedResultId(resultId);
    const result = savedResults.find((item) => String(item._id || item.id) === resultId);
    if (!result) return;
    setStudent((current) => ({ ...current, examName: result.payload.examName || "", academicYear: result.payload.academicYear || "" }));
    setSubjects((result.payload.subjects || []).map((row) => ({
      subject: row.name,
      theory: row.theory,
      theoryMax: row.theoryMax,
      written: row.written,
      writtenMax: row.writtenMax,
      passingMarks: row.passingMarks,
      marks: Number(row.theory || 0) + Number(row.written || 0),
      max: Number(row.theoryMax || 0) + Number(row.writtenMax || 0),
    })));
  }

  function updateSubject(index, field, value) {
    setSubjects((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, [field]: value } : row)));
  }

  function addSubject() {
    setSubjects((current) => [...current, { subject: "", marks: "", max: "" }]);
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
            <Field label="Class" value={student.className} onChange={(value) => updateStudent("className", value)} />
            <Field label="Roll no." value={student.rollNo} onChange={(value) => updateStudent("rollNo", value)} />
          </div>

          {activeTab === "marksheet" && (
            <>
              <label className="field">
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
                <button className="ghost-button" onClick={addSubject}>Add</button>
              </div>
              <div className="subject-editor">
                {subjects.map((row, index) => (
                  <div className="subject-row" key={index}>
                    <input value={row.subject} onChange={(event) => updateSubject(index, "subject", event.target.value)} placeholder="Subject" />
                    <input value={row.marks} onChange={(event) => updateSubject(index, "marks", event.target.value)} placeholder="Marks" type="number" />
                    <input value={row.max} onChange={(event) => updateSubject(index, "max", event.target.value)} placeholder="Max" type="number" />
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
            <Marksheet student={documentStudent} subjects={subjects} totals={totals} />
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

function Marksheet({ student, subjects, totals }) {
  return (
    <article className="marksheet-paper print-area">
      <header className="document-header">
        <BadgeCheck size={34} />
        <div>
          <h2>{student.schoolName}</h2>
          <p>{student.examName} | {student.academicYear}</p>
        </div>
      </header>
      <div className="document-meta">
        <span>Name: <strong>{student.name}</strong></span>
        <span>Father: <strong>{student.fatherName}</strong></span>
        <span>Class: <strong>{student.className}</strong></span>
        <span>Roll No: <strong>{student.rollNo}</strong></span>
        <span>Student Code: <strong>{student.studentCode}</strong></span>
        <span>DOB: <strong>{student.dob}</strong></span>
      </div>
      <table className="document-table">
        <thead>
          <tr>
            <th>Subject</th>
            <th>Theory</th>
            <th>Written</th>
            <th>Total</th>
            <th>Pass Marks</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {subjects.map((row, index) => (
            <tr key={index}>
              <td>{row.subject || "-"}</td>
              <td>{row.theory !== undefined ? `${row.theory || 0}/${row.theoryMax || 0}` : "-"}</td>
              <td>{row.written !== undefined ? `${row.written || 0}/${row.writtenMax || 0}` : "-"}</td>
              <td>{row.marks || 0}/{row.max || 0}</td>
              <td>{row.passingMarks || Math.ceil(Number(row.max || 0) * 0.33)}</td>
              <td>{Number(row.marks || 0) >= Number(row.passingMarks || Number(row.max || 0) * 0.33) ? "Pass" : "Fail"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <footer className="document-footer">
        <span>Total: <strong>{totals.obtained}/{totals.maximum}</strong></span>
        <span>Percentage: <strong>{totals.percent.toFixed(1)}%</strong></span>
        <span>Grade: <strong>{totals.grade}</strong></span>
      </footer>
    </article>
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
