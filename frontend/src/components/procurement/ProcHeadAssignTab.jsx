import React, { useEffect, useState } from "react";
import { apiFetch } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

export default function ProcHeadAssignTab({ reloadNonce, onReloadAll, showToast }) {
  const [headRes, setHeadRes] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [error, setError] = useState("");

  const [modalInfo, setModalInfo] = useState(null);
  const [officerId, setOfficerId] = useState("");
  const [priority, setPriority] = useState("Standard");
  const [targetDate, setTargetDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0]
  );
  const [reason, setReason] = useState("");
  const [instructions, setInstructions] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    Promise.all([
      apiFetch("/api/procurement/head/approved-prs/"),
      apiFetch("/api/procurement/head/assignments/"),
      apiFetch("/api/procurement/officers/"),
    ])
      .then(([h, a, o]) => {
        if (!cancelled) {
          setHeadRes(h);
          setAssignments(a.assignments || []);
          setOfficers(o.officers || []);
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

  const st = (headRes && headRes.stats) || {};
  const awaiting = (headRes && headRes.awaiting_assignment) || [];
  const assigned = (headRes && headRes.assigned_requests) || [];
  const combined = [...awaiting, ...assigned];

  function openModal(prId, isReassign) {
    setModalInfo({ prId, isReassign });
    setOfficerId(officers[0] ? String(officers[0].id) : "");
    setPriority("Standard");
    setTargetDate(new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0]);
    setReason("");
    setInstructions("");
  }

  async function confirmAssign() {
    if (!modalInfo) return;
    const oid = parseInt(officerId, 10);
    if (!oid) return showToast("Please select a Procurement Officer.", "error");
    try {
      if (modalInfo.isReassign) {
        if (!reason.trim()) return showToast("Reassignment reason is mandatory.", "error");
        const res = await apiFetch("/api/procurement/head/reassign/", {
          method: "POST",
          body: JSON.stringify({
            requisition_id: modalInfo.prId,
            new_officer_id: oid,
            reassignment_reason: reason.trim(),
            instructions: instructions.trim(),
          }),
        });
        showToast(res.message, "success");
      } else {
        const res = await apiFetch("/api/procurement/head/assign/", {
          method: "POST",
          body: JSON.stringify({
            requisition_id: modalInfo.prId,
            officer_id: oid,
            priority,
            expected_completion_date: targetDate,
            instructions: instructions.trim(),
          }),
        });
        showToast(res.message, "success");
      }
      setModalInfo(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dbeafe", color: "#1e40af", fontWeight: 800 }}>
            HOD
          </div>
          <div>
            <div className="stat-val">{st.hod_approved_total || 0}</div>
            <div className="stat-desc">HOD-Approved PRs</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 800 }}>
            UN
          </div>
          <div>
            <div className="stat-val">{st.unassigned_count || 0}</div>
            <div className="stat-desc">Awaiting Officer Assignment</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800 }}>
            ASN
          </div>
          <div>
            <div className="stat-val">{st.assigned_count || 0}</div>
            <div className="stat-desc">Assigned to Officers</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#f3e8ff", color: "#6b21a8", fontWeight: 800 }}>
            CS
          </div>
          <div>
            <div className="stat-val">{st.pending_procurement_approval || 0}</div>
            <div className="stat-desc">Awaiting Proc Head Approval</div>
          </div>
        </div>
      </div>

      <section className="form-card" style={{ marginBottom: 18 }}>
        <div className="form-card-header">
          <div className="form-card-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="8.5" cy="7" r="4" />
              <line x1="20" y1="8" x2="20" y2="14" />
              <line x1="23" y1="11" x2="17" y2="11" />
            </svg>
            <span>
              {modalInfo
                ? `${modalInfo.isReassign ? "Reassign" : "Assign"} Procurement Officer — PR #${modalInfo.prId}`
                : "Assign / Reassign Procurement Officer"}
            </span>
          </div>
          {combined.length > 0 && (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <select
                className="input-control"
                style={{ minWidth: 260, fontSize: 13 }}
                value={modalInfo ? String(modalInfo.prId) : ""}
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) {
                    setModalInfo(null);
                    return;
                  }
                  const pr = combined.find((x) => String(x.id) === id);
                  if (pr) openModal(pr.id, Boolean(pr.assigned_officer_id));
                }}
              >
                <option value="">-- Select HOD-Approved PR --</option>
                {combined.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.po_number ? `${r.po_number} / ` : ""}{r.requisition_id} — {r.title} ({r.assigned_officer || "Unassigned"})
                  </option>
                ))}
              </select>
              {modalInfo && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalInfo(null)}>
                  Clear
                </button>
              )}
            </div>
          )}
        </div>

        {modalInfo ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="form-grid-po">
              <div className="form-group">
                <label className="form-label">Select Procurement Officer *</label>
                <select
                  className="input-control"
                  value={officerId}
                  onChange={(e) => setOfficerId(e.target.value)}
                >
                  {officers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} (@{o.username}) — Active tasks: {o.active_tasks_count}
                    </option>
                  ))}
                </select>
              </div>
              {modalInfo.isReassign ? (
                <div className="form-group" style={{ gridColumn: "span 2" }}>
                  <label className="form-label">Mandatory Reassignment Reason *</label>
                  <input
                    type="text"
                    className="input-control"
                    placeholder="Explain why this PR is being reassigned..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
              ) : (
                <>
                  <div className="form-group">
                    <label className="form-label">Priority</label>
                    <select
                      className="input-control"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                    >
                      <option>Standard</option>
                      <option>Urgent</option>
                      <option>Critical</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Target Completion Date</label>
                    <input
                      type="date"
                      className="input-control"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                    />
                  </div>
                </>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Assignment Instructions</label>
              <textarea
                className="input-control"
                rows={2}
                placeholder="Provide sourcing instructions, minimum 3 supplier quotes..."
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </div>
            <div className="form-actions-row">
              <button type="button" className="btn btn-secondary" onClick={() => setModalInfo(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={confirmAssign}>
                {modalInfo.isReassign ? "Confirm Reassignment" : "Assign Officer"}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "6px 0" }}>
            {combined.length
              ? 'Select an HOD-Approved PR above or click "Assign Officer" / "Reassign Officer" below to configure assignment inline.'
              : "No HOD-approved PRs awaiting assignment."}
          </div>
        )}
      </section>

      <div className="proc-section-card">
        <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>
          Approved Products Ready for Sourcing
        </h3>
        {(() => {
          const sourcingItems = [];
          combined.forEach((r) => {
            (r.items || []).forEach((it, idx) => {
              sourcingItems.push({ key: `${r.id}-${it.id || idx}`, r, it });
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
                    <th>Est. Total</th>
                    <th>PR #</th>
                    <th>Assigned Officer</th>
                    <th>Assignment Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sourcingItems.length ? (
                    sourcingItems.map(({ key, r, it }) => {
                      const isReassign = Boolean(r.assigned_officer_id);
                      return (
                        <tr key={key}>
                          <td>
                            <strong>{it.item_name}</strong>
                          </td>
                          <td>{it.category || "-"}</td>
                          <td>
                            {it.quantity} {it.unit_measure || "Unit"}
                          </td>
                          <td className="amount-text">
                            <strong>{it.estimated_total_formatted}</strong>
                          </td>
                          <td>
                            <span className="id-badge">{r.requisition_id}</span>
                          </td>
                          <td>
                            <strong>{r.assigned_officer || "Unassigned"}</strong>
                          </td>
                          <td>
                            <StatusBadge status={r.assignment_status} />
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`btn btn-${isReassign ? "secondary" : "primary"} btn-sm`}
                              onClick={() => openModal(r.id, isReassign)}
                            >
                              {isReassign ? "Reassign" : "Assign"}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                        No approved products in queue.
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
        <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>
          HOD-Approved PRs — Pending Assignment / Reassignment
        </h3>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>PR #</th>
                <th>Title</th>
                <th>Requester / Dept</th>
                <th>Est. Value</th>
                <th>HOD Status</th>
                <th>Assigned Officer</th>
                <th>Assignment Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {combined.length ? (
                combined.map((r) => {
                  const isReassign = Boolean(r.assigned_officer_id);
                  return (
                    <tr key={r.id}>
                      <td>
                        {r.po_number && (
                          <div style={{ marginBottom: 4 }}>
                            <span className="id-badge" style={{ background: "#dbeafe", color: "#1d4ed8" }}>
                              {r.po_number}
                            </span>
                          </div>
                        )}
                        <span className="id-badge">{r.requisition_id}</span>
                      </td>
                      <td>
                        <strong>{r.title}</strong> ({r.items_count || 0} items)
                      </td>
                      <td>
                        {r.requester_name} ({r.department})
                      </td>
                      <td className="amount-text">{r.estimated_total_cost_formatted}</td>
                      <td>
                        <StatusBadge status={r.hod_approval_status} />
                      </td>
                      <td>
                        <strong>{r.assigned_officer || "Unassigned"}</strong>
                      </td>
                      <td>
                        <StatusBadge status={r.assignment_status} />
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`btn btn-${isReassign ? "secondary" : "primary"} btn-sm`}
                          onClick={() => openModal(r.id, isReassign)}
                        >
                          {isReassign ? "Reassign Officer" : "Assign Officer"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>
                    No HOD-approved PRs yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="proc-section-card">
        <h4 style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700 }}>
          Officer Assignment &amp; Reassignment Audit History
        </h4>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>PR #</th>
                <th>Officer</th>
                <th>Assigned By</th>
                <th>Date</th>
                <th>Status</th>
                <th>Instructions / Reassignment Reason</th>
              </tr>
            </thead>
            <tbody>
              {assignments.length ? (
                assignments.map((a, idx) => (
                  <tr key={idx}>
                    <td>
                      <strong>{a.pr_number}</strong>
                    </td>
                    <td>{a.assigned_officer_name}</td>
                    <td>{a.assigned_by}</td>
                    <td>{a.assigned_date}</td>
                    <td>
                      <StatusBadge status={a.assignment_status} />
                    </td>
                    <td>{a.instructions || a.reassignment_reason || "-"}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>No assignments recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
