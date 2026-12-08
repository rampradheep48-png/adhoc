import React, { useEffect, useState } from "react";
import { apiFetch, formatCurrency } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

const PAY_METHODS = [
  "Bank Wire",
  "ACH Transfer",
  "Check",
  "Corporate Card",
];

export default function ProcPaymentsTab({
  role,
  reloadNonce,
  onReloadAll,
  onNavigateStep,
  showToast,
}) {
  const [ledger, setLedger] = useState([]);
  const [error, setError] = useState("");
  const [payModalPo, setPayModalPo] = useState(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Bank Wire");
  const [payRef, setPayRef] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().split("T")[0]);
  const [payNotes, setPayNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const canPay = ["ADMIN", "ACCOUNTANT"].includes(role);

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/accounting/")
      .then((res) => {
        if (!cancelled) {
          const procRows = (res.ledger || []).filter((r) => r.source === "procurement");
          setLedger(procRows);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  if (error) {
    return (
      <div className="proc-section-card" style={{ borderLeft: "4px solid #dc2626", color: "#991b1b" }}>
        <strong>Error loading Step 8 Payments:</strong> {error}
      </div>
    );
  }

  const readyRows = ledger.filter((r) => r.can_pay && r.balance_due > 0);
  const paidRows = ledger.filter((r) => r.payment_status === "Fully Paid");
  const blockedRows = ledger.filter((r) => !r.can_pay && r.balance_due > 0);
  const totalPaidAmt = ledger.reduce((s, r) => s + Number(r.total_paid || 0), 0);
  const totalDueAmt = ledger.reduce((s, r) => s + Number(r.balance_due || 0), 0);

  function openPayModal(row) {
    setPayModalPo(row);
    setPayAmount(String(row.balance_due || 0));
    setPayMethod("Bank Wire");
    setPayRef("");
    setPayDate(new Date().toISOString().split("T")[0]);
    setPayNotes(`Settlement for ${row.po_number}`);
  }

  async function submitPayment() {
    if (!payModalPo) return;
    const amt = parseFloat(payAmount || "0");
    if (amt <= 0) return showToast("Payment amount must be greater than 0.", "error");
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/payments/", {
        method: "POST",
        body: JSON.stringify({
          po_id: payModalPo.po_id,
          amount_paid: amt,
          payment_method: payMethod,
          reference_number: payRef.trim(),
          payment_date: payDate,
          notes: payNotes.trim(),
        }),
      });
      showToast(res.message || "Payment recorded cleanly.", "success");
      setPayModalPo(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="stats-grid" style={{ marginBottom: 16 }}>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dbeafe", color: "#1d4ed8", fontWeight: 800 }}>RDY</div>
          <div>
            <div className="stat-val">{readyRows.length}</div>
            <div className="stat-desc">Ready for Payment (3-Way Matched)</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fee2e2", color: "#b91c1c", fontWeight: 800 }}>HLD</div>
          <div>
            <div className="stat-val">{blockedRows.length}</div>
            <div className="stat-desc">Held / Pending Match Verification</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800 }}>&#8377;</div>
          <div>
            <div className="stat-val">{formatCurrency(totalPaidAmt)}</div>
            <div className="stat-desc">Total Settled ({paidRows.length} Closed POs)</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 800 }}>DUE</div>
          <div>
            <div className="stat-val">{formatCurrency(totalDueAmt)}</div>
            <div className="stat-desc">Outstanding Payable Balance</div>
          </div>
        </div>
      </div>

      <div className="proc-section-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>Step 8: Payment Processing &amp; Accounting Settlement</h3>
            <p className="proc-card-desc" style={{ margin: "3px 0 0" }}>
              Execute supplier payments strictly after Step 7 Three-Way Match approval. Payments update Accounting ledger entries and transition the PO to Completed/Closed.
            </p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => onNavigateStep && onNavigateStep("step7")}>
            &larr; Review 3-Way Matches (Step 7)
          </button>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>PO # &amp; Supplier</th>
                <th>Invoices / GRNs</th>
                <th>Billed Amount</th>
                <th>Paid / Balance</th>
                <th>3-Way Match Gate</th>
                <th>Payment Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {ledger.length ? (
                ledger.map((row) => (
                  <tr key={row.po_id}>
                    <td>
                      <strong>{row.po_number}</strong>
                      <div className="proc-muted-xs">{row.vendor_name} &middot; {row.department}</div>
                    </td>
                    <td className="proc-muted-xs">
                      <div>Inv: {(row.inv_numbers || []).join(", ") || "Pending"}</div>
                      <div>GRN: {(row.grn_numbers || []).join(", ") || "Pending"}</div>
                    </td>
                    <td className="amount-text"><strong>{formatCurrency(row.billed_amount || row.ordered_amount)}</strong></td>
                    <td className="amount-text">
                      <div>Paid: {formatCurrency(row.total_paid)}</div>
                      <div className="proc-muted-xs">Due: {formatCurrency(row.balance_due)}</div>
                    </td>
                    <td>
                      <StatusBadge status={row.match_status} />
                      {!row.can_pay && row.payment_block_reason && (
                        <div className="proc-muted-xs" style={{ color: "#b91c1c", maxWidth: 210, marginTop: 2 }}>
                          {row.payment_block_reason}
                        </div>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={row.payment_status} />
                    </td>
                    <td className="text-right" style={{ whiteSpace: "nowrap" }}>
                      {row.payment_status === "Fully Paid" ? (
                        <span className="badge badge-green">Closed &amp; Paid</span>
                      ) : canPay ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={!row.can_pay}
                          title={!row.can_pay ? row.payment_block_reason : "Record vendor payment"}
                          onClick={() => openPayModal(row)}
                        >
                          Record Payment
                        </button>
                      ) : (
                        <span className="proc-muted-xs">Accountant Action</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="empty-state">
                    No issued procurement Purchase Orders in the Accounts Payable queue yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ProcModal
        open={Boolean(payModalPo)}
        onClose={() => setPayModalPo(null)}
        title={payModalPo ? `Process Payment — ${payModalPo.po_number}` : "Process Payment"}
        maxWidth={540}
      >
        {payModalPo && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 8, padding: 10, fontSize: 12.5 }}>
              <strong>Verification Checklist:</strong> 3-Way Match = <strong>{payModalPo.match_status}</strong> &middot; Outstanding Balance = <strong>{formatCurrency(payModalPo.balance_due)}</strong>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label className="form-label">Payment Amount (INR) *</label>
                <input className="input-control" type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Payment Method</label>
                <select className="input-control" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                  {PAY_METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Payment Date</label>
                <input className="input-control" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Transaction / UTR / Check Ref</label>
                <input className="input-control" placeholder="e.g. UTR-HDFC-99412" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="form-label">Remittance Notes</label>
              <input className="input-control" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
            </div>
            <div className="form-actions-row">
              <button type="button" className="btn btn-secondary" onClick={() => setPayModalPo(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={submitting} onClick={submitPayment}>
                {submitting ? "Processing..." : "Execute Payment & Close PO"}
              </button>
            </div>
          </div>
        )}
      </ProcModal>
    </>
  );
}
