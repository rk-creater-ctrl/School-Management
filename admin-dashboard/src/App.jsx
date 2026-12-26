// import "./App.css";
import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useParams } from "react-router-dom";
import Layout from "./components/Layout";
import DashboardPage from "./pages/DashboardPage";
import StudentsPage from "./pages/StudentsPage";
import StudentFormPage from "./pages/StudentFormPage";
import ClassesPage from "./pages/ClassesPage";
import ClassFormPage from "./pages/ClassFormPage";
import ClassDetailPage from "./pages/ClassDetailPage";
import FeesPage from "./pages/FeesPage";
import FeeDetailPage from "./pages/FeeDetailPage";
import AttendancePage from "./pages/AttendancePage";
import AttendanceDetailPage from "./pages/AttendanceDetailPage";
import LoginPage from "./pages/LoginPage";
import ModulePage from "./pages/ModulePage";
import DocumentsPage from "./pages/DocumentsPage";
import NoticesPage from "./pages/NoticesPage";
import ProfilePage from "./pages/ProfilePage";
import NotificationCenterPage from "./pages/NotificationCenterPage";
import FeeCollectionsPage from "./pages/FeeCollectionsPage";
import UserManagementPage from "./pages/UserManagementPage";
import StudentProfilePage from "./pages/StudentProfilePage";
import StaffAttendancePage from "./pages/StaffAttendancePage";
import SchoolSettingsPage from "./pages/SchoolSettingsPage";
import AuditLogPage from "./pages/AuditLogPage";
import TeacherWorkspacePage from "./pages/TeacherWorkspacePage";
import StaffPayrollPage from "./pages/StaffPayrollPage";
import StaffDirectoryPage from "./pages/StaffDirectoryPage";
import TransportPage from "./pages/TransportPage";
import TransportStudentRecordPage from "./pages/TransportStudentRecordPage";
import TransportVehicleDetailPage from "./pages/TransportVehicleDetailPage";
import WebsiteLeadsPage from "./pages/WebsiteLeadsPage";
import ResultsPage from "./pages/ResultsPage";
import StudentToolsPage from "./pages/StudentToolsPage";
import StaffToolsPage from "./pages/StaffToolsPage";
import SalaryToolsPage from "./pages/SalaryToolsPage";
import FeesConfigPage from "./pages/FeesConfigPage";
import OperationsHubPage from "./pages/OperationsHubPage";
import StaffProfilePage from "./pages/StaffProfilePage";
import ExpensesManagerPage from "./pages/ExpensesManagerPage";
import LibraryManagerPage from "./pages/LibraryManagerPage";
import SimpleErpSubPage from "./pages/SimpleErpSubPage";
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
