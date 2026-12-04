import React, { useEffect, useState } from "react";
import { API_BASE, apiFetch } from "../../utils/api";
import CsMatrixTable from "./CsMatrixTable";
import StatusBadge from "./StatusBadge";

export default function ProcApprovalTab({ reloadNonce, onReloadAll, showToast }) {
  const [data, setData] = useState(null);
  const [remarksMap, setRemarksMap] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/procurement-approval/")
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

  const pending = (data && data.pending_approvals) || [];
  const hist = (data && data.approval_history) || [];

  async function decide(csId, decision) {
    const remarks = (remarksMap[csId] || "").trim();
    if (decision !== "Approve" && !remarks) {
      return showToast("Remarks are mandatory when rejecting or requesting revision.", "error");
    }
    try {
      const res = await apiFetch(`/api/procurement/comparative-statements/${csId}/procurement-decide/`, {
        method: "POST",
        body: JSON.stringify({ decision, remarks }),
      });
      showToast(res.message, "success");
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <>
      <div className="proc-section-card">
        <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>
          Comparative Statements Awaiting Procurement Head Approval
        </h3>
        {pending.length ? (
          pending.map((cs) => (
            <div
              key={cs.id}
              style={{
                border: "1px solid var(--border-color)",
                borderRadius: 10,
                padding: 14,
                marginBottom: 14,
                background: "#f8fafc",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8,
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <strong>{cs.cs_number}</strong> | PR:{" "}
                  <strong>
                    {cs.pr_number} — {cs.pr_title}
                  </strong>{" "}
                  ({cs.department})
                  <br />
                  <span style={{ fontSize: 12.5 }}>
                    Recommended Supplier:{" "}
                    <strong style={{ color: "#1e3a8a" }}>{cs.recommended_vendor_name}</strong> (
                    {cs.recommended_landed_cost_formatted}) | L1: {cs.lowest_landed_vendor_name} (
                    {cs.lowest_landed_cost_formatted})
                  </span>
                </div>
                <a
                  className="btn btn-secondary btn-sm"
                  href={`${API_BASE}/api/procurement/comparative-statements/${cs.id}/pdf/`}
                  target="_blank"
                  rel="noreferrer"
                >
                  View CS PDF
                </a>
              </div>
              {(cs.items || []).length > 0 && (
                <div className="table-responsive" style={{ marginBottom: 10 }}>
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
                      {cs.items.map((it, idx) => (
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
              <CsMatrixTable
                quotes={cs.quotations}
                recommendedVendorId={cs.recommended_vendor_id}
                lowestVendorId={cs.lowest_landed_vendor_id}
              />
              <div style={{ margin: "10px 0", fontSize: 12.5 }}>
                <strong>Officer Justification:</strong> {cs.selection_justification}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                <textarea
                  className="input-control"
                  rows={2}
                  placeholder="Procurement Head review remarks..."
                  style={{ flex: 1, minWidth: 260 }}
                  value={remarksMap[cs.id] || ""}
                  onChange={(e) => setRemarksMap((prev) => ({ ...prev, [cs.id]: e.target.value }))}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => decide(cs.id, "Approve")}
                >
                  Approve &amp; Forward to Final HOD
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => decide(cs.id, "Revised CS")}
                >
                  Request Revised CS
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => decide(cs.id, "Reject")}
                >
                  Reject
                </button>
              </div>
            </div>
          ))
        ) : (
          <p style={{ color: "var(--text-muted)", textAlign: "center", padding: 20 }}>
            No Comparative Statements pending Procurement Head approval.
          </p>
        )}
      </div>

      <div className="proc-section-card">
        <h4 style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700 }}>
          Procurement Head Decision History
        </h4>
        <table className="data-table">
          <thead>
            <tr>
              <th>CS #</th>
              <th>PR #</th>
              <th>Recommended Supplier</th>
              <th>Decision</th>
              <th>Remarks</th>
              <th>Decided At</th>
            </tr>
          </thead>
          <tbody>
            {hist.length ? (
              hist.map((c) => (
                <tr key={c.id}>
                  <td>{c.cs_number}</td>
                  <td>{c.pr_number}</td>
                  <td>{c.recommended_vendor_name}</td>
                  <td>
                    <StatusBadge status={c.procurement_head_status} />
                  </td>
                  <td>{c.procurement_head_remarks}</td>
                  <td>{c.procurement_head_decided_at || "-"}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6}>None yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
