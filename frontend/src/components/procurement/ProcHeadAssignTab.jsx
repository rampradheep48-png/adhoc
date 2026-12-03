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

      <ProcModal
        open={Boolean(modalInfo)}
        badge={
          modalInfo?.isReassign
            ? "REASSIGN OFFICER (AUDIT LOGGED)"
            : "MODULE 3: ASSIGN PROCUREMENT OFFICER"
        }
        title={modalInfo ? `${modalInfo.isReassign ? "Reassign" : "Assign"} Officer for PR #${modalInfo.prId}` : ""}
        subtitle="Only the assigned officer sees and handles this requisition in their login."
        wide={false}
        onClose={() => setModalInfo(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalInfo(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={confirmAssign}>
              {modalInfo?.isReassign ? "Confirm Reassignment" : "Assign Officer"}
            </button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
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
          {modalInfo?.isReassign ? (
            <div>
              <label className="form-label">Mandatory Reassignment Reason *</label>
              <textarea
                className="input-control"
                rows={2}
                placeholder="Explain why this PR is being reassigned..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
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
              <div>
                <label className="form-label">Target Completion Date</label>
                <input
                  type="date"
                  className="input-control"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </div>
            </div>
          )}
          <div>
            <label className="form-label">Assignment Instructions</label>
            <textarea
              className="input-control"
              rows={2}
              placeholder="Provide sourcing instructions, minimum 3 vendor quotes..."
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </div>
        </div>
      </ProcModal>
    </>
  );
}
