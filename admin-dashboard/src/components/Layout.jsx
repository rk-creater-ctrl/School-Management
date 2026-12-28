import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  BookOpenCheck,
  Building2,
  Bus,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Globe,
  GraduationCap,
  Home,
  IdCard,
  IndianRupee,
  Landmark,
  Laptop,
  LayoutGrid,
  Library,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  PieChart,
  ReceiptText,
  School,
  Search,
  Settings,
  ShieldCheck,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { authAPI, erpAPI } from "../api";
import { canUseRole } from "../permissions";
import { getAcademicYearOptions, getCurrentAcademicYear, setSelectedAcademicYear } from "../utils/academicYear";
import { clearActiveSession, getSessionUser, updateActiveUser } from "../utils/session";

const fallbackUser = {
  name: "Admin User",
  role: "admin",
  campus: "School ERP",
  academicYear: getCurrentAcademicYear(),
};
const notificationPollMs = 15000;

function getStoredUser() {
  return { ...fallbackUser, ...getSessionUser({}) };
}

const sidebarSections = [
  {
    id: "dashboard",
    label: "DASHBOARD",
    icon: Home,
    to: "/",
    roles: ["superadmin", "admin", "teacher", "student", "parent", "accountant", "librarian", "staff"],
  },
  {
    id: "reception",
    label: "RECEPTION",
    icon: Landmark,
    items: [
      { to: "/website-leads", label: "WEBSITE LEADS", roles: ["website_leads.view"] },
      { to: "/modules/admissions", label: "ADMISSION ENQUIRY", roles: ["admissions.view"] },
      { to: "/erp/reception", label: "VISITOR & CALL LOG", roles: ["admissions.view"] },
    ],
  },
  {
    id: "admission",
    label: "ADMISSION",
    icon: UserPlus,
    items: [
      { to: "/students/new", label: "NEW ADMISSION", roles: ["students.create", "students.manage"] },
      { to: "/modules/admissions", label: "ADMISSIONS REGISTER", roles: ["admissions.view"] },
    ],
  },
  {
    id: "student",
    label: "STUDENT",
    icon: GraduationCap,
    items: [
      { to: "/students", label: "STUDENT LIST", roles: ["students.view"] },
      { to: "/students/tools/mobile", label: "MOBILE NO UPDATE", roles: ["students.edit", "students.manage"] },
      { to: "/students/tools/profile", label: "STUDENT UPDATE", roles: ["students.edit", "students.manage"] },
      { to: "/students/tools/bank", label: "STUDENT BANK UPDATE", roles: ["students.edit", "students.manage"] },
      { to: "/students/tools/class", label: "UPDATE CLASS", roles: ["students.edit", "students.manage"] },
      { to: "/students/tools/aadhar", label: "AADHAR / CHILD ID UPDATE", roles: ["students.edit", "students.manage"] },
      { to: "/students/tools/apaar", label: "APAAR ID / PEN NO UPDATE", roles: ["students.edit", "students.manage"] },
      { to: "/students/tools/house", label: "HOUSE UPDATE", roles: ["students.edit", "students.manage"] },
      { to: "/students/tools/biometric", label: "BIOMETRIC UPDATE", roles: ["students.edit", "students.manage"] },
      { to: "/students/tools/upload-image", label: "UPLOAD IMAGE", roles: ["students.edit", "students.manage"] },
      { to: "/students/tools/download-image", label: "DOWNLOAD IMAGE", roles: ["students.view"] },
      { to: "/students/tools/delete-image", label: "IMAGE DELETE", roles: ["students.edit", "students.manage"] },
      { to: "/students/tools/passwords", label: "BULK CHANGE PASSWORD", roles: ["users.manage", "students.manage"] },
      { to: "/students/tools/disabled", label: "DISABLED STUDENTS", roles: ["students.view"] },
      { to: "/students/tools/categories", label: "STUDENT CATEGORIES", roles: ["students.view"] },
      { to: "/students/tools/houses", label: "STUDENT HOUSE", roles: ["students.view"] },
      { to: "/students/tools/disable-reasons", label: "DISABLE REASON", roles: ["students.edit", "students.manage"] },
    ],
  },
  {
    id: "fees",
    label: "FEES",
    icon: IndianRupee,
    items: [
      { to: "/fees", label: "COLLECT FEES", roles: ["fees.view"] },
      { to: "/fees/manage/heads", label: "FEES HEAD", roles: ["fees.view"] },
      { to: "/fees/manage/groups", label: "FEES GROUP", roles: ["fees.view"] },
      { to: "/fees/manage/structure", label: "FEES STRUCTURE", roles: ["fees.manage", "fees.create"] },
      { to: "/fees/manage/custom", label: "CUSTOM FEE", roles: ["fees.manage", "fees.create"] },
      { to: "/fees/manage/discount", label: "FEES DISCOUNT", roles: ["fees.manage", "fees.edit"] },
      { to: "/fees/manage/alert", label: "FEES ALERT", roles: ["fees.view"] },
    ],
  },
  {
    id: "staff",
    label: "STAFF",
    icon: Users,
    items: [
      { to: "/staff", label: "STAFF DETAILS", roles: ["staff.view"] },
      { to: "/staff/tools/details", label: "UPDATE STAFF DETAILS", roles: ["staff.edit", "staff.manage"] },
      { to: "/staff/tools/kyc", label: "UPDATE AADHAAR / PAN", roles: ["staff.edit", "staff.manage"] },
      { to: "/staff/tools/other", label: "UPDATE OTHER DETAILS", roles: ["staff.edit", "staff.manage"] },
      { to: "/staff/tools/print", label: "PRINT STAFF FORM", roles: ["staff.view"] },
      { to: "/staff-attendance", label: "STAFF ATTENDANCE", roles: ["staff_attendance.view"] },
      { to: "/staff/tools/biometric", label: "BIOMETRIC UPDATE", roles: ["staff.edit", "staff.manage"] },
      { to: "/staff/tools/disabled", label: "DISABLED STAFF", roles: ["staff.view"] },
      { to: "/staff/tools/settings", label: "STAFF SETTINGS", roles: ["staff.manage", "settings.manage"] },
    ],
  },
  {
    id: "staffSalary",
    label: "STAFF SALARY",
    icon: Wallet,
    items: [
      { to: "/modules/staff", label: "PAYROLL", roles: ["staff.view"] },
      { to: "/salary/advance", label: "ADVANCE SALARY", roles: ["staff.manage", "fees.manage"] },
      { to: "/salary/update", label: "SALARY UPDATE", roles: ["staff.manage"] },
      { to: "/salary/allocate", label: "ALLOCATE PAYROLL HEAD", roles: ["staff.manage"] },
      { to: "/salary/heads", label: "PAYROLL HEAD", roles: ["staff.view"] },
    ],
  },
  {
    id: "leave",
    label: "LEAVE",
    icon: Clock,
    items: [
      { to: "/erp/leave", label: "LEAVE REQUESTS", roles: ["attendance.view", "staff_attendance.view", "teachers.view"] },
    ],
  },
  {
    id: "attendance",
    label: "ATTENDANCE",
    icon: CalendarCheck,
    items: [
      { to: "/attendance", label: "STUDENT ATTENDANCE", roles: ["attendance.view"] },
      { to: "/reports/attendance", label: "ATTENDANCE REPORT", roles: ["attendance.view", "reports.view"] },
    ],
  },
  {
    id: "academics",
    label: "ACADEMICS",
    icon: School,
    items: [
      { to: "/classes", label: "CLASS", roles: ["classes.view"] },
      { to: "/manage/academics/sections", label: "SECTIONS", roles: ["classes.view"] },
      { to: "/manage/academics/subjects", label: "SUBJECTS", roles: ["classes.view"] },
      { to: "/manage/academics/subject-groups", label: "SUBJECT GROUP", roles: ["classes.view"] },
      { to: "/erp/timetable", label: "CLASS SCHEDULE", roles: ["classes.view", "teachers.view"] },
      { to: "/manage/academics/teacher-schedule", label: "TEACHERS SCHEDULE", roles: ["teachers.view"] },
      { to: "/manage/academics/class-teachers", label: "ALLOCATE CLASS TEACHER", roles: ["classes.view", "teachers.view"] },
      { to: "/students/tools/class", label: "STUDENT PROMOTION", roles: ["students.edit", "students.manage"] },
    ],
  },
  {
    id: "lessonPlan",
    label: "LESSON PLAN",
    icon: BookOpenCheck,
    items: [
      { to: "/manage/lesson-plan/lessons", label: "LESSON", roles: ["lms.view", "teachers.view"] },
      { to: "/manage/lesson-plan/topics", label: "TOPIC", roles: ["lms.view", "teachers.view"] },
      { to: "/teacher", label: "MANAGE LESSON PLAN", roles: ["teachers.view"] },
      { to: "/manage/lesson-plan/syllabus", label: "MANAGE SYLLABUS STATUS", roles: ["lms.view", "teachers.view"] },
      { to: "/manage/lesson-plan/copy", label: "COPY FROM PREVIOUS", roles: ["lms.view", "teachers.view"] },
    ],
  },
  {
    id: "homework",
    label: "HOMEWORK",
    icon: BookOpen,
    items: [
      { to: "/teacher", label: "ASSIGN HOMEWORK", roles: ["teachers.view"] },
      { to: "/notices", label: "CLASS HOMEWORK / NOTICES", roles: ["notices.view"] },
    ],
  },
  {
    id: "examinations",
    label: "EXAMINATIONS",
    icon: FileSpreadsheet,
    items: [
      { to: "/manage/exams/groups", label: "EXAM GROUP", roles: ["exams.view"] },
      { to: "/modules/exams", label: "EXAM TIMETABLE", roles: ["exams.view"] },
      { to: "/results", label: "MARKS (SINGLE SUBJECT)", roles: ["exams.view"] },
      { to: "/manage/exams/marks-all", label: "MARKS (ALL-SUBJECT)", roles: ["exams.view"] },
      { to: "/manage/exams/admit-notes", label: "ADMITCARD NOTES", roles: ["exams.view"] },
      { to: "/documents?tab=admitcard", label: "PRINT ADMITCARD", roles: ["documents.view", "exams.view"] },
      { to: "/students/tools/class", label: "ROLL NUMBER UPDATE", roles: ["students.edit", "students.manage"] },
      { to: "/attendance", label: "INSERT ATTENDANCE", roles: ["attendance.view"] },
      { to: "/documents?tab=marksheet", label: "PRINT MARKSHEET", roles: ["documents.view", "exams.view"] },
      { to: "/results", label: "EXAM RESULT", roles: ["exams.view"] },
      { to: "/manage/exams/grades", label: "GRADE", roles: ["exams.view"] },
    ],
  },
  {
    id: "communicate",
    label: "COMMUNICATE",
    icon: MessageSquare,
    items: [
      { to: "/notices", label: "NOTICE BOARD", roles: ["notices.view"] },
      { to: "/erp/communicate", label: "SEND SMS", roles: ["notices.view", "fees.manage"] },
      { to: "/users", label: "LOGIN CREDENTIALS", roles: ["users.view"] },
    ],
  },
  {
    id: "certificates",
    label: "CERTIFICATES",
    icon: Award,
    items: [
      { to: "/documents?tab=character", label: "STUDENT CERTIFICATES", roles: ["documents.view"] },
      { to: "/documents?tab=tc", label: "GENERATE TC", roles: ["documents.view"] },
      { to: "/documents?tab=character", label: "GENERATE CC", roles: ["documents.view"] },
      { to: "/manage/certificates/issue", label: "ISSUE CERTIFICATE", roles: ["documents.view"] },
      { to: "/manage/certificates/issued", label: "ISSUE CERTIFICATE LIST", roles: ["documents.view"] },
    ],
  },
  {
    id: "idCard",
    label: "ID CARD",
    icon: IdCard,
    items: [
      { to: "/erp/id-cards?type=student", label: "GENERATE ID CARD", roles: ["students.view", "documents.view"] },
      { to: "/erp/id-cards?type=staff", label: "GENERATE STAFF ID CARD", roles: ["staff.view", "documents.view"] },
    ],
  },
  {
    id: "expenses",
    label: "EXPENSES",
    icon: ReceiptText,
    items: [
      { to: "/expenses/add", label: "ADD EXPENSE", roles: ["fees.view"] },
      { to: "/expenses/heads", label: "EXPENSE HEAD", roles: ["fees.view"] },
      { to: "/expenses/subheads", label: "EXPENSE SUBHEAD", roles: ["fees.view"] },
    ],
  },
  {
    id: "onlineExams",
    label: "ONLINE EXAMS",
    icon: Laptop,
    items: [
      { to: "/modules/lms", label: "ONLINE QUIZ & LMS", roles: ["lms.view"] },
    ],
  },
  {
    id: "library",
    label: "LIBRARY",
    icon: Library,
    items: [
      { to: "/modules/library", label: "BOOK LIST", roles: ["library.view"] },
      { to: "/library/members", label: "ISSUE RETURN", roles: ["library.view"] },
      { to: "/library/add-student", label: "ADD STUDENT", roles: ["library.view"] },
      { to: "/library/add-staff", label: "ADD STAFF MEMBER", roles: ["library.view"] },
    ],
  },
  {
    id: "inventory",
    label: "INVENTORY",
    icon: Package,
    items: [
      { to: "/manage/inventory/issue", label: "ISSUE ITEM", roles: ["inventory.view"] },
      { to: "/modules/inventory", label: "ADD ITEM STOCK", roles: ["inventory.view"] },
      { to: "/manage/inventory/items", label: "ADD ITEM", roles: ["inventory.view"] },
      { to: "/manage/inventory/categories", label: "ITEM CATEGORY", roles: ["inventory.view"] },
      { to: "/manage/inventory/stores", label: "ITEM STORE", roles: ["inventory.view"] },
      { to: "/manage/inventory/suppliers", label: "ITEM SUPPLIER", roles: ["inventory.view"] },
    ],
  },
  {
    id: "transport",
    label: "TRANSPORT",
    icon: Bus,
    items: [
      { to: "/manage/transport/routes", label: "ROUTES", roles: ["transport.view"] },
      { to: "/modules/transport", label: "VEHICLES", roles: ["transport.view"] },
      { to: "/manage/transport/allocate", label: "ALLOCATE VEHICLE", roles: ["transport.view"] },
      { to: "/modules/transport", label: "ASSIGN STUDENT", roles: ["transport.view"] },
      { to: "/manage/transport/change", label: "CHANGE VEHICLE", roles: ["transport.view"] },
      { to: "/manage/transport/prev-year", label: "PREV YEAR STUDENT", roles: ["transport.view"] },
    ],
  },
  {
    id: "hostel",
    label: "HOSTEL",
    icon: Building2,
    items: [
      { to: "/erp/hostel", label: "ROOMS & BOARDERS", roles: ["admissions.view"] },
    ],
  },
  {
    id: "feeReports",
    label: "FEE REPORTS",
    icon: BarChart3,
    items: [
      { to: "/fees/collections", label: "FEE COLLECTION REPORTS", roles: ["fees.manage"] },
      { to: "/fees/manage/alert", label: "PENDING / DUES REPORTS", roles: ["fees.view"] },
      { to: "/modules/transport", label: "TRANSPORT", roles: ["transport.view"] },
      { to: "/manage/fees/cancelled", label: "CANCELLED FEE", roles: ["fees.view"] },
    ],
  },
  {
    id: "reports",
    label: "REPORTS",
    icon: PieChart,
    items: [
      { to: "/reports/summary", label: "STUDENT", roles: ["students.view", "reports.view"] },
      { to: "/modules/staff", label: "PAYROLL", roles: ["staff.view"] },
      { to: "/reports/attendance", label: "ATTENDANCE", roles: ["attendance.view", "reports.view"] },
      { to: "/results", label: "EXAMINATIONS", roles: ["exams.view"] },
      { to: "/audit-log", label: "ACTIVITY LOG", roles: ["reports.view"] },
      { to: "/audit-log", label: "USER LOG", roles: ["reports.view"] },
    ],
  },
  {
    id: "websiteSetup",
    label: "WEBSITE SETUP",
    icon: Globe,
    items: [
      { to: "/website-leads", label: "WEBSITE ENQUIRIES", roles: ["website_leads.view"] },
      { to: "/school-settings", label: "SCHOOL PUBLIC INFO", roles: ["settings.manage"] },
    ],
  },
  {
    id: "layoutSettings",
    label: "LAYOUT SETTINGS",
    icon: LayoutGrid,
    items: [
      { to: "/school-settings", label: "FEE RECEIPT SETTING", roles: ["settings.manage"] },
      { to: "/documents?tab=admitcard", label: "ADMITCARD", roles: ["documents.view"] },
      { to: "/erp/id-cards?type=student", label: "STUDENT ID CARD", roles: ["students.view", "documents.view"] },
      { to: "/erp/id-cards?type=staff", label: "STAFF ID CARD", roles: ["staff.view", "documents.view"] },
      { to: "/documents?tab=marksheet", label: "MARKSHEET", roles: ["documents.view"] },
    ],
  },
  {
    id: "usersControl",
    label: "USER & PERMISSIONS",
    icon: ShieldCheck,
    items: [
      { to: "/users/create", label: "CREATE USER & PERMISSIONS", roles: ["users.create", "users.manage"] },
      { to: "/users", label: "ALL USERS & GRANT ACCESS", roles: ["users.view", "users.manage"] },
      { to: "/users/requests", label: "PASSWORD REQUESTS", roles: ["users.approve", "users.manage"] },
    ],
  },
  {
    id: "settings",
    label: "SETTINGS",
    icon: Settings,
    items: [
      { to: "/school-settings", label: "GENERAL SETTING", roles: ["settings.manage"] },
      { to: "/manage/settings/holidays", label: "SCHOOL HOLIDAYS", roles: ["settings.manage"] },
      { to: "/notifications", label: "NOTIFICATION SETTING", roles: ["notifications.view"] },
      { to: "/manage/settings/whatsapp", label: "WHATSAPP TEMPLATE", roles: ["settings.manage"] },
      { to: "/users", label: "USER CREATION & PERMISSIONS", roles: ["users.view", "users.create", "users.manage"] },
      { to: "/manage/settings/backup", label: "BACKUP / RESTORE", roles: ["settings.manage"] },
      { to: "/students/tools/profile", label: "STUDENT PROFILE UPDATE", roles: ["students.edit", "students.manage"] },
      { to: "/modules/admissions", label: "ONLINE ADMISSION", roles: ["admissions.view"] },
      { to: "/profile", label: "MY PROFILE & PASSWORD", roles: ["superadmin", "admin", "teacher", "student", "parent", "accountant", "librarian", "staff"] },
    ],
  },
];

function isPathMatch(pathname, target, search = "") {
  if (target.includes("?")) {
    return `${pathname}${search}` === target;
  }
  if (target === "/") return pathname === "/";
  if (target === "/students") {
    return pathname === "/students" || (/^\/students\/[^/]+(\/edit)?$/.test(pathname) && !pathname.startsWith("/students/tools") && pathname !== "/students/new");
  }
  if (target === "/fees") {
    return pathname === "/fees" || (/^\/fees\/[^/]+\/[^/]+$/.test(pathname) && !pathname.startsWith("/fees/manage") && pathname !== "/fees/collections");
  }
  if (target === "/staff") {
    return pathname === "/staff";
  }
  if (target === "/users") {
    return pathname === "/users";
  }
  return pathname === target || pathname.startsWith(`${target}/`);
}

function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [menuSearch, setMenuSearch] = useState("");
  const [currentUser, setCurrentUser] = useState(getStoredUser);
  const [notifications, setNotifications] = useState([]);
  const [openSectionIds, setOpenSectionIds] = useState([]);
  const mainFrameRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    mainFrameRef.current?.scrollTo({ top: 0, left: 0, behavior: "auto" });
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location.pathname]);

  useEffect(() => {
    let active = true;

    authAPI
      .me()
      .then((res) => {
        if (!active) return;
        const user = { ...fallbackUser, ...res.data.user };
        setCurrentUser(user);
        updateActiveUser(user);
      })
      .catch(() => {});

    async function loadNotifications() {
      try {
        const res = await erpAPI.analytics();
        if (active) setNotifications(res.data.notifications || []);
      } catch {
        if (active) setNotifications([]);
      }
    }

    loadNotifications();
    const timer = window.setInterval(loadNotifications, notificationPollMs);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const visibleSections = useMemo(() => {
    const query = menuSearch.trim().toLowerCase();
    return sidebarSections
      .map((section) => {
        if (section.to) {
          if (!canUseRole(section.roles, currentUser)) return null;
          if (query && !section.label.toLowerCase().includes(query)) return null;
          return section;
        }

        const filteredItems = (section.items || []).filter((item) => {
          if (!canUseRole(item.roles, currentUser)) return false;
          if (!query) return true;
          return (
            item.label.toLowerCase().includes(query) ||
            section.label.toLowerCase().includes(query)
          );
        });

        if (filteredItems.length === 0) return null;
        return { ...section, items: filteredItems };
      })
      .filter(Boolean);
  }, [currentUser, menuSearch]);

  const activeSectionIds = useMemo(() => {
    const matched = new Set();
    for (const section of visibleSections) {
      if (section.items?.some((item) => isPathMatch(location.pathname, item.to, location.search))) {
        matched.add(section.id);
      }
    }
    return matched;
  }, [location.pathname, location.search, visibleSections]);

  function isSectionExpanded(section) {
    if (menuSearch.trim()) return true;
    return openSectionIds.includes(section.id);
  }

  function toggleSection(section) {
    if (collapsed) {
      const firstTarget = section.items?.[0]?.to;
      if (firstTarget) navigate(firstTarget);
      return;
    }
    setOpenSectionIds((prev) =>
      prev.includes(section.id) ? prev.filter((id) => id !== section.id) : [section.id]
    );
  }

  const pageTitle = useMemo(() => {
    const allItems = visibleSections.flatMap((section) =>
      section.to ? [{ to: section.to, label: section.label }] : section.items || []
    );
    const bestMatch = [...allItems]
      .sort((a, b) => b.to.length - a.to.length)
      .find((item) => isPathMatch(location.pathname, item.to, location.search));
    return bestMatch?.label || "School ERP";
  }, [location.pathname, location.search, visibleSections]);

  function changeActiveSession(nextYear) {
    setSelectedAcademicYear(nextYear);
    const updated = { ...currentUser, academicYear: nextYear };
    setCurrentUser(updated);
    updateActiveUser(updated);
    window.location.reload();
  }

  function signOut() {
    clearActiveSession();
    navigate("/login");
  }

  return (
    <div className="app-shell theme-light">
      <button
        className="mobile-menu-button no-print"
        onClick={() => setSidebarOpen(true)}
        aria-label="Open navigation"
      >
        <Menu size={20} />
      </button>

      {sidebarOpen && (
        <div
          className="sidebar-backdrop no-print"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar sidebar-purple ${sidebarOpen ? "open" : ""} ${collapsed ? "collapsed" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark">E</div>
          {!collapsed && (
            <div className="brand-title-stack">
              <strong>Edu-Nova Pro</strong>
              <span>SAVVY MOTHER TODDLER SCHOOL</span>
            </div>
          )}
          <button
            className="icon-button mobile-only"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        {!collapsed && (
          <div className="sidebar-quick-search">
            <Search size={14} />
            <input
              type="text"
              value={menuSearch}
              onChange={(e) => setMenuSearch(e.target.value)}
              placeholder="Find menu page..."
              aria-label="Find menu page"
            />
            {menuSearch && (
              <button
                type="button"
                className="sidebar-search-clear"
                onClick={() => setMenuSearch("")}
                aria-label="Clear menu search"
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}

        <nav className="nav-stack nav-stack-accordion">
          {visibleSections.map((section) => {
            if (section.to) {
              const Icon = section.icon;
              return (
                <NavLink
                  key={section.id}
                  to={section.to}
                  end={section.to === "/"}
                  className={({ isActive }) =>
                    `nav-accordion-direct ${isActive ? "active" : ""}`
                  }
                  onClick={() => setSidebarOpen(false)}
                  title={collapsed ? section.label : undefined}
                >
                  <Icon size={17} className="nav-yellow-icon" />
                  {!collapsed && <span>{section.label}</span>}
                </NavLink>
              );
            }

            const expanded = isSectionExpanded(section);
            const hasActiveChild = activeSectionIds.has(section.id);
            const Icon = section.icon;

            return (
              <div
                key={section.id}
                className={`nav-accordion-group ${expanded ? "expanded" : ""} ${hasActiveChild ? "has-active" : ""}`}
              >
                <button
                  type="button"
                  className="nav-accordion-trigger"
                  onClick={() => toggleSection(section)}
                  aria-expanded={expanded}
                  title={collapsed ? section.label : undefined}
                >
                  <span className="nav-accordion-left">
                    <Icon size={17} className="nav-yellow-icon" />
                    {!collapsed && <span>{section.label}</span>}
                  </span>
                  {!collapsed && (
                    <span className="nav-accordion-chevron">
                      {expanded ? <ChevronDown size={14} /> : <ChevronLeft size={14} />}
                    </span>
                  )}
                </button>

                {!collapsed && expanded && (
                  <div className="nav-accordion-sublist">
                    {section.items.map((item) => {
                      const active = isPathMatch(location.pathname, item.to, location.search);
                      return (
                        <NavLink
                          key={`${section.id}-${item.to}-${item.label}`}
                          to={item.to}
                          className={`nav-sublink ${active ? "active" : ""}`}
                          onClick={() => setSidebarOpen(false)}
                        >
                          <ArrowRight size={13} className="nav-sublink-arrow" />
                          <span>{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            className="collapse-button"
            onClick={() => setCollapsed((value) => !value)}
            type="button"
          >
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      <div className="main-frame" ref={mainFrameRef}>
        <header className="topbar">
          <div>
            <select
              aria-label="Active Academic Year"
              className="topbar-year-select"
              value={currentUser.academicYear || getCurrentAcademicYear()}
              onChange={(e) => changeActiveSession(e.target.value)}
            >
              {getAcademicYearOptions(currentUser.academicYear || getCurrentAcademicYear(), { past: 2, future: 2 }).map((opt) => (
                <option key={opt.label} value={opt.label}>
                  {opt.label}
                </option>
              ))}
            </select>
            <h1>{pageTitle}</h1>
          </div>
          <div className="topbar-actions">
            <button
              className={location.pathname.startsWith("/notifications") ? "icon-button active" : "icon-button"}
              aria-label="Notifications"
              onClick={() => navigate("/notifications")}
              type="button"
            >
              <Bell size={18} />
              {notifications.length > 0 && <span className="notification-dot" />}
            </button>
            <button
              className="user-chip user-chip-button"
              type="button"
              onClick={() => navigate("/profile")}
            >
              <span className="user-chip-avatar">
                {currentUser.profilePhotoUrl ? (
                  <img src={currentUser.profilePhotoUrl} alt="" />
                ) : (
                  <UserRound size={17} />
                )}
              </span>
              <span className="user-chip-text">
                <span>{currentUser.name}</span>
                <small>{currentUser.role}</small>
              </span>
            </button>
            <button className="icon-button" onClick={signOut} aria-label="Sign out" type="button">
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <main className="content-panel">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default AdminLayout;
