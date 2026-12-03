import React, { useEffect, useState } from "react";
import { apiFetch } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

export default function ProcHodTab({ reloadNonce, onReloadAll, showToast }) {
  const [pendingRes, setPendingRes] = useState(null);
  const [approvedRes, setApprovedRes] = useState(null);
  const [reviewReq, setReviewReq] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    Promise.all([
      apiFetch("/api/procurement/hod/pending/"),
      apiFetch("/api/procurement/hod/approved/"),
    ])
      .then(([p, a]) => {
        if (!cancelled) {
          setPendingRes(p);
          setApprovedRes(a);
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
        <strong>Error loading screen:</strong> {error}
      </div>
    );
  }

  const st = (pendingRes && pendingRes.stats) || {};
  const pending = (pendingRes && pendingRes.pending_requisitions) || [];
  const approved = (approvedRes && approvedRes.approved_requisitions) || [];
  const rejected = (pendingRes && pendingRes.rejected_requisitions) || [];

  async function openDecision(prId) {
    try {
      const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
      setRemarks("");
      setReviewReq(res.requisition);
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function decide(type) {
    if (!reviewReq) return;
    const text = remarks.trim();
    if (type === "reject" && !text) return showToast("Rejection reason is mandatory.", "error");
    if (type === "clarify" && !text) return showToast("Clarification remarks are mandatory.", "error");
    try {
      const endpoint =
        type === "approve"
          ? `/api/procurement/hod/${reviewReq.id}/approve/`
          : type === "reject"
          ? `/api/procurement/hod/${reviewReq.id}/reject/`
          : `/api/procurement/hod/${reviewReq.id}/clarify/`;
      const body =
        type === "approve"
          ? { comments: text }
          : type === "reject"
          ? { reason: text }
          : { clarification_notes: text };
      const res = await apiFetch(endpoint, { method: "POST", body: JSON.stringify(body) });
      showToast(res.message, type === "approve" ? "success" : "info");
      setReviewReq(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 800 }}>
            PND
          </div>
          <div>
            <div className="stat-val">{st.awaiting_count || 0}</div>
            <div className="stat-desc">Pending HOD Approval</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800 }}>
            APR
          </div>
          <div>
            <div className="stat-val">{st.approved_count || 0}</div>
            <div className="stat-desc">Approved PRs</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fee2e2", color: "#b91c1c", fontWeight: 800 }}>
            REJ
          </div>
          <div>
            <div className="stat-val">{st.rejected_count || 0}</div>
            <div className="stat-desc">Rejected PRs</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dbeafe", color: "#1e40af", fontWeight: 800 }}>
            &#8377;
          </div>
          <div>
            <div className="stat-val">{st.total_value_under_review_formatted || "₹0.00"}</div>
            <div className="stat-desc">Pending Value Under Review</div>
          </div>
        </div>
      </div>

      <div className="proc-section-card">
        <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>
          Requisitions Awaiting HOD Approval
        </h3>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>PR #</th>
                <th>Title &amp; Items</th>
                <th>Requester</th>
                <th>Dept / Cost Centre</th>
                <th>Req. Date</th>
                <th>Est. Value</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pending.length ? (
                pending.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="id-badge">{r.requisition_id}</span>
                    </td>
                    <td>
                      <strong>{r.title}</strong> ({r.items_count || 0} items)
                    </td>
                    <td>{r.requester_name}</td>
                    <td>
                      {r.department} / {r.cost_centre}
                    </td>
                    <td>{r.required_delivery_date}</td>
                    <td className="amount-text">
                      <strong>{r.estimated_total_cost_formatted}</strong>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => openDecision(r.id)}
                      >
                        Review &amp; Decide
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>
                    No pending PRs awaiting HOD approval.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <div className="proc-section-card" style={{ marginBottom: 0 }}>
          <h4 style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700 }}>
            Approved PRs (Forwarded to Procurement Team)
          </h4>
          <table className="data-table">
            <thead>
              <tr>
                <th>PR #</th>
                <th>Title</th>
                <th>Est. Value</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {approved.length ? (
                approved.slice(0, 12).map((r) => (
                  <tr key={r.id}>
                    <td>{r.requisition_id}</td>
                    <td>{r.title}</td>
                    <td className="amount-text">{r.estimated_total_cost_formatted}</td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4}>None yet</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="proc-section-card" style={{ marginBottom: 0 }}>
          <h4 style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700 }}>Rejected PRs</h4>
          <table className="data-table">
            <thead>
              <tr>
                <th>PR #</th>
                <th>Title</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {rejected.length ? (
                rejected.slice(0, 12).map((r) => (
                  <tr key={r.id}>
                    <td>{r.requisition_id}</td>
                    <td>{r.title}</td>
                    <td>{r.hod_remarks}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3}>None rejected</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ProcModal
        open={Boolean(reviewReq)}
        badge="MODULE 2: HOD PR APPROVAL"
        title={reviewReq ? `Review ${reviewReq.requisition_id} — ${reviewReq.title}` : ""}
        subtitle={
          reviewReq
            ? `Requester: ${reviewReq.requester_name} (${reviewReq.department}) | Est. Budget: ${reviewReq.estimated_total_cost_formatted}`
            : ""
        }
        onClose={() => setReviewReq(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setReviewReq(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => decide("clarify")}>
              Request Clarification
            </button>
            <button type="button" className="btn btn-danger" onClick={() => decide("reject")}>
              Reject PR
            </button>
            <button type="button" className="btn btn-primary" onClick={() => decide("approve")}>
              Approve &amp; Forward to Procurement Team
            </button>
          </>
        }
      >
        {reviewReq && (
          <>
            <div
              style={{
                background: "#f8fafc",
                padding: 12,
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 13,
                marginBottom: 12,
              }}
            >
              <div>
                <strong>Justification:</strong> {reviewReq.business_justification || "-"}
              </div>
              <div style={{ marginTop: 4 }}>
                <strong>Specifications:</strong> {reviewReq.specification_notes || "-"}
              </div>
            </div>
            <table className="data-table" style={{ marginBottom: 14 }}>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Unit Price</th>
                  <th>Est. Total</th>
                  <th>Specs</th>
                </tr>
              </thead>
              <tbody>
                {(reviewReq.items || []).map((i, idx) => (
                  <tr key={idx}>
                    <td>
                      <strong>{i.item_name}</strong>
                    </td>
                    <td>
                      {i.quantity} {i.unit_measure}
                    </td>
                    <td className="amount-text">{i.estimated_unit_price_formatted}</td>
                    <td className="amount-text">{i.estimated_total_formatted}</td>
                    <td>{i.specifications}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div>
              <label className="form-label">HOD Decision Comments / Rejection Reason *</label>
              <textarea
                className="input-control"
                rows={3}
                placeholder="Mandatory for Rejection or Clarification Request..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
            </div>
          </>
        )}
      </ProcModal>
    </>
  );
}
