import { useEffect, useMemo, useState } from "react";
import { FileText, Plus, Printer, Save, Trash2, X } from "lucide-react";
import { erpAPI, studentsAPI } from "../api";
import { getCurrentAcademicYear } from "../utils/academicYear";
import { getSchoolNameForClass } from "../utils/branding";

const emptySubject = () => ({ name: "", theoryMax: "", writtenMax: "", passingMarks: "" });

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
  const [examForm, setExamForm] = useState({
    name: "",
    academicYear: getCurrentAcademicYear(),
    className: "",
    subjects: [emptySubject()],
  });
  const [marks, setMarks] = useState([]);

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

  const totals = useMemo(() => calculateTotals(marks), [marks]);

  function selectStudent(studentId) {
    setSelectedStudentId(studentId);
    if (!selectedExam || !studentId) {
      setMarks([]);
      return;
    }
    const stored = results.find(
      (result) => result.payload.examId === selectedExam.id && result.payload.studentId === studentId
    )?.payload?.subjects || [];
    setMarks((selectedExam.payload.subjects || []).map((subject) => {
      const row = stored.find((item) => item.name === subject.name) || {};
      return { ...subject, theory: row.theory ?? "", written: row.written ?? "" };
    }));
  }

  function updateExamSubject(index, field, value) {
    setExamForm((current) => ({
      ...current,
      subjects: current.subjects.map((subject, subjectIndex) =>
        subjectIndex === index ? { ...subject, [field]: value } : subject
      ),
    }));
  }

  async function saveExam(event) {
    event.preventDefault();
    const subjects = examForm.subjects.filter((subject) => subject.name.trim());
    if (!subjects.length) return setMessage("Add at least one subject.");
    setSaving(true);
    try {
      const response = await erpAPI.create("exams", {
        title: examForm.name.trim(),
        groupName: examForm.className,
        status: "Active",
        payload: { recordType: "exam", academicYear: examForm.academicYear, subjects },
      });
      const exam = normalizeRecord(response.data);
      setRecords((current) => [exam, ...current]);
      setSelectedExamId(exam.id);
      setSelectedStudentId("");
      setExamModal(false);
      setExamForm({ name: "", academicYear: getCurrentAcademicYear(), className: "", subjects: [emptySubject()] });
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
      totals,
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
          <h2>Exams & Results</h2>
          <p>Create an exam for a session, define its subjects, and save each student's marksheet.</p>
        </div>
        <button className="primary-button" type="button" onClick={() => setExamModal(true)}><Plus size={18} /> New exam</button>
      </section>
      {message && <div className="inline-alert no-print">{message}</div>}

      <section className="results-layout no-print">
        <aside className="results-exam-list">
          <div className="section-heading"><div><span className="eyebrow">Sessions</span><h3>Exams</h3></div></div>
          {exams.map((exam) => (
            <div className={selectedExamId === exam.id ? "result-exam-row active" : "result-exam-row"} key={exam.id}>
              <button type="button" onClick={() => { setSelectedExamId(exam.id); setSelectedStudentId(""); setMarks([]); }}>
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
            <label className="field"><span>Exam</span><select value={selectedExamId} onChange={(event) => { setSelectedExamId(event.target.value); setSelectedStudentId(""); setMarks([]); }}><option value="">Select exam</option>{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title} | {exam.payload.academicYear} | {exam.groupName}</option>)}</select></label>
            <label className="field"><span>Student</span><select value={selectedStudentId} disabled={!selectedExam} onChange={(event) => selectStudent(event.target.value)}><option value="">Select saved student</option>{eligibleStudents.map((student) => <option key={student._id || student.id} value={student._id || student.id}>{student.name} | {student.admissionNo || student.rollNo || "No code"}</option>)}</select></label>
          </div>

          {selectedExam && selectedStudent ? (
            <>
              <div className="result-student-strip">
                <div><strong>{selectedStudent.name}</strong><span>{selectedStudent.className}{selectedStudent.section ? ` - ${selectedStudent.section}` : ""}</span></div>
                <div><span>Roll no.</span><strong>{selectedStudent.rollNo || "-"}</strong></div>
                <div><span>Admission no.</span><strong>{selectedStudent.admissionNo || "-"}</strong></div>
                <div><span>Status</span><strong>{totals.status}</strong></div>
              </div>
              <div className="responsive-table result-marks-table">
                <table><thead><tr><th>Subject</th><th>Theory max</th><th>Theory obtained</th><th>Written max</th><th>Written obtained</th><th>Passing marks</th><th>Total</th><th>Result</th></tr></thead>
                  <tbody>{marks.map((row, index) => {
                    const obtained = Number(row.theory || 0) + Number(row.written || 0);
                    const max = Number(row.theoryMax || 0) + Number(row.writtenMax || 0);
                    const pass = obtained >= Number(row.passingMarks || 0);
                    return <tr key={`${row.name}-${index}`}><td><strong>{row.name}</strong></td><td>{row.theoryMax || 0}</td><td><input className="marks-input" type="number" min="0" max={row.theoryMax || undefined} value={row.theory} onChange={(event) => setMarks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, theory: event.target.value } : item))} /></td><td>{row.writtenMax || 0}</td><td><input className="marks-input" type="number" min="0" max={row.writtenMax || undefined} value={row.written} onChange={(event) => setMarks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, written: event.target.value } : item))} /></td><td>{row.passingMarks || 0}</td><td>{obtained}/{max}</td><td><span className={pass ? "result-pass" : "result-fail"}>{pass ? "Pass" : "Fail"}</span></td></tr>;
                  })}</tbody>
                </table>
              </div>
              <div className="result-summary">
                <span>Total <strong>{totals.obtained}/{totals.maximum}</strong></span><span>Percentage <strong>{totals.percentage.toFixed(1)}%</strong></span><span>Grade <strong>{totals.grade}</strong></span><span>Result <strong>{totals.status}</strong></span>
              </div>
              <div className="result-actions"><button className="primary-button" type="button" disabled={saving} onClick={saveResult}><Save size={17} /> {saving ? "Saving..." : "Save marksheet"}</button><button className="secondary-button" type="button" onClick={() => window.print()}><Printer size={17} /> Print marksheet</button>{savedResult && <span className="saved-note"><FileText size={15} /> Saved marksheet</span>}</div>
            </>
          ) : <div className="results-empty"><FileText size={34} /><strong>Select an exam and student</strong><span>Student details are loaded from the Students module.</span></div>}
        </main>
      </section>

      {selectedExam && selectedStudent && <ResultMarksheet exam={selectedExam} student={selectedStudent} marks={marks} totals={totals} settings={settings} />}

      {examModal && <div className="modal-backdrop no-print" role="dialog" aria-modal="true"><form className="modal-card result-exam-modal" onSubmit={saveExam}>
        <div className="section-heading"><div><span className="eyebrow">Exam setup</span><h3>New session exam</h3></div><button className="icon-button" type="button" onClick={() => setExamModal(false)} aria-label="Close"><X size={18} /></button></div>
        <div className="results-pickers"><label className="field"><span>Exam name</span><input required value={examForm.name} onChange={(event) => setExamForm({ ...examForm, name: event.target.value })} placeholder="Quarterly, Half Yearly" /></label><label className="field"><span>Academic session</span><input required value={examForm.academicYear} onChange={(event) => setExamForm({ ...examForm, academicYear: event.target.value })} placeholder="2026-27" /></label><label className="field"><span>Class</span><select required value={examForm.className} onChange={(event) => setExamForm({ ...examForm, className: event.target.value })}><option value="">Select class</option>{[...new Set(students.map((student) => student.className).filter(Boolean))].sort().map((name) => <option key={name}>{name}</option>)}</select></label></div>
        <div className="exam-subject-heading"><strong>Subjects and marks</strong><button className="ghost-button" type="button" onClick={() => setExamForm((current) => ({ ...current, subjects: [...current.subjects, emptySubject()] }))}><Plus size={15} /> Add subject</button></div>
        <div className="exam-subject-list">{examForm.subjects.map((subject, index) => <div className="exam-subject-row" key={index}><input required value={subject.name} onChange={(event) => updateExamSubject(index, "name", event.target.value)} placeholder="Subject" /><input required type="number" min="0" value={subject.theoryMax} onChange={(event) => updateExamSubject(index, "theoryMax", event.target.value)} placeholder="Theory max" /><input required type="number" min="0" value={subject.writtenMax} onChange={(event) => updateExamSubject(index, "writtenMax", event.target.value)} placeholder="Written max" /><input required type="number" min="0" value={subject.passingMarks} onChange={(event) => updateExamSubject(index, "passingMarks", event.target.value)} placeholder="Pass marks" /><button className="icon-button" type="button" aria-label="Remove subject" onClick={() => setExamForm((current) => ({ ...current, subjects: current.subjects.filter((_, itemIndex) => itemIndex !== index) }))}><Trash2 size={15} /></button></div>)}</div>
        <button className="primary-button" disabled={saving} type="submit"><Save size={17} /> {saving ? "Saving..." : "Create exam"}</button>
      </form></div>}
    </div>
  );
}

function calculateTotals(subjects) {
  const obtained = subjects.reduce((sum, row) => sum + Number(row.theory || 0) + Number(row.written || 0), 0);
  const maximum = subjects.reduce((sum, row) => sum + Number(row.theoryMax || 0) + Number(row.writtenMax || 0), 0);
  const percentage = maximum ? (obtained / maximum) * 100 : 0;
  const passed = subjects.length > 0 && subjects.every((row) => Number(row.theory || 0) + Number(row.written || 0) >= Number(row.passingMarks || 0));
  return { obtained, maximum, percentage, grade: percentage >= 90 ? "A+" : percentage >= 75 ? "A" : percentage >= 60 ? "B" : percentage >= 45 ? "C" : "D", status: passed ? "Pass" : "Fail" };
}

export function ResultMarksheet({ exam, student, marks, totals, settings }) {
  return <article className="marksheet-paper result-print-sheet print-area">
    <header className="document-header"><FileText size={34} /><div><h2>{getSchoolNameForClass(settings, student.className)}</h2><p>{exam.title} | {exam.payload.academicYear}</p></div></header>
    <div className="document-meta"><span>Name: <strong>{student.name}</strong></span><span>Father: <strong>{student.fatherName || "-"}</strong></span><span>Class: <strong>{student.className}{student.section ? ` - ${student.section}` : ""}</strong></span><span>Roll No: <strong>{student.rollNo || "-"}</strong></span><span>Admission No: <strong>{student.admissionNo || "-"}</strong></span><span>DOB: <strong>{student.dob ? String(student.dob).slice(0, 10) : "-"}</strong></span></div>
    <table className="document-table"><thead><tr><th>Subject</th><th>Theory</th><th>Written</th><th>Pass</th><th>Total</th><th>Result</th></tr></thead><tbody>{marks.map((row, index) => { const obtained = Number(row.theory || 0) + Number(row.written || 0); const max = Number(row.theoryMax || 0) + Number(row.writtenMax || 0); const pass = obtained >= Number(row.passingMarks || 0); return <tr key={`${row.name}-${index}`}><td>{row.name}</td><td>{row.theory || 0}/{row.theoryMax || 0}</td><td>{row.written || 0}/{row.writtenMax || 0}</td><td>{row.passingMarks || 0}</td><td>{obtained}/{max}</td><td>{pass ? "Pass" : "Fail"}</td></tr>; })}</tbody></table>
    <footer className="document-footer"><span>Total: <strong>{totals.obtained}/{totals.maximum}</strong></span><span>Percentage: <strong>{totals.percentage.toFixed(1)}%</strong></span><span>Grade: <strong>{totals.grade}</strong></span><span>Result: <strong>{totals.status}</strong></span></footer>
    <div className="marksheet-signatures"><span>Class Teacher</span><span>Principal</span></div>
  </article>;
}

export default ResultsPage;
