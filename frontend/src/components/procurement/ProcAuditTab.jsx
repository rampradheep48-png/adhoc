import React, { useEffect, useState } from "react";
import { apiFetch } from "../../utils/api";
import StatusBadge from "./StatusBadge";

export default function ProcAuditTab({ reloadNonce }) {
  const [logs, setLogs] = useState([]);
  const [transitions, setTransitions] = useState([]);
  const [searchQ, setSearchQ] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    const qs = searchQ.trim() ? `?q=${encodeURIComponent(searchQ.trim())}` : "";
    apiFetch(`/api/procurement/audit-logs/${qs}`)
      .then((res) => {
        if (!cancelled) {
          setLogs(res.audit_logs || []);
          setTransitions(res.workflow_history || []);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce, searchQ]);

  if (error) {
    return (
      <div className="proc-section-card" style={{ borderLeft: "4px solid #dc2626", color: "#991b1b" }}>
        <strong>Error loading screen:</strong> {error}
      </div>
    );
  }

  return (
    <>
      <div className="proc-section-card" style={{ marginBottom: 18 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 12,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Complete Enterprise Procurement Audit Trail ({logs.length})
          </h3>
          <input
            type="text"
            className="input-control"
            style={{ width: 260 }}
            placeholder="Filter by PR #, actor, action..."
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
          />
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>PR #</th>
                <th>Step #</th>
                <th>Stage</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.length ? (
                logs.map((l, idx) => (
                  <tr key={l.id || idx}>
                    <td>{l.timestamp}</td>
                    <td>
                      <strong>{l.requisition_id}</strong>
                    </td>
                    <td>{l.step_number}</td>
                    <td>{l.step_name}</td>
                    <td>{l.action}</td>
                    <td>
                      {l.actor_name} ({l.actor_role})
                    </td>
                    <td>{l.details}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                    No audit records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="proc-section-card">
        <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>
          Workflow Status Transitions ({transitions.length})
        </h3>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>PR #</th>
                <th>Previous Status</th>
                <th>New Status</th>
                <th>Decision</th>
                <th>Action By</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {transitions.length ? (
                transitions.map((w, idx) => (
                  <tr key={w.id || idx}>
                    <td>{w.timestamp}</td>
                    <td>
                      <strong>{w.requisition_id}</strong>
                    </td>
                    <td>
                      <StatusBadge status={w.previous_status} />
                    </td>
                    <td>
                      <StatusBadge status={w.new_status} />
                    </td>
                    <td>{w.decision}</td>
                    <td>{w.action_by}</td>
                    <td>{w.remarks}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                    No workflow transitions recorded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
