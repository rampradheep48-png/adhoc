import React, { useCallback, useEffect, useMemo, useState } from "react";
import { API_BASE, apiFetch, formatCurrency, getRoleCode } from "../utils/api";

export default function DashboardView({
  active,
  currentUser,
  refreshTrigger,
  onSwitchView,
}) {
  const role = getRoleCode(currentUser);
  const isAdminLite = role === "ADMIN_LITE";
  const isProcReportRole = ["ADMIN", "PROCUREMENT_HEAD", "ACCOUNTANT", "HOD"].includes(role);

  const [procDash, setProcDash] = useState(null);
  const [procReports, setProcReports] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [empTotal, setEmpTotal] = useState(0);
  const [empDeptsCount, setEmpDeptsCount] = useState(0);
  const [acctSummary, setAcctSummary] = useState({
    total_billed: 0,
    total_paid: 0,
    total_due: 0,
    fully_paid_count: 0,
    half_paid_count: 0,
    unpaid_count: 0,
  });
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [receiptsCount, setReceiptsCount] = useState(0);
  const [invoicesCount, setInvoicesCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const userKey = currentUser ? `${currentUser.id || currentUser.username || ""}:${role}` : "";

  const loadAll = useCallback(async () => {
    if (!userKey) return;
    setLoading(true);
    try {
      const jobs = [
        fetch(`${API_BASE}/api/employees/`, { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(`${API_BASE}/api/accounting/`, { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ];

      if (!isAdminLite) {
        jobs.push(apiFetch("/api/procurement/dashboard/").catch(() => null));
        if (isProcReportRole) {
          jobs.push(apiFetch("/api/procurement/reports/").catch(() => null));
        } else {
          jobs.push(Promise.resolve(null));
        }
      } else {
        jobs.push(
          fetch(`${API_BASE}/api/purchase-orders/`, { credentials: "include" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch(`${API_BASE}/api/goods-receipts/`, { credentials: "include" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch(`${API_BASE}/api/supplier-invoices/`, { credentials: "include" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        );
      }

      const results = await Promise.all(jobs);
      const empData = results[0];
      const acctData = results[1];

      if (empData?.success) {
        const list = empData.employees || [];
        setEmployees(list);
        setEmpTotal(empData.total_all ?? list.length);
        const depts = new Set(list.map((e) => e.department).filter(Boolean));
        setEmpDeptsCount((empData.departments || Array.from(depts)).length);
      }

      if (acctData?.summary) {
        setAcctSummary(acctData.summary);
      }

      if (!isAdminLite) {
        setProcDash(results[2] || null);
        setProcReports(results[3] || null);
      } else {
        const poData = results[2];
        const grnData = results[3];
        const invData = results[4];
        setPurchaseOrders(poData?.purchase_orders || []);
        setReceiptsCount((grnData?.receipts || grnData?.goods_receipts || []).length);
        setInvoicesCount((invData?.invoices || invData?.supplier_invoices || []).length);
      }
    } finally {
      setLoading(false);
    }
  }, [userKey, isAdminLite, isProcReportRole]);

  useEffect(() => {
    if (!active) return;
    loadAll();
  }, [active, refreshTrigger, loadAll]);

  const deptBreakdown = useMemo(() => {
    const counts = {};
    employees.forEach((e) => {
      const d = e.department || "Unassigned";
      counts[d] = (counts[d] || 0) + 1;
    });
    const total = empTotal || employees.length;
    return Object.entries(counts)
      .map(([department, count]) => ({
        department,
        count,
        share: total ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [employees, empTotal]);

  const poStats = useMemo(() => {
    const totalSpend = purchaseOrders.reduce((s, p) => s + (parseFloat(p.total_amount) || 0), 0);
    const pendingCount = purchaseOrders.filter((p) => p.status === "Pending" || p.status === "Draft").length;
    const completedCount = purchaseOrders.filter((p) => p.status === "Completed" || p.status === "Approved").length;
    return { total: purchaseOrders.length, totalSpend, pendingCount, completedCount };
  }, [purchaseOrders]);

  if (!active) return null;

  const k = (procDash && procDash.kpis) || {};
  const auditLogs = (procDash && procDash.recent_audit_logs) || [];

  return (
    <main className="main-content screen-view active" id="viewDashboard" style={{ display: "block" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 18,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h2
            style={{
              fontSize: 21,
              fontWeight: 800,
              color: "var(--text-main)",
              display: "flex",
              alignItems: "center",
              gap: 10,
              margin: 0,
            }}
          >
            <span>Dashboard &amp; Reports</span>
            <span className="proc-badge proc-badge-blue">
              {isAdminLite ? "Operations & Purchase Overview" : "Enterprise Hub Overview"}
            </span>
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-sub)", marginTop: 4 }}>
            {isAdminLite
              ? "Live overview across Employee Master, Purchase Orders, Goods Received, Supplier Invoices & Accounting"
              : "Live metrics across Procurement Lifecycle, Employee Master & Accounting"}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-secondary" onClick={loadAll} disabled={loading}>
            <span>{loading ? "Refreshing..." : "Refresh Dashboard"}</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onSwitchView("employees")}>
            <span>Employee Master</span>
          </button>
          {isAdminLite ? (
            <button type="button" className="btn btn-primary" onClick={() => onSwitchView("po")}>
              <span>Go to Purchase</span>
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => onSwitchView("procurement")}>
              <span>Open Procurement</span>
            </button>
          )}
        </div>
      </div>

      {!isAdminLite ? (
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
                  Pending Approvals (HOD: {k.pending_hod_pr || 0} | Head: {k.pending_procurement_approval || 0} |
                  Final: {k.pending_final_hod || 0})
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
        </>
      ) : (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-icon" style={{ background: "#dbeafe", color: "#1e40af", fontWeight: 800 }}>
              PO
            </div>
            <div>
              <div className="stat-val">{poStats.total}</div>
              <div className="stat-desc">Total Purchase Orders</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800 }}>
              &#8377;
            </div>
            <div>
              <div className="stat-val">{formatCurrency(poStats.totalSpend)}</div>
              <div className="stat-desc">Total Order Spend</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 800 }}>
              GRN
            </div>
            <div>
              <div className="stat-val">{receiptsCount}</div>
              <div className="stat-desc">Goods Receipts Recorded</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon" style={{ background: "#f3e8ff", color: "#6b21a8", fontWeight: 800 }}>
              INV
            </div>
            <div>
              <div className="stat-val">{invoicesCount}</div>
              <div className="stat-desc">Supplier Invoices Entered</div>
            </div>
          </div>
        </div>
      )}

      <div className="stats-grid" style={{ marginTop: -6 }}>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "var(--accent-light)", color: "var(--accent)", fontWeight: 800 }}>
            EMP
          </div>
          <div>
            <div className="stat-val">{empTotal}</div>
            <div className="stat-desc">Total Employees</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#f3e8ff", color: "#7e22ce", fontWeight: 800 }}>
            DEP
          </div>
          <div>
            <div className="stat-val">{empDeptsCount}</div>
            <div className="stat-desc">Active Departments</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800 }}>
            PAY
          </div>
          <div>
            <div className="stat-val">{formatCurrency(acctSummary.total_paid || 0)}</div>
            <div className="stat-desc">Total Paid ({acctSummary.fully_paid_count || 0} Settled)</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fee2e2", color: "#b91c1c", fontWeight: 800 }}>
            DUE
          </div>
          <div>
            <div className="stat-val">{formatCurrency(acctSummary.total_due || 0)}</div>
            <div className="stat-desc">Accounting Balance Due</div>
          </div>
        </div>
      </div>

      {procReports && !isAdminLite && (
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
                {(procReports.department_spend || []).length ? (
                  procReports.department_spend.map((d, i) => (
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
              Supplier PO Spend &amp; Reconciliation Summary
            </h4>
            <div style={{ display: "flex", gap: 12, marginBottom: 10, flexWrap: "wrap", fontSize: 12.5 }}>
              <span className="proc-badge proc-badge-blue">
                Stock Value: {procReports.stock_valuation || "₹0.00"}
              </span>
              <span className="proc-badge proc-badge-green">
                Matched Invoices: {procReports.total_invoices_matched || 0}
              </span>
              <span className="proc-badge proc-badge-red">
                Exceptions: {procReports.total_invoices_exception || 0}
              </span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>POs</th>
                  <th>Total PO Value</th>
                </tr>
              </thead>
              <tbody>
                {(procReports.vendor_spend || []).length ? (
                  procReports.vendor_spend.map((v, i) => (
                    <tr key={i}>
                      <td>
                        <strong>{v.vendor_name || "Supplier"}</strong>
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

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16 }}>
        <div className="proc-section-card" style={{ marginBottom: 0 }}>
          <h4 style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700 }}>
            Employee Department Headcount Report
          </h4>
          <table className="data-table">
            <thead>
              <tr>
                <th>Department</th>
                <th>Employees</th>
                <th>Share</th>
              </tr>
            </thead>
            <tbody>
              {deptBreakdown.length ? (
                deptBreakdown.map((d) => (
                  <tr key={d.department}>
                    <td>
                      <strong>{d.department}</strong>
                    </td>
                    <td>{d.count}</td>
                    <td>{d.share}%</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3}>No employees recorded yet</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="proc-section-card" style={{ marginBottom: 0 }}>
          <h4 style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700 }}>
            {isAdminLite ? "Recent Purchase Orders" : "Recent Workflow Audit Activity"}
          </h4>
          <table className="data-table">
            {isAdminLite ? (
              <>
                <thead>
                  <tr>
                    <th>PO #</th>
                    <th>Supplier</th>
                    <th>Net Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {purchaseOrders.length ? (
                    purchaseOrders.slice(0, 8).map((po) => (
                      <tr key={po.id}>
                        <td>
                          <span className="id-badge">{po.po_number}</span>
                        </td>
                        <td>
                          <strong>{po.vendor_name}</strong>
                        </td>
                        <td className="amount-text">{formatCurrency(po.total_amount)}</td>
                        <td>
                          <span className={`badge-status ${po.status}`}>{po.status}</span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4}>No purchase orders recorded yet</td>
                    </tr>
                  )}
                </tbody>
              </>
            ) : (
              <>
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>PR #</th>
                    <th>Action</th>
                    <th>Actor</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.length ? (
                    auditLogs.slice(0, 8).map((l, idx) => (
                      <tr key={idx}>
                        <td>{l.timestamp}</td>
                        <td>
                          <strong>{l.requisition_id}</strong>
                        </td>
                        <td>{l.action}</td>
                        <td>
                          {l.actor_name} ({l.actor_role})
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4}>No audit records yet</td>
                    </tr>
                  )}
                </tbody>
              </>
            )}
          </table>
        </div>
      </div>
    </main>
  );
}
