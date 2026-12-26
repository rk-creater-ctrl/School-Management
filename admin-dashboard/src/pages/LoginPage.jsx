import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  School,
  ShieldCheck,
  UserRound,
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
  const [mode, setMode] = useState("login"); // 'login' | 'forgot-username' | 'forgot-otp'
  const [form, setForm] = useState({
    identifier: "",
    password: "",
    remember: true,
  });
  const [recovery, setRecovery] = useState({
    identifier: "",
    otp: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const navigate = useNavigate();

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateRecovery(field, value) {
    setRecovery((current) => ({ ...current, [field]: value }));
  }

  function switchMode(nextMode, clearNotice = true) {
    setMode(nextMode);
    setError("");
    if (clearNotice) setNotice("");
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
    setNotice("");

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

  async function openForgotPassword() {
    const typedUsername = form.identifier.trim();
    if (typedUsername) {
      await sendOtpForUsername(typedUsername);
      return;
    }
    setRecovery((current) => ({ ...current, identifier: "" }));
    switchMode("forgot-username");
  }

  async function sendOtpForUsername(rawUsername) {
    const cleanIdentifier = String(rawUsername || "").trim();
    if (!cleanIdentifier) {
      setError("Please enter your username.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");
    try {
      const res = await authAPI.forgotPassword({ identifier: cleanIdentifier });
      setRecovery((current) => ({ ...current, identifier: cleanIdentifier, otp: "" }));
      setMode("forgot-otp");
      const devHint = res.data?.devOtp ? ` (Dev OTP: ${res.data.devOtp})` : "";
      setNotice((res.data?.message || "Enter the OTP sent to your registered mobile number.") + devHint);
    } catch (err) {
      setError(err.response?.data?.error || "Contact your management for help.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendOtp(event) {
    event.preventDefault();
    await sendOtpForUsername(recovery.identifier);
  }

  async function handleResetPassword(event) {
    event.preventDefault();
    const cleanIdentifier = recovery.identifier.trim();
    const cleanOtp = recovery.otp.replace(/\D/g, "").slice(0, 6);

    if (!/^\d{6}$/.test(cleanOtp)) {
      setError("Please enter the 6-digit OTP.");
      return;
    }
    if (recovery.newPassword.length < 6) {
      setError("New password must be at least 6 characters long.");
      return;
    }
    if (recovery.newPassword !== recovery.confirmPassword) {
      setError("Passwords do not match. Please re-enter carefully.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await authAPI.resetPassword({
        identifier: cleanIdentifier,
        otp: cleanOtp,
        newPassword: recovery.newPassword,
      });
      setRecovery({ identifier: "", otp: "", newPassword: "", confirmPassword: "" });
      setMode("login");
      setNotice(res.data?.message || "Password reset successful. Sign in with your new password.");
    } catch (err) {
      setError(err.response?.data?.error || "Unable to reset password.");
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

        {mode === "login" && (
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

            {notice && <p className="inline-success">{notice}</p>}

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

            <div className="auth-forgot-row">
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={form.remember}
                  onChange={(event) => updateForm("remember", event.target.checked)}
                />
                <span>Remember my session</span>
              </label>
              <button
                type="button"
                className="auth-forgot-link"
                disabled={loading}
                onClick={openForgotPassword}
              >
                Forgot Password?
              </button>
            </div>

            {error && <p className="inline-alert">{error}</p>}

            <div className="auth-actions auth-actions-single">
              <button className="primary-button auth-submit" disabled={loading}>
                <span>{loading ? "Signing in..." : "Sign In Now"}</span>
                {!loading && <ArrowRight size={17} />}
              </button>
            </div>
          </form>
        )}

        {mode === "forgot-username" && (
          <form className="auth-card enhanced-auth-card" onSubmit={handleSendOtp}>
            <div className="auth-card-accent" aria-hidden="true" />

            <div className="auth-card-header">
              <div className="auth-header-badge">
                <UserRound size={22} />
              </div>
              <div>
                <span className="eyebrow">Account Recovery</span>
                <h2>Forgot Password</h2>
              </div>
            </div>

            <p className="auth-card-subtitle">
              Enter your username. If a mobile number is linked to your account, an OTP will be sent via SMS (limit: once every 7 days).
            </p>

            <label className="field">
              <span>Username</span>
              <div className="input-with-icon">
                <UserRound size={17} />
                <input
                  id="recovery-username"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter your username or email"
                  value={recovery.identifier}
                  onChange={(event) => updateRecovery("identifier", event.target.value)}
                  required
                />
              </div>
            </label>

            {error && <p className="inline-alert">{error}</p>}

            <div className="auth-actions auth-actions-single">
              <button className="primary-button auth-submit" disabled={loading}>
                <span>{loading ? "Checking..." : "Send OTP"}</span>
                {!loading && <ArrowRight size={17} />}
              </button>
            </div>

            <div className="auth-secondary-row">
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => switchMode("login")}
              >
                <ArrowLeft size={15} /> Back to Sign In
              </button>
            </div>
          </form>
        )}

        {mode === "forgot-otp" && (
          <form className="auth-card enhanced-auth-card" onSubmit={handleResetPassword}>
            <div className="auth-card-accent" aria-hidden="true" />

            <div className="auth-card-header">
              <div className="auth-header-badge">
                <KeyRound size={22} />
              </div>
              <div>
                <span className="eyebrow">OTP Verification</span>
                <h2>Reset Password</h2>
              </div>
            </div>

            {notice && <p className="inline-success">{notice}</p>}

            <label className="field">
              <span>Enter the OTP</span>
              <div className="input-with-icon">
                <KeyRound size={17} />
                <input
                  id="recovery-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter 6-digit OTP"
                  value={recovery.otp}
                  onChange={(event) =>
                    updateRecovery("otp", event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  required
                />
              </div>
            </label>

            <label className="field">
              <span>New Password</span>
              <div className="input-with-icon">
                <LockKeyhole size={17} />
                <input
                  id="recovery-new-password"
                  type={showNewPassword ? "text" : "password"}
                  minLength={6}
                  placeholder="Minimum 6 characters"
                  value={recovery.newPassword}
                  onChange={(event) => updateRecovery("newPassword", event.target.value)}
                  required
                />
                <button
                  className="field-icon-button"
                  type="button"
                  onClick={() => setShowNewPassword((value) => !value)}
                  aria-label="Toggle new password visibility"
                >
                  {showNewPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            <label className="field">
              <span>Confirm New Password</span>
              <div className="input-with-icon">
                <LockKeyhole size={17} />
                <input
                  id="recovery-confirm-password"
                  type={showNewPassword ? "text" : "password"}
                  minLength={6}
                  placeholder="Re-enter new password"
                  value={recovery.confirmPassword}
                  onChange={(event) => updateRecovery("confirmPassword", event.target.value)}
                  required
                />
              </div>
            </label>

            {error && <p className="inline-alert">{error}</p>}

            <div className="auth-actions auth-actions-single">
              <button className="primary-button auth-submit" disabled={loading}>
                <span>{loading ? "Resetting Password..." : "Verify OTP & Reset Password"}</span>
                {!loading && <ArrowRight size={17} />}
              </button>
            </div>

            <div className="auth-secondary-row">
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => switchMode("login")}
              >
                <ArrowLeft size={15} /> Back to Sign In
              </button>
              <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>
                Limit: once every 7 days
              </span>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

export default LoginPage;
