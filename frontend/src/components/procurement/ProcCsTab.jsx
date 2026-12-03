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

      <ProcModal
        open={Boolean(prepModal)}
        badge="MODULE 7: COMPARATIVE STATEMENT GENERATION"
        title={prepModal ? `Prepare CS — ${prepModal.req.requisition_id} (${prepModal.req.title})` : ""}
        subtitle="L1 Lowest Cost is highlighted for visibility only. Choose recommended vendor explicitly with justification."
        onClose={() => setPrepModal(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPrepModal(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={submitCs}>
              Generate CS &amp; Forward to Procurement Head
            </button>
          </>
        }
      >
        {prepModal && (
          <>
            <CsMatrixTable quotes={prepModal.allQuotes} lowestVendorId={prepModal.l1VendorId} />
            <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              <div>
                <label className="form-label">Recommend Compliant Vendor * (Not auto-selected)</label>
                <select
                  className="input-control"
                  value={recVendorId}
                  onChange={(e) => setRecVendorId(e.target.value)}
                >
                  <option value="">-- Explicitly Select Recommended Vendor --</option>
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
                  rows={3}
                  placeholder="Justify selection on cost, quality, SLA, delivery timeline, and compliance..."
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                />
              </div>
            </div>
          </>
        )}
      </ProcModal>
    </>
  );
}
