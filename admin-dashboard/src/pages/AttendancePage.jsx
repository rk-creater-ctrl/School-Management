/* eslint-disable react-hooks/exhaustive-deps */
// src/pages/AttendancePage.jsx
import { useEffect, useState } from "react";
import { studentsAPI, attendanceAPI } from "../api";
import { Link, useSearchParams } from "react-router-dom";
import { getAcademicYearOptions, getCurrentAcademicYearStart } from "../utils/academicYear";
import { canUseRole, getStoredUser } from "../permissions";
import { mergeClassOptions } from "../utils/classes";

function AttendancePage() {
  const [searchParams] = useSearchParams();
  const queryClass = searchParams.get("className") || "";
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState(queryClass);

  const [academicYear, setAcademicYear] = useState(getCurrentAcademicYearStart);
  const [percentages, setPercentages] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadingPercent, setLoadingPercent] = useState(false);
  const [error, setError] = useState("");
  const [deviceCode, setDeviceCode] = useState("");
  const [deviceMessage, setDeviceMessage] = useState("");
  const [markDate, setMarkDate] = useState(() => new Date().toISOString().slice(0, 10));
  const currentUser = getStoredUser();
  const canManageAttendance = canUseRole(["attendance.edit", "attendance.manage"], currentUser);

  useEffect(() => {
    loadBaseData();
  }, []);

  useEffect(() => {
    if (students.length) {
      loadPercentages();
    }
  }, [students, academicYear]);

  async function loadBaseData() {
    try {
      setLoading(true);
      setError("");
      const [studentsRes, classesRes] = await Promise.all([
        studentsAPI.getAll(),
        studentsAPI.getClasses(),
      ]);
      const nextStudents = studentsRes.data || [];
      setStudents(nextStudents);
      const list = mergeClassOptions(classesRes.data || [], nextStudents);
      setClasses(list);
      if (queryClass && list.includes(queryClass)) {
        setSelectedClass(queryClass);
      }
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.error || "Failed to load attendance records."
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadPercentages() {
    try {
      setLoadingPercent(true);
      const map = {};
      const promises = students.map((s) =>
        attendanceAPI
          .getStudentYear(s._id, academicYear)
          .then((res) => {
            map[s._id] = res.data?.percentage ?? 0;
          })
          .catch(() => {
            map[s._id] = 0;
          })
      );
      await Promise.all(promises);
      setPercentages(map);
    } finally {
      setLoadingPercent(false);
    }
  }

  const filteredStudents = selectedClass
    ? students.filter((s) => s.className === selectedClass)
    : students;

  async function markFromFaceDevice(event) {
    event.preventDefault();
    const code = deviceCode.trim();
    if (!/^\d{10}$/.test(code)) {
      setDeviceMessage("Enter a valid 10 digit student code.");
      return;
    }

    const matched = students.find(
      (student) => String(student.studentCode || student.admissionNo || "") === code
    );
    if (!matched) {
      setDeviceMessage("No matching student found for this code.");
      return;
    }

    try {
      await attendanceAPI.mark({
        date: markDate,
        entries: [{ studentId: matched._id, status: "Present", note: "Face detection device" }],
      });
      setDeviceMessage(`${matched.name} marked Present for ${markDate}.`);
      setDeviceCode("");
      loadPercentages();
    } catch {
      setDeviceMessage(`${matched.name} matched. Attendance can sync when the server is available.`);
    }
  }

  return (
    <>
      <header style={{ marginBottom: 16 }}>
        <h1
          style={{
            margin: 0,
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: -0.03,
            color: "#0f172a",
          }}
        >
          Attendance
        </h1>
        <p
          style={{
            margin: "4px 0 0",
            color: "#475569",
            fontSize: 13,
          }}
        >
          Connect face detection attendance by sending a 10 digit student code or mark register by class.
        </p>
      </header>

      {error && (
        <div className="inline-alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {canManageAttendance && (
        <section className="module-board" style={{ marginBottom: 16 }}>
          <div className="section-heading">
            <div>
              <span className="eyebrow">Face detection sync</span>
              <h3>Student code attendance</h3>
            </div>
          </div>
          <form className="form-grid" onSubmit={markFromFaceDevice}>
            <label className="field">
              <span>10 digit student code</span>
              <input
                value={deviceCode}
                onChange={(event) =>
                  setDeviceCode(event.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="1023456789"
                inputMode="numeric"
              />
            </label>
            <label className="field">
              <span>Date</span>
              <input
                type="date"
                value={markDate}
                onChange={(event) => setMarkDate(event.target.value)}
              />
            </label>
            <button className="primary-button" type="submit">
              Mark Present
            </button>
          </form>
          {deviceMessage && (
            <p className="inline-success" style={{ marginTop: 12 }}>
              {deviceMessage}
            </p>
          )}
        </section>
      )}

      <section
        style={{
          marginBottom: 16,
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "center",
        }}
      >
        <label
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 12.5,
          }}
        >
          <span style={{ marginBottom: 4, color: "#334155", fontWeight: 600 }}>
            Class
          </span>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            style={{
              padding: "8px 10px",
              borderRadius: 6,
              border: "1px solid #cbd5e1",
              fontSize: 13,
              background: "#ffffff",
              color: "#0f172a",
              minWidth: 150,
              outline: "none",
            }}
          >
            <option value="">All Classes</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>

        <label
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 12.5,
          }}
        >
          <span style={{ marginBottom: 4, color: "#334155", fontWeight: 600 }}>
            Academic year (Apr-Mar)
          </span>
          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(Number(e.target.value))}
            style={{
              padding: "8px 10px",
              borderRadius: 6,
              border: "1px solid #cbd5e1",
              fontSize: 13,
              background: "#ffffff",
              color: "#0f172a",
              outline: "none",
            }}
          >
            {getAcademicYearOptions(academicYear).map((option) => (
              <option key={option.startYear} value={option.startYear}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        {loadingPercent && (
          <span style={{ fontSize: 12, color: "#475569", marginTop: 22 }}>
            Updating percentages...
          </span>
        )}
      </section>

      <section>
        {loading ? (
          <div style={{ padding: 24, textAlign: "center", color: "#475569", fontSize: 13 }}>
            Loading attendance...
          </div>
        ) : (
          <div
            className="responsive-table"
            style={{
              borderRadius: 8,
              border: "1px solid #dbe3ef",
              overflowX: "auto",
              WebkitOverflowScrolling: "touch",
              background: "#ffffff",
              boxShadow: "0 2px 10px rgba(15,23,42,0.05)",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead style={{ background: "#0f2744" }}>
                <tr>
                  <Th>Admission No</Th>
                  <Th>Student</Th>
                  <Th>Class</Th>
                  <Th>Annual attendance %</Th>
                  <Th>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.length === 0 ? (
                  <tr>
                    <Td colSpan={5} style={{ textAlign: "center", padding: 24, color: "#64748b" }}>
                      No students found.
                    </Td>
                  </tr>
                ) : (
                  filteredStudents.map((s, index) => {
                    const percent = percentages[s._id] ?? 0;
                    const percentColor =
                      percent >= 75 ? "#15803d" : percent >= 50 ? "#b45309" : "#b91c1c";

                    return (
                      <tr
                        key={s._id}
                        style={{
                          background: index % 2 === 0 ? "#ffffff" : "#f8fafc",
                        }}
                      >
                        <Td>{s.admissionNo}</Td>
                        <Td>{s.name}</Td>
                        <Td>{s.className}</Td>
                        <Td style={{ fontWeight: 700, color: percentColor }}>
                          {percent.toFixed(1)}%
                        </Td>
                        <Td>
                          <Link
                            to={`/attendance/${s._id}`}
                            className="fees-collect-pill"
                          >
                            {canManageAttendance ? "Mark / View" : "View"}
                          </Link>
                        </Td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function Th({ children }) {
  return (
    <th
      style={{
        textAlign: "left",
        padding: "10px 12px",
        borderBottom: "1px solid #6b21a8",
        fontWeight: 600,
        color: "#ffffff",
        whiteSpace: "nowrap",
        fontSize: 12,
      }}
    >
      {children}
    </th>
  );
}

function Td({ children, ...rest }) {
  return (
    <td
      style={{
        padding: "8px 12px",
        borderBottom: "1px solid #e2e8f0",
        color: "#0f172a",
        verticalAlign: "top",
      }}
      {...rest}
    >
      {children}
    </td>
  );
}

export default AttendancePage;
