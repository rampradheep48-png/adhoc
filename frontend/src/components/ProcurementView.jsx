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
  { id: "step1", label: "1. Purchase Requisition", icon: "doc-plus", roles: ["ADMIN", "REQUESTER"] },
  { id: "step2", label: "2. Review & Approval", icon: "queue", roles: ["ADMIN", "HOD", "PROCUREMENT_HEAD"] },
  { id: "step3", label: "3. Supplier Selection", icon: "doc", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "REQUESTER", "ACCOUNTANT"] },
  { id: "step4", label: "4. Purchase Order", icon: "doc", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"] },
  { id: "step5", label: "5. Order Fulfillment", icon: "truck", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "STORE_USER"] },
  { id: "step6", label: "6. Goods Receipt", icon: "box", roles: ["ADMIN", "STORE_USER"] },
  { id: "step7", label: "7. Invoice & 3-Way Match", icon: "invoice", roles: ["ADMIN", "ACCOUNTANT", "FINANCE"] },
  { id: "step8", label: "8. Payment Processing", icon: "wallet", roles: ["ADMIN", "ACCOUNTANT", "FINANCE"] },
  { id: "step9", label: "9. Record Keeping & Audit", icon: "audit", roles: ["ADMIN", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT", "PROCUREMENT_OFFICER"] },
];

const LEGACY_TAB_MAP = {
  requisitions: { tab: "step1", sub1: "pr-list" },
  hod: { tab: "step2", sub2: "hod" },
  head: { tab: "step2", sub2: "assign" },
  procapproval: { tab: "step2", sub2: "procapproval" },
  finalhod: { tab: "step2", sub2: "finalhod" },
  rfq: { tab: "step3", sub3: "rfq" },
  techeval: { tab: "step3", sub3: "techeval" },
  commeval: { tab: "step3", sub3: "commeval" },
  cs: { tab: "step3", sub3: "cs" },
  vendors: { tab: "step3", sub3: "vendors" },
  po: { tab: "step4", sub4: "ordered-products" },
  fulfillment: { tab: "step5" },
  grn: { tab: "step6" },
  invoices: { tab: "step7" },
  payments: { tab: "step8" },
  audit: { tab: "step9", sub9: "audit" },
  users: { tab: "step9", sub9: "users" },
};

const STEP1_SUBTABS = [
  { id: "pr-list", label: "Purchase Requisitions", icon: "list", roles: ["ADMIN", "REQUESTER"] },
  { id: "po-form", label: "Purchase Request Form & Line Items", icon: "doc-plus", roles: ["ADMIN", "REQUESTER"] },
];

const STEP2_SUBTABS = [
  { id: "hod", label: "HOD PR Review", icon: "queue", roles: ["ADMIN", "HOD"] },
  { id: "assign", label: "Team & Officer Assign", icon: "queue", roles: ["ADMIN", "PROCUREMENT_HEAD"] },
  { id: "procapproval", label: "Procurement Head Approval", icon: "check", roles: ["ADMIN", "PROCUREMENT_HEAD"] },
  { id: "finalhod", label: "Final HOD Vendor Sign-off", icon: "check", roles: ["ADMIN", "HOD"] },
];

const STEP3_SUBTABS = [
  { id: "rfq", label: "Solicitation (RFQ/RFP/RFB)", icon: "doc", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"] },
  { id: "techeval", label: "Technical Evaluation", icon: "check", roles: ["ADMIN", "REQUESTER"] },
  { id: "commeval", label: "Commercial Evaluation", icon: "wallet", roles: ["ADMIN", "ACCOUNTANT"] },
  { id: "cs", label: "Comparative Statement", icon: "list", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"] },
  { id: "vendors", label: "Approved Vendors", icon: "queue", roles: ["ADMIN", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
];

const STEP4_SUBTABS = [
  { id: "ordered-products", label: "Ordered Product List", icon: "list", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"] },
  { id: "hod-approved", label: "HOD Approved PRs", icon: "check", roles: ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"] },
];

const STEP9_SUBTABS = [
  { id: "report", label: "5-Part Status File & KPIs", icon: "doc", roles: ["ADMIN", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT", "PROCUREMENT_OFFICER"] },
  { id: "audit", label: "Audit Trail & Transitions", icon: "audit", roles: ["ADMIN", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT"] },
  { id: "users", label: "Users & Roles", icon: "queue", roles: ["ADMIN"] },
];

function TileIcon({ type = "doc" }) {
  const common = {
    viewBox: "0 0 24 24",
    width: 20,
    height: 20,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  };
  switch (type) {
    case "doc-plus":
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="12" y1="18" x2="12" y2="12" />
          <line x1="9" y1="15" x2="15" y2="15" />
        </svg>
      );
    case "list":
      return (
        <svg {...common}>
          <line x1="9" y1="6" x2="20" y2="6" />
          <line x1="9" y1="12" x2="20" y2="12" />
          <line x1="9" y1="18" x2="20" y2="18" />
          <circle cx="4.5" cy="6" r="1" />
          <circle cx="4.5" cy="12" r="1" />
          <circle cx="4.5" cy="18" r="1" />
        </svg>
      );
    case "queue":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="6" height="6" rx="1" />
          <line x1="13" y1="7" x2="21" y2="7" />
          <polyline points="3 16 5 18 9 14" />
          <line x1="13" y1="16" x2="21" y2="16" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      );
    case "truck":
      return (
        <svg {...common}>
          <rect x="1" y="3" width="15" height="13" rx="1" />
          <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
          <circle cx="5.5" cy="18.5" r="2.5" />
          <circle cx="18.5" cy="18.5" r="2.5" />
        </svg>
      );
    case "box":
      return (
        <svg {...common}>
          <polyline points="21 8 21 21 3 21 3 8" />
          <rect x="1" y="3" width="22" height="5" />
          <line x1="10" y1="12" x2="14" y2="12" />
        </svg>
      );
    case "invoice":
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      );
    case "wallet":
      return (
        <svg {...common}>
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
          <line x1="6" y1="15" x2="10" y2="15" />
        </svg>
      );
    case "audit":
      return (
        <svg {...common}>
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <line x1="8" y1="12" x2="16" y2="12" />
          <line x1="8" y1="16" x2="13" y2="16" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="16" y2="17" />
        </svg>
      );
  }
}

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
  const visibleStep1 = useMemo(() => STEP1_SUBTABS.filter((s) => s.roles.includes(role)), [role]);
  const visibleStep2 = useMemo(() => STEP2_SUBTABS.filter((s) => s.roles.includes(role)), [role]);
  const visibleStep3 = useMemo(() => STEP3_SUBTABS.filter((s) => s.roles.includes(role)), [role]);
  const visibleStep4 = useMemo(() => STEP4_SUBTABS.filter((s) => s.roles.includes(role)), [role]);
  const visibleStep9 = useMemo(() => STEP9_SUBTABS.filter((s) => s.roles.includes(role)), [role]);

  const [activeTab, setActiveTab] = useState("step1");
  const [step1Sub, setStep1Sub] = useState("pr-list");
  const [step2Sub, setStep2Sub] = useState("hod");
  const [step3Sub, setStep3Sub] = useState("rfq");
  const [step4Sub, setStep4Sub] = useState("ordered-products");
  const [step9Sub, setStep9Sub] = useState("report");
  const [menuLevel, setMenuLevel] = useState("root");
  const [menuCollapsed, setMenuCollapsed] = useState(false);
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
      if (mapped?.sub1) setStep1Sub(mapped.sub1);
      if (mapped?.sub2) setStep2Sub(mapped.sub2);
      if (mapped?.sub3) setStep3Sub(mapped.sub3);
      if (mapped?.sub4) setStep4Sub(mapped.sub4);
      if (mapped?.sub9) setStep9Sub(mapped.sub9);
      setMenuCollapsed(false);
      if (["step1", "step2", "step3", "step4", "step9"].includes(targetTab)) {
        setMenuLevel("step");
      } else {
        setMenuLevel("root");
      }
      onClearRequestedTab();
    }
  }, [requestedTab, visibleTabs, onClearRequestedTab]);

  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0] ? visibleTabs[0].id : "step1");
      setMenuLevel("root");
    }
  }, [visibleTabs, activeTab]);

  useEffect(() => {
    if (visibleStep1.length && !visibleStep1.some((s) => s.id === step1Sub)) {
      setStep1Sub(visibleStep1[0].id);
    }
    if (visibleStep2.length && !visibleStep2.some((s) => s.id === step2Sub)) {
      setStep2Sub(visibleStep2[0].id);
    }
    if (visibleStep3.length && !visibleStep3.some((s) => s.id === step3Sub)) {
      setStep3Sub(visibleStep3[0].id);
    }
    if (visibleStep4.length && !visibleStep4.some((s) => s.id === step4Sub)) {
      setStep4Sub(visibleStep4[0].id);
    }
    if (visibleStep9.length && !visibleStep9.some((s) => s.id === step9Sub)) {
      setStep9Sub(visibleStep9[0].id);
    }
  }, [visibleStep1, visibleStep2, visibleStep3, visibleStep4, visibleStep9, step1Sub, step2Sub, step3Sub, step4Sub, step9Sub]);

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

  const showFinancialKpis = ["ADMIN", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT", "FINANCE"].includes(role);

  const subMenuConfig = {
    step1: { items: visibleStep1, activeId: step1Sub, onSelect: setStep1Sub },
    step2: { items: visibleStep2, activeId: step2Sub, onSelect: setStep2Sub },
    step3: { items: visibleStep3, activeId: step3Sub, onSelect: setStep3Sub },
    step4: { items: visibleStep4, activeId: step4Sub, onSelect: setStep4Sub },
    step9: { items: visibleStep9, activeId: step9Sub, onSelect: setStep9Sub },
  };
  const activeStepObj = visibleTabs.find((t) => t.id === activeTab) || visibleTabs[0];
  const currentSubMenu = subMenuConfig[activeTab] || null;
  const showingStepLevel = menuLevel === "step" && currentSubMenu && currentSubMenu.items.length > 0;

  function handleSelectRootStep(stepId) {
    setActiveTab(stepId);
    setMenuCollapsed(false);
    if (subMenuConfig[stepId] && subMenuConfig[stepId].items.length > 0) {
      setMenuLevel("step");
    } else {
      setMenuLevel("root");
    }
  }

  function handleNavigateStepFromChild(stepId) {
    setActiveTab(stepId);
    if (subMenuConfig[stepId] && subMenuConfig[stepId].items.length > 0) {
      setMenuLevel("step");
    } else {
      setMenuLevel("root");
    }
  }

  return (
    <main className="main-content screen-view active" id="viewProcurement" style={{ display: "block" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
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
            Signed in as <strong>{currentUser?.name || currentUser?.username || "User"}</strong> ({role}) &middot; Showing {visibleTabs.length} authorized workflow step(s)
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

        {showFinancialKpis && (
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
        )}

      <div className="proc-tabs-header" style={{ marginBottom: 18 }}>
        {menuCollapsed ? (
          <div className="proc-launcher-collapsed-bar" id="procNavTabsList">
            <span style={{ fontSize: 13.5, fontWeight: 700, color: "#0f172a" }}>
              Procurement &rarr; {activeStepObj?.label || "Workspace"}
              {currentSubMenu && currentSubMenu.items.find((s) => s.id === currentSubMenu.activeId)
                ? ` / ${currentSubMenu.items.find((s) => s.id === currentSubMenu.activeId).label}`
                : ""}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setMenuCollapsed(false)}
            >
              Open Menu
            </button>
          </div>
        ) : (
          <div className="proc-launcher-card" id="procNavTabsList">
            <div className="proc-launcher-header">
              <h3 className="proc-launcher-title">
                {showingStepLevel ? (activeStepObj?.label || "Procurement") : "Procurement"}
              </h3>
              <div className="proc-launcher-actions">
                {showingStepLevel && (
                  <button
                    type="button"
                    className="proc-btn-back"
                    id="btnProcLauncherBack"
                    onClick={() => setMenuLevel("root")}
                  >
                    BACK
                  </button>
                )}
                <button
                  type="button"
                  className="proc-btn-close"
                  id="btnProcLauncherClose"
                  title="Collapse menu"
                  onClick={() => setMenuCollapsed(true)}
                >
                  &#10005;
                </button>
              </div>
            </div>
            <div className="proc-launcher-divider" />
            {!showingStepLevel ? (
              <div className="proc-tile-grid">
                {visibleTabs.map((t) => {
                  const cnt = badgeMap[t.id] || 0;
                  const isActive = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`proc-tile-btn ${isActive ? "active" : ""}`}
                      onClick={() => handleSelectRootStep(t.id)}
                    >
                      <span className="proc-tile-icon">
                        <TileIcon type={t.icon} />
                      </span>
                      <span className="proc-tile-label">{t.label}</span>
                      {cnt > 0 && <span className="proc-tile-badge">{cnt}</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="proc-tile-grid">
                {currentSubMenu.items.map((s) => {
                  const isActive = currentSubMenu.activeId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`proc-tile-btn ${isActive ? "active" : ""}`}
                      onClick={() => currentSubMenu.onSelect(s.id)}
                    >
                      <span className="proc-tile-icon">
                        <TileIcon type={s.icon} />
                      </span>
                      <span className="proc-tile-label">{s.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div id="procWorkspaceHost">
        {activeTab === "step1" && (
          <ProcRequisitionsTab
            role={role}
            controlledSubView={step1Sub}
            hideSubnav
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
            {step2Sub === "hod" && <ProcHodTab role={role} reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step2Sub === "assign" && <ProcHeadAssignTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step2Sub === "procapproval" && <ProcApprovalTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step2Sub === "finalhod" && <ProcFinalHodTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
          </>
        )}

        {activeTab === "step3" && (
          <>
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
            controlledSection={step4Sub}
            hideSubnav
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
            onNavigateStep={handleNavigateStepFromChild}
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
            onNavigateStep={handleNavigateStepFromChild}
            showToast={showToast}
          />
        )}

        {activeTab === "step9" && (
          <>
            {step9Sub === "report" && (
              <ProcWorkflowReportTab reloadNonce={reloadNonce} onNavigateStep={handleNavigateStepFromChild} showToast={showToast} />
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
