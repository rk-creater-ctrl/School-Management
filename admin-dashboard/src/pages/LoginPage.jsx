import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  School,
  ShieldCheck,
} from "lucide-react";
import { authAPI, erpAPI } from "../api";
import { normalizeAcademicYear } from "../utils/academicYear";
import { applySchoolBranding } from "../utils/branding";
import { setActiveSession } from "../utils/session";

const campusHighlights = [
  "Bella Mente Pre School (Till UKG)",
  "Savvy Mother Toddler School (1st+)",
  "Fees, Attendance & Academic Reports",
];

function LoginPage() {
  const [form, setForm] = useState({
    identifier: "",
    password: "",
    remember: true,
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function completeSession(token, user) {
    setActiveSession(token, {
      name: user?.name || "",
      username: user?.username || "",
      email: user?.email || "",
      phone: user?.phone || "",
      role: user?.role || "admin",
      campus: user?.campus || "School ERP",
      academicYear: normalizeAcademicYear(user?.academicYear),
    }, form.remember);

    try {
      const settings = await erpAPI.list("schoolSettings");
      applySchoolBranding(settings.data?.[0]?.payload);
    } catch {
      applySchoolBranding();
    }

    navigate("/");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await authAPI.login({
        identifier: form.identifier,
        email: form.identifier,
        password: form.password,
      });
      await completeSession(res.data.token, res.data.user);
    } catch (err) {
      setError(err.response?.data?.error || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page signin-only-page">
      <div className="auth-shell-frame">
        <section className="auth-visual signin-visual">
          <div className="auth-orb auth-orb-blue" aria-hidden="true" />
          <div className="auth-orb auth-orb-gold" aria-hidden="true" />

          <div className="brand-row auth-brand-row">
            <div className="brand-mark">E</div>
            <div className="auth-brand-copy">
              <strong>Edu-Nova Pro</strong>
              <span>SAVVY MOTHER TODDLER SCHOOL</span>
            </div>
          </div>

          <div className="signin-panel-art">
            <div className="auth-shield-ring">
              <ShieldCheck size={36} />
            </div>
            <strong>Authorized Portal Access</strong>
            <span>
              Manage admissions, attendance, fee collections, marksheets, and campus records in one unified workspace.
            </span>

            <ul className="auth-highlight-list">
              {campusHighlights.map((item) => (
                <li key={item}>
                  <CheckCircle2 size={15} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="auth-visual-foot">
            <span>Protected by role-based access &amp; encrypted session tokens</span>
          </div>
        </section>

        <form className="auth-card enhanced-auth-card" onSubmit={handleSubmit}>
          <div className="auth-card-accent" aria-hidden="true" />

          <div className="auth-card-header">
            <div className="auth-header-badge">
              <School size={24} />
            </div>
            <div>
              <span className="eyebrow">Campus Access</span>
              <h2>Sign In Now</h2>
            </div>
          </div>

          <p className="auth-card-subtitle">
            Enter the username or email assigned by your administrator.
          </p>

          <label className="field">
            <span>Username or Email</span>
            <div className="input-with-icon">
              <Mail size={17} />
              <input
                id="login-identifier"
                name="username"
                autoComplete="username"
                placeholder="e.g. admin@savvyschool.in"
                value={form.identifier}
                onChange={(event) => updateForm("identifier", event.target.value)}
                required
              />
            </div>
          </label>

          <label className="field">
            <span>Password</span>
            <div className="input-with-icon">
              <LockKeyhole size={17} />
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={form.password}
                onChange={(event) => updateForm("password", event.target.value)}
                required
              />
              <button
                className="field-icon-button"
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={form.remember}
              onChange={(event) => updateForm("remember", event.target.checked)}
            />
            <span>Remember my session on this device</span>
          </label>

          {error && <p className="inline-alert">{error}</p>}

          <div className="auth-actions auth-actions-single">
            <button className="primary-button auth-submit" disabled={loading}>
              <span>{loading ? "Signing in..." : "Sign In Now"}</span>
              {!loading && <ArrowRight size={17} />}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default LoginPage;
