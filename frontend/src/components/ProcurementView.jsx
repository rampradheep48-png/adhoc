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
  { id: "po-form", label: "Purchase Request Form & Line Items", icon: "doc-plus", roles: ["ADMIN", "REQUESTER"] },
  { id: "pr-list", label: "Purchase Requisitions", icon: "list", roles: ["ADMIN", "REQUESTER"] },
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

const SUBTAB_MAP = {
  step1: STEP1_SUBTABS,
  step2: STEP2_SUBTABS,
  step3: STEP3_SUBTABS,
  step4: STEP4_SUBTABS,
  step9: STEP9_SUBTABS,
};

function parseProcurementHash(hashStr) {
  const m = (hashStr || "").match(/^#procurement\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/i);
  if (!m) return null;
  return { stepId: m[1].toLowerCase(), subId: m[2] ? m[2].toLowerCase() : null };
}

export function ProcurementPopupModal({
  open,
  currentUser,
  initialStep = null,
  dashboard = null,
  onClose,
  onSelectScreen,
}) {
  const role = getRoleCode(currentUser);
  const visibleTabs = useMemo(
    () => PROCUREMENT_TABS.filter((t) => t.roles.includes(role)),
    [role]
  );
  const [popupStep, setPopupStep] = useState(initialStep);

  useEffect(() => {
    if (open) {
      setPopupStep(initialStep || null);
    }
  }, [open, initialStep]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || role === "ADMIN_LITE" || role === "ANONYMOUS") return null;

  const k = (dashboard && dashboard.kpis) || {};
  const badgeMap = {
    step2: (k.pending_hod_pr || 0) + (k.unassigned_prs || 0) + (k.pending_procurement_approval || 0) + (k.pending_final_hod || 0),
    step3: (k.pending_tech_eval || 0) + (k.pending_comm_eval || 0) + (k.pending_cs || 0),
    step7: k.pending_invoices || 0,
  };

  const activePopupStepObj = popupStep ? visibleTabs.find((t) => t.id === popupStep) || null : null;
  const stepSubItems = popupStep && SUBTAB_MAP[popupStep]
    ? SUBTAB_MAP[popupStep].filter((s) => s.roles.includes(role))
    : [];
  const showingSubLevel = Boolean(popupStep && stepSubItems.length > 0);

  function handleStepClick(stepId) {
    const subs = SUBTAB_MAP[stepId] ? SUBTAB_MAP[stepId].filter((s) => s.roles.includes(role)) : [];
    if (subs.length > 0) {
      setPopupStep(stepId);
    } else {
      onSelectScreen(stepId, null);
    }
  }

  return (
    <div
      className="proc-popup-backdrop"
      id="procPopupBackdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="proc-popup-modal" role="dialog" aria-modal="true" aria-label="Procurement Navigation">
        <div className="proc-launcher-header">
          <h3 className="proc-launcher-title">
            {showingSubLevel ? (activePopupStepObj?.label || "Procurement") : "Procurement"}
          </h3>
          <div className="proc-launcher-actions">
            {showingSubLevel && (
              <button
                type="button"
                className="proc-btn-back"
                id="btnProcPopupBack"
                title="Go back"
                aria-label="Go back"
                onClick={() => setPopupStep(null)}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="19" y1="12" x2="5" y2="12" />
                  <polyline points="12 19 5 12 12 5" />
                </svg>
              </button>
            )}
            <button
              type="button"
              className="proc-btn-close"
              id="btnProcPopupClose"
              title="Close popup"
              aria-label="Close popup"
              onClick={onClose}
            >
              &#10005;
            </button>
          </div>
        </div>
        <div className="proc-launcher-divider" />
        {!showingSubLevel ? (
          <div className="proc-tile-grid">
            {visibleTabs.map((t) => {
              const cnt = badgeMap[t.id] || 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  className="proc-tile-btn"
                  onClick={() => handleStepClick(t.id)}
                >
                  <span className="proc-tile-label">{t.label}</span>
                  {cnt > 0 && <span className="proc-tile-badge">{cnt}</span>}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="proc-tile-grid">
            {stepSubItems.map((s) => (
              <button
                key={s.id}
                type="button"
                className="proc-tile-btn"
                onClick={() => onSelectScreen(popupStep, s.id)}
              >
                <span className="proc-tile-label">{s.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProcurementView({
  active,
  currentUser,
  requestedTab,
  onClearRequestedTab,
  refreshTrigger,
  onRefreshNotifs,
  onOpenProcPopup,
  onDashboardLoaded,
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

  const [selectedStep, setSelectedStep] = useState(() => parseProcurementHash(window.location.hash)?.stepId || null);
  const [step1Sub, setStep1Sub] = useState("po-form");
  const [step2Sub, setStep2Sub] = useState("hod");
  const [step3Sub, setStep3Sub] = useState("rfq");
  const [step4Sub, setStep4Sub] = useState("ordered-products");
  const [step9Sub, setStep9Sub] = useState("report");
  const [reloadNonce, setReloadNonce] = useState(0);

  // Shared PR Modals
  const [prFormModalOpen, setPrFormModalOpen] = useState(false);
  const [editingPr, setEditingPr] = useState(null);
  const [viewingPr, setViewingPr] = useState(null);

  const applySubSelection = useCallback((stepId, subId) => {
    if (!subId) return;
    if (stepId === "step1" && visibleStep1.some((s) => s.id === subId)) setStep1Sub(subId);
    if (stepId === "step2" && visibleStep2.some((s) => s.id === subId)) setStep2Sub(subId);
    if (stepId === "step3" && visibleStep3.some((s) => s.id === subId)) setStep3Sub(subId);
    if (stepId === "step4" && visibleStep4.some((s) => s.id === subId)) setStep4Sub(subId);
    if (stepId === "step9" && visibleStep9.some((s) => s.id === subId)) setStep9Sub(subId);
  }, [visibleStep1, visibleStep2, visibleStep3, visibleStep4, visibleStep9]);

  useEffect(() => {
    function handleHashChange() {
      const parsed = parseProcurementHash(window.location.hash);
      if (!parsed) {
        if (window.location.hash === "#procurement" || window.location.hash === "") {
          setSelectedStep(null);
        }
        return;
      }
      if (visibleTabs.some((t) => t.id === parsed.stepId)) {
        setSelectedStep(parsed.stepId);
        applySubSelection(parsed.stepId, parsed.subId);
      }
    }
    window.addEventListener("hashchange", handleHashChange);
    handleHashChange();
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [visibleTabs, applySubSelection]);

  useEffect(() => {
    if (!requestedTab) return;
    const [reqKey, explicitSub] = requestedTab.includes(":") ? requestedTab.split(":") : [requestedTab, null];
    const mapped = LEGACY_TAB_MAP[reqKey];
    const targetTab = mapped ? mapped.tab : reqKey;
    if (visibleTabs.some((t) => t.id === targetTab)) {
      setSelectedStep(targetTab);
      const subTarget = explicitSub || mapped?.sub1 || mapped?.sub2 || mapped?.sub3 || mapped?.sub4 || mapped?.sub9 || null;
      if (subTarget) applySubSelection(targetTab, subTarget);
      window.location.hash = subTarget ? `procurement/${targetTab}/${subTarget}` : `procurement/${targetTab}`;
      onClearRequestedTab();
    }
  }, [requestedTab, visibleTabs, applySubSelection, onClearRequestedTab]);

  useEffect(() => {
    if (selectedStep && !visibleTabs.some((t) => t.id === selectedStep)) {
      setSelectedStep(null);
      if (window.location.hash.startsWith("#procurement/")) {
        window.location.hash = "procurement";
      }
    }
  }, [visibleTabs, selectedStep]);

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
  const onDashLoadedRef = React.useRef(onDashboardLoaded);
  onDashLoadedRef.current = onDashboardLoaded;

  const reloadAll = useCallback(async () => {
    if (role === "ADMIN_LITE" || role === "ANONYMOUS") return;
    try {
      const dash = await apiFetch("/api/procurement/dashboard/");
      if (onDashLoadedRef.current) onDashLoadedRef.current(dash);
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

  const subMenuConfig = {
    step1: { items: visibleStep1, activeId: step1Sub, onSelect: setStep1Sub },
    step2: { items: visibleStep2, activeId: step2Sub, onSelect: setStep2Sub },
    step3: { items: visibleStep3, activeId: step3Sub, onSelect: setStep3Sub },
    step4: { items: visibleStep4, activeId: step4Sub, onSelect: setStep4Sub },
    step9: { items: visibleStep9, activeId: step9Sub, onSelect: setStep9Sub },
  };
  const activeStepObj = selectedStep ? visibleTabs.find((t) => t.id === selectedStep) || null : null;
  const currentSubMenu = selectedStep ? subMenuConfig[selectedStep] || null : null;
  const hasSubMenu = Boolean(currentSubMenu && currentSubMenu.items.length > 0);
  const currentSubObj = hasSubMenu ? currentSubMenu.items.find((s) => s.id === currentSubMenu.activeId) || null : null;

  function openStepPage(stepId) {
    if (!visibleTabs.some((t) => t.id === stepId)) return;
    setSelectedStep(stepId);
    const subCfg = subMenuConfig[stepId];
    if (subCfg && subCfg.items.length > 0) {
      const subId = subCfg.activeId || subCfg.items[0].id;
      window.location.hash = `procurement/${stepId}/${subId}`;
    } else {
      window.location.hash = `procurement/${stepId}`;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <main className="main-content screen-view active" id="viewProcurement" style={{ display: "block" }}>
      {selectedStep ? (
        <div className="proc-tabs-header" style={{ marginBottom: 18 }}>
          <div className="proc-launcher-card" id="procNavTabsList">
            <div className="proc-launcher-header">
              <h3 className="proc-launcher-title">
                {activeStepObj?.label || "Procurement"}
                {currentSubObj ? ` \u2014 ${currentSubObj.label}` : ""}
              </h3>
              <div className="proc-launcher-actions">
                <button
                  type="button"
                  className="proc-btn-back"
                  id="btnProcLauncherBack"
                  title="Go back"
                  aria-label="Go back"
                  onClick={() => {
                    if (onOpenProcPopup) {
                      onOpenProcPopup(hasSubMenu ? selectedStep : null);
                    } else {
                      setSelectedStep(null);
                      window.location.hash = "procurement";
                    }
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="19" y1="12" x2="5" y2="12" />
                    <polyline points="12 19 5 12 12 5" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="proc-tabs-header" style={{ marginBottom: 18 }}>
          <div className="proc-launcher-card" id="procNavTabsList">
            <div className="proc-launcher-header">
              <h3 className="proc-launcher-title">Procurement</h3>
              <div className="proc-launcher-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  id="btnOpenProcMenuCard"
                  onClick={() => onOpenProcPopup && onOpenProcPopup(null)}
                >
                  Open Procurement Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedStep && (
      <div id="procWorkspaceHost">
        {selectedStep === "step1" && (
          <ProcRequisitionsTab
            role={role}
            controlledSubView={step1Sub}
            hideSubnav
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            onOpenNewPrModal={() => {
              applySubSelection("step1", "po-form");
              window.location.hash = "procurement/step1/po-form";
            }}
            onOpenEditPrModal={openEditPrModal}
            onOpenViewPrModal={openViewPrModal}
            showToast={showToast}
          />
        )}

        {selectedStep === "step2" && (
          <>
            {step2Sub === "hod" && <ProcHodTab role={role} reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step2Sub === "assign" && <ProcHeadAssignTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step2Sub === "procapproval" && <ProcApprovalTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
            {step2Sub === "finalhod" && <ProcFinalHodTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
          </>
        )}

        {selectedStep === "step3" && (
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

        {selectedStep === "step4" && (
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

        {selectedStep === "step5" && (
          <ProcFulfillmentTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            onNavigateStep={openStepPage}
            showToast={showToast}
          />
        )}

        {selectedStep === "step6" && (
          <ProcGrnStockTab role={role} reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />
        )}

        {selectedStep === "step7" && (
          <ProcInvoicesTab role={role} reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />
        )}

        {selectedStep === "step8" && (
          <ProcPaymentsTab
            role={role}
            reloadNonce={reloadNonce}
            onReloadAll={reloadAll}
            onNavigateStep={openStepPage}
            showToast={showToast}
          />
        )}

        {selectedStep === "step9" && (
          <>
            {step9Sub === "report" && (
              <ProcWorkflowReportTab reloadNonce={reloadNonce} onNavigateStep={openStepPage} showToast={showToast} />
            )}
            {step9Sub === "audit" && <ProcAuditTab reloadNonce={reloadNonce} />}
            {step9Sub === "users" && <ProcUsersTab reloadNonce={reloadNonce} onReloadAll={reloadAll} showToast={showToast} />}
          </>
        )}
      </div>
      )}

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
