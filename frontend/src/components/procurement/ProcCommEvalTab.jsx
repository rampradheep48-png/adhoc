import React, { useEffect, useState } from "react";
import { apiFetch, formatINR } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

export default function ProcCommEvalTab({ role, reloadNonce, onReloadAll, showToast }) {
  const [queue, setQueue] = useState([]);
  const [formState, setFormState] = useState({});
  const [error, setError] = useState("");
  const canEval = ["ADMIN", "ACCOUNTANT"].includes(role);

  // Quotation Correction Modal
  const [corrQuoteId, setCorrQuoteId] = useState(null);
  const [corrDisc, setCorrDisc] = useState("");
  const [corrFreight, setCorrFreight] = useState("");
  const [corrGst, setCorrGst] = useState("");
  const [corrPay, setCorrPay] = useState("");
  const [corrReason, setCorrReason] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/commercial-eval/")
      .then((data) => {
        if (cancelled) return;
        const items = data.items || [];
        setQueue(items);
        const init = {};
        items.forEach((item) => {
          (item.quotations || []).forEach((q) => {
            const ce = q.commercial_evaluation || {};
            init[q.id] = {
              decision:
                ["Commercially Accepted", "Commercially Rejected", "Clarification Required"].includes(
                  q.commercial_status
                )
                  ? q.commercial_status
                  : "Commercially Accepted",
              remarks: ce.remarks || "",
            };
          });
        });
        setFormState(init);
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
        <strong>Error loading screen:</strong> {error}
      </div>
    );
  }

  async function submitPrCommEval(item) {
    const evaluations = [];
    for (const q of item.quotations || []) {
      const fs = formState[q.id] || {};
      const remarks = (fs.remarks || "").trim();
      if (!remarks) return showToast("Commercial verification remarks are mandatory.", "error");
      evaluations.push({
        quotation_id: q.id,
        calculations_verified: true,
        payment_terms_acceptable: true,
        delivery_period_acceptable: true,
        warranty_terms_acceptable: true,
        decision: fs.decision || "Commercially Accepted",
        remarks,
      });
    }
    try {
      const res = await apiFetch(
        `/api/procurement/requisitions/${item.requisition.id}/commercial-eval/`,
        {
          method: "POST",
          body: JSON.stringify({ evaluations }),
        }
      );
      showToast(res.message, "success");
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  function openCorrectionModal(quoteId) {
    setCorrQuoteId(quoteId);
    setCorrDisc("");
    setCorrFreight("");
    setCorrGst("");
    setCorrPay("");
    setCorrReason("");
  }

  async function saveCorrection() {
    if (!corrReason.trim()) return showToast("Correction reason is mandatory.", "error");
    const body = { reason: corrReason.trim() };
    if (corrDisc !== "") body.discount_amount = corrDisc;
    if (corrFreight !== "") body.delivery_charges = corrFreight;
    if (corrGst !== "") body.gst_amount = corrGst;
    if (corrPay.trim() !== "") body.payment_terms = corrPay.trim();
    try {
      const res = await apiFetch(`/api/procurement/quotations/${corrQuoteId}/correct/`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      showToast(res.message, "success");
      setCorrQuoteId(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  if (!queue.length) {
    return (
      <div className="proc-section-card" style={{ textAlign: "center", padding: 32, color: "var(--text-muted)" }}>
        No technically accepted quotations awaiting Commercial Evaluation.
      </div>
    );
  }

  return (
    <>
      {corrQuoteId && (
        <section className="form-card" style={{ marginBottom: 18 }}>
          <div className="form-card-header">
            <div className="form-card-title">
              <span>Log Commercial Figure Correction (Quote #{corrQuoteId})</span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCorrQuoteId(null)}>
              Cancel
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
            <div>
              <label className="form-label">Revised Discount (&#8377;)</label>
              <input
                type="number"
                step="0.01"
                className="input-control"
                placeholder="Leave blank if unchanged"
                value={corrDisc}
                onChange={(e) => setCorrDisc(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Revised Freight (&#8377;)</label>
              <input
                type="number"
                step="0.01"
                className="input-control"
                placeholder="Leave blank if unchanged"
                value={corrFreight}
                onChange={(e) => setCorrFreight(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Revised GST Amount (&#8377;)</label>
              <input
                type="number"
                step="0.01"
                className="input-control"
                placeholder="Leave blank if unchanged"
                value={corrGst}
                onChange={(e) => setCorrGst(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Revised Payment Terms</label>
              <input
                className="input-control"
                placeholder="Leave blank if unchanged"
                value={corrPay}
                onChange={(e) => setCorrPay(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="form-label">Mandatory Correction Reason *</label>
            <textarea
              className="input-control"
              rows={2}
              required
              placeholder="Explain commercial clarification / calculation fix..."
              value={corrReason}
              onChange={(e) => setCorrReason(e.target.value)}
            />
          </div>
          <div className="form-actions-row" style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setCorrQuoteId(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={saveCorrection}>
              Save Correction &amp; Audit Log
            </button>
          </div>
        </section>
      )}

      {queue.map((item) => {
        const r = item.requisition;
        const quotes = item.quotations || [];
        return (
          <div className="proc-section-card" key={r.id}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  {r.requisition_id} — {r.title} (Technically Accepted Offers Only)
                </h3>
                <div style={{ fontSize: 12, color: "var(--text-sub)" }}>
                  PR Est. Budget: <strong>{r.estimated_total_cost_formatted}</strong> | Rejected quotes are excluded
                  automatically.
                </div>
              </div>
              <StatusBadge status={r.status} />
            </div>

            {(r.items || []).length > 0 && (
              <div className="table-responsive" style={{ marginBottom: 12 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Requested Product / Item</th>
                      <th>Category</th>
                      <th>Qty</th>
                      <th>Est. Unit Price</th>
                      <th>Est. Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.items.map((it, idx) => (
                      <tr key={it.id || idx}>
                        <td>
                          <strong>{it.item_name}</strong>
                        </td>
                        <td>{it.category || "-"}</td>
                        <td>
                          {it.quantity} {it.unit_measure || "Unit"}
                        </td>
                        <td className="amount-text">{it.estimated_unit_price_formatted}</td>
                        <td className="amount-text">
                          <strong>{it.estimated_total_formatted}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Supplier / Quote #</th>
                    <th>Basic &times; Qty</th>
                    <th>Discount</th>
                    <th>GST &amp; Taxes</th>
                    <th>Freight / Install / Other</th>
                    <th>Total Landed Cost (INR)</th>
                    <th>Terms</th>
                    <th>Commercial Decision</th>
                    <th>Remarks &amp; Corrections</th>
                  </tr>
                </thead>
                <tbody>
                  {quotes.map((q) => {
                    const fs = formState[q.id] || {};
                    return (
                      <tr key={q.id}>
                        <td>
                          <strong>{q.vendor_name}</strong>
                          <br />
                          <span style={{ fontSize: 11 }}>{q.quote_number}</span>
                        </td>
                        <td>
                          {q.unit_price_formatted} &times; {q.quoted_quantity}
                          <br />
                          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            Gross: {q.gross_amount_formatted}
                          </span>
                        </td>
                        <td className="amount-text">{q.discount_amount_formatted}</td>
                        <td className="amount-text">
                          {q.gst_amount_formatted} ({q.gst_percentage}%)
                          <br />
                          <span style={{ fontSize: 11 }}>Other Tax: {formatINR(q.other_taxes)}</span>
                        </td>
                        <td className="amount-text">
                          Freight: {q.delivery_charges_formatted}
                          <br />
                          <span style={{ fontSize: 11 }}>
                            Inst: {formatINR(q.installation_charges)} | Oth: {formatINR(q.other_charges)}
                          </span>
                        </td>
                        <td className="amount-text">
                          <strong style={{ color: "#1e3a8a", fontSize: 14 }}>
                            {q.total_landed_cost_formatted}
                          </strong>
                        </td>
                        <td style={{ fontSize: 11.5 }}>
                          Pay: {q.payment_terms}
                          <br />
                          Lead: {q.delivery_lead_time_days}d | Warr: {q.warranty_months}m
                        </td>
                        <td>
                          <select
                            className="input-control"
                            style={{ fontSize: 12 }}
                            value={fs.decision || "Commercially Accepted"}
                            onChange={(e) =>
                              setFormState((prev) => ({
                                ...prev,
                                [q.id]: { ...prev[q.id], decision: e.target.value },
                              }))
                            }
                          >
                            <option value="Commercially Accepted">Commercially Accepted</option>
                            <option value="Commercially Rejected">Commercially Rejected</option>
                            <option value="Clarification Required">Clarification Required</option>
                          </select>
                          <div style={{ marginTop: 4 }}>
                            <StatusBadge status={q.commercial_status} />
                          </div>
                        </td>
                        <td>
                          <textarea
                            className="input-control"
                            rows={2}
                            placeholder="Verify tax/freight calculations & remarks..."
                            value={fs.remarks || ""}
                            onChange={(e) =>
                              setFormState((prev) => ({
                                ...prev,
                                [q.id]: { ...prev[q.id], remarks: e.target.value },
                              }))
                            }
                          />
                          {canEval && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ marginTop: 4 }}
                              onClick={() => openCorrectionModal(q.id)}
                            >
                              Log Quotation Correction ({(q.correction_history || []).length})
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {canEval && (
              <div style={{ textAlign: "right", marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => submitPrCommEval(item)}
                >
                  Submit Commercial Evaluation
                </button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
