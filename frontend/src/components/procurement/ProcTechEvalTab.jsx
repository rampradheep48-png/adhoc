import React, { useEffect, useState } from "react";
import { API_BASE, apiFetch } from "../../utils/api";
import StatusBadge from "./StatusBadge";

export default function ProcTechEvalTab({ role, reloadNonce, onReloadAll, showToast }) {
  const [queue, setQueue] = useState([]);
  const [formState, setFormState] = useState({});
  const [error, setError] = useState("");
  const canSubmit = ["ADMIN", "REQUESTER"].includes(role);

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/technical-eval/")
      .then((data) => {
        if (cancelled) return;
        const items = data.items || [];
        setQueue(items);
        const init = {};
        items.forEach((item) => {
          (item.quotations || []).forEach((q) => {
            const ev = q.technical_evaluation || {};
            init[q.id] = {
              spec_compliance: ev.spec_compliance || "Compliant",
              quality_rating: ev.quality_rating || "High / Meets Standard",
              brand_model_verified: ev.brand_model_verified !== false,
              warranty_compliance: ev.warranty_compliance !== false,
              certifications_verified: ev.certifications_verified !== false,
              decision:
                ["Technically Accepted", "Technically Rejected", "Clarification Required"].includes(
                  q.technical_status
                )
                  ? q.technical_status
                  : "Technically Accepted",
              remarks: ev.remarks || "",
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

  function updateQuoteField(qId, field, value) {
    setFormState((prev) => ({
      ...prev,
      [qId]: { ...prev[qId], [field]: value },
    }));
  }

  async function submitPrTechEval(item) {
    const evaluations = [];
    for (const q of item.quotations || []) {
      const s = formState[q.id] || {};
      const remarks = (s.remarks || "").trim();
      if (!remarks) {
        return showToast("Evaluation remarks are mandatory for every vendor quotation.", "error");
      }
      evaluations.push({
        quotation_id: q.id,
        spec_compliance: s.spec_compliance || "Compliant",
        quality_rating: s.quality_rating || "High / Meets Standard",
        brand_model_verified: Boolean(s.brand_model_verified),
        performance_rating: "Meets SLA",
        warranty_compliance: Boolean(s.warranty_compliance),
        certifications_verified: Boolean(s.certifications_verified),
        other_requirements_met: true,
        decision: s.decision || "Technically Accepted",
        remarks,
      });
    }
    try {
      const res = await apiFetch(
        `/api/procurement/requisitions/${item.requisition.id}/technical-eval/`,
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

  if (!queue.length) {
    return (
      <div className="proc-section-card" style={{ textAlign: "center", padding: 32, color: "var(--text-muted)" }}>
        No quotations awaiting Technical Evaluation right now.
      </div>
    );
  }

  return (
    <>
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
                  {r.requisition_id} — {r.title} (RFQ: {item.rfq_number})
                </h3>
                <div style={{ fontSize: 12, color: "var(--text-sub)", marginTop: 2 }}>
                  <strong>Requested Specs:</strong> {r.specification_notes || "-"}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <StatusBadge status={r.status} />
              </div>
            </div>

            <div className="table-responsive" style={{ marginBottom: 12 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Requested Product / Item</th>
                    <th>Category</th>
                    <th>Qty</th>
                    <th>Est. Unit Price</th>
                    <th>Est. Total</th>
                    <th>Specs</th>
                  </tr>
                </thead>
                <tbody>
                  {(r.items || []).map((it, idx) => (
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
                      <td style={{ fontSize: 11.5 }}>{it.specifications || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Supplier / Quote #</th>
                    <th>Offered Brand &amp; Specs</th>
                    <th>Quote PDF</th>
                    <th>Spec / Quality / Performance</th>
                    <th>Warranty &amp; Certs</th>
                    <th>Tech Decision</th>
                    <th>Mandatory Technical Remarks</th>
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
                          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{q.quote_number}</span>
                        </td>
                        <td>
                          <strong>{q.brand_model || "-"}</strong>
                          <br />
                          <span style={{ fontSize: 11.5, color: "#475569" }}>
                            {q.offered_specifications || "-"}
                          </span>
                        </td>
                        <td>
                          {q.quotation_file_url ? (
                            <a
                              href={`${API_BASE}/api/procurement/quotations/${q.id}/file/`}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-secondary btn-sm"
                            >
                              View PDF
                            </a>
                          ) : (
                            q.quote_doc_name || "No File"
                          )}
                        </td>
                        <td>
                          <select
                            className="input-control"
                            style={{ marginBottom: 4, fontSize: 12 }}
                            value={fs.spec_compliance || "Compliant"}
                            onChange={(e) => updateQuoteField(q.id, "spec_compliance", e.target.value)}
                          >
                            <option>Compliant</option>
                            <option>Partially Compliant</option>
                            <option>Non-Compliant</option>
                          </select>
                          <select
                            className="input-control"
                            style={{ fontSize: 12 }}
                            value={fs.quality_rating || "High / Meets Standard"}
                            onChange={(e) => updateQuoteField(q.id, "quality_rating", e.target.value)}
                          >
                            <option>High / Meets Standard</option>
                            <option>Acceptable</option>
                            <option>Below Standard</option>
                          </select>
                        </td>
                        <td style={{ fontSize: 11.5 }}>
                          <label>
                            <input
                              type="checkbox"
                              checked={fs.brand_model_verified !== false}
                              onChange={(e) =>
                                updateQuoteField(q.id, "brand_model_verified", e.target.checked)
                              }
                            />{" "}
                            Brand/Model OK
                          </label>
                          <br />
                          <label>
                            <input
                              type="checkbox"
                              checked={fs.warranty_compliance !== false}
                              onChange={(e) =>
                                updateQuoteField(q.id, "warranty_compliance", e.target.checked)
                              }
                            />{" "}
                            Warranty ({q.warranty_months}m)
                          </label>
                          <br />
                          <label>
                            <input
                              type="checkbox"
                              checked={fs.certifications_verified !== false}
                              onChange={(e) =>
                                updateQuoteField(q.id, "certifications_verified", e.target.checked)
                              }
                            />{" "}
                            Certs ({q.certifications})
                          </label>
                        </td>
                        <td>
                          <select
                            className="input-control"
                            style={{ fontSize: 12 }}
                            value={fs.decision || "Technically Accepted"}
                            onChange={(e) => updateQuoteField(q.id, "decision", e.target.value)}
                          >
                            <option value="Technically Accepted">Technically Accepted</option>
                            <option value="Technically Rejected">Technically Rejected</option>
                            <option value="Clarification Required">Clarification Required</option>
                          </select>
                          <div style={{ marginTop: 4 }}>
                            <StatusBadge status={q.technical_status} />
                          </div>
                        </td>
                        <td>
                          <textarea
                            className="input-control"
                            rows={2}
                            placeholder="Mandatory evaluation remarks..."
                            value={fs.remarks || ""}
                            onChange={(e) => updateQuoteField(q.id, "remarks", e.target.value)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {canSubmit ? (
              <div style={{ textAlign: "right", marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => submitPrTechEval(item)}
                >
                  Submit Technical Evaluation
                </button>
              </div>
            ) : (
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8 }}>
                Read-only view (Original Requester performs Technical Evaluation).
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
