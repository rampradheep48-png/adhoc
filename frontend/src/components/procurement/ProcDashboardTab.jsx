import React, { useEffect, useState } from "react";
import { apiFetch } from "../../utils/api";

export default function ProcDashboardTab({ role, dashboard }) {
  const [reports, setReports] = useState(null);
  const k = (dashboard && dashboard.kpis) || {};
  const auditLogs = (dashboard && dashboard.recent_audit_logs) || [];

  useEffect(() => {
    let cancelled = false;
    if (["ADMIN", "PROCUREMENT_HEAD", "ACCOUNTANT", "HOD"].includes(role)) {
      apiFetch("/api/procurement/reports/")
        .then((rep) => {
          if (!cancelled) setReports(rep);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [role, dashboard]);

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dbeafe", color: "#1e40af", fontWeight: 800 }}>
            PR
          </div>
          <div>
            <div className="stat-val">{k.total_requisitions || 0}</div>
            <div className="stat-desc">Total Requisitions ({k.completed_requisitions || 0} Complete)</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 800 }}>
            APR
          </div>
          <div>
            <div className="stat-val">{k.pending_approvals || 0}</div>
            <div className="stat-desc">
              Pending Approvals (HOD: {k.pending_hod_pr || 0} | Head: {k.pending_procurement_approval || 0} | Final:{" "}
              {k.pending_final_hod || 0})
            </div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800 }}>
            &#8377;
          </div>
          <div>
            <div className="stat-val">{k.total_procurement_spend_formatted || "₹0.00"}</div>
            <div className="stat-desc">Total Estimated Pipeline Value</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#f3e8ff", color: "#6b21a8", fontWeight: 800 }}>
            PO
          </div>
          <div>
            <div className="stat-val">{k.active_pos || 0}</div>
            <div className="stat-desc">Purchase Orders | Stock Items: {k.stock_items_count || 0}</div>
          </div>
        </div>
      </div>

      <div className="stats-grid" style={{ marginTop: -6 }}>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#f1f5f9", color: "#334155", fontWeight: 700 }}>
            RFQ
          </div>
          <div>
            <div className="stat-val">{k.active_rfqs || 0}</div>
            <div className="stat-desc">Open RFQs | Unassigned PRs: {k.unassigned_prs || 0}</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#e0f2fe", color: "#0369a1", fontWeight: 700 }}>
            EVL
          </div>
          <div>
            <div className="stat-val">{k.pending_evaluations || 0}</div>
            <div className="stat-desc">
              Pending Tech ({k.pending_tech_eval || 0}) + Comm ({k.pending_comm_eval || 0}) Evals
            </div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 700 }}>
            CS
          </div>
          <div>
            <div className="stat-val">{k.comparative_statements || 0}</div>
            <div className="stat-desc">Comparative Statements | Ready: {k.pending_cs || 0}</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fee2e2", color: "#b91c1c", fontWeight: 700 }}>
            3WM
          </div>
          <div>
            <div className="stat-val">{k.pending_invoices || 0}</div>
            <div className="stat-desc">
              Invoices Exceptions/Hold: {k.invoice_exceptions || 0} | Total: {k.total_invoices || 0}
            </div>
          </div>
        </div>
      </div>

      {reports && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16 }}>
          <div className="proc-section-card" style={{ marginBottom: 0 }}>
            <h4 style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700 }}>Department Requisition Spend</h4>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>PRs</th>
                  <th>Estimated Budget</th>
                </tr>
              </thead>
              <tbody>
                {(reports.department_spend || []).length ? (
                  reports.department_spend.map((d, i) => (
                    <tr key={i}>
                      <td>
                        <strong>{d.department}</strong>
                      </td>
                      <td>{d.pr_count}</td>
                      <td className="amount-text">{d.estimated_total_formatted}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3}>No data</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="proc-section-card" style={{ marginBottom: 0 }}>
            <h4 style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700 }}>
              Vendor PO Spend &amp; Reconciliation Summary
            </h4>
            <div style={{ display: "flex", gap: 12, marginBottom: 10, flexWrap: "wrap", fontSize: 12.5 }}>
              <span className="proc-badge proc-badge-blue">
                Stock Value: {reports.stock_valuation || "₹0.00"}
              </span>
              <span className="proc-badge proc-badge-green">
                Matched Invoices: {reports.total_invoices_matched || 0}
              </span>
              <span className="proc-badge proc-badge-red">
                Exceptions: {reports.total_invoices_exception || 0}
              </span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>POs</th>
                  <th>Total PO Value</th>
                </tr>
              </thead>
              <tbody>
                {(reports.vendor_spend || []).length ? (
                  reports.vendor_spend.map((v, i) => (
                    <tr key={i}>
                      <td>
                        <strong>{v.vendor_name || "Vendor"}</strong>
                      </td>
                      <td>{v.po_count}</td>
                      <td className="amount-text">{v.po_total_formatted}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3}>No POs issued yet</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="proc-section-card" style={{ marginTop: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Recent Workflow Audit Activity</h4>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Active Role: <strong>{role}</strong>
          </span>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>PR #</th>
                <th>Stage</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.length ? (
                auditLogs.map((l, idx) => (
                  <tr key={idx}>
                    <td>{l.timestamp}</td>
                    <td>
                      <strong>{l.requisition_id}</strong>
                    </td>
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
                  <td colSpan={6} style={{ textAlign: "center", color: "var(--text-muted)" }}>
                    No audit records yet.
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
