import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, getRoleCode } from "../utils/api";
import ProcRequisitionsTab, { PrDetailModal, PrFormModal } from "./procurement/ProcRequisitionsTab";
import ProcPoTab from "./procurement/ProcPoTab";
import ProcHodTab from "./procurement/ProcHodTab";
import ProcHeadAssignTab from "./procurement/ProcHeadAssignTab";
import ProcRfqTab from "./procurement/ProcRfqTab";
import ProcTechEvalTab from "./procurement/ProcTechEvalTab";
import ProcCommEvalTab from "./procurement/ProcCommEvalTab";
import ProcCsTab from "./procurement/ProcCsTab";
import ProcApprovalTab from "./procurement/ProcApprovalTab";
import ProcFinalHodTab from "./procurement/ProcFinalHodTab";
import ProcFulfillmentTab from "./procurement/ProcFulfillmentTab";
import ProcGrnStockTab from "./procurement/ProcGrnStockTab";
import ProcInvoicesTab from "./procurement/ProcInvoicesTab";
import ProcPaymentsTab from "./procurement/ProcPaymentsTab";
import ProcWorkflowReportTab from "./procurement/ProcWorkflowReportTab";
import ProcVendorsTab from "./procurement/ProcVendorsTab";
import ProcAuditTab from "./procurement/ProcAuditTab";
import ProcUsersTab from "./procurement/ProcUsersTab";

export const PROCUREMENT_TABS = [
  { id: "step1", label: "1. Purchase Requisition", roles: ["ADMIN", "REQUESTER", "HOD", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER", "ACCOUNTANT", "STORE_USER"] },
  { id: "step2", label: "2. Review & Approval", roles: ["ADMIN", "HOD", "PROCUREMENT_HEAD"] },
  { id: "step3", label: "3. Supplier Selection", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "REQUESTER", "ACCOUNTANT", "HOD"] },
  { id: "step4", label: "4. Purchase Order", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "HOD", "REQUESTER"] },
  { id: "step5", label: "5. Order Fulfillment", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "STORE_USER", "REQUESTER"] },
  { id: "step6", label: "6. Goods Receipt", roles: ["ADMIN", "STORE_USER", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ACCOUNTANT"] },
  { id: "step7", label: "7. Invoice & 3-Way Match", roles: ["ADMIN", "ACCOUNTANT", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
  { id: "step8", label: "8. Payment Processing", roles: ["ADMIN", "ACCOUNTANT", "PROCUREMENT_HEAD", "HOD"] },
  { id: "step9", label: "9. Record Keeping & Audit", roles: ["ADMIN", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT", "PROCUREMENT_OFFICER", "REQUESTER"] },
];

const LEGACY_TAB_MAP = {
  requisitions: { tab: "step1" },
  hod: { tab: "step2", sub2: "hod" },
  head: { tab: "step2", sub2: "assign" },
  procapproval: { tab: "step2", sub2: "procapproval" },
  finalhod: { tab: "step2", sub2: "finalhod" },
  rfq: { tab: "step3", sub3: "rfq" },
  techeval: { tab: "step3", sub3: "techeval" },
  commeval: { tab: "step3", sub3: "commeval" },
  cs: { tab: "step3", sub3: "cs" },
  vendors: { tab: "step3", sub3: "vendors" },
  po: { tab: "step4" },
  fulfillment: { tab: "step5" },
  grn: { tab: "step6" },
  invoices: { tab: "step7" },
  payments: { tab: "step8" },
  audit: { tab: "step9", sub9: "audit" },
  users: { tab: "step9", sub9: "users" },
};

const STEP2_SUBTABS = [
  { id: "hod", label: "HOD PR Review", roles: ["ADMIN", "HOD"] },
  { id: "assign", label: "Team & Officer Assign", roles: ["ADMIN", "PROCUREMENT_HEAD"] },
  { id: "procapproval", label: "Procurement Head Approval", roles: ["ADMIN", "PROCUREMENT_HEAD"] },
  { id: "finalhod", label: "Final HOD Vendor Sign-off", roles: ["ADMIN", "HOD"] },
];

const STEP3_SUBTABS = [
  { id: "rfq", label: "Solicitation (RFQ/RFP/RFB)", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"] },
  { id: "techeval", label: "Technical Evaluation", roles: ["ADMIN", "REQUESTER", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
  { id: "commeval", label: "Commercial Evaluation", roles: ["ADMIN", "ACCOUNTANT", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
  { id: "cs", label: "Comparative Statement", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT"] },
  { id: "vendors", label: "Approved Vendors", roles: ["ADMIN", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
];

const STEP9_SUBTABS = [
  { id: "report", label: "5-Part Status File & KPIs", roles: ["ADMIN", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT", "PROCUREMENT_OFFICER", "REQUESTER"] },
  { id: "audit", label: "Audit Trail & Transitions", roles: ["ADMIN", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT"] },
  { id: "users", label: "Users & Roles", roles: ["ADMIN"] },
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
  const visibleStep2 = useMemo(() => STEP2_SUBTABS.filter((s) => s.roles.includes(role)), [role]);
  const visibleStep3 = useMemo(() => STEP3_SUBTABS.filter((s) => s.roles.includes(role)), [role]);
  const visibleStep9 = useMemo(() => STEP9_SUBTABS.filter((s) => s.roles.includes(role)), [role]);

  const [activeTab, setActiveTab] = useState("step1");
  const [step2Sub, setStep2Sub] = useState("hod");
  const [step3Sub, setStep3Sub] = useState("rfq");
  const [step9Sub, setStep9Sub] = useState("report");
  const [dashboard, setDashboard] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Shared PR Modals
  const [prFormModalOpen, setPrFormModalOpen] = useState(false);
  const [editingPr, setEditingPr] = useState(null);
  const [viewingPr, setViewingPr] = useState(null);

  useEffect(() => {
    if (!requestedTab) return;
    const mapped = LEGACY_TAB_MAP[requestedTab];
    const targetTab = mapped ? mapped.tab : requestedTab;
    if (visibleTabs.some((t) => t.id === targetTab)) {
      setActiveTab(targetTab);
      if (mapped?.sub2) setStep2Sub(mapped.sub2);
      if (mapped?.sub3) setStep3Sub(mapped.sub3);
      if (mapped?.sub9) setStep9Sub(mapped.sub9);
      onClearRequestedTab();
    }
  }, [requestedTab, visibleTabs, onClearRequestedTab]);

  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0] ? visibleTabs[0].id : "step1");
    }
  }, [visibleTabs, activeTab]);

  useEffect(() => {
    if (visibleStep2.length && !visibleStep2.some((s) => s.id === step2Sub)) {
      setStep2Sub(visibleStep2[0].id);
    }
    if (visibleStep3.length && !visibleStep3.some((s) => s.id === step3Sub)) {
      setStep3Sub(visibleStep3[0].id);
    }
    if (visibleStep9.length && !visibleStep9.some((s) => s.id === step9Sub)) {
      setStep9Sub(visibleStep9[0].id);
    }
  }, [visibleStep2, visibleStep3, visibleStep9, step2Sub, step3Sub, step9Sub]);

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
  const wk = (dashboard && dashboard.workflow_kpis) || {};
  const badgeMap = {
    step2: (k.pending_hod_pr || 0) + (k.unassigned_prs || 0) + (k.pending_procurement_approval || 0) + (k.pending_final_hod || 0),
    step3: (k.pending_tech_eval || 0) + (k.pending_comm_eval || 0) + (k.pending_cs || 0),
    step7: k.pending_invoices || 0,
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
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-sub)", marginTop: 4 }}>
            1. PR &rarr; 2. Review &amp; Approval &rarr; 3. Supplier Selection &rarr; 4. PO &rarr; 5. Fulfillment &rarr;
            6. GRN &amp; Inspection &rarr; 7. Invoice &amp; 3-Way Match &rarr; 8. Payment &rarr; 9. Audit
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

        <div className="stats-grid" style={{ marginBottom: 16 }}>
          <div className="stat-card">
            <div className="stat-icon" style={{ background: "#eff6ff", color: "#2563eb", fontWeight: 800 }}>REQ</div>
            <div>
              <div className="stat-val">{dashboard ? (k.total_requisitions || 0) : "..."}</div>
              <div className="stat-desc">
                Requests &middot; Cycle {wk.pr_to_po_cycle_days ?? 0}d &middot; Compliance {wk.po_compliance_rate ?? 100}%
              </div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 800 }}>RFQ</div>
            <div>
              <div className="stat-val">{dashboard ? (k.active_rfqs || 0) : "..."}</div>
              <div className="stat-desc">
                Active Solicitations &middot; {k.pending_evaluations || 0} Evals &middot; Lead {wk.avg_supplier_lead_time_days ?? 0}d
              </div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800 }}>PO</div>
            <div>
              <div className="stat-val">{dashboard ? (k.active_pos || 0) : "..."}</div>
              <div className="stat-desc">
                Orders &middot; {wk.on_time_delivery_rate ?? 100}% On-Time &middot; {k.goods_received || 0} GRNs
              </div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon" style={{ background: "#f3e8ff", color: "#6b21a8", fontWeight: 800 }}>&#8377;</div>
            <div>
              <div className="stat-val">{k.total_procurement_spend_formatted || "₹0.00"}</div>
              <div className="stat-desc">
                Match Accuracy {wk.invoice_matching_accuracy ?? 100}% &middot; {k.invoice_exceptions || 0} Exceptions ({wk.exception_resolution_days ?? 0}d)
              </div>
            </div>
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
        {activeTab === "step1" && (
          <ProcRequisitionsTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            onOpenNewPrModal={() => {
              setEditingPr(null);
              setPrFormModalOpen(true);
            }}
            onOpenEditPrModal={openEditPrModal}
            onOpenViewPrModal={openViewPrModal}
            showToast={showToast}
          />
        )}

        {activeTab === "step2" && (
          <>
            <div className="purchase-subnav-container" style={{ marginBottom: 14 }}>
              <div className="purchase-subnav-buttons">
                {visibleStep2.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`btn-purchase-sub ${step2Sub === s.id ? "active" : ""}`}
                    onClick={() => setStep2Sub(s.id)}
                  >
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            </div>
            {step2Sub === "hod" && <ProcHodTab role={role} reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step2Sub === "assign" && <ProcHeadAssignTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step2Sub === "procapproval" && <ProcApprovalTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step2Sub === "finalhod" && <ProcFinalHodTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
          </>
        )}

        {activeTab === "step3" && (
          <>
            <div className="purchase-subnav-container" style={{ marginBottom: 14 }}>
              <div className="purchase-subnav-buttons">
                {visibleStep3.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`btn-purchase-sub ${step3Sub === s.id ? "active" : ""}`}
                    onClick={() => setStep3Sub(s.id)}
                  >
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            </div>
            {step3Sub === "rfq" && (
              <ProcRfqTab
                role={role}
                reloadNonce={reloadNonce}
                onReloadAll={reloadAll}
                onOpenViewPrModal={openViewPrModal}
                showToast={showToast}
              />
            )}
            {step3Sub === "techeval" && <ProcTechEvalTab role={role} reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step3Sub === "commeval" && <ProcCommEvalTab role={role} reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step3Sub === "cs" && <ProcCsTab role={role} reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step3Sub === "vendors" && <ProcVendorsTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
          </>
        )}

        {activeTab === "step4" && (
          <ProcPoTab
            key="step4"
            role={role}
            stepMode="step4"
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            showToast={showToast}
          />
        )}

        {activeTab === "step5" && (
          <ProcFulfillmentTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            onNavigateStep={setActiveTab}
            showToast={showToast}
          />
        )}

        {activeTab === "step6" && (
          <ProcGrnStockTab role={role} reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />
        )}

        {activeTab === "step7" && (
          <ProcInvoicesTab role={role} reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />
        )}

        {activeTab === "step8" && (
          <ProcPaymentsTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            onNavigateStep={setActiveTab}
            showToast={showToast}
          />
        )}

        {activeTab === "step9" && (
          <>
            <div className="purchase-subnav-container" style={{ marginBottom: 14 }}>
              <div className="purchase-subnav-buttons">
                {visibleStep9.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`btn-purchase-sub ${step9Sub === s.id ? "active" : ""}`}
                    onClick={() => setStep9Sub(s.id)}
                  >
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            </div>
            {step9Sub === "report" && (
              <ProcWorkflowReportTab reloadNonce={reloadNonce} onNavigateStep={setActiveTab} showToast={showToast} />
            )}
            {step9Sub === "audit" && <ProcAuditTab reloadNonce={reloadNonce} />}
            {step9Sub === "users" && <ProcUsersTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
          </>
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
