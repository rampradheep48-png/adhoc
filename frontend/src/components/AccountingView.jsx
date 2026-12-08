import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE, formatCurrency } from "../utils/api";

export default function AccountingView({ active, refreshTrigger, showToast }) {
  const todayStr = new Date().toISOString().split("T")[0];

  const [ledger, setLedger] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [summary, setSummary] = useState({
    total_billed: 0,
    total_paid: 0,
    total_due: 0,
    fully_paid_count: 0,
    half_paid_count: 0,
    unpaid_count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [selectedPoId, setSelectedPoId] = useState("");
  const [splitMode, setSplitMode] = useState("full");
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Bank Wire");
  const [payDate, setPayDate] = useState(todayStr);
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const paymentCardRef = useRef(null);
  const payAmountRef = useRef(null);

  const loadLedger = useCallback(
    async (q = searchQuery, st = statusFilter) => {
      setLoading(true);
      setLoadError("");
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (st) params.set("status", st);
        const res = await fetch(`${API_BASE}/api/accounting/?${params.toString()}`, {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          setLedger(data.ledger || []);
          setTotalRecords(data.total_records || 0);
          if (data.summary) setSummary(data.summary);
        } else {
          setLoadError("Failed to load accounting data");
        }
      } catch (err) {
        console.error("Accounting ledger fetch failed:", err);
        setLoadError("Error connecting to accounting API");
      } finally {
        setLoading(false);
      }
    },
    [searchQuery, statusFilter]
  );

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      loadLedger(searchQuery, statusFilter);
    }, 200);
    return () => clearTimeout(timer);
  }, [active, searchQuery, statusFilter, refreshTrigger, loadLedger]);

  const selectedPo = useMemo(
    () => ledger.find((item) => String(item.po_id) === String(selectedPoId)) || null,
    [ledger, selectedPoId]
  );

  function computeSplitAmount(po, mode) {
    if (!po) return "";
    if (mode === "full") {
      return po.balance_due > 0 ? po.balance_due.toFixed(2) : "0.00";
    }
    if (mode === "half") {
      const halfVal = Math.round((po.billed_amount / 2) * 100) / 100;
      return Math.min(halfVal, po.balance_due).toFixed(2);
    }
    return (Math.round((po.balance_due / 2) * 100) / 100).toFixed(2);
  }

  function handlePoSelectChange(val) {
    setSelectedPoId(val);
    const po = ledger.find((item) => String(item.po_id) === String(val));
    if (!po) {
      setPayAmount("");
      return;
    }
    setPayAmount(computeSplitAmount(po, splitMode));
  }

  function handleSplitModeChange(mode) {
    setSplitMode(mode);
    if (mode === "custom") {
      if (selectedPo && !payAmount) {
        setPayAmount(computeSplitAmount(selectedPo, "custom"));
      }
      setTimeout(() => {
        payAmountRef.current?.focus();
        payAmountRef.current?.select();
      }, 20);
    } else if (selectedPo) {
      setPayAmount(computeSplitAmount(selectedPo, mode));
    }
  }

  function resetPaymentForm() {
    setSelectedPoId("");
    setSplitMode("full");
    setPayAmount("");
    setPayMethod("Bank Wire");
    setPayDate(new Date().toISOString().split("T")[0]);
    setPayRef("");
    setPayNotes("");
  }

  async function handlePaymentSubmit(e) {
    e.preventDefault();
    const amount = parseFloat(payAmount) || 0;
    if (!selectedPoId) {
      showToast("Please select a Purchase Order to pay.", "error");
      return;
    }
    if (amount <= 0) {
      showToast("Payment amount must be greater than ₹0.00.", "error");
      return;
    }
    if (selectedPo && selectedPo.can_pay === false) {
      showToast(selectedPo.payment_block_reason || "Payment blocked pending 3-Way Match verification.", "error");
      return;
    }
    const payload = {
      po_id: selectedPoId,
      amount_paid: amount,
      payment_method: payMethod,
      payment_date: payDate || new Date().toISOString().split("T")[0],
      reference_number: payRef.trim(),
      notes: payNotes.trim(),
    };
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/payments/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Payment of ${formatCurrency(amount)} recorded successfully!`, "success");
        resetPaymentForm();
        await loadLedger(searchQuery, statusFilter);
      } else {
        showToast(data.error || "Failed to record payment.", "error");
      }
    } catch (err) {
      console.error("Payment submit error:", err);
      showToast("Network error while recording payment.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (!active) return null;

  return (
    <main className="main-content screen-view active" id="viewAccounting" style={{ display: "block" }}>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#eff6ff", color: "#2563eb" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="accStatTotalBilled">
              {formatCurrency(summary.total_billed)}
            </div>
            <div className="stat-desc">Total Billed / Ordered</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800, fontSize: 20 }}>
            &#8377;
          </div>
          <div>
            <div className="stat-val" id="accStatTotalPaid">
              {formatCurrency(summary.total_paid)}
            </div>
            <div className="stat-desc">Total Amount Paid</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fee2e2", color: "#b91c1c" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="accStatTotalDue">
              {formatCurrency(summary.total_due)}
            </div>
            <div className="stat-desc">Outstanding Balance Due</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="2" x2="12" y2="22" />
              <path d="M5 12h14" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="accStatSettlement">
              {summary.fully_paid_count} Full • {summary.half_paid_count} Half • {summary.unpaid_count} Unpaid
            </div>
            <div className="stat-desc">Settlement Breakdown</div>
          </div>
        </div>
      </div>

      <section className="form-card" id="recordPaymentCard" ref={paymentCardRef}>
        <div className="form-card-header">
          <div className="form-card-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
              <line x1="1" y1="10" x2="23" y2="10" />
            </svg>
            <span>Record Company Payment</span>
          </div>
        </div>

        <form id="recordPaymentForm" onSubmit={handlePaymentSubmit}>
          <div className="form-grid-po">
            <div className="form-group">
              <label className="form-label" htmlFor="fPayPoSelect">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                </svg>
                <span>Purchase Order &amp; Company</span>
              </label>
              <select
                id="fPayPoSelect"
                className="input-control"
                value={selectedPoId}
                onChange={(e) => handlePoSelectChange(e.target.value)}
                required
              >
                <option value="">-- Select Order to Pay --</option>
                {ledger.map((item) => {
                  const dueTxt =
                    item.balance_due > 0
                      ? `Due: ${formatCurrency(item.balance_due)}`
                      : `Settled (Paid: ${formatCurrency(item.total_paid)})`;
                  return (
                    <option key={item.po_id} value={item.po_id}>
                      {item.po_number} - {item.vendor_name} [{dueTxt} - {item.payment_status}]
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Balance Outstanding Due</span>
              </label>
              <div
                id="payBalanceDueDisplay"
                style={{
                  fontSize: 16,
                  fontWeight: 800,
                  color: selectedPo
                    ? selectedPo.balance_due > 0
                      ? "var(--danger)"
                      : "var(--success)"
                    : "var(--danger)",
                  padding: "8px 12px",
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  borderRadius: 8,
                }}
              >
                {selectedPo ? (
                  <>
                    <span>{formatCurrency(selectedPo.balance_due)} Due</span>
                    <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-muted)", marginLeft: 8 }}>
                      (Billed: {formatCurrency(selectedPo.billed_amount)} • Paid:{" "}
                      {formatCurrency(selectedPo.total_paid)})
                    </span>
                  </>
                ) : (
                  "$0.00 Due"
                )}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Quick Payment Split</span>
              </label>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-secondary ${splitMode === "full" ? "active" : ""}`}
                  id="btnPayFull"
                  style={{ flex: 1, fontWeight: 700, fontSize: 12.5, padding: 8 }}
                  onClick={() => handleSplitModeChange("full")}
                >
                  Full Amount (100%)
                </button>
                <button
                  type="button"
                  className={`btn btn-secondary ${splitMode === "half" ? "active" : ""}`}
                  id="btnPayHalf"
                  style={{ flex: 1, fontWeight: 700, fontSize: 12.5, padding: 8 }}
                  onClick={() => handleSplitModeChange("half")}
                >
                  Half Amount (50%)
                </button>
                <button
                  type="button"
                  className={`btn btn-secondary ${splitMode === "custom" ? "active" : ""}`}
                  id="btnPayCustom"
                  style={{ flex: 1, fontWeight: 700, fontSize: 12.5, padding: 8 }}
                  onClick={() => handleSplitModeChange("custom")}
                >
                  Custom Partial
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fPayAmount">
                <span className="field-badge" style={{ background: "#15803d" }}>
                  $ PAY
                </span>
                <span>Amount to Pay ($)</span>
              </label>
              <input
                ref={payAmountRef}
                type="number"
                step="0.01"
                min="0.01"
                id="fPayAmount"
                className="input-control"
                placeholder="0.00"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
                style={{ fontWeight: 700, fontSize: 15, color: "var(--text-main)" }}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fPayMethod">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="2" y="5" width="20" height="14" rx="2" />
                  <line x1="2" y1="10" x2="22" y2="10" />
                </svg>
                <span>Payment Method</span>
              </label>
              <select
                id="fPayMethod"
                className="input-control"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
              >
                <option value="Bank Wire">Bank Wire / Electronic Transfer</option>
                <option value="ACH Transfer">ACH Transfer</option>
                <option value="Corporate Card">Corporate Credit Card</option>
                <option value="Check">Company Check</option>
                <option value="Cash">Cash</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fPayDate">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>Payment Date</span>
              </label>
              <input
                type="date"
                id="fPayDate"
                className="input-control"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fPayRef">
                <span>Transaction Ref / Check #</span>
              </label>
              <input
                type="text"
                id="fPayRef"
                className="input-control"
                placeholder="e.g. WIRE-88421 or CHK-1092"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
            </div>

            <div className="form-group" style={{ gridColumn: "1 / -1" }}>
              <label className="form-label" htmlFor="fPayNotes">
                Payment Remarks / Settlement Note
              </label>
              <input
                type="text"
                id="fPayNotes"
                className="input-control"
                placeholder="e.g. Paid half amount as advance, remaining half upon final acceptance."
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
              />
            </div>
          </div>

          {selectedPo && selectedPo.can_pay === false && (
            <div
              style={{
                marginTop: 12,
                padding: "10px 14px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {selectedPo.payment_block_reason || "Payment blocked until Supplier Invoice passes 3-Way Match."}
            </div>
          )}

          <div className="form-actions-row" style={{ marginTop: 16 }}>
            <button type="button" className="btn btn-secondary" id="btnClearPayForm" onClick={resetPaymentForm}>
              Reset Form
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              id="btnSubmitPayment"
              disabled={submitting || (selectedPo && selectedPo.can_pay === false)}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Record &amp; Post Payment</span>
            </button>
          </div>
        </form>
      </section>

      <div className="search-filter-bar">
        <div className="search-input-wrapper">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            id="accSearchInput"
            className="input-control search-input"
            placeholder="Search Accounting (Company, PO #, GRN #, Invoice #)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <select
          id="accStatusFilter"
          className="input-control"
          style={{ width: 200 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Payment Statuses</option>
          <option value="Fully Paid">Fully Paid (100%)</option>
          <option value="Half Paid">Half Paid (~50%)</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Unpaid">Unpaid (0%)</option>
        </select>
        <span id="accCountText" style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>
          Showing {ledger.length} of {totalRecords} Orders
        </span>
      </div>

      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: "18%" }}>Supplier</th>
              <th style={{ width: "16%" }}>1. What We Ordered</th>
              <th style={{ width: "16%" }}>2. What We Received</th>
              <th style={{ width: "14%" }}>3. Invoiced Amount</th>
              <th style={{ width: "18%" }}>4. How Much We Paid</th>
              <th style={{ width: "12%" }}>Balance Due</th>
              <th style={{ textAlign: "right", width: 100 }}>Action</th>
            </tr>
          </thead>
          <tbody id="accTableBody">
            {loading && !ledger.length ? (
              <tr>
                <td colSpan={7} style={{ textAlign: "center", padding: 36, color: "var(--text-muted)" }}>
                  Loading accounting ledger...
                </td>
              </tr>
            ) : loadError ? (
              <tr>
                <td colSpan={7} style={{ textAlign: "center", padding: 36, color: "var(--danger)" }}>
                  {loadError}
                </td>
              </tr>
            ) : !ledger.length ? (
              <tr>
                <td colSpan={7} style={{ textAlign: "center", padding: "48px 16px", color: "var(--text-muted)" }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: "var(--text-main)", marginBottom: 4 }}>
                    No matching reconciliation records
                  </div>
                  <div style={{ fontSize: 13 }}>
                    All orders, received shipments, and invoices will reconcile here automatically.
                  </div>
                </td>
              </tr>
            ) : (
              ledger.map((record) => {
                let badgeClass = "status-badge status-paid-none";
                let badgeText = "Unpaid (0%)";
                let progressBg = "var(--danger)";
                if (record.payment_status === "Fully Paid") {
                  badgeClass = "status-badge status-paid-full";
                  badgeText = "Fully Paid (100%)";
                  progressBg = "var(--success)";
                } else if (record.payment_status === "Half Paid") {
                  badgeClass = "status-badge status-paid-half";
                  badgeText = "Half Paid (~50%)";
                  progressBg = "#2563eb";
                } else if (record.payment_status === "Partially Paid") {
                  badgeClass = "status-badge status-paid-partial";
                  badgeText = `Partially Paid (${record.paid_percent}%)`;
                  progressBg = "var(--warning)";
                }

                let recvBadgeClass = "badge-draft";
                if (record.receiving_percent === 100) recvBadgeClass = "badge-approved";
                else if (record.receiving_percent > 0) recvBadgeClass = "badge-pending";

                return (
                  <tr key={record.po_id}>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text-main)" }}>
                        {record.vendor_name || "—"}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                        Supplier Account
                      </div>
                    </td>

                    <td>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--primary-color)" }}>
                        {record.po_number}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                        {record.order_date || "—"} • <strong>{record.ordered_qty} units</strong>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-main)", marginTop: 2 }}>
                        {formatCurrency(record.ordered_amount)}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: "var(--text-muted)",
                          marginTop: 3,
                          maxWidth: 220,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                        title={record.items_summary || ""}
                      >
                        {record.items_summary || "—"}
                      </div>
                    </td>

                    <td>
                      <div>
                        <span className={`badge ${recvBadgeClass}`} style={{ fontSize: 11.5, padding: "3px 8px" }}>
                          {record.receiving_status}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                        <strong>{record.received_qty}</strong> of <strong>{record.ordered_qty}</strong> items received (
                        {record.receiving_percent}%)
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 3 }}>
                        {record.grn_numbers?.length ? (
                          <>
                            <strong>GRN:</strong> {record.grn_numbers.join(", ")}
                          </>
                        ) : (
                          "Awaiting Goods Receipt"
                        )}
                      </div>
                    </td>

                    <td>
                      <div style={{ fontWeight: 800, fontSize: 14, color: "var(--text-main)" }}>
                        {formatCurrency(record.billed_amount)}
                      </div>
                      {record.inv_count > 0 ? (
                        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-main)" }}>
                          {record.inv_numbers.join(", ")}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>PO Direct Billed</div>
                      )}
                      {record.source === "procurement" && (
                        <div style={{ marginTop: 4 }}>
                          <span
                            className={`badge ${record.can_pay ? "badge-approved" : "badge-pending"}`}
                            style={{ fontSize: 11, fontWeight: 600 }}
                          >
                            {record.match_status}
                          </span>
                        </div>
                      )}
                      {record.has_invoice_doc && (
                        <div style={{ marginTop: 4 }}>
                          <span className="badge" style={{ background: "#e0f2fe", color: "#0369a1", fontSize: 11, fontWeight: 600 }}>
                            Invoice Attached
                          </span>
                        </div>
                      )}
                    </td>

                    <td>
                      <div style={{ marginBottom: 6 }}>
                        <span className={badgeClass}>{badgeText}</span>
                      </div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: "var(--success)" }}>
                        {formatCurrency(record.total_paid)}
                      </div>
                      <div className="accounting-progress-track" title={`${record.paid_percent}% paid`} style={{ marginTop: 4 }}>
                        <div
                          className="accounting-progress-fill"
                          style={{ width: `${record.paid_percent}%`, background: progressBg }}
                        />
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 3 }}>
                        <strong>{record.paid_percent}%</strong> of total payable settled
                      </div>
                    </td>

                    <td>
                      <div
                        style={{
                          fontSize: 16,
                          fontWeight: 800,
                          color: record.balance_due > 0 ? "var(--danger)" : "var(--success)",
                        }}
                      >
                        {formatCurrency(record.balance_due)}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                        {record.balance_due > 0 ? "Pending payout" : "Fully cleared"}
                      </div>
                    </td>

                    <td style={{ textAlign: "right" }}>
                      {record.balance_due > 0 ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{
                            padding: "6px 12px",
                            fontSize: 12,
                            fontWeight: 700,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                          onClick={() => {
                            handlePoSelectChange(String(record.po_id));
                            paymentCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                        >
                          <span>Pay</span>
                          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                        </button>
                      ) : (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            color: "var(--success)",
                            fontWeight: 700,
                            fontSize: 12.5,
                          }}
                        >
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          <span>Settled</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
