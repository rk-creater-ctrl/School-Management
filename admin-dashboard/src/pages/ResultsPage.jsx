import { useEffect, useMemo, useState } from "react";
import { FileText, Plus, Printer, Save, Trash2, Upload, X } from "lucide-react";
import { erpAPI, studentsAPI, uploadsAPI } from "../api";
import MarksheetTemplate from "../components/MarksheetTemplate";
import { getCurrentAcademicYear } from "../utils/academicYear";
import { getSchoolNameForClass, resolveMediaUrl } from "../utils/branding";
import {
  calculateMarksheetTotals,
  calculateSubjectMetrics,
  normalizeSubjectRow,
} from "../utils/marksheet";

const emptySubject = () => ({
  subjectCode: "",
  name: "",
  theoryMax: "75",
  practicalMax: "25",
  theoryMin: "25",
  practicalMin: "8",
});

const emptyResultMeta = () => ({
  sNo: "",
  examMonth: "",
  medium: "",
  envGrade: "",
  grade: "",
  division: "",
  examResult: "",
  studentPhotoUrl: "",
});

function normalizeRecord(record) {
  return { ...record, id: record._id || record.id, payload: record.payload || {} };
}

function ResultsPage() {
  const [records, setRecords] = useState([]);
  const [students, setStudents] = useState([]);
  const [settings, setSettings] = useState({});
  const [selectedExamId, setSelectedExamId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [examModal, setExamModal] = useState(false);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [examForm, setExamForm] = useState({
    name: "",
    examMonth: "",
    academicYear: getCurrentAcademicYear(),
    className: "",
    medium: "ENGLISH",
    subjects: [emptySubject()],
  });
  const [marks, setMarks] = useState([]);
  const [resultMeta, setResultMeta] = useState(emptyResultMeta());

  useEffect(() => {
    let active = true;
    Promise.allSettled([erpAPI.list("exams"), studentsAPI.getAll(), erpAPI.list("schoolSettings")])
      .then(([examRes, studentRes, settingsRes]) => {
        if (!active) return;
        if (examRes.status === "fulfilled") setRecords((examRes.value.data || []).map(normalizeRecord));
        else setMessage(examRes.reason?.response?.data?.error || "Could not load exams.");
        if (studentRes.status === "fulfilled") setStudents(studentRes.value.data || []);
        else setMessage(studentRes.reason?.response?.data?.error || "Could not load students.");
        if (settingsRes.status === "fulfilled") setSettings(settingsRes.value.data?.[0]?.payload || {});
      })
      .catch((error) => active && setMessage(error.response?.data?.error || "Could not load results."));
    return () => { active = false; };
  }, []);

  const exams = useMemo(
    () => records.filter((record) => record.payload.recordType === "exam"),
    [records]
  );
  const results = useMemo(
    () => records.filter((record) => record.payload.recordType === "result"),
    [records]
  );
  const selectedExam = exams.find((exam) => exam.id === selectedExamId);
  const eligibleStudents = useMemo(() => {
    if (!selectedExam?.groupName) return students;
    return students.filter((student) => student.className === selectedExam.groupName);
  }, [selectedExam, students]);
  const selectedStudent = students.find((student) => String(student._id || student.id) === selectedStudentId);
  const savedResult = results.find(
    (result) => result.payload.examId === selectedExamId && result.payload.studentId === selectedStudentId
  );

  const totals = useMemo(() => calculateMarksheetTotals(marks), [marks]);

  function selectStudent(studentId) {
    setSelectedStudentId(studentId);
    if (!selectedExam || !studentId) {
      setMarks([]);
      setResultMeta(emptyResultMeta());
      return;
    }

    const studentObj = students.find((item) => String(item._id || item.id) === studentId) || {};
    const storedResult = results.find(
      (result) => result.payload.examId === selectedExam.id && result.payload.studentId === studentId
    );
    const stored = storedResult?.payload?.subjects || [];
    const storedMeta = storedResult?.payload?.meta || {};

    setMarks(
      (selectedExam.payload.subjects || []).map((subject) => {
        const normalizedSubject = normalizeSubjectRow(subject);
        const row = stored.find((item) => item.name === normalizedSubject.name) || {};
        const normalizedRow = normalizeSubjectRow(row);
        return {
          ...normalizedSubject,
          theory: normalizedRow.theory,
          practical: normalizedRow.practical,
          written: normalizedRow.practical,
          quarterlyWeight: normalizedRow.quarterlyWeight,
          halfYearlyWeight: normalizedRow.halfYearlyWeight,
          remark: normalizedRow.remark,
        };
      })
    );

    setResultMeta({
      ...emptyResultMeta(),
      ...storedMeta,
      examMonth: storedMeta.examMonth || selectedExam.payload.examMonth || "",
      medium:
        storedMeta.medium ||
        studentObj.medium ||
        selectedExam.payload.medium ||
        settings.defaultMedium ||
        "ENGLISH",
      studentPhotoUrl: storedMeta.studentPhotoUrl || studentObj.photoUrl || "",
    });
  }

  function updateExamSubject(index, field, value) {
    setExamForm((current) => ({
      ...current,
      subjects: current.subjects.map((subject, subjectIndex) =>
        subjectIndex === index ? { ...subject, [field]: value } : subject
      ),
    }));
  }

  function updateMarkField(index, field, value) {
    setMarks((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        const next = { ...item, [field]: value };
        if (field === "practical") next.written = value;
        return next;
      })
    );
  }

  async function handleStudentPhotoUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("Please select a valid image file.");
      return;
    }

    try {
      setPhotoUploading(true);
      setMessage("");
      const res = await uploadsAPI.profilePhoto(file);
      setResultMeta((current) => ({ ...current, studentPhotoUrl: res.data?.fileUrl || "" }));
      setMessage("Student photo uploaded for marksheet. Click Save marksheet to keep it.");
    } catch (error) {
      setMessage(error.response?.data?.error || "Could not upload student photo.");
    } finally {
      setPhotoUploading(false);
    }
  }

  async function saveExam(event) {
    event.preventDefault();
    const subjects = examForm.subjects
      .filter((subject) => subject.name.trim())
      .map((subject) => ({
        subjectCode: String(subject.subjectCode || "").trim(),
        name: subject.name.trim(),
        theoryMax: subject.theoryMax,
        practicalMax: subject.practicalMax,
        writtenMax: subject.practicalMax,
        theoryMin: subject.theoryMin,
        practicalMin: subject.practicalMin,
        passingMarks: subject.theoryMin,
      }));
    if (!subjects.length) return setMessage("Add at least one subject.");
    setSaving(true);
    try {
      const response = await erpAPI.create("exams", {
        title: examForm.name.trim(),
        groupName: examForm.className,
        status: "Active",
        payload: {
          recordType: "exam",
          examMonth: examForm.examMonth.trim(),
          academicYear: examForm.academicYear,
          medium: examForm.medium.trim(),
          subjects,
        },
      });
      const exam = normalizeRecord(response.data);
      setRecords((current) => [exam, ...current]);
      setSelectedExamId(exam.id);
      setSelectedStudentId("");
      setMarks([]);
      setResultMeta(emptyResultMeta());
      setExamModal(false);
      setExamForm({
        name: "",
        examMonth: "",
        academicYear: getCurrentAcademicYear(),
        className: "",
        medium: "ENGLISH",
        subjects: [emptySubject()],
      });
      setMessage("Exam created.");
    } catch (error) {
      setMessage(error.response?.data?.error || "Could not create exam.");
    } finally {
      setSaving(false);
    }
  }

  async function saveResult() {
    if (!selectedExam || !selectedStudent) return setMessage("Select an exam and student first.");
    setSaving(true);
    const payload = {
      recordType: "result",
      examId: selectedExam.id,
      examName: selectedExam.title,
      academicYear: selectedExam.payload.academicYear,
      studentId: selectedStudentId,
      studentName: selectedStudent.name,
      admissionNo: selectedStudent.admissionNo,
      subjects: marks,
      totals: {
        obtained: totals.obtained,
        maximum: totals.maximum,
        percentage: totals.percentage,
        grade: resultMeta.grade || totals.grade,
        division: resultMeta.division || totals.division,
        status: totals.status,
      },
      meta: resultMeta,
    };
    try {
      const response = savedResult
        ? await erpAPI.update("exams", savedResult.id, { title: selectedStudent.name, groupName: selectedStudent.className, status: totals.status, payload })
        : await erpAPI.create("exams", { title: selectedStudent.name, groupName: selectedStudent.className, status: totals.status, payload });
      const saved = normalizeRecord(response.data);
      setRecords((current) => savedResult
        ? current.map((record) => record.id === savedResult.id ? saved : record)
        : [saved, ...current]);
      setMessage("Marksheet saved.");
    } catch (error) {
      setMessage(error.response?.data?.error || "Could not save marksheet.");
    } finally {
      setSaving(false);
    }
  }

  async function removeExam(exam) {
    if (!window.confirm(`Delete ${exam.title} and its saved results?`)) return;
    const related = results.filter((result) => result.payload.examId === exam.id);
    try {
      await Promise.all([...related.map((result) => erpAPI.remove("exams", result.id)), erpAPI.remove("exams", exam.id)]);
      setRecords((current) => current.filter((record) => record.id !== exam.id && record.payload.examId !== exam.id));
      if (selectedExamId === exam.id) {
        setSelectedExamId("");
        setSelectedStudentId("");
      }
      setMessage("Exam deleted.");
    } catch (error) {
      setMessage(error.response?.data?.error || "Could not delete exam.");
    }
  }

  return (
    <div className="results-page">
      <section className="module-hero no-print">
        <div>
          <span className="eyebrow">Academics</span>
          <h2>Exams &amp; Results</h2>
          <p>Create an exam for a session, enter theory, practical, and quarterly/half-yearly weightage marks, and print the official school marksheet.</p>
        </div>
        <button className="primary-button" type="button" onClick={() => setExamModal(true)}><Plus size={18} /> New exam</button>
      </section>
      {message && <div className="inline-alert no-print">{message}</div>}

      <section className="results-layout no-print">
        <aside className="results-exam-list">
          <div className="section-heading"><div><span className="eyebrow">Sessions</span><h3>Exams</h3></div></div>
          {exams.map((exam) => (
            <div className={selectedExamId === exam.id ? "result-exam-row active" : "result-exam-row"} key={exam.id}>
              <button type="button" onClick={() => { setSelectedExamId(exam.id); setSelectedStudentId(""); setMarks([]); setResultMeta(emptyResultMeta()); }}>
                <strong>{exam.title}</strong>
                <span>{exam.payload.academicYear} | {exam.groupName || "All classes"}</span>
              </button>
              <button className="icon-button" type="button" title="Delete exam" aria-label="Delete exam" onClick={() => removeExam(exam)}><Trash2 size={15} /></button>
            </div>
          ))}
          {!exams.length && <p className="empty-copy">Create the first exam to begin entering marks.</p>}
        </aside>

        <main className="results-editor">
          <div className="results-pickers">
            <label className="field"><span>Exam</span><select value={selectedExamId} onChange={(event) => { setSelectedExamId(event.target.value); setSelectedStudentId(""); setMarks([]); setResultMeta(emptyResultMeta()); }}><option value="">Select exam</option>{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title} | {exam.payload.academicYear} | {exam.groupName}</option>)}</select></label>
            <label className="field"><span>Student</span><select value={selectedStudentId} disabled={!selectedExam} onChange={(event) => selectStudent(event.target.value)}><option value="">Select saved student</option>{eligibleStudents.map((student) => <option key={student._id || student.id} value={student._id || student.id}>{student.name} | {student.admissionNo || student.rollNo || "No code"}</option>)}</select></label>
          </div>

          {selectedExam && selectedStudent ? (
            <>
              <div className="result-student-strip">
                <div><strong>{selectedStudent.name}</strong><span>{selectedStudent.className}{selectedStudent.section ? ` - ${selectedStudent.section}` : ""}</span></div>
                <div><span>School (auto by class)</span><strong>{getSchoolNameForClass(settings, selectedStudent.className)}</strong></div>
                <div><span>Roll / Enrolment</span><strong>{selectedStudent.rollNo || "-"} / {selectedStudent.enrolmentNo || selectedStudent.admissionNo || "-"}</strong></div>
                <div><span>Status</span><strong>{totals.status}</strong></div>
              </div>

              <div className="results-pickers">
                <label className="field"><span>S. No.</span><input value={resultMeta.sNo} onChange={(event) => setResultMeta((c) => ({ ...c, sNo: event.target.value }))} placeholder="e.g. 27" /></label>
                <label className="field"><span>Exam Month / Title</span><input value={resultMeta.examMonth} onChange={(event) => setResultMeta((c) => ({ ...c, examMonth: event.target.value }))} placeholder="FEB-MARCH- 2026" /></label>
                <label className="field"><span>Medium</span><input value={resultMeta.medium} onChange={(event) => setResultMeta((c) => ({ ...c, medium: event.target.value }))} placeholder="ENGLISH" /></label>
                <label className="field"><span>Env. Edu. &amp; Disaster Grade</span><input value={resultMeta.envGrade} onChange={(event) => setResultMeta((c) => ({ ...c, envGrade: event.target.value }))} placeholder="Optional (e.g. A)" /></label>
                <label className="field"><span>Grade Override</span><input value={resultMeta.grade} onChange={(event) => setResultMeta((c) => ({ ...c, grade: event.target.value }))} placeholder={`Auto: ${totals.grade}`} /></label>
                <label className="field">
                  <span>Student Photo</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <label className="secondary-button" style={{ cursor: "pointer", padding: "6px 10px" }}>
                      <Upload size={15} /> {photoUploading ? "Uploading..." : "Upload Photo"}
                      <input type="file" accept="image/*" hidden onChange={handleStudentPhotoUpload} />
                    </label>
                    {resultMeta.studentPhotoUrl && (
                      <img
                        src={resolveMediaUrl(resultMeta.studentPhotoUrl)}
                        alt="Student"
                        style={{ width: 34, height: 38, objectFit: "cover", borderRadius: 4, border: "1px solid var(--line)" }}
                      />
                    )}
                  </div>
                </label>
              </div>

              <div className="responsive-table result-marks-table">
                <table>
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Max TH/PR</th>
                      <th>Min TH/PR</th>
                      <th>Annual Theory</th>
                      <th>Practical / Proj (I)</th>
                      <th>5% Qtr (II)</th>
                      <th>5% HY (III)</th>
                      <th>Round TH/PR</th>
                      <th>Grand Total</th>
                      <th>Remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {marks.map((row, index) => {
                      const m = calculateSubjectMetrics(row);
                      return (
                        <tr key={`${row.name}-${index}`}>
                          <td><strong>{m.displayName || "-"}</strong></td>
                          <td>{m.theoryMax} / {m.practicalMax}</td>
                          <td>{m.theoryMin} / {m.practicalMin}</td>
                          <td>
                            <input
                              className="marks-input"
                              type="number"
                              step="any"
                              min="0"
                              max={m.theoryMax || undefined}
                              value={row.theory}
                              onChange={(event) => updateMarkField(index, "theory", event.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              className="marks-input"
                              type="number"
                              step="any"
                              min="0"
                              max={m.practicalMax || undefined}
                              value={row.practical}
                              onChange={(event) => updateMarkField(index, "practical", event.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              className="marks-input"
                              type="number"
                              step="0.01"
                              min="0"
                              value={row.quarterlyWeight}
                              onChange={(event) => updateMarkField(index, "quarterlyWeight", event.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              className="marks-input"
                              type="number"
                              step="0.01"
                              min="0"
                              value={row.halfYearlyWeight}
                              onChange={(event) => updateMarkField(index, "halfYearlyWeight", event.target.value)}
                            />
                          </td>
                          <td>{m.roundedTheory} / {m.roundedPractical}</td>
                          <td><strong>{m.grandTotal}</strong> / {m.maxTotal}</td>
                          <td>
                            <input
                              className="marks-input"
                              type="text"
                              value={row.remark}
                              placeholder={m.remarkText || "Auto"}
                              onChange={(event) => updateMarkField(index, "remark", event.target.value)}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="result-summary">
                <span>Total <strong>{totals.obtained}/{totals.maximum}</strong></span>
                <span>Percentage <strong>{totals.percentage.toFixed(2)}%</strong></span>
                <span>Grade <strong>{resultMeta.grade || totals.grade}</strong></span>
                <span>Division <strong>{resultMeta.division || totals.division}</strong></span>
                <span>Result <strong>{totals.status}</strong></span>
              </div>

              <div className="result-actions">
                <button className="primary-button" type="button" disabled={saving} onClick={saveResult}><Save size={17} /> {saving ? "Saving..." : "Save marksheet"}</button>
                <button className="secondary-button" type="button" onClick={() => window.print()}><Printer size={17} /> Print marksheet</button>
                {savedResult && <span className="saved-note"><FileText size={15} /> Saved marksheet</span>}
              </div>
            </>
          ) : <div className="results-empty"><FileText size={34} /><strong>Select an exam and student</strong><span>Student details are loaded from the Students module.</span></div>}
        </main>
      </section>

      {selectedExam && selectedStudent && (
        <section className="results-preview-section">
          <div className="section-heading no-print">
            <div>
              <span className="eyebrow">Print Preview</span>
              <h3>Official Marksheet</h3>
            </div>
            <button className="secondary-button" type="button" onClick={() => window.print()}><Printer size={16} /> Print</button>
          </div>
          <ResultMarksheet
            exam={selectedExam}
            student={selectedStudent}
            marks={marks}
            totals={totals}
            settings={settings}
            meta={resultMeta}
          />
        </section>
      )}

      {examModal && (
        <div className="modal-backdrop no-print" role="dialog" aria-modal="true">
          <form className="modal-card result-exam-modal" onSubmit={saveExam}>
            <div className="section-heading">
              <div><span className="eyebrow">Exam setup</span><h3>New session exam</h3></div>
              <button className="icon-button" type="button" onClick={() => setExamModal(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="results-pickers">
              <label className="field"><span>Exam name</span><input required value={examForm.name} onChange={(event) => setExamForm({ ...examForm, name: event.target.value })} placeholder="Annual Exam" /></label>
              <label className="field"><span>Exam month / label</span><input value={examForm.examMonth} onChange={(event) => setExamForm({ ...examForm, examMonth: event.target.value })} placeholder="FEB-MARCH- 2026" /></label>
              <label className="field"><span>Academic session</span><input required value={examForm.academicYear} onChange={(event) => setExamForm({ ...examForm, academicYear: event.target.value })} placeholder="2025-26" /></label>
              <label className="field"><span>Class</span><select required value={examForm.className} onChange={(event) => setExamForm({ ...examForm, className: event.target.value })}><option value="">Select class</option>{[...new Set(students.map((student) => student.className).filter(Boolean))].sort().map((name) => <option key={name}>{name}</option>)}</select></label>
              <label className="field"><span>Medium</span><input value={examForm.medium} onChange={(event) => setExamForm({ ...examForm, medium: event.target.value })} placeholder="ENGLISH" /></label>
            </div>
            <div className="exam-subject-heading">
              <strong>Subjects and marks</strong>
              <button className="ghost-button" type="button" onClick={() => setExamForm((current) => ({ ...current, subjects: [...current.subjects, emptySubject()] }))}><Plus size={15} /> Add subject</button>
            </div>
            <div className="exam-subject-list">
              {examForm.subjects.map((subject, index) => (
                <div className="exam-subject-row exam-subject-row-6" key={index}>
                  <input value={subject.subjectCode} onChange={(event) => updateExamSubject(index, "subjectCode", event.target.value)} placeholder="Code (411)" />
                  <input required value={subject.name} onChange={(event) => updateExamSubject(index, "name", event.target.value)} placeholder="Subject" />
                  <input required type="number" min="0" value={subject.theoryMax} onChange={(event) => updateExamSubject(index, "theoryMax", event.target.value)} placeholder="Max TH" />
                  <input required type="number" min="0" value={subject.practicalMax} onChange={(event) => updateExamSubject(index, "practicalMax", event.target.value)} placeholder="Max PR" />
                  <input required type="number" min="0" value={subject.theoryMin} onChange={(event) => updateExamSubject(index, "theoryMin", event.target.value)} placeholder="Min TH" />
                  <input required type="number" min="0" value={subject.practicalMin} onChange={(event) => updateExamSubject(index, "practicalMin", event.target.value)} placeholder="Min PR" />
                  <button className="icon-button" type="button" aria-label="Remove subject" onClick={() => setExamForm((current) => ({ ...current, subjects: current.subjects.filter((_, itemIndex) => itemIndex !== index) }))}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
            <button className="primary-button" disabled={saving} type="submit"><Save size={17} /> {saving ? "Saving..." : "Create exam"}</button>
          </form>
        </div>
      )}
    </div>
  );
}

export function ResultMarksheet({ exam, student, marks, totals, settings, meta = {} }) {
  return (
    <MarksheetTemplate
      exam={exam}
      student={student}
      subjects={marks}
      totals={totals}
      settings={settings}
      meta={meta}
      className="result-print-sheet"
    />
  );
}

export default ResultsPage;
