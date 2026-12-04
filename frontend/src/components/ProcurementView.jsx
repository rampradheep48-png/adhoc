import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, getRoleCode } from "../utils/api";
import ProcDashboardTab from "./procurement/ProcDashboardTab";
import ProcRequisitionsTab, { PrDetailModal, PrFormModal } from "./procurement/ProcRequisitionsTab";
import ProcHodTab from "./procurement/ProcHodTab";
import ProcHeadAssignTab from "./procurement/ProcHeadAssignTab";
import ProcRfqTab from "./procurement/ProcRfqTab";
import ProcTechEvalTab from "./procurement/ProcTechEvalTab";
import ProcCommEvalTab from "./procurement/ProcCommEvalTab";
import ProcCsTab from "./procurement/ProcCsTab";
import ProcApprovalTab from "./procurement/ProcApprovalTab";
import ProcFinalHodTab from "./procurement/ProcFinalHodTab";
import ProcPoTab from "./procurement/ProcPoTab";
import ProcGrnStockTab from "./procurement/ProcGrnStockTab";
import ProcInvoicesTab from "./procurement/ProcInvoicesTab";
import ProcVendorsTab from "./procurement/ProcVendorsTab";
import ProcAuditTab from "./procurement/ProcAuditTab";
import ProcUsersTab from "./procurement/ProcUsersTab";

export const PROCUREMENT_TABS = [
  { id: "dashboard", label: "Dashboard & Reports", roles: ["ADMIN", "REQUESTER", "HOD", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER", "ACCOUNTANT", "STORE_USER", "FINANCE", "LEGAL"] },
  { id: "requisitions", label: "Purchase Requisitions", roles: ["ADMIN", "REQUESTER", "HOD", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER", "ACCOUNTANT"] },
  { id: "hod", label: "HOD PR Approval", roles: ["ADMIN", "HOD"] },
  { id: "head", label: "Procurement Team & Assign", roles: ["ADMIN", "PROCUREMENT_HEAD"] },
  { id: "rfq", label: "RFQ & Quotations", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"] },
  { id: "techeval", label: "Technical Evaluation", roles: ["ADMIN", "REQUESTER", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
  { id: "commeval", label: "Commercial Evaluation", roles: ["ADMIN", "ACCOUNTANT", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
  { id: "cs", label: "Comparative Statement", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT"] },
  { id: "procapproval", label: "Procurement Approval", roles: ["ADMIN", "PROCUREMENT_HEAD"] },
  { id: "finalhod", label: "Final HOD Approval", roles: ["ADMIN", "HOD"] },
  { id: "po", label: "Purchase Orders", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT", "STORE_USER"] },
  { id: "grn", label: "Goods Receipt & Stock", roles: ["ADMIN", "STORE_USER", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ACCOUNTANT"] },
  { id: "invoices", label: "Supplier Invoice Entry", roles: ["ADMIN", "ACCOUNTANT", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
  { id: "vendors", label: "Vendors", roles: ["ADMIN", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
  { id: "audit", label: "Audit Trail", roles: ["ADMIN", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT"] },
  { id: "users", label: "Admin Users & Roles", roles: ["ADMIN"] },
];

export default function ProcurementView({
  active,
  currentUser,
  requestedTab,
  onClearRequestedTab,
  refreshTrigger,
  onRefreshNotifs,
  showToast,
}) {
  const role = getRoleCode(currentUser);
  const visibleTabs = useMemo(
    () => PROCUREMENT_TABS.filter((t) => t.roles.includes(role)),
    [role]
  );

  const [activeTab, setActiveTab] = useState("dashboard");
  const [dashboard, setDashboard] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Shared PR Modals
  const [prFormModalOpen, setPrFormModalOpen] = useState(false);
  const [editingPr, setEditingPr] = useState(null);
  const [viewingPr, setViewingPr] = useState(null);

  useEffect(() => {
    if (requestedTab && visibleTabs.some((t) => t.id === requestedTab)) {
      setActiveTab(requestedTab);
      onClearRequestedTab();
    }
  }, [requestedTab, visibleTabs, onClearRequestedTab]);

  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0] ? visibleTabs[0].id : "dashboard");
    }
  }, [visibleTabs, activeTab]);

  const refreshNotifsRef = React.useRef(onRefreshNotifs);
  refreshNotifsRef.current = onRefreshNotifs;

  const reloadAll = useCallback(async () => {
    if (role === "ADMIN_LITE" || role === "ANONYMOUS") return;
    try {
      const dash = await apiFetch("/api/procurement/dashboard/");
      setDashboard(dash);
    } catch (err) {
      showToast(err.message, "error");
    }
    setReloadNonce((n) => n + 1);
    if (refreshNotifsRef.current) refreshNotifsRef.current();
  }, [role, showToast]);

  useEffect(() => {
    if (!active) return;
    reloadAll();
  }, [active, refreshTrigger, reloadAll]);

  async function openViewPrModal(prId) {
    try {
      const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
      setViewingPr(res.requisition);
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function openEditPrModal(prId) {
    try {
      const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
      setEditingPr(res.requisition);
      setPrFormModalOpen(true);
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  if (!active) return null;

  const k = (dashboard && dashboard.kpis) || {};
  const badgeMap = {
    hod: k.pending_hod_pr || 0,
    head: k.unassigned_prs || 0,
    techeval: k.pending_tech_eval || 0,
    commeval: k.pending_comm_eval || 0,
    procapproval: k.pending_procurement_approval || 0,
    finalhod: k.pending_final_hod || 0,
    invoices: k.pending_invoices || 0,
  };

  return (
    <main className="main-content screen-view active" id="viewProcurement" style={{ display: "block" }}>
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
            <span>Enterprise Procurement Management</span>
            <span className="proc-badge proc-badge-blue">14-Stage Connected Lifecycle</span>
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-sub)", marginTop: 4 }}>
            PR &rarr; HOD &rarr; Team Assign &rarr; RFQ &rarr; Tech Eval &rarr; Commercial Eval &rarr; CS &rarr;
            Proc Approval &rarr; Final HOD &rarr; PO &rarr; GR &amp; Stock &rarr; 3-Way Match
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button type="button" className="btn btn-secondary" id="btnProcRefreshAll" onClick={reloadAll}>
            <span>Refresh Workspace</span>
          </button>
          {(role === "ADMIN" || role === "REQUESTER") && (
            <button
              type="button"
              className="btn btn-primary"
              id="btnOpenNewReqModal"
              style={{ padding: "9px 16px" }}
              onClick={() => {
                setEditingPr(null);
                setPrFormModalOpen(true);
              }}
            >
              <span>+ New Purchase Requisition</span>
            </button>
          )}
        </div>
      </div>

      <div className="proc-tabs-header">
        <div className="proc-nav-tabs" id="procNavTabsList">
          {visibleTabs.map((t) => {
            const cnt = badgeMap[t.id] || 0;
            return (
              <button
                key={t.id}
                type="button"
                className={`proc-tab-btn ${activeTab === t.id ? "active" : ""}`}
                onClick={() => setActiveTab(t.id)}
              >
                <span>{t.label}</span>
                {cnt > 0 && (
                  <span
                    className="badge"
                    style={{ background: "#ef4444", color: "#fff", marginLeft: 6, fontSize: 10, padding: "1px 6px" }}
                  >
                    {cnt}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div id="procWorkspaceHost">
        {activeTab === "dashboard" && <ProcDashboardTab role={role} dashboard={dashboard} />}
        {activeTab === "requisitions" && (
          <ProcRequisitionsTab
            role={role}
            currentUser={currentUser}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            showToast={showToast}
            onOpenNewPrModal={() => {
              setEditingPr(null);
              setPrFormModalOpen(true);
            }}
            onOpenEditPrModal={openEditPrModal}
            onOpenViewPrModal={openViewPrModal}
          />
        )}
        {activeTab === "hod" && (
          <ProcHodTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />
        )}
        {activeTab === "head" && (
          <ProcHeadAssignTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />
        )}
        {activeTab === "rfq" && (
          <ProcRfqTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            onOpenViewPrModal={openViewPrModal}
            showToast={showToast}
          />
        )}
        {activeTab === "techeval" && (
          <ProcTechEvalTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            showToast={showToast}
          />
        )}
        {activeTab === "commeval" && (
          <ProcCommEvalTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            showToast={showToast}
          />
        )}
        {activeTab === "cs" && (
          <ProcCsTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            showToast={showToast}
          />
        )}
        {activeTab === "procapproval" && (
          <ProcApprovalTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />
        )}
        {activeTab === "finalhod" && (
          <ProcFinalHodTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />
        )}
        {activeTab === "po" && (
          <ProcPoTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            showToast={showToast}
          />
        )}
        {activeTab === "grn" && (
          <ProcGrnStockTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            showToast={showToast}
          />
        )}
        {activeTab === "invoices" && (
          <ProcInvoicesTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            showToast={showToast}
          />
        )}
        {activeTab === "vendors" && (
          <ProcVendorsTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />
        )}
        {activeTab === "audit" && <ProcAuditTab reloadNonce={reloadNonce} />}
        {activeTab === "users" && (
          <ProcUsersTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />
        )}
      </div>

      <PrFormModal
        open={prFormModalOpen}
        existingReq={editingPr}
        currentUser={currentUser}
        onClose={() => setPrFormModalOpen(false)}
        onSaved={reloadAll}
        showToast={showToast}
      />
      <PrDetailModal req={viewingPr} onClose={() => setViewingPr(null)} />
    </main>
  );
}
