import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Edit3, Printer, Trash2, Upload, X } from "lucide-react";
import { erpAPI, uploadsAPI } from "../api";
import { canUseRole, getStoredUser } from "../permissions";
import { formatCurrency } from "../utils/feeReports";
import { resolveMediaUrl } from "../utils/branding";

const expenseTabs = [
  { id: "add", label: "Add Expense" },
  { id: "heads", label: "Expense Head" },
  { id: "subheads", label: "Expense Subhead" },
];

const paymentModes = ["Cash", "Online", "UPI", "Bank Transfer", "Cheque"];

function ExpensesManagerPage() {
  const { tab = "add" } = useParams();
  const navigate = useNavigate();
  const activeTab = expenseTabs.some((t) => t.id === tab) ? tab : "add";

  const currentUser = getStoredUser();
  const canManage = canUseRole(["fees.manage"], currentUser);

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [searchText, setSearchText] = useState("");
  const [voucherPreview, setVoucherPreview] = useState(null);

  // Add/Edit Expense
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [expenseForm, setExpenseForm] = useState({
    headTitle: "",
    subheadTitle: "",
    paymentMode: "Cash",
    name: "",
    invoiceNo: "",
    date: new Date().toISOString().slice(0, 10),
    amount: "",
    attachmentUrl: "",
    description: "",
  });

  // Add/Edit Head
  const [editingHeadId, setEditingHeadId] = useState(null);
  const [headForm, setHeadForm] = useState({ title: "", description: "" });

  // Add/Edit Subhead
  const [editingSubheadId, setEditingSubheadId] = useState(null);
  const [subheadForm, setSubheadForm] = useState({
    parentHead: "",
    title: "",
    description: "",
  });

  const fetchExpenses = useCallback(async () => {
    const res = await erpAPI.list("expenses");
    return res.data || [];
  }, []);

  useEffect(() => {
    let active = true;
    fetchExpenses()
      .then((list) => {
        if (!active) return;
        setRecords(list);
        setError("");
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        setError(err.response?.data?.error || "Failed to load expense records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchExpenses]);

  async function reload() {
    const list = await fetchExpenses();
    setRecords(list);
  }

  const heads = useMemo(
    () => records.filter((r) => r.payload?.entryType === "head"),
    [records]
  );

  const subheads = useMemo(
    () => records.filter((r) => r.payload?.entryType === "subhead"),
    [records]
  );

  const expenses = useMemo(() => {
    const raw = records.filter(
      (r) => !r.payload?.entryType || r.payload?.entryType === "expense"
    );
    const term = searchText.trim().toLowerCase();
    if (!term) return raw;
    return raw.filter((r) =>
      [
        r.title,
        r.referenceNo,
        r.groupName,
        r.payload?.subheadTitle,
        r.payload?.invoiceNo,
        r.payload?.paymentMode,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term))
    );
  }, [records, searchText]);

  const filteredSubheadsForSelectedHead = useMemo(() => {
    if (!expenseForm.headTitle) return subheads;
    return subheads.filter(
      (s) =>
        String(s.groupName || s.payload?.parentHead || "") ===
        expenseForm.headTitle
    );
  }, [expenseForm.headTitle, subheads]);

  const totalExpense = useMemo(
    () =>
      expenses.reduce(
        (sum, r) => sum + Number(r.payload?.amount || 0),
        0
      ),
    [expenses]
  );

  async function handleAttachmentUpload(file) {
    if (!file) return;
    try {
      setSaving(true);
      const res = await uploadsAPI.image(file);
      const url = res.data?.url || res.data?.fileUrl || res.data?.path;
      if (url) {
        setExpenseForm((p) => ({ ...p, attachmentUrl: url }));
        setStatusMessage("Document attached.");
      }
    } catch (err) {
      setError(err.response?.data?.error || "Failed to upload document.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveExpense(event) {
    event.preventDefault();
    if (!expenseForm.headTitle || !expenseForm.name.trim() || !expenseForm.amount) {
      setError("Expense Head, Name, and Amount are required.");
      return;
    }

    const voucherNo = String(800 + expenses.length + 1);
    const payload = {
      title: expenseForm.name.trim(),
      groupName: expenseForm.headTitle,
      referenceNo: editingExpenseId
        ? expenses.find((e) => e._id === editingExpenseId)?.referenceNo || voucherNo
        : voucherNo,
      status: "Paid",
      note: expenseForm.description.trim(),
      payload: {
        entryType: "expense",
        headTitle: expenseForm.headTitle,
        subheadTitle: expenseForm.subheadTitle,
        paymentMode: expenseForm.paymentMode,
        invoiceNo: expenseForm.invoiceNo.trim(),
        date: expenseForm.date,
        amount: Number(expenseForm.amount),
        attachmentUrl: expenseForm.attachmentUrl,
      },
    };

    try {
      setSaving(true);
      setError("");
      if (editingExpenseId) {
        await erpAPI.update("expenses", editingExpenseId, payload);
        setEditingExpenseId(null);
        setStatusMessage("Expense updated.");
      } else {
        await erpAPI.create("expenses", payload);
        setStatusMessage("Expense saved.");
      }
      setExpenseForm({
        headTitle: "",
        subheadTitle: "",
        paymentMode: "Cash",
        name: "",
        invoiceNo: "",
        date: new Date().toISOString().slice(0, 10),
        amount: "",
        attachmentUrl: "",
        description: "",
      });
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save expense.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveHead(event) {
    event.preventDefault();
    if (!headForm.title.trim()) return;
    const payload = {
      title: headForm.title.trim().toUpperCase(),
      status: "Active",
      note: headForm.description.trim(),
      payload: { entryType: "head" },
    };

    try {
      setSaving(true);
      setError("");
      if (editingHeadId) {
        await erpAPI.update("expenses", editingHeadId, payload);
        setEditingHeadId(null);
        setStatusMessage("Expense head updated.");
      } else {
        await erpAPI.create("expenses", payload);
        setStatusMessage("Expense head added.");
      }
      setHeadForm({ title: "", description: "" });
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save expense head.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSubhead(event) {
    event.preventDefault();
    if (!subheadForm.parentHead || !subheadForm.title.trim()) return;
    const payload = {
      title: subheadForm.title.trim().toUpperCase(),
      groupName: subheadForm.parentHead,
      status: "Active",
      note: subheadForm.description.trim(),
      payload: {
        entryType: "subhead",
        parentHead: subheadForm.parentHead,
      },
    };

    try {
      setSaving(true);
      setError("");
      if (editingSubheadId) {
        await erpAPI.update("expenses", editingSubheadId, payload);
        setEditingSubheadId(null);
        setStatusMessage("Expense subhead updated.");
      } else {
        await erpAPI.create("expenses", payload);
        setStatusMessage("Expense subhead added.");
      }
      setSubheadForm({ parentHead: "", title: "", description: "" });
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save subhead.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRecord(id) {
    try {
      setSaving(true);
      await erpAPI.remove("expenses", id);
      await reload();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to delete entry.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="erp-tools-shell">
      <div className="fees-page-top no-print">
        <div className="erp-tools-tabs">
          {expenseTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`erp-tool-tab ${activeTab === t.id ? "active" : ""}`}
              onClick={() => {
                setError("");
                setStatusMessage("");
                navigate(`/expenses/${t.id}`);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ color: "#0f2744", fontWeight: 700, fontSize: 14 }}>
          Total Expenses: {formatCurrency(totalExpense)}
        </div>
      </div>

      {error && <div className="inline-alert no-print">{error}</div>}
      {statusMessage && <div className="inline-success no-print">{statusMessage}</div>}

      {activeTab === "add" && (
        <div className="erp-split-two-col">
          <section className="fees-search-card no-print">
            <h3 className="erp-card-title">
              {editingExpenseId ? "Edit Expense" : "Add Expense"}
            </h3>
            <form className="erp-stack" onSubmit={handleSaveExpense}>
              <label className="fees-light-field">
                <span>
                  Expense Head <em>*</em>
                </span>
                <select
                  required
                  value={expenseForm.headTitle}
                  onChange={(e) =>
                    setExpenseForm((p) => ({
                      ...p,
                      headTitle: e.target.value,
                      subheadTitle: "",
                    }))
                  }
                >
                  <option value="">Select</option>
                  {heads.map((h) => (
                    <option key={h._id} value={h.title}>
                      {h.title}
                    </option>
                  ))}
                  {!heads.length && (
                    <>
                      <option value="FUEL">FUEL</option>
                      <option value="STATIONARY">STATIONARY</option>
                      <option value="PRINTING / OFFICE">PRINTING / OFFICE</option>
                      <option value="REPAIR">REPAIR</option>
                      <option value="SALARY">SALARY</option>
                      <option value="ELECTRICITY BILL">ELECTRICITY BILL</option>
                      <option value="MISCELLANEOUS MAIN">MISCELLANEOUS MAIN</option>
                    </>
                  )}
                </select>
              </label>

              <label className="fees-light-field">
                <span>Expense Sub Head</span>
                <select
                  value={expenseForm.subheadTitle}
                  onChange={(e) =>
                    setExpenseForm((p) => ({ ...p, subheadTitle: e.target.value }))
                  }
                >
                  <option value="">Select</option>
                  {filteredSubheadsForSelectedHead.map((s) => (
                    <option key={s._id} value={s.title}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="fees-light-field">
                <span>Payment Mode</span>
                <select
                  value={expenseForm.paymentMode}
                  onChange={(e) =>
                    setExpenseForm((p) => ({ ...p, paymentMode: e.target.value }))
                  }
                >
                  {paymentModes.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="fees-light-field">
                <span>
                  Name <em>*</em>
                </span>
                <input
                  type="text"
                  required
                  value={expenseForm.name}
                  onChange={(e) =>
                    setExpenseForm((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Recipient / Vendor / Purpose"
                />
              </label>

              <label className="fees-light-field">
                <span>Invoice Number</span>
                <input
                  type="text"
                  value={expenseForm.invoiceNo}
                  onChange={(e) =>
                    setExpenseForm((p) => ({ ...p, invoiceNo: e.target.value }))
                  }
                  placeholder="Optional"
                />
              </label>

              <label className="fees-light-field">
                <span>
                  Date <em>*</em>
                </span>
                <input
                  type="date"
                  required
                  value={expenseForm.date}
                  onChange={(e) =>
                    setExpenseForm((p) => ({ ...p, date: e.target.value }))
                  }
                />
              </label>

              <label className="fees-light-field">
                <span>
                  Amount (₹) <em>*</em>
                </span>
                <input
                  type="number"
                  min="1"
                  required
                  value={expenseForm.amount}
                  onChange={(e) =>
                    setExpenseForm((p) => ({ ...p, amount: e.target.value }))
                  }
                  placeholder="0"
                />
              </label>

              <div className="fees-light-field">
                <span>Attach Document</span>
                <label className="erp-upload-dropzone">
                  <Upload size={14} />{" "}
                  {expenseForm.attachmentUrl ? "File Attached ✓" : "Click to attach receipt/bill"}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleAttachmentUpload(f);
                    }}
                  />
                </label>
              </div>

              <label className="fees-light-field">
                <span>Description</span>
                <textarea
                  rows={2}
                  value={expenseForm.description}
                  onChange={(e) =>
                    setExpenseForm((p) => ({ ...p, description: e.target.value }))
                  }
                  className="erp-textarea-light"
                />
              </label>

              {canManage && (
                <div className="collect-modal-footer">
                  {editingExpenseId && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setEditingExpenseId(null);
                        setExpenseForm({
                          headTitle: "",
                          subheadTitle: "",
                          paymentMode: "Cash",
                          name: "",
                          invoiceNo: "",
                          date: new Date().toISOString().slice(0, 10),
                          amount: "",
                          attachmentUrl: "",
                          description: "",
                        });
                      }}
                    >
                      Cancel
                    </button>
                  )}
                  <button type="submit" className="fees-purple-btn" disabled={saving}>
                    Save
                  </button>
                </div>
              )}
            </form>
          </section>

          <section className="fees-results-card">
            <div className="fees-results-toolbar no-print">
              <h3 className="erp-card-title" style={{ margin: 0 }}>
                Expense List
              </h3>
              <input
                type="text"
                className="fees-table-filter"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search expense..."
              />
            </div>

            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th className="no-print">Action</th>
                    <th>Voucher No</th>
                    <th>Name</th>
                    <th>Invoice Number</th>
                    <th>Date</th>
                    <th>Expense Head</th>
                    <th>Expense Subhead</th>
                    <th>Payment Mode</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="collect-empty-cell">
                        Loading expenses...
                      </td>
                    </tr>
                  ) : expenses.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="collect-empty-cell">
                        No expenses recorded yet.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((rec) => (
                      <tr key={rec._id}>
                        <td className="no-print">
                          <div className="student-action-icons">
                            <button
                              type="button"
                              className="student-circle-btn blue"
                              title="Print Voucher"
                              onClick={() => setVoucherPreview(rec)}
                            >
                              <Printer size={12} />
                            </button>
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  className="student-circle-btn green"
                                  title="Edit"
                                  onClick={() => {
                                    setEditingExpenseId(rec._id);
                                    setExpenseForm({
                                      headTitle: rec.groupName || rec.payload?.headTitle || "",
                                      subheadTitle: rec.payload?.subheadTitle || "",
                                      paymentMode: rec.payload?.paymentMode || "Cash",
                                      name: rec.title || "",
                                      invoiceNo: rec.payload?.invoiceNo || "",
                                      date:
                                        rec.payload?.date ||
                                        new Date().toISOString().slice(0, 10),
                                      amount: String(rec.payload?.amount || ""),
                                      attachmentUrl: rec.payload?.attachmentUrl || "",
                                      description: rec.note || "",
                                    });
                                  }}
                                >
                                  <Edit3 size={12} />
                                </button>
                                <button
                                  type="button"
                                  className="student-circle-btn red"
                                  title="Delete"
                                  onClick={() => handleDeleteRecord(rec._id)}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                        <td>{rec.referenceNo || "-"}</td>
                        <td className="fees-cell-strong">{rec.title}</td>
                        <td>{rec.payload?.invoiceNo || ""}</td>
                        <td>{rec.payload?.date || "-"}</td>
                        <td>{rec.groupName || rec.payload?.headTitle || "-"}</td>
                        <td>{rec.payload?.subheadTitle || ""}</td>
                        <td>{rec.payload?.paymentMode || "Cash"}</td>
                        <td className="collect-text-red">
                          {formatCurrency(rec.payload?.amount || 0)}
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

      {activeTab === "heads" && (
        <div className="erp-split-two-col">
          <section className="fees-search-card">
            <h3 className="erp-card-title">
              {editingHeadId ? "Edit Expense Head" : "Expense Head"}
            </h3>
            <form className="erp-stack" onSubmit={handleSaveHead}>
              <label className="fees-light-field">
                <span>
                  Expense Head <em>*</em>
                </span>
                <input
                  type="text"
                  required
                  value={headForm.title}
                  onChange={(e) =>
                    setHeadForm((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="e.g. CLEANING / FUEL / REPAIR"
                />
              </label>
              <label className="fees-light-field">
                <span>Description</span>
                <textarea
                  rows={3}
                  value={headForm.description}
                  onChange={(e) =>
                    setHeadForm((p) => ({ ...p, description: e.target.value }))
                  }
                  className="erp-textarea-light"
                />
              </label>
              {canManage && (
                <div className="collect-modal-footer">
                  <button type="submit" className="fees-purple-btn" disabled={saving}>
                    Save
                  </button>
                </div>
              )}
            </form>
          </section>

          <section className="fees-results-card">
            <h3 className="erp-card-title">Expense Head List</h3>
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Expense Head</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {heads.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="collect-empty-cell">
                        No expense heads added yet.
                      </td>
                    </tr>
                  ) : (
                    heads.map((h) => (
                      <tr key={h._id}>
                        <td>
                          {canManage && (
                            <div className="collect-row-actions">
                              <button
                                type="button"
                                className="collect-icon-purple"
                                onClick={() => {
                                  setEditingHeadId(h._id);
                                  setHeadForm({
                                    title: h.title,
                                    description: h.note || "",
                                  });
                                }}
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                type="button"
                                className="collect-row-revert-btn"
                                onClick={() => handleDeleteRecord(h._id)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="fees-cell-strong">{h.title}</td>
                        <td>{h.note || "-"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === "subheads" && (
        <div className="erp-split-two-col">
          <section className="fees-search-card">
            <h3 className="erp-card-title">Expense Subhead</h3>
            <form className="erp-stack" onSubmit={handleSaveSubhead}>
              <label className="fees-light-field">
                <span>
                  Expense Head <em>*</em>
                </span>
                <select
                  required
                  value={subheadForm.parentHead}
                  onChange={(e) =>
                    setSubheadForm((p) => ({ ...p, parentHead: e.target.value }))
                  }
                >
                  <option value="">Select</option>
                  {heads.map((h) => (
                    <option key={h._id} value={h.title}>
                      {h.title}
                    </option>
                  ))}
                  {!heads.length && <option value="SALARY">SALARY</option>}
                </select>
              </label>

              <label className="fees-light-field">
                <span>
                  Expense Subhead <em>*</em>
                </span>
                <input
                  type="text"
                  required
                  value={subheadForm.title}
                  onChange={(e) =>
                    setSubheadForm((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="e.g. JAN / FEB / BUS DIESEL"
                />
              </label>

              <label className="fees-light-field">
                <span>Description</span>
                <textarea
                  rows={3}
                  value={subheadForm.description}
                  onChange={(e) =>
                    setSubheadForm((p) => ({ ...p, description: e.target.value }))
                  }
                  className="erp-textarea-light"
                />
              </label>

              {canManage && (
                <div className="collect-modal-footer">
                  <button type="submit" className="fees-purple-btn" disabled={saving}>
                    Save
                  </button>
                </div>
              )}
            </form>
          </section>

          <section className="fees-results-card">
            <h3 className="erp-card-title">Expense Subhead List</h3>
            <div className="responsive-table">
              <table className="fees-purple-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Expense Sub Head</th>
                    <th>Expense Head</th>
                  </tr>
                </thead>
                <tbody>
                  {subheads.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="collect-empty-cell">
                        No expense subheads added yet.
                      </td>
                    </tr>
                  ) : (
                    subheads.map((s) => (
                      <tr key={s._id}>
                        <td>
                          {canManage && (
                            <div className="collect-row-actions">
                              <button
                                type="button"
                                className="collect-icon-purple"
                                onClick={() => {
                                  setEditingSubheadId(s._id);
                                  setSubheadForm({
                                    parentHead:
                                      s.groupName || s.payload?.parentHead || "",
                                    title: s.title,
                                    description: s.note || "",
                                  });
                                }}
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                type="button"
                                className="collect-row-revert-btn"
                                onClick={() => handleDeleteRecord(s._id)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="fees-cell-strong">{s.title}</td>
                        <td>{s.groupName || s.payload?.parentHead || "-"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {voucherPreview && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card collect-modal-light">
            <div className="collect-modal-header no-print">
              <h3>Expense Voucher #{voucherPreview.referenceNo}</h3>
              <button
                type="button"
                className="icon-button"
                onClick={() => setVoucherPreview(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="erp-print-form-sheet">
              <h3 style={{ margin: "0 0 8px", textAlign: "center" }}>
                PAYMENT VOUCHER #{voucherPreview.referenceNo}
              </h3>
              <table className="erp-print-kv-table">
                <tbody>
                  <tr>
                    <th>Paid To</th>
                    <td>{voucherPreview.title}</td>
                    <th>Date</th>
                    <td>{voucherPreview.payload?.date || "-"}</td>
                  </tr>
                  <tr>
                    <th>Head</th>
                    <td>{voucherPreview.groupName || "-"}</td>
                    <th>Mode</th>
                    <td>{voucherPreview.payload?.paymentMode || "Cash"}</td>
                  </tr>
                  <tr>
                    <th>Amount</th>
                    <td>{formatCurrency(voucherPreview.payload?.amount || 0)}</td>
                    <th>Invoice No</th>
                    <td>{voucherPreview.payload?.invoiceNo || "-"}</td>
                  </tr>
                  <tr>
                    <th>Note</th>
                    <td colSpan={3}>{voucherPreview.note || "-"}</td>
                  </tr>
                </tbody>
              </table>
              {voucherPreview.payload?.attachmentUrl && (
                <div style={{ marginTop: 10 }}>
                  <a
                    href={resolveMediaUrl(voucherPreview.payload.attachmentUrl)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View Attached Bill
                  </a>
                </div>
              )}
            </div>
            <div className="collect-modal-footer no-print">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setVoucherPreview(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="fees-purple-btn"
                onClick={() => window.print()}
              >
                <Printer size={14} /> Print Voucher
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ExpensesManagerPage;
