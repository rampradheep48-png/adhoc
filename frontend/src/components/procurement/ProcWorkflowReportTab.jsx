import React, { useEffect, useState } from "react";
import { API_BASE, apiFetch } from "../../utils/api";
import StatusBadge from "./StatusBadge";

export default function ProcWorkflowReportTab({ reloadNonce, onNavigateStep, showToast }) {
  const [records, setRecords] = useState([]);
  const [kpis, setKpis] = useState(null);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/workflow-overview/")
      .then((res) => {
        if (!cancelled) {
          const recs = res.records || [];
          setRecords(recs);
          setKpis(res.workflow_kpis || null);
          if (recs.length && (!selectedId || !recs.some((r) => r.requisition_id === selectedId))) {
            setSelectedId(recs[0].requisition_id);
          }
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce, selectedId]);

  if (error) {
    return (
      <div className="proc-section-card" style={{ borderLeft: "4px solid #dc2626", color: "#991b1b" }}>
        <strong>Error loading Workflow Status File:</strong> {error}
      </div>
    );
  }

  const activeRec = records.find((r) => r.requisition_id === selectedId) || records[0] || null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {kpis && (
        <div className="proc-section-card" style={{ padding: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h4 style={{ margin: 0, fontSize: 14.5 }}>Procurement Lifecycle KPIs</h4>
            <span className="badge badge-blue">Live Telemetry</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 10 }}>
            <div style={{ background: "#f8fafc", border: "1px solid var(--border-color)", borderRadius: 8, padding: 10 }}>
              <div className="proc-muted-xs">PR-to-PO Cycle Time</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-main)" }}>{kpis.pr_to_po_cycle_days} days</div>
            </div>
            <div style={{ background: "#f8fafc", border: "1px solid var(--border-color)", borderRadius: 8, padding: 10 }}>
              <div className="proc-muted-xs">On-Time Delivery Rate</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "#15803d" }}>{kpis.on_time_delivery_rate}%</div>
            </div>
            <div style={{ background: "#f8fafc", border: "1px solid var(--border-color)", borderRadius: 8, padding: 10 }}>
              <div className="proc-muted-xs">Invoice Matching Accuracy</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "#1d4ed8" }}>{kpis.invoice_matching_accuracy}%</div>
            </div>
            <div style={{ background: "#f8fafc", border: "1px solid var(--border-color)", borderRadius: 8, padding: 10 }}>
              <div className="proc-muted-xs">Exception Resolution Time</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-main)" }}>{kpis.exception_resolution_days} days</div>
            </div>
            <div style={{ background: "#f8fafc", border: "1px solid var(--border-color)", borderRadius: 8, padding: 10 }}>
              <div className="proc-muted-xs">PO Compliance Rate</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "#15803d" }}>{kpis.po_compliance_rate}%</div>
            </div>
            <div style={{ background: "#f8fafc", border: "1px solid var(--border-color)", borderRadius: 8, padding: 10 }}>
              <div className="proc-muted-xs">Supplier Lead Time</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-main)" }}>{kpis.avg_supplier_lead_time_days} days</div>
            </div>
          </div>
        </div>
      )}

      <div className="proc-section-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>Step 9: Auditable Procurement File &amp; 5-Part Execution Report</h3>
            <p className="proc-card-desc" style={{ margin: "3px 0 0" }}>
              Select any Purchase Requisition to inspect its 9-step provenance, linked documents, approvals, exceptions, and next required action.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <select
              className="input-control"
              style={{ minWidth: 280 }}
              value={activeRec ? activeRec.requisition_id : ""}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {records.map((r) => (
                <option key={r.requisition_id} value={r.requisition_id}>
                  {r.requisition_id} — {r.title} (Step {r.current_step_number}/9)
                </option>
              ))}
            </select>
            {activeRec && (
              <a
                className="btn btn-secondary btn-sm"
                href={`${API_BASE}/api/procurement/requisitions/${activeRec.pr_pk}/pdf/`}
                target="_blank"
                rel="noreferrer"
              >
                PR PDF
              </a>
            )}
          </div>
        </div>

        {!activeRec ? (
          <div className="empty-state">No procurement transactions recorded yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Part 1: Current Step & 9-Step Progress */}
            <div style={{ background: "#f8fafc", border: "1px solid var(--border-color)", borderRadius: 10, padding: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                <div>
                  <div className="proc-muted-xs">1. CURRENT STEP &amp; STATUS</div>
                  <div style={{ fontSize: 15.5, fontWeight: 800, color: "var(--text-main)", marginTop: 2 }}>
                    {activeRec.current_step_display}
                  </div>
                </div>
                <span className="badge badge-green">{activeRec.retention_policy}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 6 }}>
                {(activeRec.nine_steps || []).map((st) => {
                  const bg =
                    st.status === "Completed"
                      ? "#dcfce7"
                      : st.status === "In Progress"
                        ? "#dbeafe"
                        : st.status === "Blocked"
                          ? "#fee2e2"
                          : "#fff";
                  const fg =
                    st.status === "Completed"
                      ? "#166534"
                      : st.status === "In Progress"
                        ? "#1d4ed8"
                        : st.status === "Blocked"
                          ? "#991b1b"
                          : "#64748b";
                  return (
                    <button
                      key={st.step}
                      type="button"
                      onClick={() => onNavigateStep && onNavigateStep(st.tab_id)}
                      style={{
                        textAlign: "left",
                        padding: "7px 8px",
                        borderRadius: 8,
                        border: "1px solid var(--border-color)",
                        background: bg,
                        color: fg,
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ fontSize: 10.5, fontWeight: 800 }}>Step {st.step}</div>
                      <div style={{ fontSize: 11.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {st.title}
                      </div>
                      <div style={{ fontSize: 10, opacity: 0.85 }}>{st.status}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              {/* Part 2: Documents Created or Updated */}
              <div style={{ border: "1px solid var(--border-color)", borderRadius: 10, padding: 12 }}>
                <div className="proc-muted-xs" style={{ marginBottom: 8 }}>2. DOCUMENTS CREATED OR UPDATED</div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Document</th>
                        <th>ID</th>
                        <th>Date</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(activeRec.documents || []).map((d, idx) => (
                        <tr key={idx}>
                          <td className="proc-muted-xs"><strong>{d.type}</strong></td>
                          <td>{d.id}</td>
                          <td className="proc-muted-xs">{d.date || "-"}</td>
                          <td><StatusBadge status={d.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Part 3: Approvals Obtained */}
              <div style={{ border: "1px solid var(--border-color)", borderRadius: 10, padding: 12 }}>
                <div className="proc-muted-xs" style={{ marginBottom: 8 }}>3. APPROVALS OBTAINED</div>
                {(activeRec.approvals || []).length ? (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Stage</th>
                          <th>Approver</th>
                          <th>Timestamp</th>
                          <th>Decision</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeRec.approvals.map((ap, idx) => (
                          <tr key={idx}>
                            <td className="proc-muted-xs"><strong>{ap.stage}</strong></td>
                            <td>{ap.approver}</td>
                            <td className="proc-muted-xs">{ap.timestamp}</td>
                            <td><StatusBadge status={ap.decision} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="proc-muted-xs">No formal approval decisions logged yet.</div>
                )}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              {/* Part 4: Exceptions or Blockers */}
              <div style={{ border: "1px solid var(--border-color)", borderRadius: 10, padding: 12 }}>
                <div className="proc-muted-xs" style={{ marginBottom: 8 }}>4. EXCEPTIONS OR BLOCKERS</div>
                {(activeRec.exceptions || []).length ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {activeRec.exceptions.map((ex, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: "8px 10px",
                          borderRadius: 8,
                          fontSize: 12.5,
                          background: ex.severity === "Blocker" ? "#fef2f2" : ex.severity === "Warning" ? "#fffbeb" : "#eff6ff",
                          border: `1px solid ${ex.severity === "Blocker" ? "#fecaca" : ex.severity === "Warning" ? "#fde68a" : "#bfdbfe"}`,
                        }}
                      >
                        <strong>[{ex.severity}]</strong> {ex.title}
                        <div className="proc-muted-xs" style={{ marginTop: 2 }}>
                          Owner: {ex.owner} &middot; Due: {ex.due_date || "-"}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ color: "#15803d", fontSize: 13, fontWeight: 600 }}>
                    No active exceptions, compliance warnings, or payment blockers.
                  </div>
                )}
              </div>

              {/* Part 5: Next Required Action & Responsible Role */}
              <div style={{ border: "1px solid var(--border-color)", borderRadius: 10, padding: 12, background: "#f8fafc", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div>
                  <div className="proc-muted-xs" style={{ marginBottom: 6 }}>5. NEXT REQUIRED ACTION &amp; RESPONSIBLE ROLE</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-main)", marginBottom: 6 }}>
                    {activeRec.next_action?.action}
                  </div>
                  <div className="proc-muted-xs">
                    Responsible Owner: <strong>{activeRec.next_action?.responsible_role}</strong>
                  </div>
                </div>
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onNavigateStep && onNavigateStep(activeRec.next_action?.tab_id || "step1")}
                  >
                    Open Responsible Step &rarr;
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
