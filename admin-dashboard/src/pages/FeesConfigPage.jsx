import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BellRing, Check, MessageCircle, Plus, Printer, Save, Trash2 } from "lucide-react";
import { erpAPI, feesAPI, studentsAPI } from "../api";
import AcademicYearSelect from "../components/AcademicYearSelect";
import { getCurrentAcademicYear } from "../utils/academicYear";
import { formatCurrency } from "../utils/feeReports";
import { canUseRole, getStoredUser } from "../permissions";
import { requireRolePassword } from "../utils/superadminGuard";

const feeManageTabs = [
  { id: "heads", label: "Fees Head" },
  { id: "groups", label: "Fees Group" },
  { id: "structure", label: "Fees Structure" },
  { id: "custom", label: "Custom Fee" },
  { id: "discount", label: "Fees Discount" },
  { id: "alert", label: "Fees Alert" },
];

const feeMonths = [
  "April",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
  "January",
  "February",
  "March",
];

function FeesConfigPage() {
  const { section = "heads" } = useParams();
  const navigate = useNavigate();
  const activeTab = feeManageTabs.some((t) => t.id === section) ? section : "heads";

  const currentUser = getStoredUser();
  const canManage = canUseRole(["fees.manage", "fees.create", "fees.edit"], currentUser);

  const [academicYear, setAcademicYear] = useState(getCurrentAcademicYear());
  const [students, setStudents] = useState([]);
  const [fees, setFees] = useState([]);
  const [classes, setClasses] = useState([]);
  const [configRecords, setConfigRecords] = useState([]);
  const [classStructures, setClassStructures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  // Fee Head Form
  const [headForm, setHeadForm] = useState({
    title: "",
    type: "EXAM",
    amount: "",
    applicableMonth: "",
  });

  // Fee Group Form
  const [groupForm, setGroupForm] = useState({
    title: "",
    headIds: [],
  });

  // Fee Structure Form
  const [structureForm, setStructureForm] = useState({
    className: "",
    schoolLabel: "Savvy Mother Toddler",
    defaultPlanType: "INSTALLMENTS",
    annualAmount: "",
    monthlyAmount: "",
    installment1: "",
    installment2: "",
    installment3: "",
    installment4: "",
    lateFeePerDay: "10",
    selectedHeadIds: [],
  });

  // Custom Fee Form
  const [customClass, setCustomClass] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [customFeeForm, setCustomFeeForm] = useState({
    label: "",
    type: "OTHER",
    amount: "",
    applicableMonth: "",
  });

  // Discount Form
  const [discountClass, setDiscountClass] = useState("");
  const [discountTargetMonth, setDiscountTargetMonth] = useState("__all_unpaid__");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [exemptLateFee, setExemptLateFee] = useState(true);

  // Alert Filter
  const [alertClass, setAlertClass] = useState("");

  const fetchAll = useCallback(async () => {
    const [studentsRes, feesRes, classesRes, cfgRes, structuresRes] = await Promise.all([
      studentsAPI.getAll(),
      feesAPI.getAll(),
      studentsAPI.getClasses().catch(() => ({ data: [] })),
      erpAPI.list("feesConfig").catch(() => ({ data: [] })),
      feesAPI.getStructures().catch(() => ({ data: [] })),
    ]);

    return {
      students: studentsRes.data || [],
      fees: feesRes.data || [],
      classes: classesRes.data || [],
      configRecords: cfgRes.data || [],
      classStructures: structuresRes.data || [],
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setStudents(data.students);
        setFees(data.fees);
        setClasses(data.classes);
        setConfigRecords(data.configRecords);
        setClassStructures(data.classStructures);
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(err.response?.data?.error || "Failed to load fee configuration.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchAll]);

  async function reloadData() {
    const data = await fetchAll();
    setStudents(data.students);
    setFees(data.fees);
    setClasses(data.classes);
    setConfigRecords(data.configRecords);
    setClassStructures(data.classStructures);
  }

  const classOptions = useMemo(() => {
    const set = new Set([...(classes || []), ...students.map((s) => s.className).filter(Boolean)]);
    return Array.from(set).sort((a, b) =>
      String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" })
    );
  }, [classes, students]);

  const heads = useMemo(
    () => configRecords.filter((r) => r.payload?.configType === "head"),
    [configRecords]
  );
  const groups = useMemo(
    () => configRecords.filter((r) => r.payload?.configType === "group"),
    [configRecords]
  );

  const planByStudentId = useMemo(() => {
    const map = new Map();
    for (const fee of fees) {
      if (fee.academicYear === academicYear) {
        map.set(String(fee.student), fee);
      }
    }
    return map;
  }, [academicYear, fees]);

  async function handleAddHead(event) {
    event.preventDefault();
    if (!headForm.title.trim() || !headForm.amount) return;
    try {
      setBusy(true);
      setError("");
      await erpAPI.create("feesConfig", {
        title: headForm.title.trim(),
        groupName: headForm.type,
        status: "Active",
        payload: {
          configType: "head",
          type: headForm.type,
          amount: Number(headForm.amount),
          applicableMonth: headForm.applicableMonth,
        },
      });
      setHeadForm({ title: "", type: "EXAM", amount: "", applicableMonth: "" });
      setStatusMessage("Fee head created.");
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to create fee head.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddGroup(event) {
    event.preventDefault();
    if (!groupForm.title.trim()) return;
    const pickedHeads = heads
      .filter((h) => groupForm.headIds.includes(h._id))
      .map((h) => ({ id: h._id, title: h.title, amount: Number(h.payload?.amount || 0) }));

    try {
      setBusy(true);
      setError("");
      await erpAPI.create("feesConfig", {
        title: groupForm.title.trim(),
        status: "Active",
        payload: {
          configType: "group",
          heads: pickedHeads,
        },
      });
      setGroupForm({ title: "", headIds: [] });
      setStatusMessage("Fee group created.");
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to create fee group.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteConfig(id) {
    try {
      setBusy(true);
      await erpAPI.remove("feesConfig", id);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to delete configuration.");
    } finally {
      setBusy(false);
    }
  }

  const structureClassOptions = useMemo(() => {
    const set = new Set([
      ...classStructures.map((s) => s.className).filter(Boolean),
      ...classOptions,
    ]);
    return Array.from(set);
  }, [classOptions, classStructures]);

  function loadClassStructureIntoForm(targetClassName) {
    const match = classStructures.find(
      (s) => String(s.className || "").toLowerCase() === String(targetClassName || "").toLowerCase()
    );
    if (!match) {
      setStructureForm((prev) => ({
        ...prev,
        className: targetClassName,
      }));
      return;
    }

    const inst = match.installments || [0, 0, 0, 0];
    setStructureForm((prev) => ({
      ...prev,
      className: targetClassName || match.className,
      schoolLabel: match.schoolLabel || "School",
      defaultPlanType: match.defaultPlanType || "INSTALLMENTS",
      annualAmount: String(match.annualAmount || ""),
      monthlyAmount: String(match.monthlyAmount || ""),
      installment1: String(inst[0] || ""),
      installment2: String(inst[1] || ""),
      installment3: String(inst[2] || ""),
      installment4: String(inst[3] || ""),
      lateFeePerDay: String(match.lateFeeAmount || 10),
    }));
  }

  async function handleApplyStructure(event) {
    event.preventDefault();
    if (!structureForm.className) {
      setError("Select a Class first.");
      return;
    }
    const allowed = await requireRolePassword("save and apply class fee structure", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    const pickedHeads = heads
      .filter((h) => structureForm.selectedHeadIds.includes(h._id))
      .map((h) => ({
        title: h.title,
        type: h.payload?.type || "OTHER",
        amount: Number(h.payload?.amount || 0),
        applicableMonth:
          h.payload?.applicableMonth || (h.payload?.type === "EXAM" ? "September" : ""),
      }));

    try {
      setBusy(true);
      setError("");
      const res = await feesAPI.saveStructure({
        className: structureForm.className,
        schoolLabel: structureForm.schoolLabel,
        defaultPlanType: structureForm.defaultPlanType,
        annualAmount: Number(structureForm.annualAmount || 0),
        monthlyAmount: Number(structureForm.monthlyAmount || 0),
        installments: [
          Number(structureForm.installment1 || 0),
          Number(structureForm.installment2 || 0),
          Number(structureForm.installment3 || 0),
          Number(structureForm.installment4 || 0),
        ],
        lateFeeAmount: Number(structureForm.lateFeePerDay || 10),
        extraHeads: pickedHeads,
        academicYear,
        applyToExisting: true,
      });

      const sync = res.data?.syncSummary || {};
      setStatusMessage(
        `Saved ${structureForm.className} structure (${structureForm.defaultPlanType}). Synced ${sync.created || 0} new & ${sync.updated || 0} existing student plans${sync.skippedPaid ? ` (${sync.skippedPaid} paid kept unchanged)` : ""}.`
      );
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to apply fee structure.");
    } finally {
      setBusy(false);
    }
  }

  async function handleInitializeAllClasses() {
    const allowed = await requireRolePassword("initialize fee plans for all missing students", [
      "superadmin",
      "accountant",
    ]);
    if (!allowed) return;

    try {
      setBusy(true);
      setError("");
      const res = await feesAPI.initializeAll({ academicYear });
      setStatusMessage(
        `Initialized fee plans early for ${academicYear}: ${res.data?.createdCount || 0} missing student plans created.`
      );
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to initialize fee plans.");
    } finally {
      setBusy(false);
    }
  }

  const customStudentsPool = useMemo(() => {
    return customClass ? students.filter((s) => s.className === customClass) : students;
  }, [customClass, students]);

  async function handleAssignCustomFee(event) {
    event.preventDefault();
    if (selectedStudentIds.length === 0) {
      setError("Check at least one student.");
      return;
    }
    const allowed = await requireRolePassword("assign custom fee", ["superadmin", "accountant"]);
    if (!allowed) return;

    try {
      setBusy(true);
      setError("");
      for (const sid of selectedStudentIds) {
        await feesAPI.addItem({
          studentId: sid,
          academicYear,
          label: customFeeForm.label.trim(),
          type: customFeeForm.type,
          amount: Number(customFeeForm.amount),
          applicableMonth: customFeeForm.applicableMonth || "",
        });
      }
      setSelectedStudentIds([]);
      setCustomFeeForm({ label: "", type: "OTHER", amount: "", applicableMonth: "" });
      setStatusMessage(`Custom fee allocated to ${selectedStudentIds.length} students.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to assign custom fee.");
    } finally {
      setBusy(false);
    }
  }

  const discountStudentsPool = useMemo(() => {
    return (discountClass ? students.filter((s) => s.className === discountClass) : students).filter(
      (s) => planByStudentId.has(String(s._id))
    );
  }, [discountClass, planByStudentId, students]);

  async function handleApplyBulkDiscount(event) {
    event.preventDefault();
    if (selectedStudentIds.length === 0) {
      setError("Select at least one student with an active fee plan.");
      return;
    }
    const allowed = await requireRolePassword("apply bulk discount", ["superadmin", "accountant"]);
    if (!allowed) return;

    try {
      setBusy(true);
      setError("");

      for (const sid of selectedStudentIds) {
        const plan = planByStudentId.get(String(sid));
        if (!plan) continue;

        const targets = [];
        for (const item of plan.items || []) {
          if (item.mode === "MONTHLY") {
            for (const m of item.months || []) {
              if (m.status === "Paid") continue;
              if (
                discountTargetMonth === "__all_unpaid__" ||
                m.name === discountTargetMonth
              ) {
                targets.push({ kind: "MONTH", itemId: item._id, monthName: m.name });
              }
            }
          }
        }

        if (targets.length > 0) {
          await feesAPI.updateExemptions(plan._id, {
            targets,
            concessionAmount: Number(discountAmount || 0),
            includeLateFees: !exemptLateFee,
          });
        }
      }

      setSelectedStudentIds([]);
      setStatusMessage(`Updated discounts/exemptions for selected students.`);
      await reloadData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to apply discounts.");
    } finally {
      setBusy(false);
    }
  }

  const defaulters = useMemo(() => {
    return students
      .map((s) => {
        const plan = planByStudentId.get(String(s._id));
        const dueAmount = Number(plan?.dueAmount || 0);
        return { student: s, plan, dueAmount };
      })
      .filter((row) => row.dueAmount > 0)
      .filter((row) => !alertClass || row.student.className === alertClass)
      .sort((a, b) => b.dueAmount - a.dueAmount);
  }, [alertClass, planByStudentId, students]);

  async function handleSendFeeAlertBroadcast(row) {
    try {
      setBusy(true);
      await erpAPI.create("communication", {
        title: `Fee Reminder: ${row.student.name} (${formatCurrency(row.dueAmount)})`,
        groupName: row.student.className || "All",
        status: "Sent",
        note: `Dear Parent, pending school fee for ${row.student.name} (${academicYear}) is ${formatCurrency(
          row.dueAmount
        )}. Please clear dues at the earliest.`,
        payload: {
          studentId: row.student._id,
          mobileNo: row.student.mobileNo || "",
          dueAmount: row.dueAmount,
        },
      });
      setStatusMessage(`Fee alert logged for ${row.student.name}.`);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to log fee alert.");
    } finally {
      setBusy(false);
    }
  }

  function toggleStudentSelection(id) {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <div className="erp-tools-shell">
      <div className="fees-page-top">
        <div className="erp-tools-tabs" style={{ flex: 1 }}>
          {feeManageTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`erp-tool-tab ${activeTab === tab.id ? "active" : ""}`}
              onClick={() => {
                setSelectedStudentIds([]);
                setStatusMessage("");
                setError("");
                navigate(`/fees/manage/${tab.id}`);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <AcademicYearSelect
          className="fees-year-picker"
          value={academicYear}
          onChange={setAcademicYear}
        />
      </div>

      {error && <div className="inline-alert">{error}</div>}
      {statusMessage && <div className="inline-success">{statusMessage}</div>}

      {activeTab === "heads" && (
        <div className="erp-stack">
          {canManage && (
            <section className="fees-search-card">
              <form className="erp-inline-form" onSubmit={handleAddHead}>
                <label className="fees-light-field">
                  <span>Fee Head Name</span>
                  <input
                    type="text"
                    required
                    value={headForm.title}
                    onChange={(e) =>
                      setHeadForm((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="e.g. QUARTERLY EXAM FEE"
                  />
                </label>
                <label className="fees-light-field">
                  <span>Category / Type</span>
                  <select
                    value={headForm.type}
                    onChange={(e) =>
                      setHeadForm((prev) => ({ ...prev, type: e.target.value }))
                    }
                  >
                    <option value="TUITION">TUITION</option>
                    <option value="EXAM">EXAM</option>
                    <option value="ACTIVITY">ACTIVITY</option>
                    <option value="OTHER">OTHER</option>
                  </select>
                </label>
                <label className="fees-light-field">
                  <span>Default Amount (₹)</span>
                  <input
                    type="number"
                    min="1"
                    required
                    value={headForm.amount}
                    onChange={(e) =>
                      setHeadForm((prev) => ({ ...prev, amount: e.target.value }))
                    }
                    placeholder="e.g. 350"
                  />
                </label>
                <label className="fees-light-field">
                  <span>Due Month</span>
                  <select
                    value={headForm.applicableMonth}
                    onChange={(e) =>
                      setHeadForm((prev) => ({ ...prev, applicableMonth: e.target.value }))
                    }
                  >
                    <option value="">Any / Optional</option>
                    {feeMonths.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" className="fees-purple-btn" disabled={busy}>
                  <Plus size={14} /> Add Fee Head
                </button>
              </form>
            </section>
          )}

          <section className="fees-results-card">
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Fee Head</th>
                    <th>Type</th>
                    <th>Default Amount</th>
                    <th>Due Month</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {heads.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="collect-empty-cell">
                        No reusable fee heads saved yet.
                      </td>
                    </tr>
                  ) : (
                    heads.map((h) => (
                      <tr key={h._id}>
                        <td className="fees-cell-strong">{h.title}</td>
                        <td>{h.payload?.type || "OTHER"}</td>
                        <td>{formatCurrency(h.payload?.amount || 0)}</td>
                        <td>{h.payload?.applicableMonth || "-"}</td>
                        <td>
                          {canManage && (
                            <button
                              type="button"
                              className="collect-row-revert-btn"
                              onClick={() => handleDeleteConfig(h._id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === "groups" && (
        <div className="erp-stack">
          {canManage && (
            <section className="fees-search-card">
              <form className="erp-stack" onSubmit={handleAddGroup}>
                <label className="fees-light-field" style={{ maxWidth: 360 }}>
                  <span>Fee Group Name</span>
                  <input
                    type="text"
                    required
                    value={groupForm.title}
                    onChange={(e) =>
                      setGroupForm((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="e.g. Primary Package (1st to 5th)"
                  />
                </label>

                <div className="erp-checkbox-grid">
                  {heads.map((h) => (
                    <label key={h._id} className="collect-check-label">
                      <input
                        type="checkbox"
                        checked={groupForm.headIds.includes(h._id)}
                        onChange={() =>
                          setGroupForm((prev) => ({
                            ...prev,
                            headIds: prev.headIds.includes(h._id)
                              ? prev.headIds.filter((id) => id !== h._id)
                              : [...prev.headIds, h._id],
                          }))
                        }
                      />
                      <span>
                        {h.title} (₹{h.payload?.amount || 0})
                      </span>
                    </label>
                  ))}
                </div>

                <div>
                  <button type="submit" className="fees-purple-btn" disabled={busy}>
                    <Plus size={14} /> Save Fee Group
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="fees-results-card">
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Fee Group</th>
                    <th>Included Heads</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="collect-empty-cell">
                        No fee groups created yet.
                      </td>
                    </tr>
                  ) : (
                    groups.map((g) => (
                      <tr key={g._id}>
                        <td className="fees-cell-strong">{g.title}</td>
                        <td>
                          {(g.payload?.heads || [])
                            .map((h) => `${h.title} (₹${h.amount})`)
                            .join(", ") || "-"}
                        </td>
                        <td>
                          {canManage && (
                            <button
                              type="button"
                              className="collect-row-revert-btn"
                              onClick={() => handleDeleteConfig(g._id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === "structure" && (
        <div className="erp-stack">
          <section className="fees-search-card">
            <form className="erp-stack" onSubmit={handleApplyStructure}>
              <div className="erp-card-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <h3>Pre-Configured Class Fee Structure ({academicYear})</h3>
                {canManage && (
                  <button
                    type="button"
                    className="fees-purple-btn"
                    disabled={busy}
                    onClick={handleInitializeAllClasses}
                  >
                    <Check size={14} /> Auto-Create Missing Plans ({academicYear})
                  </button>
                )}
              </div>
              <p style={{ margin: 0, fontSize: 13, color: "#475569" }}>
                All classes are pre-configured with <strong>Yearly</strong>, <strong>Monthly (10 Months)</strong>, and{" "}
                <strong>4 Installments (July–October)</strong> schedules so every new admission and existing student
                automatically receives fees without manual entry. Edit any class below to update &amp; sync.
              </p>

              <div className="erp-filter-bar">
                <label className="fees-light-field">
                  <span>Class *</span>
                  <select
                    required
                    value={structureForm.className}
                    onChange={(e) => loadClassStructureIntoForm(e.target.value)}
                  >
                    <option value="">Select Class</option>
                    {structureClassOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fees-light-field">
                  <span>Default Fee Mode</span>
                  <select
                    value={structureForm.defaultPlanType}
                    onChange={(e) =>
                      setStructureForm((prev) => ({ ...prev, defaultPlanType: e.target.value }))
                    }
                  >
                    <option value="INSTALLMENTS">4 Installments (Jul–Oct)</option>
                    <option value="MONTHLY">Monthly (10 Months)</option>
                    <option value="YEARLY">Yearly / Annual</option>
                  </select>
                </label>

                <label className="fees-light-field">
                  <span>Yearly / Annual Fee (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={structureForm.annualAmount}
                    onChange={(e) =>
                      setStructureForm((prev) => ({ ...prev, annualAmount: e.target.value }))
                    }
                    placeholder="e.g. 35500"
                  />
                </label>

                <label className="fees-light-field">
                  <span>Monthly Tuition (10m, ₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={structureForm.monthlyAmount}
                    onChange={(e) =>
                      setStructureForm((prev) => ({ ...prev, monthlyAmount: e.target.value }))
                    }
                    placeholder="e.g. 3550"
                  />
                </label>
              </div>

              <div className="erp-filter-bar">
                <label className="fees-light-field">
                  <span>1st Installment (July, ₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={structureForm.installment1}
                    onChange={(e) =>
                      setStructureForm((prev) => ({ ...prev, installment1: e.target.value }))
                    }
                    placeholder="e.g. 13000"
                  />
                </label>
                <label className="fees-light-field">
                  <span>2nd Installment (Aug, ₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={structureForm.installment2}
                    onChange={(e) =>
                      setStructureForm((prev) => ({ ...prev, installment2: e.target.value }))
                    }
                    placeholder="e.g. 7500"
                  />
                </label>
                <label className="fees-light-field">
                  <span>3rd Installment (Sep, ₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={structureForm.installment3}
                    onChange={(e) =>
                      setStructureForm((prev) => ({ ...prev, installment3: e.target.value }))
                    }
                    placeholder="e.g. 7500"
                  />
                </label>
                <label className="fees-light-field">
                  <span>4th Installment (Oct, ₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={structureForm.installment4}
                    onChange={(e) =>
                      setStructureForm((prev) => ({ ...prev, installment4: e.target.value }))
                    }
                    placeholder="e.g. 7500"
                  />
                </label>
                <label className="fees-light-field">
                  <span>Late Fee / Day (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={structureForm.lateFeePerDay}
                    onChange={(e) =>
                      setStructureForm((prev) => ({ ...prev, lateFeePerDay: e.target.value }))
                    }
                  />
                </label>
              </div>

              <div>
                <strong style={{ fontSize: 13, color: "#334155", display: "block", marginBottom: 8 }}>
                  Include Additional Fee Heads:
                </strong>
                <div className="erp-checkbox-grid">
                  {heads.map((h) => (
                    <label key={h._id} className="collect-check-label">
                      <input
                        type="checkbox"
                        checked={structureForm.selectedHeadIds.includes(h._id)}
                        onChange={() =>
                          setStructureForm((prev) => ({
                            ...prev,
                            selectedHeadIds: prev.selectedHeadIds.includes(h._id)
                              ? prev.selectedHeadIds.filter((id) => id !== h._id)
                              : [...prev.selectedHeadIds, h._id],
                          }))
                        }
                      />
                      <span>
                        {h.title} (₹{h.payload?.amount || 0})
                      </span>
                    </label>
                  ))}
                  {heads.length === 0 && (
                    <span className="erp-muted-tag">
                      Add heads in the &quot;Fees Head&quot; tab to attach Exam/Other heads automatically.
                    </span>
                  )}
                </div>
              </div>

              {canManage && (
                <div>
                  <button type="submit" className="fees-purple-btn" disabled={busy}>
                    <Save size={14} /> {busy ? "Saving..." : "Save Structure & Sync Class"}
                  </button>
                </div>
              )}
            </form>
          </section>

          <section className="fees-results-card">
            <div className="erp-card-head" style={{ marginBottom: 10 }}>
              <h3>School Fee Schedule Master (Monthly, Yearly &amp; All 4 Installments)</h3>
            </div>
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>School</th>
                    <th>Class</th>
                    <th>Default Mode</th>
                    <th>Yearly</th>
                    <th>Monthly (10m)</th>
                    <th>1st Inst (Jul)</th>
                    <th>2nd Inst (Aug)</th>
                    <th>3rd Inst (Sep)</th>
                    <th>4th Inst (Oct)</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {classStructures.map((row) => (
                    <tr key={row.className}>
                      <td>{row.schoolLabel}</td>
                      <td><strong>{row.className}</strong></td>
                      <td>
                        <span className="status-badge neutral">{row.defaultPlanType}</span>
                      </td>
                      <td>{formatCurrency(row.annualAmount)}</td>
                      <td>{formatCurrency(row.monthlyAmount)}</td>
                      <td>{formatCurrency(row.installments?.[0] || 0)}</td>
                      <td>{formatCurrency(row.installments?.[1] || 0)}</td>
                      <td>{formatCurrency(row.installments?.[2] || 0)}</td>
                      <td>{formatCurrency(row.installments?.[3] || 0)}</td>
                      <td>
                        <button
                          type="button"
                          className="fees-collect-link"
                          onClick={() => loadClassStructureIntoForm(row.className)}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === "custom" && (
        <div className="erp-stack">
          <section className="fees-search-card">
            <form className="erp-stack" onSubmit={handleAssignCustomFee}>
              <div className="erp-filter-bar">
                <label className="fees-light-field">
                  <span>Filter Class</span>
                  <select
                    value={customClass}
                    onChange={(e) => {
                      setCustomClass(e.target.value);
                      setSelectedStudentIds([]);
                    }}
                  >
                    <option value="">All Classes</option>
                    {classOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="fees-light-field">
                  <span>Fee Name *</span>
                  <input
                    type="text"
                    required
                    value={customFeeForm.label}
                    onChange={(e) =>
                      setCustomFeeForm((prev) => ({ ...prev, label: e.target.value }))
                    }
                    placeholder="e.g. PICNIC FEE / ANNUAL DAY"
                  />
                </label>
                <label className="fees-light-field">
                  <span>Type</span>
                  <select
                    value={customFeeForm.type}
                    onChange={(e) =>
                      setCustomFeeForm((prev) => ({ ...prev, type: e.target.value }))
                    }
                  >
                    <option value="OTHER">OTHER</option>
                    <option value="EXAM">EXAM</option>
                    <option value="ACTIVITY">ACTIVITY</option>
                  </select>
                </label>
                <label className="fees-light-field">
                  <span>Amount (₹) *</span>
                  <input
                    type="number"
                    min="1"
                    required
                    value={customFeeForm.amount}
                    onChange={(e) =>
                      setCustomFeeForm((prev) => ({ ...prev, amount: e.target.value }))
                    }
                  />
                </label>
                <label className="fees-light-field">
                  <span>Due Month</span>
                  <select
                    value={customFeeForm.applicableMonth}
                    required={customFeeForm.type === "EXAM"}
                    onChange={(e) =>
                      setCustomFeeForm((prev) => ({
                        ...prev,
                        applicableMonth: e.target.value,
                      }))
                    }
                  >
                    <option value="">Optional</option>
                    {feeMonths.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                {canManage && (
                  <button type="submit" className="fees-purple-btn" disabled={busy}>
                    <Plus size={14} /> Allocate to Selected ({selectedStudentIds.length})
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="fees-results-card">
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        checked={
                          customStudentsPool.length > 0 &&
                          selectedStudentIds.length === customStudentsPool.length
                        }
                        onChange={() =>
                          setSelectedStudentIds(
                            selectedStudentIds.length === customStudentsPool.length
                              ? []
                              : customStudentsPool.map((s) => s._id)
                          )
                        }
                      />
                    </th>
                    <th>Adm No</th>
                    <th>Student Name</th>
                    <th>Class</th>
                    <th>Father Name</th>
                  </tr>
                </thead>
                <tbody>
                  {customStudentsPool.map((s) => (
                    <tr key={s._id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedStudentIds.includes(s._id)}
                          onChange={() => toggleStudentSelection(s._id)}
                        />
                      </td>
                      <td>{s.admissionNo || "-"}</td>
                      <td className="fees-cell-strong">{s.name}</td>
                      <td>
                        {s.className} {s.section ? `(${s.section})` : ""}
                      </td>
                      <td>{s.fatherName || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === "discount" && (
        <div className="erp-stack">
          <section className="fees-search-card">
            <form className="erp-stack" onSubmit={handleApplyBulkDiscount}>
              <div className="erp-filter-bar">
                <label className="fees-light-field">
                  <span>Filter Class</span>
                  <select
                    value={discountClass}
                    onChange={(e) => {
                      setDiscountClass(e.target.value);
                      setSelectedStudentIds([]);
                    }}
                  >
                    <option value="">All Classes</option>
                    {classOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fees-light-field">
                  <span>Apply To</span>
                  <select
                    value={discountTargetMonth}
                    onChange={(e) => setDiscountTargetMonth(e.target.value)}
                  >
                    <option value="__all_unpaid__">All Unpaid Tuition Months</option>
                    {feeMonths.map((m) => (
                      <option key={m} value={m}>
                        {m} Only
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fees-light-field">
                  <span>Monthly Discount (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                  />
                </label>

                <label className="collect-check-label">
                  <input
                    type="checkbox"
                    checked={exemptLateFee}
                    onChange={(e) => setExemptLateFee(e.target.checked)}
                  />
                  <span>Exempt Late Fee</span>
                </label>

                {canManage && (
                  <button type="submit" className="fees-purple-btn" disabled={busy}>
                    <Save size={14} /> Apply Discount ({selectedStudentIds.length})
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="fees-results-card">
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        checked={
                          discountStudentsPool.length > 0 &&
                          selectedStudentIds.length === discountStudentsPool.length
                        }
                        onChange={() =>
                          setSelectedStudentIds(
                            selectedStudentIds.length === discountStudentsPool.length
                              ? []
                              : discountStudentsPool.map((s) => s._id)
                          )
                        }
                      />
                    </th>
                    <th>Student Name</th>
                    <th>Class</th>
                    <th>Total Fee</th>
                    <th>Due Amount</th>
                    <th>Open Ledger</th>
                  </tr>
                </thead>
                <tbody>
                  {discountStudentsPool.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="collect-empty-cell">
                        No students with fee plans in {academicYear}.
                      </td>
                    </tr>
                  ) : (
                    discountStudentsPool.map((s) => {
                      const plan = planByStudentId.get(String(s._id));
                      return (
                        <tr key={s._id}>
                          <td>
                            <input
                              type="checkbox"
                              checked={selectedStudentIds.includes(s._id)}
                              onChange={() => toggleStudentSelection(s._id)}
                            />
                          </td>
                          <td className="fees-cell-strong">{s.name}</td>
                          <td>{s.className}</td>
                          <td>{formatCurrency(plan?.totalFee || 0)}</td>
                          <td className="collect-text-red">
                            {formatCurrency(plan?.dueAmount || 0)}
                          </td>
                          <td>
                            <Link
                              className="fees-collect-pill"
                              to={`/fees/${s._id}/${academicYear}`}
                            >
                              Collect / Edit
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === "alert" && (
        <div className="erp-stack">
          <section className="fees-search-card">
            <div className="erp-filter-bar">
              <label className="fees-light-field" style={{ maxWidth: 260 }}>
                <span>Filter by Class</span>
                <select
                  value={alertClass}
                  onChange={(e) => setAlertClass(e.target.value)}
                >
                  <option value="">All Classes</option>
                  {classOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#b91c1c" }}>
                Total Overdue: {formatCurrency(defaulters.reduce((s, r) => s + r.dueAmount, 0))} (
                {defaulters.length} students)
              </div>
              <button
                type="button"
                className="secondary-button no-print"
                onClick={() => window.print()}
              >
                <Printer size={14} /> Print Defaulters Sheet
              </button>
            </div>
          </section>

          <section className="fees-results-card">
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Adm No</th>
                    <th>Student Name</th>
                    <th>Class</th>
                    <th>Mobile No</th>
                    <th>Paid</th>
                    <th>Due Balance</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="collect-empty-cell">
                        Loading fee defaulters...
                      </td>
                    </tr>
                  ) : defaulters.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="collect-empty-cell">
                        All fee accounts are clear for {academicYear}.
                      </td>
                    </tr>
                  ) : (
                    defaulters.map(({ student, plan, dueAmount }) => {
                      const phone = String(student.mobileNo || student.mobile || "").replace(
                        /\D/g,
                        ""
                      );
                      const waUrl = phone
                        ? `https://wa.me/91${phone.slice(-10)}?text=${encodeURIComponent(
                            `Dear Parent, fee due for ${student.name} (${student.className}) for ${academicYear} is Rs. ${dueAmount}. Please pay at school office or portal.`
                          )}`
                        : "";

                      return (
                        <tr key={student._id}>
                          <td>{student.admissionNo || "-"}</td>
                          <td className="fees-cell-strong">{student.name}</td>
                          <td>
                            {student.className} {student.section ? `(${student.section})` : ""}
                          </td>
                          <td>{student.mobileNo || "-"}</td>
                          <td>{formatCurrency(plan?.paidAmount || 0)}</td>
                          <td className="collect-text-red">{formatCurrency(dueAmount)}</td>
                          <td>
                            <div className="collect-row-actions">
                              <Link
                                className="fees-collect-pill"
                                to={`/fees/${student._id}/${academicYear}`}
                              >
                                Collect
                              </Link>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="collect-row-pay-btn"
                                  style={{ textDecoration: "none" }}
                                >
                                  <MessageCircle size={13} /> WhatsApp
                                </a>
                              )}
                              <button
                                type="button"
                                className="fees-purple-btn"
                                disabled={busy}
                                onClick={() =>
                                  handleSendFeeAlertBroadcast({ student, dueAmount })
                                }
                              >
                                <BellRing size={13} /> Alert
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default FeesConfigPage;
