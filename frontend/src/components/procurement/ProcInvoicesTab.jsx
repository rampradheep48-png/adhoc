import React, { useEffect, useMemo, useRef, useState } from "react";
import { API_BASE, apiFetch, formatCurrency } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

function getDefaultDates() {
  const today = new Date();
  const due = new Date(Date.now() + 30 * 86400000);
  return {
    today: today.toISOString().split("T")[0],
    due: due.toISOString().split("T")[0],
  };
}

export default function ProcInvoicesTab({ role, reloadNonce, onReloadAll, showToast }) {
  const defaults = getDefaultDates();

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const canEnter = ["ADMIN", "ACCOUNTANT"].includes(role);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Supplier Invoice Entry Form State (matching Purchase -> Supplier Invoice Entry)
  const [invNum, setInvNum] = useState("");
  const [selPoId, setSelPoId] = useState("");
  const [selGrnId, setSelGrnId] = useState("");
  const [suppName, setSuppName] = useState("");
  const [invDate, setInvDate] = useState(defaults.today);
  const [invDue, setInvDue] = useState(defaults.due);
  const [payTerms, setPayTerms] = useState("Net 30 Days");
  const [invQty, setInvQty] = useState(1);
  const [invBasic, setInvBasic] = useState("");
  const [invDisc, setInvDisc] = useState("0.00");
  const [invGst, setInvGst] = useState("0.00");
  const [invAddl, setInvAddl] = useState("0.00");
  const [invTotal, setInvTotal] = useState("");
  const [invFile, setInvFile] = useState(null);
  const [dragover, setDragover] = useState(false);
  const [highlightedFields, setHighlightedFields] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef(null);

  // Investigate & Correct/Re-Match Modals
  const [investigateId, setInvestigateId] = useState(null);
  const [invNotes, setInvNotes] = useState("");
  const [invResolve, setInvResolve] = useState(false);

  const [corrInv, setCorrInv] = useState(null);
  const [corrQty, setCorrQty] = useState("");
  const [corrBasic, setCorrBasic] = useState("");
  const [corrDisc, setCorrDisc] = useState("");
  const [corrGst, setCorrGst] = useState("");
  const [corrAddl, setCorrAddl] = useState("");
  const [corrTotal, setCorrTotal] = useState("");
  const [corrReason, setCorrReason] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/invoices/")
      .then((res) => {
        if (!cancelled) {
          setData(res);
          const list = res.invoices || [];
          setInvNum(
            (prev) =>
              prev ||
              res.next_invoice_number ||
              `SINV-2026-${String(list.length + 1 + 100).padStart(4, "0")}`
          );
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  const grns = (data && data.confirmed_grns) || [];
  const posList = (data && data.purchase_orders) || [];
  const invoices = (data && data.invoices) || [];

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter && inv.match_status !== statusFilter) return false;
      if (!q) return true;
      return (
        (inv.invoice_number || "").toLowerCase().includes(q) ||
        (inv.po_number || "").toLowerCase().includes(q) ||
        (inv.grn_number || "").toLowerCase().includes(q) ||
        (inv.supplier_name || "").toLowerCase().includes(q)
      );
    });
  }, [invoices, searchQuery, statusFilter]);

  const stats = useMemo(() => {
    const totalInvoiced = invoices.reduce((s, i) => s + (parseFloat(i.total_invoice_amount) || 0), 0);
    const matchedCount = invoices.filter((i) => /Matched|Resolved/i.test(i.match_status || "")).length;
    const excCount = invoices.filter((i) => /Exception|Hold/i.test(i.match_status || "")).length;
    return { count: invoices.length, totalInvoiced, matchedCount, excCount };
  }, [invoices]);

  if (error) {
    return (
      <div className="proc-section-card" style={{ borderLeft: "4px solid #dc2626", color: "#991b1b" }}>
        <strong>Error loading screen:</strong> {error}
      </div>
    );
  }

  function recalcTotal(basicStr, discStr, gstStr, addlStr) {
    const b = parseFloat(basicStr) || 0;
    const d = parseFloat(discStr) || 0;
    const g = parseFloat(gstStr) || 0;
    const a = parseFloat(addlStr) || 0;
    setInvTotal(Math.max(0, b - d + g + a).toFixed(2));
  }

  function handlePoOrGrnSelect(compositeVal) {
    if (!compositeVal) {
      setSelPoId("");
      setSelGrnId("");
      return;
    }
    if (compositeVal.startsWith("grn:")) {
      const gid = compositeVal.slice(4);
      const g = grns.find((x) => String(x.id) === String(gid));
      if (!g) return;
      setSelGrnId(String(g.id));
      setSelPoId(String(g.po_id));
      const po = posList.find((p) => String(p.id) === String(g.po_id));
      setSuppName(g.vendor_name || (po ? po.vendor_name : ""));
      setInvQty(g.accepted_quantity || 1);
      if (po) {
        setPayTerms(po.payment_terms || "Net 30 Days");
        setInvBasic(String(po.subtotal_amount ?? 0));
        setInvDisc(String(po.discount_amount ?? 0));
        setInvGst(String(po.tax_amount ?? 0));
        setInvAddl(String(po.additional_charges ?? 0));
        setInvTotal(String(po.total_amount ?? 0));
      }
    } else if (compositeVal.startsWith("po:")) {
      const pid = compositeVal.slice(3);
      const po = posList.find((p) => String(p.id) === String(pid));
      if (!po) return;
      setSelPoId(String(po.id));
      const matchingGrn = grns.find((g) => String(g.po_id) === String(po.id));
      setSelGrnId(matchingGrn ? String(matchingGrn.id) : "");
      setSuppName(po.vendor_name || "");
      setPayTerms(po.payment_terms || "Net 30 Days");
      setInvQty(matchingGrn ? matchingGrn.accepted_quantity || 1 : po.ordered_qty || 1);
      setInvBasic(String(po.subtotal_amount ?? 0));
      setInvDisc(String(po.discount_amount ?? 0));
      setInvGst(String(po.tax_amount ?? 0));
      setInvAddl(String(po.additional_charges ?? 0));
      setInvTotal(String(po.total_amount ?? 0));
    }
  }

  function applyExtracted(ext) {
    const hl = {};
    if (ext.invoice_number) {
      setInvNum(ext.invoice_number);
      hl.invNum = true;
    }
    if (ext.vendor_name) {
      setSuppName(ext.vendor_name);
      hl.suppName = true;
    }
    if (ext.invoice_date) {
      setInvDate(ext.invoice_date);
      hl.invDate = true;
    }
    if (ext.due_date) {
      setInvDue(ext.due_date);
      hl.invDue = true;
    }
    if (ext.payment_terms) {
      setPayTerms(ext.payment_terms);
      hl.payTerms = true;
    }
    if (ext.quantity !== undefined) {
      setInvQty(ext.quantity);
      hl.invQty = true;
    }
    if (ext.invoice_amount !== undefined) {
      setInvBasic(String(ext.invoice_amount));
      hl.invBasic = true;
    }
    if (ext.tax_amount !== undefined) {
      setInvGst(String(ext.tax_amount));
      hl.invGst = true;
    }
    if (ext.total_payable !== undefined) {
      setInvTotal(String(ext.total_payable));
      hl.invTotal = true;
    }
    setHighlightedFields(hl);
    setTimeout(() => setHighlightedFields({}), 2800);
  }

  async function handleFileSelected(file) {
    if (!file) return;
    setInvFile(file);
    try {
      const fd = new FormData();
      fd.append("invoice_file", file);
      const res = await fetch(`${API_BASE}/api/supplier-invoices/parse-invoice/`, {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      if (res.ok) {
        const out = await res.json();
        if (out.success && out.extracted) {
          applyExtracted(out.extracted);
          showToast(out.message || `Extracted invoice fields from "${file.name}"!`, "success");
          return;
        }
      }
      showToast(`Attached "${file.name}" cleanly.`, "info");
    } catch (e) {
      showToast(`Attached "${file.name}".`, "info");
    }
  }

  async function submitInvoiceForm(e) {
    e.preventDefault();
    if (!selPoId) {
      return showToast("Please select a Purchase Order or Confirmed GRN to link.", "error");
    }
    if (!suppName.trim()) {
      return showToast("Supplier Name is required.", "error");
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("po_id", selPoId);
      if (selGrnId) fd.append("grn_id", selGrnId);
      if (invNum.trim()) fd.append("invoice_number", invNum.trim());
      fd.append("supplier_name", suppName.trim());
      fd.append("invoice_date", invDate);
      fd.append("due_date", invDue);
      fd.append("payment_terms", payTerms.trim() || "Net 30 Days");
      fd.append("invoiced_quantity", String(invQty || "1"));
      fd.append("basic_amount", String(invBasic || "0"));
      fd.append("discount_amount", String(invDisc || "0"));
      fd.append("gst_amount", String(invGst || "0"));
      fd.append("additional_charges", String(invAddl || "0"));
      fd.append("total_invoice_amount", String(invTotal || "0"));
      if (invFile) fd.append("invoice_file", invFile);

      const res = await apiFetch("/api/procurement/invoices/", { method: "POST", body: fd });
      showToast(
        res.message,
        res.invoice && res.invoice.match_status === "Matched / Verified" ? "success" : "info"
      );
      setInvNum(
        res.next_invoice_number || `SINV-2026-${String(invoices.length + 2 + 100).padStart(4, "0")}`
      );
      setInvFile(null);
      onReloadAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  function openCorrectInvModal(inv) {
    setCorrInv(inv);
    setCorrQty(String(inv.invoiced_quantity ?? 1));
    setCorrBasic(String(inv.basic_amount ?? 0));
    setCorrDisc(String(inv.discount_amount ?? 0));
    setCorrGst(String(inv.gst_amount ?? 0));
    setCorrAddl(String(inv.additional_charges ?? 0));
    setCorrTotal(String(inv.total_invoice_amount ?? 0));
    setCorrReason("");
  }

  async function submitCorrectRematch() {
    if (!corrInv) return;
    if (!corrReason.trim()) return showToast("Correction reason is mandatory.", "error");
    try {
      const res = await apiFetch(`/api/procurement/invoices/${corrInv.id}/correct-rematch/`, {
        method: "POST",
        body: JSON.stringify({
          invoiced_quantity: parseInt(corrQty || "1", 10),
          basic_amount: corrBasic,
          discount_amount: corrDisc,
          gst_amount: corrGst,
          additional_charges: corrAddl,
          total_invoice_amount: corrTotal,
          correction_reason: corrReason.trim(),
        }),
      });
      showToast(res.message, res.invoice?.match_status === "Matched / Verified" ? "success" : "info");
      setCorrInv(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function submitInvestigate() {
    if (!invNotes.trim()) return showToast("Investigation notes are mandatory.", "error");
    try {
      const res = await apiFetch(`/api/procurement/invoices/${investigateId}/investigate/`, {
        method: "POST",
        body: JSON.stringify({
          investigation_notes: invNotes.trim(),
          action: invResolve ? "Resolve" : "Note",
          confirm_verified: invResolve,
        }),
      });
      showToast(res.message, "success");
      setInvestigateId(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  const hlCls = (key) => (highlightedFields[key] ? "highlight-autofill" : "");
  const selectCompositeVal = selGrnId ? `grn:${selGrnId}` : selPoId ? `po:${selPoId}` : "";

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#e0f2fe", color: "#0369a1" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
          </div>
          <div>
            <div className="stat-val">{stats.count}</div>
            <div className="stat-desc">Total Supplier Invoices</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 800, fontSize: 20 }}>
            &#8377;
          </div>
          <div>
            <div className="stat-val">{formatCurrency(stats.totalInvoiced)}</div>
            <div className="stat-desc">Total Invoiced Amount</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div>
            <div className="stat-val">{stats.matchedCount}</div>
            <div className="stat-desc">Matched &amp; Verified</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fee2e2", color: "#b91c1c" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <div>
            <div className="stat-val">{stats.excCount}</div>
            <div className="stat-desc">Exceptions / On Hold</div>
          </div>
        </div>
      </div>

      {canEnter && (
        <section className="form-card" style={{ marginBottom: 18 }}>
          <div className="form-card-header">
            <div className="form-card-title">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="10" x2="16" y2="10" />
                <line x1="8" y1="14" x2="12" y2="14" />
              </svg>
              <span>Enter Supplier Invoice (Vendor Bill)</span>
            </div>
          </div>

          <div
            className={`invoice-upload-zone ${dragover ? "dragover" : ""}`}
            style={{ marginBottom: 16 }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragover(true);
            }}
            onDragLeave={() => setDragover(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragover(false);
              const f = e.dataTransfer?.files?.[0];
              if (f) handleFileSelected(f);
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.txt,.csv"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileSelected(f);
              }}
            />
            <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--text-main)" }}>
              {invFile ? `Attached: ${invFile.name}` : "Upload Supplier Invoice PDF / Image / CSV to Auto-Fill"}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-sub)", marginTop: 2 }}>
              Drag &amp; drop or click to select file — automatically extracts invoice # and totals.
            </div>
          </div>

          <form onSubmit={submitInvoiceForm}>
            <div className="form-grid-po">
              <div className="form-group">
                <label className="form-label">Supplier Invoice # *</label>
                <input
                  type="text"
                  className={`input-control ${hlCls("invNum")}`}
                  placeholder="SINV-2026-0101"
                  value={invNum}
                  onChange={(e) => setInvNum(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Link PO / Confirmed GRN *</label>
                <select
                  className="input-control"
                  value={selectCompositeVal}
                  onChange={(e) => handlePoOrGrnSelect(e.target.value)}
                  required
                >
                  <option value="">-- Select PO or Confirmed GRN --</option>
                  {grns.length > 0 && (
                    <optgroup label="Confirmed GRNs (Ready for 3-Way Match)">
                      {grns.map((g) => (
                        <option key={`g-${g.id}`} value={`grn:${g.id}`}>
                          {g.grn_number} — {g.po_number} ({g.vendor_name}, Acc Qty: {g.accepted_quantity})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {posList.length > 0 && (
                    <optgroup label="Procurement Purchase Orders">
                      {posList.map((p) => (
                        <option key={`p-${p.id}`} value={`po:${p.id}`}>
                          {p.po_number} — {p.vendor_name} ({p.total_amount_formatted})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Supplier Name *</label>
                <input
                  type="text"
                  className={`input-control ${hlCls("suppName")}`}
                  value={suppName}
                  onChange={(e) => setSuppName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Invoice Date</label>
                <input
                  type="date"
                  className={`input-control ${hlCls("invDate")}`}
                  value={invDate}
                  onChange={(e) => setInvDate(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Due Date</label>
                <input
                  type="date"
                  className={`input-control ${hlCls("invDue")}`}
                  value={invDue}
                  onChange={(e) => setInvDue(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Payment Terms</label>
                <input
                  type="text"
                  className={`input-control ${hlCls("payTerms")}`}
                  value={payTerms}
                  onChange={(e) => setPayTerms(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Invoiced Qty</label>
                <input
                  type="number"
                  min="1"
                  className={`input-control ${hlCls("invQty")}`}
                  value={invQty}
                  onChange={(e) => setInvQty(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Basic / Subtotal Amount (&#8377;)</label>
                <input
                  type="number"
                  step="0.01"
                  className={`input-control ${hlCls("invBasic")}`}
                  value={invBasic}
                  onChange={(e) => {
                    setInvBasic(e.target.value);
                    recalcTotal(e.target.value, invDisc, invGst, invAddl);
                  }}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Discount (&#8377;)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input-control"
                  value={invDisc}
                  onChange={(e) => {
                    setInvDisc(e.target.value);
                    recalcTotal(invBasic, e.target.value, invGst, invAddl);
                  }}
                />
              </div>

              <div className="form-group">
                <label className="form-label">GST / Tax Amount (&#8377;)</label>
                <input
                  type="number"
                  step="0.01"
                  className={`input-control ${hlCls("invGst")}`}
                  value={invGst}
                  onChange={(e) => {
                    setInvGst(e.target.value);
                    recalcTotal(invBasic, invDisc, e.target.value, invAddl);
                  }}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Addl. / Freight Charges (&#8377;)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input-control"
                  value={invAddl}
                  onChange={(e) => {
                    setInvAddl(e.target.value);
                    recalcTotal(invBasic, invDisc, invGst, e.target.value);
                  }}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Total Payable / Invoice Amount (&#8377;) *</label>
                <input
                  type="number"
                  step="0.01"
                  className={`input-control ${hlCls("invTotal")}`}
                  style={{ fontWeight: 800 }}
                  value={invTotal}
                  onChange={(e) => setInvTotal(e.target.value)}
                  required
                />
              </div>
            </div>

            <div style={{ marginTop: 14, display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "Saving & Matching..." : "Save Supplier Invoice & Run 3-Way Match"}
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="proc-section-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Supplier Invoices &amp; 3-Way Verification Ledger
            </h3>
            <span style={{ fontSize: 12, color: "var(--text-sub)" }}>
              Matches Supplier Invoice against Purchase Order &amp; Confirmed Goods Receipt.
            </span>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              type="text"
              className="input-control"
              style={{ width: 220 }}
              placeholder="Search Invoice #, PO #, Vendor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <select
              className="input-control"
              style={{ width: 170 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Match Statuses</option>
              <option value="Matched / Verified">Matched / Verified</option>
              <option value="Exception / On Hold">Exception / On Hold</option>
              <option value="Resolved">Resolved</option>
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>PO / GRN</th>
                <th>Supplier</th>
                <th>Qty</th>
                <th>Invoice Total (INR)</th>
                <th>3-Way Checks</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length ? (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <span className="id-badge">{inv.invoice_number}</span>
                    </td>
                    <td>
                      {inv.po_number}
                      <br />
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        GRN: {inv.grn_number || "Pending GRN"}
                      </span>
                    </td>
                    <td>
                      <strong>{inv.supplier_name}</strong>
                    </td>
                    <td>{inv.invoiced_quantity}</td>
                    <td className="amount-text">
                      <strong>{inv.total_invoice_amount_formatted}</strong>
                    </td>
                    <td style={{ fontSize: 11 }}>
                      V:{inv.vendor_matches ? "OK" : "ERR"} | Q:{inv.quantity_matches ? "OK" : "ERR"} | P:
                      {inv.unit_price_matches ? "OK" : "ERR"} | T:{inv.tax_matches ? "OK" : "ERR"} | Tot:
                      {inv.total_matches ? "OK" : "ERR"}
                    </td>
                    <td>
                      <StatusBadge status={inv.match_status} />
                      {inv.mismatch_reasons && (
                        <div style={{ fontSize: 11, color: "#b91c1c", maxWidth: 240, marginTop: 2 }}>
                          {inv.mismatch_reasons}
                        </div>
                      )}
                    </td>
                    <td className="actions-cell" style={{ whiteSpace: "nowrap" }}>
                      <div className="actions-wrapper">
                        {inv.invoice_file_url && (
                          <a
                            className="btn btn-secondary btn-sm"
                            href={`${API_BASE}/api/procurement/invoices/${inv.id}/file/`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            PDF
                          </a>
                        )}
                        {inv.match_status === "Exception / On Hold" && canEnter && (
                          <>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openCorrectInvModal(inv)}
                            >
                              Correct &amp; Re-Match
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setInvestigateId(inv.id);
                                setInvNotes("");
                                setInvResolve(false);
                              }}
                            >
                              Investigate
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>
                    No Supplier Invoices entered yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Correct & Re-Match Modal */}
      <ProcModal
        open={Boolean(corrInv)}
        badge="INVOICE CORRECTION & 3-WAY RE-MATCH"
        title={corrInv ? `Correct Invoice ${corrInv.invoice_number}` : ""}
        subtitle={corrInv ? `PO: ${corrInv.po_number} | Supplier: ${corrInv.supplier_name}` : ""}
        wide={false}
        onClose={() => setCorrInv(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setCorrInv(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={submitCorrectRematch}>
              Save Correction &amp; Re-Match
            </button>
          </>
        }
      >
        <div className="form-grid-po">
          <div className="form-group">
            <label className="form-label">Invoiced Qty *</label>
            <input
              type="number"
              min="1"
              className="input-control"
              value={corrQty}
              onChange={(e) => setCorrQty(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Basic Amount (&#8377;)</label>
            <input
              type="number"
              step="0.01"
              className="input-control"
              value={corrBasic}
              onChange={(e) => {
                setCorrBasic(e.target.value);
                const t = Math.max(
                  0,
                  (parseFloat(e.target.value) || 0) -
                    (parseFloat(corrDisc) || 0) +
                    (parseFloat(corrGst) || 0) +
                    (parseFloat(corrAddl) || 0)
                );
                setCorrTotal(t.toFixed(2));
              }}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Discount (&#8377;)</label>
            <input
              type="number"
              step="0.01"
              className="input-control"
              value={corrDisc}
              onChange={(e) => {
                setCorrDisc(e.target.value);
                const t = Math.max(
                  0,
                  (parseFloat(corrBasic) || 0) -
                    (parseFloat(e.target.value) || 0) +
                    (parseFloat(corrGst) || 0) +
                    (parseFloat(corrAddl) || 0)
                );
                setCorrTotal(t.toFixed(2));
              }}
            />
          </div>
          <div className="form-group">
            <label className="form-label">GST Amount (&#8377;)</label>
            <input
              type="number"
              step="0.01"
              className="input-control"
              value={corrGst}
              onChange={(e) => {
                setCorrGst(e.target.value);
                const t = Math.max(
                  0,
                  (parseFloat(corrBasic) || 0) -
                    (parseFloat(corrDisc) || 0) +
                    (parseFloat(e.target.value) || 0) +
                    (parseFloat(corrAddl) || 0)
                );
                setCorrTotal(t.toFixed(2));
              }}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Additional Charges (&#8377;)</label>
            <input
              type="number"
              step="0.01"
              className="input-control"
              value={corrAddl}
              onChange={(e) => {
                setCorrAddl(e.target.value);
                const t = Math.max(
                  0,
                  (parseFloat(corrBasic) || 0) -
                    (parseFloat(corrDisc) || 0) +
                    (parseFloat(corrGst) || 0) +
                    (parseFloat(e.target.value) || 0)
                );
                setCorrTotal(t.toFixed(2));
              }}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Total Invoice Amount (&#8377;)</label>
            <input
              type="number"
              step="0.01"
              className="input-control"
              value={corrTotal}
              onChange={(e) => setCorrTotal(e.target.value)}
            />
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <label className="form-label">Mandatory Correction Reason *</label>
          <textarea
            className="input-control"
            rows={2}
            placeholder="Explain corrected billing figures or supplier credit note..."
            value={corrReason}
            onChange={(e) => setCorrReason(e.target.value)}
          />
        </div>
      </ProcModal>

      {/* Investigate Modal */}
      <ProcModal
        open={Boolean(investigateId)}
        badge="3-WAY MATCH EXCEPTION INVESTIGATION"
        title={`Investigate Invoice Exception #${investigateId}`}
        wide={false}
        onClose={() => setInvestigateId(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setInvestigateId(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={submitInvestigate}>
              Save Investigation
            </button>
          </>
        }
      >
        <div>
          <label className="form-label">Mandatory Investigation / Resolution Notes *</label>
          <textarea
            className="input-control"
            rows={3}
            required
            value={invNotes}
            onChange={(e) => setInvNotes(e.target.value)}
          />
        </div>
        <label style={{ marginTop: 8, display: "block", fontSize: 13 }}>
          <input
            type="checkbox"
            checked={invResolve}
            onChange={(e) => setInvResolve(e.target.checked)}
          />{" "}
          Mark resolved &amp; close Procurement Process
        </label>
      </ProcModal>
    </>
  );
}
