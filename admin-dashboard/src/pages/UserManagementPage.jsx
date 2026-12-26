import { useEffect, useMemo, useState } from "react";
import {
  Ban,
  CheckCircle2,
  CheckSquare,
  Crown,
  Edit3,
  GraduationCap,
  KeyRound,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  UserPlus,
  UserRound,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { authAPI } from "../api";
import {
  allPermissionIds,
  allRoles,
  extractGranularPermissions,
  getPermissionMeta,
  getRolePresetPermissions,
  permissionActionLabels,
  permissionModules,
} from "../permissionCatalog";
import { canUseRole, getEffectivePermissions, getStoredUser, normalizePermissions } from "../permissions";

const roleOptions = allRoles;

function UserManagementPage({ initialTab = "users" }) {
  const currentUser = getStoredUser();
  const isSuperadmin = currentUser?.role === "superadmin";
  const canCreateUsers = canUseRole(["users.create", "users.manage"], currentUser);
  const canReviewPasswords = canUseRole(["users.approve", "users.manage"], currentUser);
  const allowedRoles = isSuperadmin ? roleOptions : ["teacher", "student"];

  const [activeTab, setActiveTab] = useState(initialTab);
  const [users, setUsers] = useState([]);
  const [passwordRequests, setPasswordRequests] = useState([]);
  const [status, setStatus] = useState("");
  const [statusTone, setStatusTone] = useState("info"); // 'info' | 'success' | 'error'
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [showDisabled, setShowDisabled] = useState(false);

  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState(createEditState());
  const [form, setForm] = useState(createCreateState(allowedRoles[0]));

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    loadUsers();
    loadPasswordRequests();
  }, []);

  function notify(msg, tone = "info") {
    setStatus(msg);
    setStatusTone(tone);
  }

  async function loadUsers() {
    try {
      const res = await authAPI.listUsers();
      setUsers(res.data || []);
    } catch (error) {
      notify(error.response?.data?.error || "Unable to load users.", "error");
    }
  }

  async function loadPasswordRequests() {
    if (!canReviewPasswords) return;
    try {
      const res = await authAPI.listPasswordRequests();
      setPasswordRequests(res.data || []);
    } catch {
      setPasswordRequests([]);
    }
  }

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const isInactive = String(u.status || "active").toLowerCase() !== "active";
      if (!showDisabled && isInactive) return false;
      if (roleFilter !== "all" && String(u.role || "").toLowerCase() !== roleFilter) return false;
      if (!q) return true;
      return [u.name, u.username, u.email, u.phone, u.role, u.studentAdmissionNo]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [roleFilter, showDisabled, userSearch, users]);

  const groupedUsers = useMemo(
    () =>
      filteredUsers.reduce((groups, user) => {
        const role = user.role || "user";
        groups[role] = [...(groups[role] || []), user];
        return groups;
      }, {}),
    [filteredUsers]
  );

  const pendingRequestsCount = useMemo(
    () => passwordRequests.filter((r) => (r.status || "pending") === "pending").length,
    [passwordRequests]
  );

  const activeUsersCount = useMemo(
    () => users.filter((u) => String(u.status || "active").toLowerCase() === "active").length,
    [users]
  );

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateCreateRole(role) {
    setForm((current) => ({
      ...current,
      role,
      permissions: getRolePresetPermissions(role),
      permissionMode: "custom",
    }));
  }

  function updateCreatePermissions(permissions) {
    setForm((current) => ({
      ...current,
      permissions,
      permissionMode: "custom",
    }));
  }

  function openEditUser(user) {
    setEditingUser(user);
    setEditForm(createEditState(user));
    setActiveTab("users");
  }

  function closeEditUser() {
    setEditingUser(null);
    setEditForm(createEditState());
  }

  function updateEditForm(field, value) {
    setEditForm((current) => ({ ...current, [field]: value }));
  }

  function updateEditRole(role) {
    setEditForm((current) => ({
      ...current,
      role,
      permissions: getRolePresetPermissions(role),
      permissionMode: "custom",
    }));
  }

  function updateEditPermissions(permissions) {
    setEditForm((current) => ({
      ...current,
      permissions,
      permissionMode: "custom",
    }));
  }

  async function createUser(event) {
    event.preventDefault();
    const cleanPhone = String(form.phone || "").replace(/\D/g, "");
    if (!/^\d{10}$/.test(cleanPhone)) {
      notify("A valid 10-digit mobile number is required to create an account.", "error");
      return;
    }

    try {
      const payload = {
        ...form,
        phone: cleanPhone,
        role: form.role,
        username: form.username.toLowerCase().replace(/\s/g, ""),
      };
      if (!isSuperadmin) {
        delete payload.permissions;
        delete payload.permissionMode;
      }
      await authAPI.createUser(payload);
      setForm(createCreateState(allowedRoles[0]));
      notify("User account created and permissions assigned.", "success");
      await loadUsers();
      setActiveTab("users");
    } catch (error) {
      notify(error.response?.data?.error || "Unable to create user.", "error");
    }
  }

  async function toggleUserStatus(user) {
    if (!isSuperadmin) return;
    const currentStatus = String(user.status || "active").toLowerCase();
    const nextStatus = currentStatus === "active" ? "inactive" : "active";

    try {
      await authAPI.updateUser(getUserId(user), {
        updates: { status: nextStatus },
      });
      notify(
        nextStatus === "active"
          ? `${user.name} account enabled.`
          : `${user.name} account disabled.`,
        "success"
      );
      await loadUsers();
    } catch (error) {
      notify(error.response?.data?.error || "Unable to update account status.", "error");
    }
  }

  async function saveUserEdit(event) {
    event.preventDefault();
    if (!editingUser || !isSuperadmin) return;
    const cleanPhone = String(editForm.phone || "").replace(/\D/g, "");
    if (!/^\d{10}$/.test(cleanPhone)) {
      notify("A valid 10-digit mobile number is required.", "error");
      return;
    }

    try {
      const updates = {
        name: editForm.name,
        username: editForm.username.toLowerCase().replace(/\s/g, ""),
        email: editForm.email,
        phone: cleanPhone,
        studentAdmissionNo: editForm.studentAdmissionNo,
        role: editForm.role,
        status: editForm.status,
        permissions: normalizePermissions(editForm.permissions),
        permissionMode: "custom",
      };
      if (editForm.password) updates.password = editForm.password;
      if (editForm.password && !editForm.superadminPassword) {
        notify("Enter superadmin password to change this user's password.", "error");
        return;
      }

      await authAPI.updateUser(getUserId(editingUser), {
        password: editForm.password ? editForm.superadminPassword : "",
        updates,
      });
      closeEditUser();
      notify("User details and permissions saved.", "success");
      await loadUsers();
    } catch (error) {
      notify(error.response?.data?.error || "Unable to update user.", "error");
    }
  }

  async function reviewPasswordRequest(request, nextStatus) {
    const reviewNote = nextStatus === "rejected" ? window.prompt("Reason for rejection:") || "" : "";
    try {
      await authAPI.reviewPasswordRequest(request._id || request.id, {
        status: nextStatus,
        reviewNote,
      });
      notify(
        nextStatus === "approved" ? "Password request approved." : "Password request rejected.",
        "success"
      );
      await loadPasswordRequests();
    } catch (error) {
      notify(error.response?.data?.error || "Unable to review password request.", "error");
    }
  }

  return (
    <div className="users-page">
      <section className="module-hero users-hero-bar">
        <div>
          <span className="eyebrow">Access Control</span>
          <h2>{isSuperadmin ? "User Creation & Permission Granting" : "Teacher & Student Accounts"}</h2>
        </div>

        <div className="users-hero-actions">
          <div className="users-stat-chips">
            <span className="dashboard-meta-chip">
              <Users size={14} /> Active: <strong>{activeUsersCount}</strong>
            </span>
            <span className="dashboard-meta-chip muted">
              Total Accounts: <strong>{users.length}</strong>
            </span>
          </div>
          {canCreateUsers && activeTab !== "create" && (
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                closeEditUser();
                setActiveTab("create");
              }}
            >
              <UserPlus size={16} /> Create New User
            </button>
          )}
        </div>
      </section>

      <div className="erp-tools-tabs" role="tablist">
        <button
          type="button"
          className={`erp-tool-tab ${activeTab === "users" ? "active" : ""}`}
          onClick={() => setActiveTab("users")}
        >
          <ShieldCheck size={15} /> All Users &amp; Grant Permissions ({users.length})
        </button>
        {canCreateUsers && (
          <button
            type="button"
            className={`erp-tool-tab ${activeTab === "create" ? "active" : ""}`}
            onClick={() => {
              closeEditUser();
              setActiveTab("create");
            }}
          >
            <UserPlus size={15} /> Create User &amp; Permissions
          </button>
        )}
        {canReviewPasswords && (
          <button
            type="button"
            className={`erp-tool-tab ${activeTab === "requests" ? "active" : ""}`}
            onClick={() => setActiveTab("requests")}
          >
            <KeyRound size={15} /> Password Requests
            {pendingRequestsCount > 0 && ` (${pendingRequestsCount})`}
          </button>
        )}
      </div>

      {status && (
        <div className={statusTone === "success" ? "inline-success" : "inline-alert"}>
          {status}
        </div>
      )}

      <section className="workspace-grid">
        {activeTab === "create" && canCreateUsers && (
          <form className="chart-card wide permission-panel" onSubmit={createUser}>
            <div className="section-heading">
              <div>
                <span className="eyebrow">Step 1 • Account Details &amp; Access</span>
                <h3>Create Login Account &amp; Grant Permissions</h3>
                <p>Mobile number is mandatory for OTP password recovery.</p>
              </div>
              {isSuperadmin ? <Crown size={20} /> : <GraduationCap size={20} />}
            </div>

            <div className="form-grid">
              <Field
                label="Full Name *"
                value={form.name}
                onChange={(value) => updateForm("name", value)}
                placeholder="e.g. Priya Sharma"
                required
              />
              <Field
                label="Username *"
                value={form.username}
                onChange={(value) => updateForm("username", value.toLowerCase().replace(/\s/g, ""))}
                placeholder="e.g. priya.teacher"
                required
              />
              <Field
                label="Email *"
                type="email"
                value={form.email}
                onChange={(value) => updateForm("email", value)}
                placeholder="e.g. priya@school.in"
                required
              />
              <Field
                label="Mobile Number *"
                value={form.phone}
                onChange={(value) => updateForm("phone", value.replace(/\D/g, "").slice(0, 10))}
                placeholder="10-digit mobile (required for OTP)"
                minLength={10}
                maxLength={10}
                required
              />
              <Field
                label="Login Password *"
                type="password"
                value={form.password}
                onChange={(value) => updateForm("password", value)}
                placeholder="Minimum 6 characters"
                minLength={6}
                required
              />
              <label className="field">
                <span>Role *</span>
                <select value={form.role} onChange={(event) => updateCreateRole(event.target.value)}>
                  {allowedRoles.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                label="Linked Admission No (for student/parent)"
                value={form.studentAdmissionNo}
                onChange={(value) => updateForm("studentAdmissionNo", value)}
                placeholder="Optional admission number"
              />
            </div>

            {isSuperadmin && (
              <PermissionMatrix
                label="Grant Module Permissions for This User"
                role={form.role}
                permissions={form.permissions}
                onChange={updateCreatePermissions}
              />
            )}

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="primary-button" type="submit">
                <UserPlus size={18} /> Create Account &amp; Save Permissions
              </button>
              <button
                className="secondary-button"
                type="button"
                onClick={() => setActiveTab("users")}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {activeTab === "users" && editingUser && isSuperadmin && (
          <form className="chart-card wide permission-panel" onSubmit={saveUserEdit}>
            <div className="section-heading">
              <div>
                <span className="eyebrow">Editing Account &amp; Permissions</span>
                <h3>{editingUser.name}</h3>
                <p>Update mobile/login details or grant/revoke exact module permissions below.</p>
              </div>
              <button className="icon-button" type="button" onClick={closeEditUser} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="form-grid">
              <Field label="Name *" value={editForm.name} onChange={(value) => updateEditForm("name", value)} required />
              <Field
                label="Username *"
                value={editForm.username}
                onChange={(value) => updateEditForm("username", value.toLowerCase().replace(/\s/g, ""))}
                required
              />
              <Field label="Email *" type="email" value={editForm.email} onChange={(value) => updateEditForm("email", value)} required />
              <Field
                label="Mobile Number *"
                value={editForm.phone}
                onChange={(value) => updateEditForm("phone", value.replace(/\D/g, "").slice(0, 10))}
                placeholder="10-digit mobile number"
                minLength={10}
                maxLength={10}
                required
              />
              <Field
                label="Linked admission no"
                value={editForm.studentAdmissionNo}
                onChange={(value) => updateEditForm("studentAdmissionNo", value)}
              />
              <label className="field">
                <span>Role</span>
                <select value={editForm.role} onChange={(event) => updateEditRole(event.target.value)}>
                  {roleOptions.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Status</span>
                <select value={editForm.status} onChange={(event) => updateEditForm("status", event.target.value)}>
                  <option value="active">active</option>
                  <option value="inactive">inactive</option>
                  <option value="suspended">suspended</option>
                </select>
              </label>
              <Field label="New password (optional)" type="password" value={editForm.password} onChange={(value) => updateEditForm("password", value)} />
              {editForm.password && (
                <Field
                  label="Your Superadmin Password *"
                  type="password"
                  value={editForm.superadminPassword}
                  onChange={(value) => updateEditForm("superadminPassword", value)}
                  required
                />
              )}
            </div>

            <PermissionMatrix
              label="Grant / Customize Permissions"
              role={editForm.role}
              permissions={editForm.permissions}
              onChange={updateEditPermissions}
              disabled={editingUser?.role === "superadmin"}
            />

            {editingUser?.role === "superadmin" && (
              <div className="inline-alert">Superadmin already has full permissions across all modules.</div>
            )}

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="primary-button" type="submit">
                <Save size={18} /> Save User &amp; Permissions
              </button>
              <button className="secondary-button" type="button" onClick={closeEditUser}>
                Close
              </button>
            </div>
          </form>
        )}

        {activeTab === "users" && (
          <article className="chart-card wide">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Directory</span>
                <h3>Users &amp; Assigned Permissions</h3>
                <p>Click any user or &ldquo;Grant Permissions&rdquo; to edit access rights.</p>
              </div>
              <div className="users-filter-bar">
                <div className="search-input-shell users-search-box">
                  <Search size={15} />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name, username, phone..."
                  />
                </div>
                <select
                  className="fees-table-filter"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                >
                  <option value="all">All Roles</option>
                  {roleOptions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <label className="toggle-row" style={{ whiteSpace: "nowrap" }}>
                  <input
                    type="checkbox"
                    checked={showDisabled}
                    onChange={(e) => setShowDisabled(e.target.checked)}
                  />
                  <span>Show Disabled</span>
                </label>
              </div>
            </div>

            <div className="user-role-groups">
              {Object.entries(groupedUsers).map(([role, roleUsers]) => (
                <section className="user-role-group" key={role}>
                  <h4>
                    {role} ({roleUsers.length})
                  </h4>
                  {roleUsers.map((user) => {
                    const isSelf = getUserId(user) === getUserId(currentUser);
                    const isActive = String(user.status || "active").toLowerCase() === "active";
                    return (
                      <div
                        className={
                          editingUser && getUserId(editingUser) === getUserId(user)
                            ? "user-row active"
                            : "user-row"
                        }
                        key={getUserId(user)}
                        onClick={() => isSuperadmin && openEditUser(user)}
                        role={isSuperadmin ? "button" : undefined}
                        tabIndex={isSuperadmin ? 0 : undefined}
                      >
                        <UserAvatar user={user} />
                        <div className="user-row-main">
                          <strong>{user.name}</strong>
                          <span>
                            {user.username || user.email}
                            {user.phone ? ` • ${user.phone}` : " • No mobile"}
                          </span>
                          {(user.studentAdmissionNo || user.linkedStudentAdmissionNo) && (
                            <span>Linked Adm: {user.studentAdmissionNo || user.linkedStudentAdmissionNo}</span>
                          )}
                          <span>{formatPermissionSummary(user)}</span>
                        </div>
                        <small className={`status-pill ${isActive ? "approved" : "rejected"}`}>
                          {user.status || "active"}
                        </small>
                        {isSuperadmin && (
                          <div className="user-row-actions">
                            <button
                              className="secondary-button"
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                openEditUser(user);
                              }}
                              title="Edit user and grant permissions"
                            >
                              <Edit3 size={14} /> Grant Permissions
                            </button>
                            {!isSelf && user.role !== "superadmin" && (
                              <button
                                className="icon-button table-icon-action"
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  toggleUserStatus(user);
                                }}
                                title={isActive ? "Disable account" : "Enable account"}
                                aria-label={isActive ? "Disable account" : "Enable account"}
                              >
                                <Ban size={15} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>
              ))}
              {filteredUsers.length === 0 && <div className="empty-state">No matching users found.</div>}
            </div>
          </article>
        )}

        {activeTab === "requests" && canReviewPasswords && (
          <article className="chart-card wide password-request-panel">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Approval</span>
                <h3>Password Change Requests</h3>
              </div>
              <ShieldCheck size={20} />
            </div>

            <div className="password-request-list">
              {passwordRequests.map((request) => (
                <div className="password-request-row" key={request._id || request.id}>
                  <UserAvatar user={request.user} />
                  <div>
                    <strong>{request.user?.name || "Unknown user"}</strong>
                    <span>
                      {request.user?.role || request.requesterRole} request
                      {request.requestedAt ? ` on ${formatDateTime(request.requestedAt)}` : ""}
                    </span>
                    {request.note && <small>{request.note}</small>}
                    {request.reviewNote && <small>Review: {request.reviewNote}</small>}
                  </div>
                  <small className={`status-pill ${request.status || "pending"}`}>
                    {request.status || "pending"}
                  </small>
                  {request.status === "pending" ? (
                    <div className="user-row-actions">
                      <button
                        className="icon-button table-icon-action"
                        type="button"
                        onClick={() => reviewPasswordRequest(request, "approved")}
                        aria-label="Approve password request"
                      >
                        <CheckCircle2 size={15} />
                      </button>
                      <button
                        className="icon-button table-icon-action danger"
                        type="button"
                        onClick={() => reviewPasswordRequest(request, "rejected")}
                        aria-label="Reject password request"
                      >
                        <XCircle size={15} />
                      </button>
                    </div>
                  ) : (
                    <small>{request.reviewedAt ? formatDateTime(request.reviewedAt) : "-"}</small>
                  )}
                </div>
              ))}
              {passwordRequests.length === 0 && <div className="empty-state">No password requests.</div>}
            </div>
          </article>
        )}
      </section>
    </div>
  );
}

function getUserId(user) {
  return user?._id || user?.id || "";
}

function PermissionMatrix({ label, role, permissions, onChange, disabled = false }) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const selectedPermissions = useMemo(() => normalizePermissions(permissions), [permissions]);
  const selectedSet = useMemo(() => new Set(selectedPermissions), [selectedPermissions]);
  const moduleCount = permissionModules.length;

  const visibleModules = useMemo(
    () =>
      permissionModules
        .map((module) => {
          const permissionsForModule = module.actions
            .map((action) => {
              const permissionId = `${module.key}.${action}`;
              return {
                id: permissionId,
                action,
                actionLabel: permissionActionLabels[action] || action,
                checked: selectedSet.has(permissionId),
              };
            })
            .filter((item) => {
              if (!normalizedQuery) return true;
              return [module.label, item.actionLabel, item.id].some((value) =>
                value.toLowerCase().includes(normalizedQuery)
              );
            });

          return {
            ...module,
            permissions: permissionsForModule,
          };
        })
        .filter((module) => module.permissions.length > 0),
    [normalizedQuery, selectedSet]
  );

  function toggle(permissionId) {
    const next = selectedSet.has(permissionId)
      ? selectedPermissions.filter((item) => item !== permissionId)
      : [...selectedPermissions, permissionId];
    onChange(normalizePermissions(next));
  }

  function toggleModuleAll(modulePermissions) {
    const ids = modulePermissions.map((item) => item.id);
    const allChecked = ids.every((id) => selectedSet.has(id));
    if (allChecked) {
      const removeSet = new Set(ids);
      onChange(normalizePermissions(selectedPermissions.filter((id) => !removeSet.has(id))));
    } else {
      onChange(normalizePermissions([...selectedPermissions, ...ids]));
    }
  }

  function setRoleDefaults() {
    onChange(getRolePresetPermissions(role));
  }

  function selectAllPermissions() {
    onChange(allPermissionIds);
  }

  function clearAll() {
    onChange([]);
  }

  return (
    <section className="permission-matrix">
      <div className="permission-matrix-header">
        <div>
          <span className="eyebrow">Access Control</span>
          <h4>{label}</h4>
          <p>
            {selectedPermissions.length} of {allPermissionIds.length} permissions granted across {moduleCount} modules.
          </p>
        </div>
        <div className="permission-matrix-actions">
          <button className="secondary-button" type="button" onClick={setRoleDefaults} disabled={disabled}>
            <RotateCcw size={15} /> Use {role} defaults
          </button>
          <button className="secondary-button" type="button" onClick={selectAllPermissions} disabled={disabled}>
            <CheckSquare size={15} /> Grant All
          </button>
          <button className="secondary-button" type="button" onClick={clearAll} disabled={disabled}>
            Clear All
          </button>
        </div>
      </div>

      <label className="field permission-search-field">
        <span>Search permissions</span>
        <div className="search-input-shell">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by module or action (e.g. fees, students, exams)"
          />
        </div>
      </label>

      <div className="permission-module-grid">
        {visibleModules.map((module) => {
          const allChecked = module.permissions.every((item) => item.checked);
          return (
            <article className="permission-module-card" key={module.key}>
              <div className="permission-module-head">
                <strong>{module.label}</strong>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span>
                    {module.permissions.filter((item) => item.checked).length}/{module.permissions.length}
                  </span>
                  <button
                    type="button"
                    className="permission-module-all-btn"
                    disabled={disabled}
                    onClick={() => toggleModuleAll(module.permissions)}
                  >
                    {allChecked ? "Uncheck all" : "Select all"}
                  </button>
                </div>
              </div>
              <div className="permission-option-list">
                {module.permissions.map((permission) => (
                  <label className="permission-option" key={permission.id}>
                    <input
                      checked={permission.checked}
                      disabled={disabled}
                      onChange={() => toggle(permission.id)}
                      type="checkbox"
                    />
                    <span>
                      <strong>{permission.actionLabel}</strong>
                      <small>{permission.id}</small>
                    </span>
                  </label>
                ))}
              </div>
            </article>
          );
        })}
        {visibleModules.length === 0 && <div className="empty-state">No permissions match this search.</div>}
      </div>
    </section>
  );
}

function Field({ label, value, onChange, type = "text", required, placeholder, minLength, maxLength }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        minLength={minLength}
        maxLength={maxLength}
        required={required}
      />
    </label>
  );
}

function createCreateState(defaultRole) {
  return {
    name: "",
    username: "",
    email: "",
    phone: "",
    password: "",
    studentAdmissionNo: "",
    role: defaultRole,
    permissions: getRolePresetPermissions(defaultRole),
    permissionMode: "custom",
  };
}

function createEditState(user = null) {
  if (!user) {
    return {
      name: "",
      username: "",
      email: "",
      phone: "",
      studentAdmissionNo: "",
      role: "student",
      status: "active",
      password: "",
      superadminPassword: "",
      permissions: getRolePresetPermissions("student"),
      permissionMode: "custom",
    };
  }

  return {
    name: user.name || "",
    username: user.username || "",
    email: user.email || "",
    phone: user.phone || "",
    studentAdmissionNo: user.studentAdmissionNo || user.linkedStudentAdmissionNo || "",
    role: user.role || "student",
    status: user.status || "active",
    password: "",
    superadminPassword: "",
    permissions: getEditablePermissions(user),
    permissionMode: "custom",
  };
}

function getEditablePermissions(user) {
  return normalizePermissions(
    user?.permissionMode === "custom" ? extractGranularPermissions(user.permissions) : getEffectivePermissions(user)
  );
}

function formatPermissionSummary(user) {
  const effectivePermissions = getEffectivePermissions(user);
  if (!effectivePermissions.length) return "No extra permissions assigned.";
  if (user.permissionMode === "custom") return `Custom access: ${effectivePermissions.length} permissions`;

  const preview = effectivePermissions
    .slice(0, 3)
    .map((permission) => getPermissionMeta(permission)?.label || permission)
    .join(", ");
  return `Role defaults: ${preview}${effectivePermissions.length > 3 ? "..." : ""}`;
}

function formatDateTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function UserAvatar({ user }) {
  return (
    <span className="user-list-avatar">
      {user?.profilePhotoUrl ? <img src={user.profilePhotoUrl} alt="" /> : <UserRound size={18} />}
    </span>
  );
}

export default UserManagementPage;
