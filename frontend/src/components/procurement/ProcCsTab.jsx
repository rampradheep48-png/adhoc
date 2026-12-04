import React, { useEffect, useState } from "react";
import { API_BASE, apiFetch } from "../../utils/api";
import CsMatrixTable from "./CsMatrixTable";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

export default function ProcCsTab({ role, reloadNonce, onReloadAll, showToast }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const canPrepare = ["ADMIN", "PROCUREMENT_OFFICER"].includes(role);

  const [prepModal, setPrepModal] = useState(null);
  const [recVendorId, setRecVendorId] = useState("");
  const [justification, setJustification] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/comparative-statements/")
      .then((res) => {
        if (!cancelled) setData(res);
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

  const ready = (data && data.ready_for_cs) || [];
  const statements = (data && data.comparative_statements) || [];

  async function openPrepareModal(prId) {
    try {
      const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
      const r = res.requisition;
      const allQuotes = (r.rfq && r.rfq.quotations) || [];
      const compliant = allQuotes.filter(
        (q) => q.technical_status === "Technically Accepted" && q.commercial_status === "Commercially Accepted"
      );
      let minCost = Infinity;
      let l1VendorId = null;
      compliant.forEach((q) => {
        if (q.total_landed_cost < minCost) {
          minCost = q.total_landed_cost;
          l1VendorId = q.vendor_id;
        }
      });
      setRecVendorId("");
      setJustification("");
      setPrepModal({ req: r, allQuotes, compliant, l1VendorId });
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function submitCs() {
    if (!prepModal) return;
    if (!recVendorId) return showToast("Please explicitly select a compliant vendor.", "error");
    if (!justification.trim()) return showToast("Selection justification is mandatory.", "error");
    try {
      const out = await apiFetch(
        `/api/procurement/requisitions/${prepModal.req.id}/comparative-statement/`,
        {
          method: "POST",
          body: JSON.stringify({
            recommended_vendor_id: parseInt(recVendorId, 10),
            selection_justification: justification.trim(),
          }),
        }
      );
      showToast(out.message, "success");
      setPrepModal(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <>
      <section className="form-card" style={{ marginBottom: 18 }}>
        <div className="form-card-header" style={{ flexWrap: "wrap", gap: 10 }}>
          <div className="form-card-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <line x1="8" y1="13" x2="16" y2="13" />
              <line x1="8" y1="17" x2="16" y2="17" />
            </svg>
            <span>
              {prepModal
                ? `Prepare Comparative Statement — ${prepModal.req.requisition_id} (${prepModal.req.title})`
                : "Prepare Comparative Statement (CS)"}
            </span>
          </div>
          {canPrepare && ready.length > 0 && (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <select
                className="input-control"
                style={{ minWidth: 250, fontSize: 13 }}
                value={prepModal ? String(prepModal.req.id) : ""}
                onChange={(e) => {
                  const id = e.target.value;
                  if (id) openPrepareModal(Number(id));
                  else setPrepModal(null);
                }}
              >
                <option value="">-- Select PR Ready for CS --</option>
                {ready.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.requisition_id} — {r.title}
                  </option>
                ))}
              </select>
              {prepModal && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPrepModal(null)}>
                  Clear
                </button>
              )}
            </div>
          )}
        </div>

        {prepModal ? (
          <div>
            <CsMatrixTable quotes={prepModal.allQuotes} lowestVendorId={prepModal.l1VendorId} />
            <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              <div>
                <label className="form-label">Recommend Compliant Supplier * (Not auto-selected)</label>
                <select
                  className="input-control"
                  value={recVendorId}
                  onChange={(e) => setRecVendorId(e.target.value)}
                >
                  <option value="">-- Explicitly Select Recommended Supplier --</option>
                  {prepModal.compliant.map((q) => (
                    <option key={q.id} value={q.vendor_id}>
                      {q.vendor_name} — {q.total_landed_cost_formatted}{" "}
                      {q.vendor_id === prepModal.l1VendorId ? "(Lowest L1)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Mandatory Selection Justification *</label>
                <textarea
                  className="input-control"
                  rows={2}
                  placeholder="Justify selection on cost, quality, SLA, delivery timeline, and compliance..."
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                />
              </div>
              <div className="form-actions-row">
                <button type="button" className="btn btn-secondary" onClick={() => setPrepModal(null)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary" onClick={submitCs}>
                  Generate CS &amp; Forward to Procurement Head
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "6px 0" }}>
            {ready.length
              ? 'Select a PR ready for Comparative Statement above (or click "Prepare Comparative Statement" below) to compare offers and recommend a supplier inline.'
              : "No PRs currently awaiting Comparative Statement preparation."}
          </div>
        )}
      </section>

      <div className="proc-section-card">
        <h3 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 700 }}>
          Products in Comparative Statement Evaluation
        </h3>
        {(() => {
          const csProducts = [];
          ready.forEach((r) => {
            (r.items || []).forEach((it, idx) => {
              csProducts.push({
                key: `ready-${r.id}-${it.id || idx}`,
                pr_number: r.requisition_id,
                cs_label: "Pending CS",
                vendor: "Awaiting Selection",
                it,
              });
            });
          });
          statements.forEach((cs) => {
            (cs.items || []).forEach((it, idx) => {
              csProducts.push({
                key: `cs-${cs.id}-${it.id || idx}`,
                pr_number: cs.pr_number,
                cs_label: cs.cs_number,
                vendor: cs.recommended_vendor_name || "-",
                it,
              });
            });
          });
          return (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product / Item</th>
                    <th>Category</th>
                    <th>Qty</th>
                    <th>Est. Unit Price</th>
                    <th>Est. Total</th>
                    <th>PR #</th>
                    <th>CS #</th>
                    <th>Recommended Supplier</th>
                  </tr>
                </thead>
                <tbody>
                  {csProducts.length ? (
                    csProducts.map((row) => (
                      <tr key={row.key}>
                        <td>
                          <strong>{row.it.item_name}</strong>
                        </td>
                        <td>{row.it.category || "-"}</td>
                        <td>
                          {row.it.quantity} {row.it.unit_measure || "Unit"}
                        </td>
                        <td className="amount-text">{row.it.estimated_unit_price_formatted}</td>
                        <td className="amount-text">
                          <strong>{row.it.estimated_total_formatted}</strong>
                        </td>
                        <td>
                          <span className="id-badge">{row.pr_number}</span>
                        </td>
                        <td>{row.cs_label}</td>
                        <td>{row.vendor}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                        No products in Comparative Statement stage yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>

      <div className="proc-section-card">
        <h3 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 700 }}>
          Requisitions Ready for Comparative Statement (CS)
        </h3>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>PR #</th>
                <th>Title</th>
                <th>Est. Budget</th>
                <th>Commercially Verified Quotes</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {ready.length ? (
                ready.map((r) => {
                  const compliantCount = r.rfq?.quotations
                    ? r.rfq.quotations.filter((q) => q.commercial_status === "Commercially Accepted").length
                    : 0;
                  return (
                    <tr key={r.id}>
                      <td>
                        <span className="id-badge">{r.requisition_id}</span>
                      </td>
                      <td>
                        <strong>{r.title}</strong>
                      </td>
                      <td className="amount-text">{r.estimated_total_cost_formatted}</td>
                      <td>{compliantCount} compliant offer(s)</td>
                      <td>
                        {canPrepare ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => openPrepareModal(r.id)}
                          >
                            Prepare Comparative Statement
                          </button>
                        ) : (
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            Officer action pending
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                    No PRs currently awaiting CS preparation.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {statements.map((cs) => (
        <div className="proc-section-card" key={cs.id}>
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
              <h4 style={{ margin: 0, fontSize: 15.5, fontWeight: 800 }}>
                {cs.cs_number} — {cs.pr_number} ({cs.pr_title})
              </h4>
              <div style={{ fontSize: 12, color: "var(--text-sub)" }}>
                Recommended: <strong>{cs.recommended_vendor_name}</strong> ({cs.recommended_landed_cost_formatted}) |
                L1 Lowest: <strong>{cs.lowest_landed_vendor_name}</strong> ({cs.lowest_landed_cost_formatted})
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <StatusBadge status={cs.pr_status} />
              <a
                className="btn btn-primary btn-sm"
                href={`${API_BASE}/api/procurement/comparative-statements/${cs.id}/pdf/`}
                target="_blank"
                rel="noreferrer"
              >
                Download CS PDF
              </a>
            </div>
          </div>
          <CsMatrixTable
            quotes={cs.quotations}
            recommendedVendorId={cs.recommended_vendor_id}
            lowestVendorId={cs.lowest_landed_vendor_id}
          />
          <div
            style={{
              marginTop: 10,
              background: "#f8fafc",
              padding: "10px 12px",
              borderRadius: 8,
              fontSize: 12.5,
            }}
          >
            <strong>Officer Selection Justification:</strong> {cs.selection_justification}
            <br />
            <span style={{ color: "var(--text-muted)" }}>
              Proc Head: {cs.procurement_head_status} ({cs.procurement_head_remarks || "-"}) | Final HOD:{" "}
              {cs.final_hod_status} ({cs.final_hod_remarks || "-"})
            </span>
          </div>
        </div>
      ))}
    </>
  );
}
