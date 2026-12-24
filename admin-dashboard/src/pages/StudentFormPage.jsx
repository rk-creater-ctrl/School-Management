// src/pages/StudentFormPage.jsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { studentsAPI, uploadsAPI } from "../api";
import { resolveMediaUrl } from "../utils/branding";
import { mergeClassOptions } from "../utils/classes";
import { requireSuperadminPassword } from "../utils/superadminGuard";

function StudentFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [form, setForm] = useState({
    admissionNo: "",
    name: "",
    studentCode: "",
    email: "",

    className: "",
    classId: "",
    section: "",
    rollNo: "",
    medium: "",
    enrolmentNo: "",
    scholarNo: "",
    sssmid: "",
    photoUrl: "",
    house: "",
    status: "active",
    disableReason: "",
    admissionType: "New",

    fatherName: "",
    motherName: "",
    guardianName: "",
    guardianRelation: "",
    guardianPhone: "",
    guardianEmail: "",
    guardianOccupation: "",

    dob: "",
    gender: "",
    category: "",
    bloodGroup: "",
    allergies: "",
    chronicConditions: "",
    emergencyContact: "",
    doctorName: "",

    mobileNo: "",
    aadharNo: "",
    childId: "",
    familyId: "",
    udisePenNo: "",
    apaarId: "",

    bankName: "",
    accountNo: "",
    ifscCode: "",

    address: "",
  });

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [knownClasses, setKnownClasses] = useState([]);

  const classOptions = useMemo(
    () =>
      mergeClassOptions(
        knownClasses,
        form.className ? [{ className: form.className }] : []
      ),
    [form.className, knownClasses]
  );

  useEffect(() => {
    studentsAPI
      .getClasses()
      .then((res) => setKnownClasses(res.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    studentsAPI
      .getById(id)
      .then((res) => {
        if (!active) return;
        const s = res.data;
        setForm({
          admissionNo: s.admissionNo || "",
          name: s.name || "",
          studentCode: s.studentCode || "",
          email: s.email || "",

          className: s.className || "",
          classId: s.classId || "",
          section: s.section || "",
          rollNo: s.rollNo || "",
          medium: s.medium || "",
          enrolmentNo: s.enrolmentNo || "",
          scholarNo: s.scholarNo || "",
          sssmid: s.sssmid || "",
          photoUrl: s.photoUrl || "",
          house: s.house || "",
          status: s.status || "active",
          disableReason: s.disableReason || "",
          admissionType: s.admissionType || "New",

          fatherName: s.fatherName || "",
          motherName: s.motherName || "",
          guardianName: s.guardian?.name || "",
          guardianRelation: s.guardian?.relation || "",
          guardianPhone: s.guardian?.phone || "",
          guardianEmail: s.guardian?.email || "",
          guardianOccupation: s.guardian?.occupation || "",

          dob: s.dob ? s.dob.slice(0, 10) : "",
          gender: s.gender || "",
          category: s.category || "",
          bloodGroup: s.medical?.bloodGroup || "",
          allergies: s.medical?.allergies || "",
          chronicConditions: s.medical?.chronicConditions || "",
          emergencyContact: s.medical?.emergencyContact || "",
          doctorName: s.medical?.doctorName || "",

          mobileNo: s.mobileNo || "",
          aadharNo: s.aadharNo || "",
          childId: s.childId || "",
          familyId: s.familyId || "",
          udisePenNo: s.udisePenNo || "",
          apaarId: s.apaarId || "",

          bankName: s.bankName || "",
          accountNo: s.accountNo || "",
          ifscCode: s.ifscCode || "",

          address: s.address || "",
        });
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(
          err.response?.data?.error || "Failed to load student. Try again."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, isEdit]);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      setSaving(true);
      setError("");

      if (!form.admissionNo || !form.name || !form.className) {
        setError("Admission No, Name, and Class are required.");
        setSaving(false);
        return;
      }

      const payload = {
        ...form,
        dob: form.dob ? new Date(form.dob) : undefined,
        classId: form.classId ? form.classId : undefined,
        email: form.email || undefined,
        guardian: {
          name: form.guardianName,
          relation: form.guardianRelation,
          phone: form.guardianPhone,
          email: form.guardianEmail,
          occupation: form.guardianOccupation,
        },
        medical: {
          bloodGroup: form.bloodGroup,
          allergies: form.allergies,
          chronicConditions: form.chronicConditions,
          emergencyContact: form.emergencyContact,
          doctorName: form.doctorName,
        },
      };

      if (isEdit) {
        const ok = await requireSuperadminPassword("save student changes");
        if (!ok) {
          setSaving(false);
          return;
        }
        await studentsAPI.update(id, payload);
      } else {
        await studentsAPI.create(payload);
      }

      navigate("/students");
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.error || "Failed to save student. Try again."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div>
        <Link to="/students" style={{ fontSize: 13, color: "#530d84", fontWeight: 600 }}>
          ← Back to students
        </Link>
        <div
          style={{
            padding: 24,
            textAlign: "center",
            color: "#475569",
            fontSize: 13,
          }}
        >
          Loading…
        </div>
      </div>
    );
  }

  return (
    <>
      <div style={{ marginBottom: 16 }}>
        <Link to="/students" style={{ fontSize: 13, color: "#530d84", fontWeight: 600 }}>
          ← Back to students
        </Link>
      </div>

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
          {isEdit ? "Edit student" : "Add student"}
        </h1>
        <p
          style={{
            margin: "4px 0 0",
            color: "#475569",
            fontSize: 13,
          }}
        >
          {isEdit
            ? "Update student information and identifiers."
            : "Fill the form to register a new student."}
        </p>
      </header>

      {error && (
        <div className="inline-alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div
        style={{
          borderRadius: 10,
          border: "1px solid #dbe3ef",
          background: "#ffffff",
          boxShadow: "0 2px 12px rgba(15, 23, 42, 0.06)",
          padding: 20,
          maxWidth: 1040,
        }}
      >
        <form
          onSubmit={handleSubmit}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 16,
          }}
        >
          <Field label="Admission No *" name="admissionNo">
            <input
              type="text"
              name="admissionNo"
              value={form.admissionNo}
              onChange={handleChange}
              style={inputStyle}
            />
          </Field>

          <Field label="Student name *" name="name">
            <input
              type="text"
              name="name"
              value={form.name}
              onChange={handleChange}
              style={inputStyle}
            />
          </Field>

          <Field label="Student code" name="studentCode">
            <input
              type="text"
              name="studentCode"
              value={form.studentCode}
              onChange={handleChange}
              style={inputStyle}
            />
          </Field>

          <Field label="Admission type" name="admissionType">
            <select
              name="admissionType"
              value={form.admissionType}
              onChange={handleChange}
              style={inputStyle}
            >
              <option value="New">New</option>
              <option value="Re-Admission (RA)">Re-Admission (RA)</option>
              <option value="Old">Old</option>
            </select>
          </Field>

          <Field label="Email" name="email">
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              style={inputStyle}
            />
          </Field>

          <Field label="Class *" name="className">
            <select
              id="className"
              name="className"
              value={form.className}
              onChange={handleChange}
              style={inputStyle}
            >
              <option value="">Select Class</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Section" name="section">
            <input type="text" name="section" value={form.section} onChange={handleChange} style={inputStyle} placeholder="e.g. A" />
          </Field>

          <Field label="Roll no." name="rollNo">
            <input type="text" name="rollNo" value={form.rollNo} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Enrolment No" name="enrolmentNo">
            <input type="text" name="enrolmentNo" value={form.enrolmentNo} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Scholar No" name="scholarNo">
            <input type="text" name="scholarNo" value={form.scholarNo} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="SSSMID" name="sssmid">
            <input type="text" name="sssmid" value={form.sssmid} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Medium" name="medium">
            <input type="text" name="medium" value={form.medium} onChange={handleChange} style={inputStyle} placeholder="e.g. ENGLISH" />
          </Field>

          <Field label="Student photo" name="photoUrl" fullWidth>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <div
                style={{
                  width: 72,
                  height: 84,
                  borderRadius: 8,
                  overflow: "hidden",
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  display: "grid",
                  placeItems: "center",
                  color: "#64748b",
                  fontSize: 11,
                }}
              >
                {form.photoUrl ? (
                  <img
                    src={resolveMediaUrl(form.photoUrl)}
                    alt={form.name || "Student"}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <span>No photo</span>
                )}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <input
                  id="photoUrl"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    if (!file.type.startsWith("image/")) {
                      setError("Please select a valid image file (JPG, PNG, WebP, GIF).");
                      return;
                    }
                    try {
                      setError("");
                      const res = await uploadsAPI.profilePhoto(file);
                      setForm((prev) => ({ ...prev, photoUrl: res.data?.fileUrl || "" }));
                    } catch (err) {
                      setError(err.response?.data?.error || "Failed to upload student photo.");
                    }
                  }}
                  style={{ ...inputStyle, width: "100%", maxWidth: 320 }}
                />
                {form.photoUrl && (
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => setForm((prev) => ({ ...prev, photoUrl: "" }))}
                  >
                    Remove photo
                  </button>
                )}
              </div>
            </div>
          </Field>

          <Field label="House" name="house">
            <input type="text" name="house" value={form.house} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Status" name="status">
            <select name="status" value={form.status} onChange={handleChange} style={inputStyle}>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
              <option value="promoted">Promoted</option>
              <option value="transferred">Transferred</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>

          {["disabled", "inactive"].includes(String(form.status).toLowerCase()) && (
            <Field label="Disable reason" name="disableReason">
              <input
                type="text"
                name="disableReason"
                value={form.disableReason}
                onChange={handleChange}
                style={inputStyle}
                placeholder="e.g. TC Issued / Left School"
              />
            </Field>
          )}

          <Field label="Father name" name="fatherName">
            <input type="text" name="fatherName" value={form.fatherName} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Mother name" name="motherName">
            <input type="text" name="motherName" value={form.motherName} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Guardian name" name="guardianName">
            <input type="text" name="guardianName" value={form.guardianName} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Guardian relation" name="guardianRelation">
            <input type="text" name="guardianRelation" value={form.guardianRelation} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Guardian phone" name="guardianPhone">
            <input type="tel" name="guardianPhone" value={form.guardianPhone} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Guardian email" name="guardianEmail">
            <input type="email" name="guardianEmail" value={form.guardianEmail} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Guardian occupation" name="guardianOccupation">
            <input type="text" name="guardianOccupation" value={form.guardianOccupation} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Date of birth" name="dob">
            <input type="date" name="dob" value={form.dob} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Gender" name="gender">
            <select name="gender" value={form.gender} onChange={handleChange} style={inputStyle}>
              <option value="">Select</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </Field>

          <Field label="Category" name="category">
            <input
              type="text"
              name="category"
              value={form.category}
              onChange={handleChange}
              style={inputStyle}
              placeholder="e.g. General, OBC, SC, ST"
            />
          </Field>

          <Field label="Blood group" name="bloodGroup">
            <input type="text" name="bloodGroup" value={form.bloodGroup} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Allergies" name="allergies">
            <input type="text" name="allergies" value={form.allergies} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Chronic conditions" name="chronicConditions">
            <input type="text" name="chronicConditions" value={form.chronicConditions} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Emergency contact" name="emergencyContact">
            <input type="tel" name="emergencyContact" value={form.emergencyContact} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Doctor name" name="doctorName">
            <input type="text" name="doctorName" value={form.doctorName} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Mobile no" name="mobileNo">
            <input type="tel" name="mobileNo" value={form.mobileNo} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Aadhar no" name="aadharNo">
            <input type="text" name="aadharNo" value={form.aadharNo} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Child ID" name="childId">
            <input type="text" name="childId" value={form.childId} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Family ID" name="familyId">
            <input type="text" name="familyId" value={form.familyId} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="UDISE PEN no" name="udisePenNo">
            <input type="text" name="udisePenNo" value={form.udisePenNo} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="APAAR ID" name="apaarId">
            <input type="text" name="apaarId" value={form.apaarId} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Bank name" name="bankName">
            <input type="text" name="bankName" value={form.bankName} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Account no" name="accountNo">
            <input type="text" name="accountNo" value={form.accountNo} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="IFSC code" name="ifscCode">
            <input type="text" name="ifscCode" value={form.ifscCode} onChange={handleChange} style={inputStyle} />
          </Field>

          <Field label="Address" name="address" fullWidth>
            <textarea
              name="address"
              value={form.address}
              onChange={handleChange}
              style={{
                ...inputStyle,
                minHeight: 80,
                resize: "vertical",
              }}
            />
          </Field>

          <div
            style={{
              gridColumn: "1 / -1",
              marginTop: 8,
              display: "flex",
              gap: 12,
              justifyContent: "flex-start",
            }}
          >
            <button
              type="submit"
              disabled={saving}
              className="fees-purple-btn"
              style={{ minHeight: 40, padding: "8px 22px" }}
            >
              {saving
                ? "Saving..."
                : isEdit
                ? "Save changes"
                : "Create student"}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

function Field({ label, name, fullWidth, children }) {
  return (
    <label
      htmlFor={name}
      style={{
        display: "flex",
        flexDirection: "column",
        fontSize: 12.5,
        gridColumn: fullWidth ? "1 / -1" : undefined,
      }}
    >
      <span
        style={{
          marginBottom: 4,
          color: "#334155",
          fontWeight: 600,
        }}
      >
        {label}
      </span>
      {children}
    </label>
  );
}

const inputStyle = {
  padding: "8px 10px",
  borderRadius: 6,
  border: "1px solid #cbd5e1",
  fontSize: 13.5,
  width: "100%",
  background: "#ffffff",
  color: "#0f172a",
  outline: "none",
};

export default StudentFormPage;
