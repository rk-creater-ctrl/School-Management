// import "./App.css";
import { Suspense, lazy, useEffect, useState } from "react";
import { Routes, Route, Navigate, useParams } from "react-router-dom";
import Layout from "./components/Layout";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";

const StudentsPage = lazy(() => import("./pages/StudentsPage"));
const StudentFormPage = lazy(() => import("./pages/StudentFormPage"));
const ClassesPage = lazy(() => import("./pages/ClassesPage"));
const ClassFormPage = lazy(() => import("./pages/ClassFormPage"));
const ClassDetailPage = lazy(() => import("./pages/ClassDetailPage"));
const FeesPage = lazy(() => import("./pages/FeesPage"));
const FeeDetailPage = lazy(() => import("./pages/FeeDetailPage"));
const AttendancePage = lazy(() => import("./pages/AttendancePage"));
const AttendanceDetailPage = lazy(() => import("./pages/AttendanceDetailPage"));
const ModulePage = lazy(() => import("./pages/ModulePage"));
const DocumentsPage = lazy(() => import("./pages/DocumentsPage"));
const NoticesPage = lazy(() => import("./pages/NoticesPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const NotificationCenterPage = lazy(() => import("./pages/NotificationCenterPage"));
const FeeCollectionsPage = lazy(() => import("./pages/FeeCollectionsPage"));
const UserManagementPage = lazy(() => import("./pages/UserManagementPage"));
const StudentProfilePage = lazy(() => import("./pages/StudentProfilePage"));
const StaffAttendancePage = lazy(() => import("./pages/StaffAttendancePage"));
const SchoolSettingsPage = lazy(() => import("./pages/SchoolSettingsPage"));
const AuditLogPage = lazy(() => import("./pages/AuditLogPage"));
const TeacherWorkspacePage = lazy(() => import("./pages/TeacherWorkspacePage"));
const StaffPayrollPage = lazy(() => import("./pages/StaffPayrollPage"));
const StaffDirectoryPage = lazy(() => import("./pages/StaffDirectoryPage"));
const TransportPage = lazy(() => import("./pages/TransportPage"));
const TransportStudentRecordPage = lazy(() => import("./pages/TransportStudentRecordPage"));
const TransportVehicleDetailPage = lazy(() => import("./pages/TransportVehicleDetailPage"));
const WebsiteLeadsPage = lazy(() => import("./pages/WebsiteLeadsPage"));
const ResultsPage = lazy(() => import("./pages/ResultsPage"));
const StudentToolsPage = lazy(() => import("./pages/StudentToolsPage"));
const StaffToolsPage = lazy(() => import("./pages/StaffToolsPage"));
const SalaryToolsPage = lazy(() => import("./pages/SalaryToolsPage"));
const FeesConfigPage = lazy(() => import("./pages/FeesConfigPage"));
const OperationsHubPage = lazy(() => import("./pages/OperationsHubPage"));
const StaffProfilePage = lazy(() => import("./pages/StaffProfilePage"));
const ExpensesManagerPage = lazy(() => import("./pages/ExpensesManagerPage"));
const LibraryManagerPage = lazy(() => import("./pages/LibraryManagerPage"));
const SimpleErpSubPage = lazy(() => import("./pages/SimpleErpSubPage"));
import { authAPI, erpAPI } from "./api";
import { allRoles, canUseRole, getStoredUser, hasSession, moduleRoles } from "./permissions";
import { applySchoolBranding } from "./utils/branding";
import { clearActiveSession, updateActiveUser } from "./utils/session";

function App() {
  useEffect(() => {
    let active = true;

    erpAPI
      .list("schoolSettings")
      .then((res) => {
        if (!active) return;
        applySchoolBranding(res.data?.[0]?.payload);
      })
      .catch(() => {
        if (active) applySchoolBranding();
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <Suspense fallback={<div className="auth-checking">Loading ERP module...</div>}>
      <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<RequireRole roles={allRoles}><DashboardPage /></RequireRole>} />
        <Route path="/students" element={<RequireRole roles={["students.view"]}><StudentsPage /></RequireRole>} />
        <Route path="/students/new" element={<RequireRole roles={["students.create", "students.manage"]}><StudentFormPage /></RequireRole>} />
        <Route path="/students/tools/:tool" element={<RequireRole roles={["students.view"]}><StudentToolsPage /></RequireRole>} />
        <Route path="/students/:id/edit" element={<RequireRole roles={["students.edit", "students.manage"]}><StudentFormPage /></RequireRole>} />
        <Route path="/students/:id" element={<RequireRole roles={["students.view"]}><StudentProfilePage /></RequireRole>} />
        <Route path="/classes" element={<RequireRole roles={["classes.view"]}><ClassesPage /></RequireRole>} />
        <Route path="/classes/new" element={<RequireRole roles={["classes.create", "classes.manage"]}><ClassFormPage /></RequireRole>} />
        <Route path="/classes/:id/edit" element={<RequireRole roles={["classes.edit", "classes.manage"]}><ClassFormPage /></RequireRole>} />
        <Route path="/classes/:id" element={<RequireRole roles={["classes.view"]}><ClassDetailPage /></RequireRole>} />
        <Route path="/teacher/*" element={<RequireRole roles={["teachers.view"]}><TeacherWorkspacePage /></RequireRole>} />
        <Route path="fees" element={<RequireRole roles={["fees.view"]}><FeesPage /></RequireRole>} />
        <Route path="fees/collections" element={<RequireRole roles={["fees.manage"]}><FeeCollectionsPage /></RequireRole>} />
        <Route path="fees/manage/:section" element={<RequireRole roles={["fees.view"]}><FeesConfigPage /></RequireRole>} />
        <Route path="fees/:studentId/:year" element={<RequireRole roles={["fees.view"]}><FeeDetailPage /></RequireRole>} />
        <Route path="attendance" element={<RequireRole roles={["attendance.view"]}><AttendancePage /></RequireRole>} />
        <Route path="attendance/:studentId" element={<RequireRole roles={["attendance.view"]}><AttendanceDetailPage /></RequireRole>} />
        <Route path="staff" element={<RequireRole roles={["staff.view"]}><StaffDirectoryPage /></RequireRole>} />
        <Route path="staff/tools/:tool" element={<RequireRole roles={["staff.view"]}><StaffToolsPage /></RequireRole>} />
        <Route path="staff/:id" element={<RequireRole roles={["staff.view"]}><StaffProfilePage /></RequireRole>} />
        <Route path="salary/:tool" element={<RequireRole roles={["staff.view"]}><SalaryToolsPage /></RequireRole>} />
        <Route path="expenses/:tab" element={<RequireRole roles={["fees.view"]}><ExpensesManagerPage /></RequireRole>} />
        <Route path="library/:tab" element={<RequireRole roles={["library.view"]}><LibraryManagerPage /></RequireRole>} />
        <Route path="manage/:category/:item" element={<RequireRole roles={allRoles}><SimpleErpSubPage /></RequireRole>} />
        <Route path="staff-attendance" element={<RequireRole roles={["staff_attendance.view"]}><StaffAttendancePage /></RequireRole>} />
        <Route path="erp/:section" element={<RequireRole roles={allRoles}><OperationsHubPage mode="erp" /></RequireRole>} />
        <Route path="reports/:reportType" element={<RequireRole roles={["students.view", "attendance.view", "reports.view"]}><OperationsHubPage mode="reports" /></RequireRole>} />
        <Route path="documents" element={<RequireRole roles={["documents.view"]}><DocumentsPage /></RequireRole>} />
        <Route path="results" element={<RequireRole roles={["exams.view"]}><ResultsPage /></RequireRole>} />
        <Route path="notices" element={<RequireRole roles={["notices.view"]}><NoticesPage /></RequireRole>} />
        <Route path="notifications" element={<RequireRole roles={["notifications.view"]}><NotificationCenterPage /></RequireRole>} />
        <Route path="website-leads" element={<RequireRole roles={["website_leads.view"]}><WebsiteLeadsPage /></RequireRole>} />
        <Route path="users" element={<RequireRole roles={["users.view", "users.create", "users.manage"]}><UserManagementPage initialTab="users" /></RequireRole>} />
        <Route path="users/create" element={<RequireRole roles={["users.create", "users.manage"]}><UserManagementPage initialTab="create" /></RequireRole>} />
        <Route path="users/requests" element={<RequireRole roles={["users.approve", "users.manage"]}><UserManagementPage initialTab="requests" /></RequireRole>} />
        <Route path="school-settings" element={<RequireRole roles={["settings.manage"]}><SchoolSettingsPage /></RequireRole>} />
        <Route path="audit-log" element={<RequireRole roles={["reports.view"]}><AuditLogPage /></RequireRole>} />
        <Route path="profile" element={<RequireRole roles={allRoles}><ProfilePage /></RequireRole>} />
        <Route path="modules/staff/:staffId" element={<RequireRole roles={moduleRoles.staff}><StaffPayrollPage /></RequireRole>} />
        <Route path="modules/transport" element={<RequireRole roles={moduleRoles.transport}><TransportPage /></RequireRole>} />
        <Route path="modules/transport/vehicles/:vehicleId" element={<RequireRole roles={moduleRoles.transport}><TransportVehicleDetailPage /></RequireRole>} />
        <Route path="modules/transport/vehicles/:vehicleId/students/:studentId" element={<RequireRole roles={moduleRoles.transport}><TransportStudentRecordPage /></RequireRole>} />
        <Route path="modules/:moduleId" element={<ModuleRoute />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </Suspense>
  );
}

function RequireAuth({ children }) {
  const [status, setStatus] = useState(() => (hasSession() ? "checking" : "signed-out"));

  useEffect(() => {
    let active = true;

    if (!hasSession()) {
      return () => {
        active = false;
      };
    }

    authAPI
      .me()
      .then((res) => {
        if (!active) return;
        updateActiveUser(res.data.user);
        setStatus("signed-in");
      })
      .catch(() => {
        if (!active) return;
        clearActiveSession();
        setStatus("signed-out");
      });

    return () => {
      active = false;
    };
  }, []);

  if (!hasSession() || status === "signed-out") return <Navigate to="/login" replace />;
  if (status === "checking") return <div className="auth-checking">Checking session...</div>;
  return children;
}

function RequireRole({ roles, children }) {
  const user = getStoredUser();
  if (!canUseRole(roles, user)) return <AccessDenied />;
  return children;
}

function ModuleRoute() {
  const { moduleId } = useParams();
  if (moduleId === "staff") {
    return (
      <RequireRole roles={moduleRoles.staff}>
        <StaffPayrollPage />
      </RequireRole>
    );
  }

  if (moduleId === "transport") {
    return (
      <RequireRole roles={moduleRoles.transport}>
        <TransportPage />
      </RequireRole>
    );
  }

  return (
    <RequireRole roles={moduleRoles[moduleId] || ["reports.view"]}>
      <ModulePage />
    </RequireRole>
  );
}

function AccessDenied() {
  return (
    <section className="access-denied">
      <span className="eyebrow">Restricted</span>
      <h2>Access Denied</h2>
      <p>Your role does not have permission to open this workspace.</p>
    </section>
  );
}

export default App;
