import React, { useEffect, useState } from "react";
import { apiFetch } from "../../utils/api";

export default function ProcAuditTab({ reloadNonce }) {
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/audit-logs/")
      .then((res) => {
        if (!cancelled) setLogs(res.audit_logs || []);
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

  return (
    <div className="proc-section-card">
      <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>
        Complete Enterprise Procurement Audit Trail ({logs.length})
      </h3>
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
            {logs.map((l, idx) => (
              <tr key={idx}>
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
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
