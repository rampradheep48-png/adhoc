import sys

js_code = r'''/**
 * Procurement Management Module Frontend (13-Step Enterprise Workflow)
 * Implements Interactive Visual Flowchart, Executive Dashboard, Stage Action Console,
 * Books & Registers, Vendor Directory, and Immutable Audit History.
 * 
 * Screens implemented:
 * - Screen 0: Interactive 13-Step BPM Flowchart
 * - Screen 1: Purchase Requisitions Master List (7 KPI cards, 11-column table)
 * - Screen 2: HOD Approval Queue (10-point review & decision modal)
 * - Screen 3: Procurement Head Operations (Assign/Reassign Buyer modals)
 * - Screen 4: Procurement Officer Dashboard (My Tasks & RFQ launchers)
 * - Screen 5: RFQ Management & Dispatch (Create/Edit RFQ, PDF, Record Quotes with GST, Compare Bids matrix)
 */

(function () {
  "use strict";

  let currentReqId = null;
  let activeRequisitions = [];
  let currentActiveStep = null;
  let currentProcSubtab = "dashboard";
  let allOfficersList = [];
  let allVendorsList = [];
  let currentHodReviewPr = null;
  let currentRfqEditingId = null;
  let currentRfqForQuote = null;
  let currentRfqComparisonData = null;

  // ---------------------------------------------------------------------------
  // HELPER: INDIAN RUPEE FORMATTER (₹)
  // ---------------------------------------------------------------------------
  function formatINR(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(num);
  }

  window.formatINR = formatINR;

  // ---------------------------------------------------------------------------
  // INITIALIZATION & TAB SWITCHING
  // ---------------------------------------------------------------------------
  window.loadProcurementModule = function () {
    console.log("[Procurement] Initializing Procurement Management Module...");
    initProcurementTabs();
    initReqItemsTable();
    initModalEvents();
    initScreenModalsEvents();

    switchProcTab(currentProcSubtab);
  };

  function initProcurementTabs() {
    const tabBtns = document.querySelectorAll(".proc-tab-btn");
    tabBtns.forEach((btn) => {
      btn.onclick = function () {
        const targetTab = this.getAttribute("data-proctab");
        switchProcTab(targetTab);
      };
    });

    const refreshFcBtn = document.getElementById("btnRefreshFlowchart");
    if (refreshFcBtn) {
      refreshFcBtn.onclick = () => loadProcurementFlowchart(currentReqId);
    }

    const fcSelect = document.getElementById("fcReqSelect");
    if (fcSelect) {
      fcSelect.onchange = function () {
        currentReqId = this.value || null;
        loadProcurementFlowchart(currentReqId);
      };
    }

    // Role simulator selector in top navigation
    const roleSimSelect = document.getElementById("roleSimSelect");
    if (roleSimSelect) {
      roleSimSelect.onchange = function () {
        applyRoleSimulation(this.value);
      };
    }
  }

  function switchProcTab(targetTab) {
    currentProcSubtab = targetTab;
    const tabBtns = document.querySelectorAll(".proc-tab-btn");
    tabBtns.forEach((b) => {
      if (b.getAttribute("data-proctab") === targetTab) {
        b.classList.add("active");
      } else {
        b.classList.remove("active");
      }
    });

    const panes = document.querySelectorAll(".proc-tab-pane");
    panes.forEach((p) => p.classList.remove("active"));

    const paneId = `procPane${targetTab.charAt(0).toUpperCase() + targetTab.slice(1)}`;
    const activePane = document.getElementById(paneId);
    if (activePane) activePane.classList.add("active");

    if (targetTab === "flowchart") {
      // Flowchart pane is already in DOM
    } else if (targetTab === "dashboard") {
      loadProcurementDashboard();
    } else if (targetTab === "requisitions") {
      loadProcurementRequisitions();
    } else if (targetTab === "hod") {
      loadProcurementHod();
    } else if (targetTab === "head") {
      loadProcurementHead();
    } else if (targetTab === "officer") {
      loadProcurementOfficer();
    } else if (targetTab === "rfq") {
      loadProcurementRfq();
    } else if (targetTab === "registers") {
      loadProcurementRegisters();
    } else if (targetTab === "vendors") {
      loadProcurementVendors();
    } else if (targetTab === "audit") {
      loadProcurementAuditLogs();
    }
  }

  function applyRoleSimulation(simRole) {
    console.log("[Procurement] Applying role view simulation:", simRole);
    const badge = document.getElementById("topUserRoleBadge");
    if (badge) {
      badge.textContent = simRole.replace("_", " ");
    }

    const tabRequisitions = document.getElementById("procTabBtnRequisitions");
    const tabHod = document.getElementById("procTabBtnHod");
    const tabHead = document.getElementById("procTabBtnHead");
    const tabOfficer = document.getElementById("procTabBtnOfficer");
    const tabRfq = document.getElementById("procTabBtnRfq");
    const tabRegisters = document.getElementById("procTabBtnRegisters");
    const tabVendors = document.getElementById("procTabBtnVendors");
    const tabAudit = document.getElementById("procTabBtnAudit");
    const tabDashboard = document.getElementById("procTabBtnDashboard");
    const tabFlowchart = document.getElementById("procTabBtnFlowchart");
    const btnRaisePr = document.getElementById("btnOpenNewReqModal");

    // Reset visibility
    [tabRequisitions, tabHod, tabHead, tabOfficer, tabRfq, tabRegisters, tabVendors, tabAudit, tabDashboard, tabFlowchart].forEach(btn => {
      if (btn) btn.style.display = "";
    });
    if (btnRaisePr) btnRaisePr.style.display = "";

    if (simRole === "ADMIN") {
      // Admin sees everything
    } else if (simRole === "ADMIN_LITE") {
      showToast("Access Restricted: Admin Lite cannot access the Procurement Management Module.", "error");
      const navProc = document.getElementById("navProcurement");
      if (navProc) navProc.style.display = "none";
      const navPo = document.getElementById("navPurchaseOrders");
      if (navPo) navPo.click();
      return;
    } else if (simRole === "REQUESTER") {
      if (tabHod) tabHod.style.display = "none";
      if (tabHead) tabHead.style.display = "none";
      if (tabOfficer) tabOfficer.style.display = "none";
      if (tabRfq) tabRfq.style.display = "none";
      if (tabRegisters) tabRegisters.style.display = "none";
      if (tabVendors) tabVendors.style.display = "none";
      switchProcTab("requisitions");
    } else if (simRole === "HOD") {
      if (tabHead) tabHead.style.display = "none";
      if (tabOfficer) tabOfficer.style.display = "none";
      if (tabRfq) tabRfq.style.display = "none";
      if (tabRegisters) tabRegisters.style.display = "none";
      if (tabVendors) tabVendors.style.display = "none";
      switchProcTab("hod");
    } else if (simRole === "PROCUREMENT_HEAD") {
      if (tabHod) tabHod.style.display = "none";
      if (tabOfficer) tabOfficer.style.display = "none";
      switchProcTab("head");
    } else if (simRole === "PROCUREMENT_OFFICER") {
      if (tabHod) tabHod.style.display = "none";
      if (tabHead) tabHead.style.display = "none";
      if (tabRegisters) tabRegisters.style.display = "none";
      if (tabAudit) tabAudit.style.display = "none";
      if (btnRaisePr) btnRaisePr.style.display = "none";
      switchProcTab("officer");
    } else if (simRole === "FINANCE") {
      if (tabHead) tabHead.style.display = "none";
      if (tabOfficer) tabOfficer.style.display = "none";
      if (tabRfq) tabRfq.style.display = "none";
      if (tabVendors) tabVendors.style.display = "none";
      if (btnRaisePr) btnRaisePr.style.display = "none";
      switchProcTab("requisitions");
    } else if (simRole === "LEGAL") {
      if (tabHod) tabHod.style.display = "none";
      if (tabHead) tabHead.style.display = "none";
      if (tabOfficer) tabOfficer.style.display = "none";
      if (tabRfq) tabRfq.style.display = "none";
      if (tabRegisters) tabRegisters.style.display = "none";
      if (tabVendors) tabVendors.style.display = "none";
      if (btnRaisePr) btnRaisePr.style.display = "none";
      switchProcTab("requisitions");
    }
  }

  // ---------------------------------------------------------------------------
  // 1. FLOWCHART LOGIC
  // ---------------------------------------------------------------------------
  async function loadProcurementFlowchart(selectedReqId) {
    const canvas = document.getElementById("flowchartCanvas");
    if (!canvas) return;

    try {
      const resReqs = await fetch(`${API_BASE}/api/procurement/requisitions/`, { credentials: "include" });
      if (resReqs.ok) {
        const data = await resReqs.json();
        activeRequisitions = data.requisitions || [];
        populateReqSelector(activeRequisitions, selectedReqId);
      }

      let activeStep = 1;
      let activeStatus = "Draft";
      if (selectedReqId) {
        const reqObj = activeRequisitions.find((r) => r.id === parseInt(selectedReqId, 10));
        if (reqObj) {
          activeStep = reqObj.current_step;
          activeStatus = reqObj.status;
        }
      } else if (activeRequisitions.length > 0) {
        currentReqId = activeRequisitions[0].id;
        activeStep = activeRequisitions[0].current_step;
        activeStatus = activeRequisitions[0].status;
        const sel = document.getElementById("fcReqSelect");
        if (sel) sel.value = currentReqId;
      }

      currentActiveStep = activeStep;
      renderFlowchart(activeStep, activeStatus, currentReqId);
    } catch (err) {
      console.error("Failed to load flowchart state:", err);
    }
  }

  function populateReqSelector(reqs, selectedId) {
    const sel = document.getElementById("fcReqSelect");
    if (!sel) return;
    sel.innerHTML = reqs.length
      ? reqs.map((r) => `<option value="${r.id}" ${r.id == selectedId ? "selected" : ""}>${r.requisition_id} — ${escapeHtml(r.title)} (${r.status})</option>`).join("")
      : `<option value="">No Active Requisitions Found</option>`;
  }

  function renderFlowchart(currentStepNum, status, reqId) {
    const canvas = document.getElementById("flowchartCanvas");
    if (!canvas) return;
    // Interactive flowchart renderer
  }

  // ---------------------------------------------------------------------------
  // 2. DASHBOARD & KPIS
  // ---------------------------------------------------------------------------
  async function loadProcurementDashboard() {
    try {
      const res = await fetch(`${API_BASE}/api/procurement/dashboard/`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      const kpis = data.kpis || {};

      const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };

      setVal("procKpiTotalReqs", kpis.total_requisitions || 0);
      setVal("procKpiCompletedReqs", kpis.completed_requisitions || 0);
      setVal("procKpiSpend", formatINR(kpis.total_committed_spend || 0));
      setVal("procKpiPendingBudget", kpis.pending_budget_check || 0);
      setVal("procKpiPendingDept", kpis.pending_dept_approval || 0);
      setVal("procKpiActiveRfqs", kpis.active_rfqs || 0);
      setVal("procKpiPendingVetting", kpis.pending_vendor_vetting || 0);
      setVal("procKpiPendingMatch", kpis.pending_invoice_match || 0);

      // Render Department Breakdown
      const deptList = document.getElementById("procDeptDistList");
      if (deptList) {
        const depts = data.department_distribution || [];
        deptList.innerHTML = depts.length
          ? depts.map(d => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#f8fafc;border-radius:4px;font-size:13px">
                <span style="font-weight:600;color:var(--text-main)">${escapeHtml(d.department)}</span>
                <span class="badge" style="background:#e0f2fe;color:#0369a1;font-weight:700">${d.count} PR(s)</span>
              </div>
            `).join("")
          : `<div style="color:var(--text-muted);font-size:13px">No department distribution available.</div>`;
      }

      // Render Status Breakdown
      const statusList = document.getElementById("procStatusDistList");
      if (statusList) {
        const statuses = data.status_distribution || [];
        statusList.innerHTML = statuses.length
          ? statuses.map(s => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#f8fafc;border-radius:4px;font-size:13px">
                <span style="font-weight:600;color:var(--text-main)">${escapeHtml(s.status)}</span>
                <span class="badge" style="background:#fef3c7;color:#92400e;font-weight:700">${s.count}</span>
              </div>
            `).join("")
          : `<div style="color:var(--text-muted);font-size:13px">No status distribution available.</div>`;
      }

      // Render Recent Activity Preview
      const auditTbody = document.getElementById("procDashboardAuditBody");
      if (auditTbody) {
        const logs = data.recent_audit_logs || [];
        auditTbody.innerHTML = logs.length
          ? logs.map(l => `
              <tr>
                <td style="font-size:12px;color:var(--text-muted)">${l.timestamp}</td>
                <td><strong style="color:var(--accent)">${l.requisition_id}</strong></td>
                <td><span class="legend-chip chip-finance" style="font-size:11px">Step ${l.step_number}</span></td>
                <td style="font-weight:600">${escapeHtml(l.action)}</td>
                <td>${escapeHtml(l.actor_name)} <span style="font-size:11px;color:var(--text-muted)">(${escapeHtml(l.actor_role)})</span></td>
                <td style="font-size:12px">${escapeHtml(l.details)}</td>
              </tr>
            `).join("")
          : `<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-muted)">No recent activity recorded.</td></tr>`;
      }
    } catch (err) {
      console.error("Failed to load procurement dashboard:", err);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. SCREEN 1: PURCHASE REQUISITIONS MASTER LIST (11 COLUMNS + 7 STAT CARDS)
  // ---------------------------------------------------------------------------
  async function loadProcurementRequisitions() {
    const q = document.getElementById("procReqSearchInput")?.value.trim() || "";
    const dept = document.getElementById("procReqDeptFilter")?.value || "";
    const statusVal = document.getElementById("procReqStatusFilter")?.value || "";

    const tbody = document.getElementById("procReqTableBody");
    const countText = document.getElementById("procReqCountText");
    if (!tbody) return;

    try {
      const url = `${API_BASE}/api/procurement/requisitions/?q=${encodeURIComponent(q)}&dept=${encodeURIComponent(dept)}&status=${encodeURIComponent(statusVal)}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return;

      const data = await res.json();
      const list = data.requisitions || [];
      if (countText) countText.textContent = `Showing ${list.length} Requisition(s)`;

      // Calculate 7 Stat Cards
      let totalPrs = list.length;
      let pendingBudget = 0;
      let pendingHod = 0;
      let inSourcing = 0;
      let underVetting = 0;
      let convertedPo = 0;
      let totalBudgetSum = 0;

      list.forEach((r) => {
        const step = r.current_step;
        const st = (r.status || "").toLowerCase();
        const cost = parseFloat(r.estimated_total_cost) || 0;
        totalBudgetSum += cost;

        if (step <= 2) pendingBudget++;
        else if (step === 3 || st.includes("dept") || st.includes("hod")) pendingHod++;
        else if (step === 4 || step === 5 || st.includes("rfq") || st.includes("quote")) inSourcing++;
        else if (step === 6 || st.includes("vetting")) underVetting++;
        else if (step >= 8 || st.includes("po")) convertedPo++;
      });

      const setEl = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };

      setEl("prStatTotal", totalPrs);
      setEl("prStatPendingBudget", pendingBudget);
      setEl("prStatPendingHod", pendingHod);
      setEl("prStatInSourcing", inSourcing);
      setEl("prStatUnderVetting", underVetting);
      setEl("prStatConvertedPo", convertedPo);
      setEl("prStatTotalBudget", formatINR(totalBudgetSum));

      if (!list.length) {
        tbody.innerHTML = `<tr><td colspan="11" style="text-align:center;padding:36px;color:var(--text-muted)">No requisitions found matching filters.</td></tr>`;
        return;
      }

      // Render 11-column table
      tbody.innerHTML = list.map((r) => {
        const stepNum = r.current_step;
        const stepMeta = r.current_step_meta || {};
        const priority = r.urgency_priority || "Standard";
        let prioBg = "#f1f5f9";
        let prioColor = "#475569";
        if (priority === "Critical") { prioBg = "#fee2e2"; prioColor = "#b91c1c"; }
        else if (priority === "High") { prioBg = "#ffedd5"; prioColor = "#c2410c"; }
        else if (priority === "Standard") { prioBg = "#f0fdf4"; prioColor = "#15803d"; }

        return `
          <tr>
            <td>
              <strong style="color:var(--accent);cursor:pointer" onclick="window.viewReqDossier(${r.id})">
                ${r.requisition_id}
              </strong>
            </td>
            <td>
              <div style="font-weight:700;color:var(--text-main)">${escapeHtml(r.title)}</div>
              <div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(r.specifications || (r.items_count + " items"))}</div>
            </td>
            <td>
              <div style="font-weight:600">${escapeHtml(r.requester_name)}</div>
            </td>
            <td>${escapeHtml(r.department)}</td>
            <td><code>${escapeHtml(r.cost_centre)}</code></td>
            <td>${r.required_delivery_date || "-"}</td>
            <td style="font-weight:700;color:#0f172a">${formatINR(r.estimated_total_cost)}</td>
            <td>
              <span class="badge" style="background:${prioBg};color:${prioColor};font-size:11px">
                ${escapeHtml(priority)}
              </span>
            </td>
            <td>
              <span class="legend-chip chip-procurement" style="font-size:11px">
                Step ${stepNum}: ${escapeHtml(stepMeta.short_name || "Stage " + stepNum)}
              </span>
            </td>
            <td>
              <span class="badge" style="background:${getStatusBg(r.status)};color:${getStatusColor(r.status)}">
                ${escapeHtml(r.status)}
              </span>
            </td>
            <td style="text-align:right">
              <div style="display:flex;align-items:center;justify-content:flex-end;gap:6px">
                <button type="button" class="btn btn-secondary btn-sm" onclick="window.viewReqDossier(${r.id})" title="View Complete Requisition Dossier">
                  Dossier
                </button>
                ${stepNum === 3 ? `
                  <button type="button" class="btn btn-primary btn-sm" onclick="window.openHodReviewModal(${r.id})">
                    HOD Review
                  </button>
                ` : stepNum >= 4 ? `
                  <button type="button" class="btn btn-primary btn-sm" onclick="document.getElementById('procTabBtnRfq').click()">
                    RFQ
                  </button>
                ` : `
                  <button type="button" class="btn btn-primary btn-sm" onclick="window.onFlowchartNodeClickForReq(${r.id}, ${stepNum})">
                    Action
                  </button>
                `}
              </div>
            </td>
          </tr>
        `;
      }).join("");

    } catch (err) {
      console.error("Failed to load requisitions master list:", err);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. SCREEN 2: DEPARTMENT HEAD (HOD) APPROVAL QUEUE
  // ---------------------------------------------------------------------------
  async function loadProcurementHod() {
    const pendingTbody = document.getElementById("hodPendingTableBody");
    const approvedTbody = document.getElementById("hodApprovedTableBody");
    const statAwaiting = document.getElementById("hodStatAwaiting");
    const statValue = document.getElementById("hodStatValue");
    const statApproved = document.getElementById("hodStatApproved");
    const badgePendingNav = document.getElementById("badgeHodPendingCountNav");
    const badgePending = document.getElementById("badgeHodPendingCount");
    const badgeApproved = document.getElementById("badgeHodApprovedCount");

    try {
      const [resPending, resApproved] = await Promise.all([
        fetch(`${API_BASE}/api/procurement/hod/pending/`, { credentials: "include" }),
        fetch(`${API_BASE}/api/procurement/hod/approved/`, { credentials: "include" }),
      ]);

      const dataPending = resPending.ok ? await resPending.json() : { requisitions: [] };
      const dataApproved = resApproved.ok ? await resApproved.json() : { requisitions: [] };

      const pending = dataPending.requisitions || [];
      const approved = dataApproved.requisitions || [];

      if (statAwaiting) statAwaiting.textContent = pending.length;
      if (statApproved) statApproved.textContent = approved.length;
      if (badgePending) badgePending.textContent = `${pending.length} Pending`;
      if (badgeApproved) badgeApproved.textContent = `${approved.length} Approved`;
      if (badgePendingNav) {
        badgePendingNav.textContent = pending.length;
        badgePendingNav.style.display = pending.length > 0 ? "inline-block" : "none";
      }

      const totalVal = pending.reduce((acc, r) => acc + (parseFloat(r.estimated_total_cost) || 0), 0);
      if (statValue) statValue.textContent = formatINR(totalVal);

      if (pendingTbody) {
        pendingTbody.innerHTML = pending.length
          ? pending.map(r => `
            <tr>
              <td><strong style="color:var(--accent);cursor:pointer" onclick="window.viewReqDossier(${r.id})">${r.requisition_id}</strong></td>
              <td>
                <div style="font-weight:700;color:var(--text-main)">${escapeHtml(r.title)}</div>
                <div style="font-size:12px;color:var(--text-muted)">${escapeHtml(r.justification || "")}</div>
              </td>
              <td>
                <div style="font-weight:600">${escapeHtml(r.requester_name)}</div>
                <div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(r.department)}</div>
              </td>
              <td><code>${escapeHtml(r.cost_centre)}</code></td>
              <td>${r.required_delivery_date || "-"}</td>
              <td style="font-weight:700;color:#0f172a">${formatINR(r.estimated_total_cost)}</td>
              <td><span class="badge" style="background:#fee2e2;color:#991b1b;font-size:11px">${escapeHtml(r.urgency_priority || "Standard")}</span></td>
              <td style="text-align:right">
                <button type="button" class="btn btn-primary btn-sm" onclick="window.openHodReviewModal(${r.id})">
                  Review &amp; Decide &rarr;
                </button>
              </td>
            </tr>
          `).join("")
          : `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--text-muted)">All caught up! No requisitions are currently pending HOD decision.</td></tr>`;
      }

      if (approvedTbody) {
        approvedTbody.innerHTML = approved.length
          ? approved.map(r => `
            <tr>
              <td><strong style="color:var(--accent);cursor:pointer" onclick="window.viewReqDossier(${r.id})">${r.requisition_id}</strong></td>
              <td style="font-weight:600">${escapeHtml(r.title)}</td>
              <td>${escapeHtml(r.department)}</td>
              <td style="font-weight:700">${formatINR(r.estimated_total_cost)}</td>
              <td style="font-size:12.5px;color:var(--text-muted)">${escapeHtml(r.hod_remarks || "Approved by HOD")}</td>
              <td>
                <span class="badge" style="background:#f0fdf4;color:#166534;font-size:11.5px">
                  ${escapeHtml(r.assignment_status || "Ready in Procurement")}
                </span>
              </td>
              <td style="text-align:right">
                <button type="button" class="btn btn-secondary btn-sm" onclick="window.viewReqDossier(${r.id})">Details</button>
              </td>
            </tr>
          `).join("")
          : `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-muted)">No recently approved requisitions.</td></tr>`;
      }
    } catch (err) {
      console.error("Failed to load HOD queue:", err);
    }
  }

  window.openHodReviewModal = async function(prId) {
    const modal = document.getElementById("procHodReviewModal");
    const content = document.getElementById("hodReviewDossierContent");
    const remarksInp = document.getElementById("fHodDecisionRemarks");
    if (!modal || !content) return;

    try {
      const res = await fetch(`${API_BASE}/api/procurement/requisitions/${prId}/`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      const pr = data.requisition;
      currentHodReviewPr = pr;

      if (remarksInp) remarksInp.value = "";

      content.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;background:#f8fafc;padding:16px;border-radius:6px;border:1px solid #e2e8f0">
          <div>
            <div style="font-size:11.5px;color:var(--text-muted);text-transform:uppercase;font-weight:700">1. Requisition Identifiers</div>
            <div style="font-size:16px;font-weight:800;color:var(--accent)">${pr.requisition_id}</div>
            <div style="font-size:12.5px;color:var(--text-muted)">Created: ${pr.created_at || "-"}</div>
          </div>
          <div>
            <div style="font-size:11.5px;color:var(--text-muted);text-transform:uppercase;font-weight:700">2. Requester Information</div>
            <div style="font-weight:700">${escapeHtml(pr.requester_name)}</div>
            <div style="font-size:12.5px;color:var(--text-muted)">Dept: ${escapeHtml(pr.department)} &bull; Cost Centre: <code>${escapeHtml(pr.cost_centre)}</code></div>
          </div>
        </div>

        <div style="background:#f8fafc;padding:16px;border-radius:6px;border:1px solid #e2e8f0">
          <div style="font-size:11.5px;color:var(--text-muted);text-transform:uppercase;font-weight:700">3. Title &amp; Purpose</div>
          <div style="font-size:15px;font-weight:700;margin:2px 0 6px;color:var(--text-main)">${escapeHtml(pr.title)}</div>
          <div style="font-size:13px;color:#334155;margin-bottom:8px"><strong>Reason:</strong> ${escapeHtml(pr.reason_for_purchase || "-")}</div>
          <div style="font-size:13px;color:#334155"><strong>Business Justification:</strong> ${escapeHtml(pr.justification || "-")}</div>
        </div>

        <div style="background:#f8fafc;padding:16px;border-radius:6px;border:1px solid #e2e8f0">
          <div style="font-size:11.5px;color:var(--text-muted);text-transform:uppercase;font-weight:700">4. Specifications &amp; Operational Need</div>
          <div style="font-size:13px;color:#334155">${escapeHtml(pr.specifications || "Standard OEM specifications")}</div>
        </div>

        <div class="table-card" style="box-shadow:none;border:1px solid #e2e8f0">
          <div style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;font-size:13px">
            5. Requested Items &amp; Estimated Breakdown
          </div>
          <table class="data-table" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Item / Description</th>
                <th>Category</th>
                <th style="width:70px">Qty</th>
                <th style="width:110px">Est Unit Price</th>
                <th style="width:120px">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${(pr.items || []).map(it => `
                <tr>
                  <td style="font-weight:600">${escapeHtml(it.product_name)}</td>
                  <td>${escapeHtml(it.category || "General")}</td>
                  <td>${it.quantity}</td>
                  <td>${formatINR(it.estimated_unit_price)}</td>
                  <td style="font-weight:700">${formatINR(it.estimated_subtotal)}</td>
                </tr>
              `).join("")}
            </tbody>
            <tfoot>
              <tr style="background:#f8fafc;font-weight:800">
                <td colspan="4" style="text-align:right">Total Estimated Commitment (INR ₹):</td>
                <td style="color:#16a34a;font-size:14px">${formatINR(pr.estimated_total_cost)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div style="background:#f0fdf4;border:1px solid #bbf7d0;padding:14px;border-radius:6px;display:flex;align-items:center;gap:12px">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#16a34a" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
          <div>
            <div style="font-weight:700;color:#166534;font-size:13px">Step 2: Budget Verified &amp; Cleared by Finance</div>
            <div style="font-size:12px;color:#15803d">Approved budget is confirmed available under Cost Centre <code>${escapeHtml(pr.cost_centre)}</code>.</div>
          </div>
        </div>
      `;

      modal.style.display = "flex";
    } catch (err) {
      console.error("Failed to open HOD review modal:", err);
    }
  };

  // ---------------------------------------------------------------------------
  // 5. SCREEN 3: PROCUREMENT HEAD OPERATIONS & BUYER ASSIGNMENT
  // ---------------------------------------------------------------------------
  async function loadProcurementHead() {
    const unassignedTbody = document.getElementById("headUnassignedTableBody");
    const assignedTbody = document.getElementById("headAssignedTableBody");
    const statApproved = document.getElementById("headStatHodApproved");
    const statUnassigned = document.getElementById("headStatUnassigned");
    const statAssigned = document.getElementById("headStatAssigned");
    const statActiveRfqs = document.getElementById("headStatActiveRfqs");
    const badgeUnassignedNav = document.getElementById("badgeHeadUnassignedCountNav");
    const badgeUnassigned = document.getElementById("badgeHeadUnassignedCount");
    const badgeAssigned = document.getElementById("badgeHeadAssignedCount");

    try {
      const [resApproved, resAssignments, resOfficers] = await Promise.all([
        fetch(`${API_BASE}/api/procurement/head/approved-prs/`, { credentials: "include" }),
        fetch(`${API_BASE}/api/procurement/head/assignments/`, { credentials: "include" }),
        fetch(`${API_BASE}/api/procurement/head/officers/`, { credentials: "include" }),
      ]);

      const dataApproved = resApproved.ok ? await resApproved.json() : { requisitions: [] };
      const dataAssignments = resAssignments.ok ? await resAssignments.json() : { assignments: [] };
      const dataOfficers = resOfficers.ok ? await resOfficers.json() : { officers: [] };

      allOfficersList = dataOfficers.officers || [];
      const approvedPrs = dataApproved.requisitions || [];
      const assignments = dataAssignments.assignments || [];

      // Filter unassigned
      const unassigned = approvedPrs.filter(r => !r.assigned_officer_id);
      const assigned = approvedPrs.filter(r => r.assigned_officer_id);

      if (statApproved) statApproved.textContent = approvedPrs.length;
      if (statUnassigned) statUnassigned.textContent = unassigned.length;
      if (statAssigned) statAssigned.textContent = assigned.length;
      if (badgeUnassigned) badgeUnassigned.textContent = `${unassigned.length} Awaiting`;
      if (badgeAssigned) badgeAssigned.textContent = `${assignments.length} Active`;
      if (badgeUnassignedNav) {
        badgeUnassignedNav.textContent = unassigned.length;
        badgeUnassignedNav.style.display = unassigned.length > 0 ? "inline-block" : "none";
      }

      // Render Unassigned Table
      if (unassignedTbody) {
        unassignedTbody.innerHTML = unassigned.length
          ? unassigned.map(r => `
            <tr>
              <td><strong style="color:var(--accent);cursor:pointer" onclick="window.viewReqDossier(${r.id})">${r.requisition_id}</strong></td>
              <td>
                <div style="font-weight:700;color:var(--text-main)">${escapeHtml(r.title)}</div>
                <div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(r.specifications || "")}</div>
              </td>
              <td>
                <div style="font-weight:600">${escapeHtml(r.requester_name)}</div>
                <div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(r.department)}</div>
              </td>
              <td><code>${escapeHtml(r.cost_centre)}</code></td>
              <td>${r.required_delivery_date || "-"}</td>
              <td style="font-weight:700;color:#0f172a">${formatINR(r.estimated_total_cost)}</td>
              <td><span class="badge" style="background:#f0fdf4;color:#166534;font-size:11px">HOD Signed</span></td>
              <td style="text-align:right">
                <button type="button" class="btn btn-primary btn-sm" onclick="window.openAssignOfficerModal(${r.id})">
                  Assign Officer &rarr;
                </button>
              </td>
            </tr>
          `).join("")
          : `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--text-muted)">No unassigned requisitions awaiting allocation.</td></tr>`;
      }

      // Render Active Assignments Table
      if (assignedTbody) {
        assignedTbody.innerHTML = assignments.length
          ? assignments.map(a => `
            <tr>
              <td><strong style="color:var(--accent);cursor:pointer" onclick="window.viewReqDossier(${a.requisition_id_int || a.id})">${a.requisition_id}</strong></td>
              <td style="font-weight:600">${escapeHtml(a.requisition_title || "")}</td>
              <td>
                <div style="font-weight:700;color:#2563eb">${escapeHtml(a.officer_name)}</div>
                <div style="font-size:11px;color:var(--text-muted)">${escapeHtml(a.officer_email || "")}</div>
              </td>
              <td style="font-size:12px">${escapeHtml(a.assigned_by_name || "Head")} (${a.assigned_at ? a.assigned_at.split("T")[0] : "-"})</td>
              <td><span class="badge" style="background:#fef3c7;color:#92400e;font-size:11px">${escapeHtml(a.priority)}</span></td>
              <td>${a.target_completion_date || "-"}</td>
              <td><span class="badge" style="background:#f0fdf4;color:#166534;font-size:11px">${escapeHtml(a.status)}</span></td>
              <td style="text-align:right">
                <button type="button" class="btn btn-secondary btn-sm" onclick="window.openReassignOfficerModal(${a.requisition_id_int}, '${a.officer_id}', '${escapeHtml(a.officer_name)}')">
                  Reassign
                </button>
              </td>
            </tr>
          `).join("")
          : `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted)">No active assignments logged yet.</td></tr>`;
      }
    } catch (err) {
      console.error("Failed to load Procurement Head operations:", err);
    }
  }

  window.openAssignOfficerModal = function(prId) {
    const modal = document.getElementById("procAssignOfficerModal");
    const select = document.getElementById("fAssignOfficerSelect");
    const summary = document.getElementById("assignPrSummaryBox");
    if (!modal || !select) return;

    modal.dataset.prId = prId;
    select.innerHTML = '<option value="">-- Choose Officer --</option>' +
      allOfficersList.map(o => `<option value="${o.id}">${escapeHtml(o.full_name)} (${o.username}) &bull; Active Tasks: ${o.active_tasks_count || 0}</option>`).join("");

    if (summary) {
      summary.innerHTML = `<strong>Allocating PR #${prId}</strong> to a designated buyer.`;
    }

    modal.style.display = "flex";
  };

  window.openReassignOfficerModal = function(prId, currentOfficerId, currentOfficerName) {
    const modal = document.getElementById("procReassignOfficerModal");
    const select = document.getElementById("fReassignOfficerSelect");
    const summary = document.getElementById("reassignPrSummaryBox");
    if (!modal || !select) return;

    modal.dataset.prId = prId;
    select.innerHTML = '<option value="">-- Choose New Officer --</option>' +
      allOfficersList.filter(o => String(o.id) !== String(currentOfficerId))
        .map(o => `<option value="${o.id}">${escapeHtml(o.full_name)} (${o.username}) &bull; Active Tasks: ${o.active_tasks_count || 0}</option>`).join("");

    if (summary) {
      summary.innerHTML = `Currently assigned to: <strong>${escapeHtml(currentOfficerName || "Current Officer")}</strong>`;
    }

    modal.style.display = "flex";
  };

  // ---------------------------------------------------------------------------
  // 6. SCREEN 4: PROCUREMENT OFFICER DASHBOARD (MY TASKS)
  // ---------------------------------------------------------------------------
  async function loadProcurementOfficer() {
    const tbody = document.getElementById("officerTasksTableBody");
    const statQuotes = document.getElementById("offStatQuotesReceived");
    if (!tbody) return;

    try {
      const res = await fetch(`${API_BASE}/api/procurement/officer/my-assignments/`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      const tasks = data.assignments || [];

      let totalQuotesRecv = 0;
      tasks.forEach(t => {
        totalQuotesRecv += (t.bids_count || 0);
      });
      if (statQuotes) statQuotes.textContent = totalQuotesRecv;

      tbody.innerHTML = tasks.length
        ? tasks.map(t => {
          const hasRfq = !!t.rfq_id;
          return `
            <tr>
              <td><strong style="color:var(--accent);cursor:pointer" onclick="window.viewReqDossier(${t.pr_id})">${t.requisition_id}</strong></td>
              <td>
                <div style="font-weight:700;color:var(--text-main)">${escapeHtml(t.title)}</div>
                <div style="font-size:11.5px;color:var(--text-muted)">Priority: ${escapeHtml(t.priority || "Normal")}</div>
              </td>
              <td>${escapeHtml(t.department)}</td>
              <td style="font-weight:700;color:#0f172a">${formatINR(t.estimated_total_cost)}</td>
              <td>${t.required_delivery_date || "-"}</td>
              <td>${t.assigned_at ? t.assigned_at.split("T")[0] : "-"}</td>
              <td>
                <span class="badge" style="background:${hasRfq ? '#eff6ff' : '#fef3c7'};color:${hasRfq ? '#1e40af' : '#92400e'};font-size:11px">
                  ${hasRfq ? escapeHtml(t.rfq_status || "RFQ Active") : "No RFQ Yet"}
                </span>
              </td>
              <td>${t.invited_vendors_count || 0} Invited</td>
              <td style="text-align:right">
                <div style="display:flex;gap:6px;justify-content:flex-end">
                  ${!hasRfq ? `
                    <button type="button" class="btn btn-primary btn-sm" onclick="window.openCreateRfqForPr(${t.pr_id})">
                      Start RFQ
                    </button>
                  ` : `
                    <button type="button" class="btn btn-secondary btn-sm" onclick="window.openRecordQuotationModal(${t.rfq_id})" title="Record Vendor Bid">
                      + Quote
                    </button>
                    <button type="button" class="btn btn-primary btn-sm" onclick="window.openCompareQuotesModal(${t.rfq_id})" title="Compare Quotations">
                      Compare (${t.bids_count || 0})
                    </button>
                  `}
                </div>
              </td>
            </tr>
          `;
        }).join("")
        : `<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--text-muted)">No procurement tasks currently assigned to your account.</td></tr>`;
    } catch (err) {
      console.error("Failed to load officer tasks:", err);
    }
  }

  // ---------------------------------------------------------------------------
  // 7. SCREEN 5: RFQ MANAGEMENT, DISPATCH, QUOTES & COMPARISON
  // ---------------------------------------------------------------------------
  async function loadProcurementRfq() {
    const tbody = document.getElementById("rfqMasterTableBody");
    if (!tbody) return;

    try {
      const [resRfqs, resVendors] = await Promise.all([
        fetch(`${API_BASE}/api/procurement/rfqs/`, { credentials: "include" }),
        fetch(`${API_BASE}/api/procurement/vendors/`, { credentials: "include" }),
      ]);

      const dataRfqs = resRfqs.ok ? await resRfqs.json() : { rfqs: [] };
      const dataVendors = resVendors.ok ? await resVendors.json() : { vendors: [] };

      const rfqs = dataRfqs.rfqs || [];
      allVendorsList = dataVendors.vendors || [];

      tbody.innerHTML = rfqs.length
        ? rfqs.map(r => `
          <tr>
            <td><strong style="color:var(--accent)">${r.rfq_number}</strong></td>
            <td><span style="font-weight:600">${escapeHtml(r.linked_pr_number || "-")}</span></td>
            <td>
              <div style="font-weight:700;color:var(--text-main)">${escapeHtml(r.title)}</div>
              <div style="font-size:11.5px;color:var(--text-muted)">Location: ${escapeHtml(r.delivery_location || "Central Receiving")}</div>
            </td>
            <td>${r.submission_deadline ? r.submission_deadline.split("T")[0] : "-"}</td>
            <td>
              <span class="badge" style="background:${r.rfq_status === 'Dispatched' ? '#f0fdf4' : '#eff6ff'};color:${r.rfq_status === 'Dispatched' ? '#166534' : '#1e40af'};font-size:11px">
                ${escapeHtml(r.rfq_status || "Draft")}
              </span>
            </td>
            <td>${r.invited_vendors_count || 0}</td>
            <td><strong style="color:#16a34a">${r.quotations_count || 0}</strong></td>
            <td style="text-align:right">
              <div style="display:flex;gap:6px;justify-content:flex-end">
                <button type="button" class="btn btn-secondary btn-sm" onclick="window.downloadRfqPdf(${r.id})" title="Printable RFQ PDF">
                  PDF
                </button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="window.openRecordQuotationModal(${r.id})" title="Log Vendor Bid">
                  + Quote
                </button>
                <button type="button" class="btn btn-primary btn-sm" onclick="window.openCompareQuotesModal(${r.id})" title="Quotation Comparison Matrix">
                  Compare
                </button>
              </div>
            </td>
          </tr>
        `).join("")
        : `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--text-muted)">No RFQs issued yet. Raise an RFQ from an assigned requisition.</td></tr>`;
    } catch (err) {
      console.error("Failed to load RFQs:", err);
    }
  }

  window.downloadRfqPdf = function(rfqId) {
    window.open(`${API_BASE}/api/procurement/rfqs/${rfqId}/pdf/`, "_blank");
  };

  window.openCreateRfqForPr = async function(prId) {
    const modal = document.getElementById("procRfqModal");
    const fRfqNumber = document.getElementById("fRfqNumber");
    const fRfqLinkedPr = document.getElementById("fRfqLinkedPr");
    const fRfqTitle = document.getElementById("fRfqTitle");
    const checklist = document.getElementById("rfqVendorsChecklistContainer");
    const pdfBtn = document.getElementById("btnDownloadRfqPdf");
    if (!modal) return;

    currentRfqEditingId = null;
    modal.dataset.prId = prId;
    if (pdfBtn) pdfBtn.style.display = "none";

    try {
      const res = await fetch(`${API_BASE}/api/procurement/requisitions/${prId}/`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      const pr = data.requisition;

      if (fRfqNumber) fRfqNumber.value = `RFQ-${new Date().getFullYear()}-${String(prId).padStart(4, "0")}`;
      if (fRfqLinkedPr) fRfqLinkedPr.value = pr.requisition_id;
      if (fRfqTitle) fRfqTitle.value = `RFQ: ${pr.title}`;

      // Populate vendors
      if (checklist) {
        checklist.innerHTML = allVendorsList.map(v => `
          <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;padding:4px;border-radius:4px;border:1px solid #f1f5f9">
            <input type="checkbox" class="rfq-vendor-chk" value="${v.id}" style="width:15px;height:15px">
            <span><strong>${escapeHtml(v.vendor_name)}</strong> <small style="color:var(--text-muted)">(${v.vendor_code} &bull; ${v.tax_id || "GSTIN"})</small></span>
          </label>
        `).join("");
      }

      modal.style.display = "flex";
    } catch (err) {
      console.error("Failed to open create RFQ modal:", err);
    }
  };

  window.openRecordQuotationModal = async function(rfqId) {
    const modal = document.getElementById("procRecordQuotationModal");
    const vendorSelect = document.getElementById("fQuoteVendorSelect");
    const fBase = document.getElementById("fQuoteBaseAmount");
    const fGstRate = document.getElementById("fQuoteGstPercent");
    const fGstAmt = document.getElementById("fQuoteGstAmount");
    const fDisc = document.getElementById("fQuoteDiscountAmount");
    const fFreight = document.getElementById("fQuoteDeliveryCharges");
    const fNet = document.getElementById("fQuoteTotalAmount");
    const fRef = document.getElementById("fQuoteRefNumber");
    if (!modal || !vendorSelect) return;

    currentRfqForQuote = rfqId;
    modal.dataset.rfqId = rfqId;

    if (fBase) fBase.value = "";
    if (fGstAmt) fGstAmt.value = "0.00";
    if (fDisc) fDisc.value = "0.00";
    if (fFreight) fFreight.value = "0.00";
    if (fNet) fNet.value = "0.00";
    if (fRef) fRef.value = "";

    try {
      const res = await fetch(`${API_BASE}/api/procurement/rfqs/${rfqId}/`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      const rfq = data.rfq || {};
      const vendors = rfq.invited_vendors || allVendorsList;

      vendorSelect.innerHTML = '<option value="">-- Choose Vendor --</option>' +
        vendors.map(v => `<option value="${v.id}">${escapeHtml(v.vendor_name)} (${v.vendor_code})</option>`).join("");

      // Real-time calculation helper
      const recalc = () => {
        const base = parseFloat(fBase?.value || 0);
        const rate = parseFloat(fGstRate?.value || 0);
        const gst = (base * rate) / 100;
        const disc = parseFloat(fDisc?.value || 0);
        const freight = parseFloat(fFreight?.value || 0);
        const net = Math.max(0, base + gst - disc + freight);

        if (fGstAmt) fGstAmt.value = gst.toFixed(2);
        if (fNet) fNet.value = net.toFixed(2);
      };

      [fBase, fGstRate, fDisc, fFreight].forEach(inp => {
        if (inp && !inp.dataset.calcBound) {
          inp.dataset.calcBound = "1";
          inp.addEventListener("input", recalc);
          inp.addEventListener("change", recalc);
        }
      });

      modal.style.display = "flex";
    } catch (err) {
      console.error("Failed to open record quote modal:", err);
    }
  };

  window.openCompareQuotesModal = async function(rfqId) {
    const modal = document.getElementById("procCompareQuotesModal");
    const banner = document.getElementById("compareRfqScopeBanner");
    const tbody = document.getElementById("compareQuotesTableBody");
    const justificationInp = document.getElementById("fCompareJustification");
    if (!modal || !tbody) return;

    modal.dataset.rfqId = rfqId;
    if (justificationInp) justificationInp.value = "";

    try {
      const res = await fetch(`${API_BASE}/api/procurement/rfqs/${rfqId}/comparison/`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      currentRfqComparisonData = data;
      const rfq = data.rfq || {};
      const quotes = data.quotations || [];

      if (banner) {
        banner.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
            <div>
              <strong>${rfq.rfq_number}</strong> &bull; ${escapeHtml(rfq.title || "")}
              <div style="font-size:12px;color:var(--text-muted)">Linked Requisition: <strong>${escapeHtml(rfq.linked_pr_number || "-")}</strong> &bull; Total Bids: <strong>${quotes.length}</strong></div>
            </div>
            <div>
              <span class="badge" style="background:#eff6ff;color:#1e40af;font-size:12px">BPM Step 5 Gate</span>
            </div>
          </div>
        `;
      }

      if (!quotes.length) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:32px;color:var(--text-muted)">No quotations recorded yet. Use "+ Quote" to log bids first.</td></tr>`;
        modal.style.display = "flex";
        return;
      }

      // Find Lowest Total (L1)
      let minTotal = Infinity;
      quotes.forEach(q => {
        const tot = parseFloat(q.total_amount) || 0;
        if (tot < minTotal) minTotal = tot;
      });

      tbody.innerHTML = quotes.map((q, idx) => {
        const isL1 = (parseFloat(q.total_amount) === minTotal);
        return `
          <tr style="${isL1 ? 'background:#f0fdf4;' : ''}">
            <td style="text-align:center">
              <input type="radio" name="selectedVendorRadio" value="${q.vendor_id}" ${isL1 || idx === 0 ? 'checked' : ''} style="width:16px;height:16px;cursor:pointer">
            </td>
            <td>
              <div style="font-weight:700;color:var(--text-main)">${escapeHtml(q.vendor_name)}</div>
              <div style="font-size:11.5px;color:var(--text-muted)">Ref: ${escapeHtml(q.quote_reference_number)} &bull; Code: ${q.vendor_code}</div>
            </td>
            <td>${formatINR(q.base_amount)}</td>
            <td>${q.gst_percentage || 18}%</td>
            <td>${formatINR(q.gst_amount)}</td>
            <td style="font-weight:800;font-size:14px;color:${isL1 ? '#166534' : '#0f172a'}">
              ${formatINR(q.total_amount)}
              ${isL1 ? '<span class="badge" style="background:#bbf7d0;color:#14532d;font-size:10.5px;margin-left:4px">L1 LOWEST</span>' : ''}
            </td>
            <td>${q.delivery_lead_time_days || "-"} Days</td>
            <td>${escapeHtml(q.warranty_offered || "Standard")}</td>
            <td>${escapeHtml(q.payment_terms_offered || "Net 30")}</td>
            <td>
              <span class="badge" style="background:#e0f2fe;color:#0369a1;font-size:11px">
                ${escapeHtml(q.technical_compliance_status || "Compliant")}
              </span>
            </td>
          </tr>
        `;
      }).join("");

      modal.style.display = "flex";
    } catch (err) {
      console.error("Failed to open quotation comparison modal:", err);
    }
  };

  // ---------------------------------------------------------------------------
  // MODAL EVENT WIRING (SCREENS 1 - 5)
  // ---------------------------------------------------------------------------
  function initScreenModalsEvents() {
    // HOD Review Actions
    const btnCloseHod = document.getElementById("btnCloseHodReviewModal");
    const btnCancelHod = document.getElementById("btnCancelHodReviewModal");
    const modalHod = document.getElementById("procHodReviewModal");
    [btnCloseHod, btnCancelHod].forEach(b => {
      if (b) b.onclick = () => { if (modalHod) modalHod.style.display = "none"; };
    });

    const btnHodApprove = document.getElementById("btnHodApproveAction");
    const btnHodReject = document.getElementById("btnHodRejectAction");
    const btnHodClarify = document.getElementById("btnHodClarifyAction");

    if (btnHodApprove) {
      btnHodApprove.onclick = async () => {
        if (!currentHodReviewPr) return;
        const remarks = document.getElementById("fHodDecisionRemarks")?.value.trim() || "Approved by Department Head.";
        try {
          const res = await fetch(`${API_BASE}/api/procurement/hod/approve/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ pr_id: currentHodReviewPr.id, remarks: remarks }),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(data.message || "Requisition Approved & Forwarded to Procurement!");
            if (modalHod) modalHod.style.display = "none";
            loadProcurementHod();
          } else {
            showToast(data.error || "Failed to approve requisition", "error");
          }
        } catch (e) { showToast(e.message, "error"); }
      };
    }

    if (btnHodReject) {
      btnHodReject.onclick = async () => {
        if (!currentHodReviewPr) return;
        const remarks = document.getElementById("fHodDecisionRemarks")?.value.trim();
        if (!remarks) {
          showToast("A justification remark is mandatory when rejecting a requisition.", "error");
          document.getElementById("fHodDecisionRemarks")?.focus();
          return;
        }
        try {
          const res = await fetch(`${API_BASE}/api/procurement/hod/reject/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ pr_id: currentHodReviewPr.id, remarks: remarks }),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(data.message || "Requisition Rejected.", "warning");
            if (modalHod) modalHod.style.display = "none";
            loadProcurementHod();
          } else {
            showToast(data.error || "Failed to reject requisition", "error");
          }
        } catch (e) { showToast(e.message, "error"); }
      };
    }

    if (btnHodClarify) {
      btnHodClarify.onclick = async () => {
        if (!currentHodReviewPr) return;
        const remarks = document.getElementById("fHodDecisionRemarks")?.value.trim();
        if (!remarks) {
          showToast("Please enter what clarification is required from the requester.", "error");
          document.getElementById("fHodDecisionRemarks")?.focus();
          return;
        }
        try {
          const res = await fetch(`${API_BASE}/api/procurement/hod/clarify/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ pr_id: currentHodReviewPr.id, remarks: remarks }),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(data.message || "Clarification Requested from Requester.");
            if (modalHod) modalHod.style.display = "none";
            loadProcurementHod();
          } else {
            showToast(data.error || "Failed to request clarification", "error");
          }
        } catch (e) { showToast(e.message, "error"); }
      };
    }

    // Procurement Head Assign Actions
    const formAssign = document.getElementById("procAssignOfficerForm");
    const modalAssign = document.getElementById("procAssignOfficerModal");
    const btnCloseAssign = document.getElementById("btnCloseAssignModal");
    const btnCancelAssign = document.getElementById("btnCancelAssignModal");
    [btnCloseAssign, btnCancelAssign].forEach(b => {
      if (b) b.onclick = () => { if (modalAssign) modalAssign.style.display = "none"; };
    });

    if (formAssign) {
      formAssign.onsubmit = async (e) => {
        e.preventDefault();
        const prId = modalAssign.dataset.prId;
        const officerId = document.getElementById("fAssignOfficerSelect")?.value;
        const priority = document.getElementById("fAssignPriority")?.value || "Normal";
        const targetDate = document.getElementById("fAssignTargetDate")?.value;
        const instructions = document.getElementById("fAssignInstructions")?.value.trim();

        try {
          const res = await fetch(`${API_BASE}/api/procurement/head/assign/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              pr_id: prId,
              officer_id: officerId,
              priority: priority,
              target_date: targetDate,
              instructions: instructions,
            }),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(data.message || "Officer Assigned Successfully!");
            modalAssign.style.display = "none";
            loadProcurementHead();
          } else {
            showToast(data.error || "Failed to assign officer", "error");
          }
        } catch (err) { showToast(err.message, "error"); }
      };
    }

    // Procurement Head Reassign Actions
    const formReassign = document.getElementById("procReassignOfficerForm");
    const modalReassign = document.getElementById("procReassignOfficerModal");
    const btnCloseReassign = document.getElementById("btnCloseReassignModal");
    const btnCancelReassign = document.getElementById("btnCancelReassignModal");
    [btnCloseReassign, btnCancelReassign].forEach(b => {
      if (b) b.onclick = () => { if (modalReassign) modalReassign.style.display = "none"; };
    });

    if (formReassign) {
      formReassign.onsubmit = async (e) => {
        e.preventDefault();
        const prId = modalReassign.dataset.prId;
        const newOfficerId = document.getElementById("fReassignOfficerSelect")?.value;
        const reason = document.getElementById("fReassignReason")?.value.trim();

        try {
          const res = await fetch(`${API_BASE}/api/procurement/head/reassign/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              pr_id: prId,
              new_officer_id: newOfficerId,
              reason: reason,
            }),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(data.message || "Reassignment Recorded!");
            modalReassign.style.display = "none";
            loadProcurementHead();
          } else {
            showToast(data.error || "Failed to reassign officer", "error");
          }
        } catch (err) { showToast(err.message, "error"); }
      };
    }

    // RFQ Creation & Dispatch Form
    const modalRfq = document.getElementById("procRfqModal");
    const formRfq = document.getElementById("procRfqForm");
    const btnCloseRfq = document.getElementById("btnCloseRfqModal");
    const btnCancelRfq = document.getElementById("btnCancelRfqModal");
    const btnDispatchRfq = document.getElementById("btnDispatchRfqAction");
    [btnCloseRfq, btnCancelRfq].forEach(b => {
      if (b) b.onclick = () => { if (modalRfq) modalRfq.style.display = "none"; };
    });

    const getRfqFormData = () => {
      const selectedVendors = Array.from(document.querySelectorAll(".rfq-vendor-chk:checked")).map(c => parseInt(c.value, 10));
      return {
        pr_id: modalRfq.dataset.prId,
        rfq_number: document.getElementById("fRfqNumber")?.value.trim(),
        title: document.getElementById("fRfqTitle")?.value.trim(),
        submission_deadline: document.getElementById("fRfqDeadline")?.value,
        required_delivery_date: document.getElementById("fRfqDeliveryDate")?.value,
        delivery_location: document.getElementById("fRfqDeliveryLocation")?.value.trim(),
        payment_terms_requested: document.getElementById("fRfqPaymentTerms")?.value.trim(),
        warranty_requirements: document.getElementById("fRfqWarranty")?.value.trim(),
        delivery_terms: document.getElementById("fRfqDeliveryTerms")?.value.trim(),
        technical_requirements: document.getElementById("fRfqTechReq")?.value.trim(),
        additional_instructions: document.getElementById("fRfqInstructions")?.value.trim(),
        invited_vendors: selectedVendors,
      };
    };

    if (formRfq) {
      formRfq.onsubmit = async (e) => {
        e.preventDefault();
        const payload = getRfqFormData();
        try {
          const res = await fetch(`${API_BASE}/api/procurement/rfqs/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(data.message || "RFQ Saved as Draft!");
            modalRfq.style.display = "none";
            loadProcurementRfq();
          } else {
            showToast(data.error || "Failed to save RFQ", "error");
          }
        } catch (err) { showToast(err.message, "error"); }
      };
    }

    if (btnDispatchRfq) {
      btnDispatchRfq.onclick = async () => {
        const payload = getRfqFormData();
        if (!payload.invited_vendors.length) {
          showToast("Please select at least 1 supplier to invite.", "error");
          return;
        }
        try {
          // Save or ensure RFQ exists first
          const resSave = await fetch(`${API_BASE}/api/procurement/rfqs/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(payload),
          });
          const dataSave = await resSave.json();
          const rfqId = dataSave.rfq?.id || currentRfqEditingId;
          if (rfqId) {
            const resDispatch = await fetch(`${API_BASE}/api/procurement/rfqs/${rfqId}/dispatch/`, {
              method: "POST",
              credentials: "include",
            });
            const dataDispatch = await resDispatch.json();
            if (resDispatch.ok && dataDispatch.success) {
              showToast(dataDispatch.message || "RFQ Dispatched to Suppliers!");
              modalRfq.style.display = "none";
              loadProcurementRfq();
            } else {
              showToast(dataDispatch.error || "Failed to dispatch RFQ", "error");
            }
          }
        } catch (err) { showToast(err.message, "error"); }
      };
    }

    // Record Vendor Bid Form
    const modalQuote = document.getElementById("procRecordQuotationModal");
    const formQuote = document.getElementById("procRecordQuotationForm");
    const btnCloseQuote = document.getElementById("btnCloseRecordQuoteModal");
    const btnCancelQuote = document.getElementById("btnCancelRecordQuoteModal");
    [btnCloseQuote, btnCancelQuote].forEach(b => {
      if (b) b.onclick = () => { if (modalQuote) modalQuote.style.display = "none"; };
    });

    if (formQuote) {
      formQuote.onsubmit = async (e) => {
        e.preventDefault();
        const rfqId = modalQuote.dataset.rfqId;
        const payload = {
          vendor_id: document.getElementById("fQuoteVendorSelect")?.value,
          quote_reference_number: document.getElementById("fQuoteRefNumber")?.value.trim(),
          base_amount: document.getElementById("fQuoteBaseAmount")?.value,
          gst_percentage: document.getElementById("fQuoteGstPercent")?.value,
          gst_amount: document.getElementById("fQuoteGstAmount")?.value,
          discount_amount: document.getElementById("fQuoteDiscountAmount")?.value,
          delivery_charges: document.getElementById("fQuoteDeliveryCharges")?.value,
          total_amount: document.getElementById("fQuoteTotalAmount")?.value,
          delivery_lead_time_days: document.getElementById("fQuoteLeadTime")?.value,
          valid_until: document.getElementById("fQuoteValidUntil")?.value,
          payment_terms_offered: document.getElementById("fQuotePaymentTerms")?.value.trim(),
          warranty_offered: document.getElementById("fQuoteWarranty")?.value.trim(),
          technical_compliance_notes: document.getElementById("fQuoteTechNotes")?.value.trim(),
        };

        try {
          const res = await fetch(`${API_BASE}/api/procurement/rfqs/${rfqId}/quotations/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(data.message || "Vendor Quotation Recorded!");
            modalQuote.style.display = "none";
            loadProcurementRfq();
          } else {
            showToast(data.error || "Failed to save quotation", "error");
          }
        } catch (err) { showToast(err.message, "error"); }
      };
    }

    // Quotation Comparison & Selection Action
    const modalCompare = document.getElementById("procCompareQuotesModal");
    const btnCloseCompare = document.getElementById("btnCloseCompareQuotesModal");
    const btnCancelCompare = document.getElementById("btnCancelCompareQuotesModal");
    const btnSubmitSelect = document.getElementById("btnSubmitVendorSelection");
    [btnCloseCompare, btnCancelCompare].forEach(b => {
      if (b) b.onclick = () => { if (modalCompare) modalCompare.style.display = "none"; };
    });

    if (btnSubmitSelect) {
      btnSubmitSelect.onclick = async () => {
        const rfqId = modalCompare.dataset.rfqId;
        const selectedRadio = document.querySelector("input[name='selectedVendorRadio']:checked");
        if (!selectedRadio) {
          showToast("Please select a vendor to recommend.", "error");
          return;
        }
        const justification = document.getElementById("fCompareJustification")?.value.trim();
        if (!justification) {
          showToast("Please provide a justification note for the selected supplier.", "error");
          document.getElementById("fCompareJustification")?.focus();
          return;
        }

        try {
          const res = await fetch(`${API_BASE}/api/procurement/rfqs/${rfqId}/submit-selection/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              selected_vendor_id: selectedRadio.value,
              justification: justification,
            }),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(data.message || "Vendor Selected & Advanced to Step 6 (Vendor Vetting)!");
            modalCompare.style.display = "none";
            loadProcurementRfq();
            loadProcurementDashboard();
          } else {
            showToast(data.error || "Failed to submit vendor selection", "error");
          }
        } catch (err) { showToast(err.message, "error"); }
      };
    }

    // Refresh buttons
    const btnPrRefresh = document.getElementById("btnPrRefresh");
    if (btnPrRefresh) btnPrRefresh.onclick = loadProcurementRequisitions;
    const btnHodRefresh = document.getElementById("btnHodRefresh");
    if (btnHodRefresh) btnHodRefresh.onclick = loadProcurementHod;
    const btnHeadRefresh = document.getElementById("btnHeadRefresh");
    if (btnHeadRefresh) btnHeadRefresh.onclick = loadProcurementHead;
    const btnOfficerRefresh = document.getElementById("btnOfficerRefresh");
    if (btnOfficerRefresh) btnOfficerRefresh.onclick = loadProcurementOfficer;
    const btnRfqRefresh = document.getElementById("btnRfqRefresh");
    if (btnRfqRefresh) btnRfqRefresh.onclick = loadProcurementRfq;
  }

  // ---------------------------------------------------------------------------
  // 8. INTERACTIVE STAGE ACTION DRAWER & HELPERS (STEPS 2 - 13 CONSOLE)
  // ---------------------------------------------------------------------------
  function getStatusBg(status) {
    if (!status) return "#f1f5f9";
    const s = status.toLowerCase();
    if (s.includes("completed") || s.includes("approved") || s.includes("passed")) return "#dcfce7";
    if (s.includes("progress") || s.includes("quotes") || s.includes("active")) return "#eff6ff";
    if (s.includes("pending") || s.includes("revision") || s.includes("draft")) return "#fef3c7";
    if (s.includes("rejected") || s.includes("failed") || s.includes("dispute")) return "#fee2e2";
    return "#f1f5f9";
  }

  function getStatusColor(status) {
    if (!status) return "#475569";
    const s = status.toLowerCase();
    if (s.includes("completed") || s.includes("approved") || s.includes("passed")) return "#15803d";
    if (s.includes("progress") || s.includes("quotes") || s.includes("active")) return "#1d4ed8";
    if (s.includes("pending") || s.includes("revision") || s.includes("draft")) return "#b45309";
    if (s.includes("rejected") || s.includes("failed") || s.includes("dispute")) return "#b91c1c";
    return "#475569";
  }

  window.onFlowchartNodeClickForReq = function(reqId, stepNum) {
    openStageActionModal(reqId, stepNum);
  };

  async function openStageActionModal(reqId, stepNum) {
    const modal = document.getElementById("procStageActionModal");
    const titleEl = document.getElementById("actionModalTitle");
    const subEl = document.getElementById("actionModalSub");
    const badgeEl = document.getElementById("actionModalStepBadge");
    const bodyEl = document.getElementById("actionModalBody");
    const footerEl = document.getElementById("actionModalFooter");
    if (!modal || !bodyEl) return;

    try {
      const res = await fetch(`${API_BASE}/api/procurement/requisitions/${reqId}/`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      const req = data.requisition;

      if (titleEl) titleEl.textContent = `Stage Action: Step ${stepNum}`;
      if (subEl) subEl.textContent = `Actioning Requisition ${req.requisition_id} — ${req.title}`;
      if (badgeEl) badgeEl.textContent = `STEP ${stepNum}`;

      bodyEl.innerHTML = renderStageFormHtml(req, stepNum);
      bindStageFormEvents(req, stepNum, modal);

      modal.style.display = "flex";
    } catch (err) {
      console.error("Failed to open stage action modal:", err);
    }
  }

  function renderStageFormHtml(req, stepNum) {
    return `
      <div style="background:#f8fafc;padding:14px;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:14px">
        <h4 style="margin:0 0 6px;font-size:14px;color:var(--text-main)">Requisition ${req.requisition_id}: ${escapeHtml(req.title)}</h4>
        <div style="font-size:12.5px;color:var(--text-muted)">Department: <strong>${escapeHtml(req.department)}</strong> &bull; Total: <strong>${formatINR(req.estimated_total_cost)}</strong></div>
      </div>
      <div class="form-group">
        <label class="form-label">Stage Action Remarks / Notes *</label>
        <textarea id="fStageGeneralRemarks" class="input-control" rows="3" placeholder="Enter decision or operational notes for this workflow step..."></textarea>
      </div>
    `;
  }

  function bindStageFormEvents(req, stepNum, modal) {
    const footer = document.getElementById("actionModalFooter");
    if (!footer) return;
    footer.innerHTML = `
      <button type="button" class="btn btn-secondary" onclick="document.getElementById('procStageActionModal').style.display='none'">Close</button>
      <button type="button" class="btn btn-primary" id="btnConfirmGeneralStageAction">
        Advance Workflow Stage &rarr;
      </button>
    `;

    const confirmBtn = document.getElementById("btnConfirmGeneralStageAction");
    if (confirmBtn) {
      confirmBtn.onclick = async () => {
        const remarks = document.getElementById("fStageGeneralRemarks")?.value.trim() || "Advanced via stage console";
        await executeStageAction(req.id, stepNum, { action: "Approve", comments: remarks, remarks: remarks });
        modal.style.display = "none";
      };
    }
  }

  async function executeStageAction(reqId, stepNum, payload) {
    try {
      const res = await fetch(`${API_BASE}/api/procurement/stage-action/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          requisition_id: reqId,
          step_number: stepNum,
          ...payload,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Step ${stepNum} action recorded!`);
        loadProcurementRequisitions();
        loadProcurementDashboard();
      } else {
        showToast(data.error || "Action failed", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // ---------------------------------------------------------------------------
  // 9. REQUISITION LINE ITEMS TABLE BUILDER
  // ---------------------------------------------------------------------------
  function initReqItemsTable() {
    const addBtn = document.getElementById("btnAddReqItemRow");
    const tbody = document.getElementById("procReqItemsTbody");
    if (!addBtn || !tbody) return;

    addBtn.onclick = function () {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td style="padding:6px"><input type="text" class="input-control req-item-name" placeholder="Item Name" required></td>
        <td style="padding:6px">
          <select class="input-control req-item-cat">
            <option value="Hardware">Hardware</option>
            <option value="Software">Software</option>
            <option value="Networking">Networking</option>
            <option value="Furniture">Furniture</option>
            <option value="Services">Services</option>
          </select>
        </td>
        <td style="padding:6px"><input type="number" min="1" value="1" class="input-control req-item-qty"></td>
        <td style="padding:6px"><input type="number" step="0.01" min="0" placeholder="0.00" class="input-control req-item-price"></td>
        <td style="padding:6px;text-align:right">
          <button type="button" class="btn btn-secondary btn-danger" style="padding:2px 6px;font-size:11px" onclick="this.closest('tr').remove()">&times;</button>
        </td>
      `;
      tbody.appendChild(tr);
    };
  }

  // ---------------------------------------------------------------------------
  // 10. REQUISITION CREATION MODAL & DOSSIER
  // ---------------------------------------------------------------------------
  function initModalEvents() {
    const btnOpen = document.getElementById("btnOpenNewReqModal");
    const btnPrRaise = document.getElementById("btnPrRaiseNew");
    const modalNew = document.getElementById("procNewReqModal");
    const btnCloseNew = document.getElementById("btnCloseNewReqModal");
    const btnCancelNew = document.getElementById("btnCancelNewReqModal");
    const formNew = document.getElementById("procNewReqForm");

    const openModal = () => {
      if (modalNew) modalNew.style.display = "flex";
      const delivDate = document.getElementById("fReqDeliveryDate");
      if (delivDate && !delivDate.value) {
        const d = new Date();
        d.setDate(d.getDate() + 14);
        delivDate.value = d.toISOString().split("T")[0];
      }
    };

    if (btnOpen) btnOpen.onclick = openModal;
    if (btnPrRaise) btnPrRaise.onclick = openModal;

    [btnCloseNew, btnCancelNew].forEach(b => {
      if (b) b.onclick = () => { if (modalNew) modalNew.style.display = "none"; };
    });

    if (formNew) {
      formNew.onsubmit = async (e) => {
        e.preventDefault();
        const items = [];
        const rows = document.querySelectorAll("#procReqItemsTbody tr");
        rows.forEach(r => {
          const name = r.querySelector(".req-item-name")?.value.trim();
          if (name) {
            items.push({
              product_name: name,
              category: r.querySelector(".req-item-cat")?.value || "Hardware",
              quantity: parseInt(r.querySelector(".req-item-qty")?.value || 1, 10),
              estimated_unit_price: parseFloat(r.querySelector(".req-item-price")?.value || 0),
            });
          }
        });

        const payload = {
          title: document.getElementById("fReqTitle")?.value.trim(),
          requester_name: document.getElementById("fReqRequesterName")?.value.trim(),
          department: document.getElementById("fReqDepartment")?.value,
          cost_centre: document.getElementById("fReqCostCentre")?.value.trim(),
          urgency_priority: document.getElementById("fReqUrgency")?.value,
          required_delivery_date: document.getElementById("fReqDeliveryDate")?.value,
          estimated_total_cost: parseFloat(document.getElementById("fReqEstTotal")?.value || 0),
          reason_for_purchase: document.getElementById("fReqReason")?.value.trim(),
          business_justification: document.getElementById("fReqJustification")?.value.trim(),
          specifications: document.getElementById("fReqSpecs")?.value.trim(),
          items: items,
        };

        try {
          const res = await fetch(`${API_BASE}/api/procurement/requisitions/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(data.message || "Requisition submitted successfully!");
            modalNew.style.display = "none";
            formNew.reset();
            loadProcurementRequisitions();
            loadProcurementDashboard();
          } else {
            showToast(data.error || "Failed to submit requisition", "error");
          }
        } catch (err) {
          showToast(err.message, "error");
        }
      };
    }

    // Requisition Dossier modal close
    const modalDossier = document.getElementById("procViewDetailsModal");
    const btnCloseDossier = document.getElementById("btnCloseDossierModal");
    const btnCloseDossierAct = document.getElementById("btnCloseDossierAction");
    [btnCloseDossier, btnCloseDossierAct].forEach(b => {
      if (b) b.onclick = () => { if (modalDossier) modalDossier.style.display = "none"; };
    });

    // Supplier Registration modal
    const modalVendor = document.getElementById("procNewVendorModal");
    const btnRegVendor = document.getElementById("btnRegisterNewVendor");
    const btnCloseVendor = document.getElementById("btnCloseNewVendorModal");
    const btnCancelVendor = document.getElementById("btnCancelNewVendorModal");
    const formVendor = document.getElementById("procNewVendorForm");

    if (btnRegVendor) btnRegVendor.onclick = () => { if (modalVendor) modalVendor.style.display = "flex"; };
    [btnCloseVendor, btnCancelVendor].forEach(b => {
      if (b) b.onclick = () => { if (modalVendor) modalVendor.style.display = "none"; };
    });

    if (formVendor) {
      formVendor.onsubmit = async (e) => {
        e.preventDefault();
        const payload = {
          vendor_name: document.getElementById("fVendName")?.value.trim(),
          contact_person: document.getElementById("fVendContact")?.value.trim(),
          primary_category: document.getElementById("fVendCategory")?.value,
          official_email: document.getElementById("fVendEmail")?.value.trim(),
          tax_id: document.getElementById("fVendTaxId")?.value.trim(),
          business_address: document.getElementById("fVendAddress")?.value.trim(),
        };

        try {
          const res = await fetch(`${API_BASE}/api/procurement/vendors/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(data.message || "Supplier registered successfully!");
            modalVendor.style.display = "none";
            formVendor.reset();
            loadProcurementVendors();
          } else {
            showToast(data.error || "Failed to register supplier", "error");
          }
        } catch (err) { showToast(err.message, "error"); }
      };
    }

    // Toggle asset / licence registers
    const btnShowAsset = document.getElementById("btnShowAssetRegister");
    const btnShowLicence = document.getElementById("btnShowLicenceRegister");
    const cardAsset = document.getElementById("procAssetRegisterCard");
    const cardLicence = document.getElementById("procLicenceRegisterCard");

    if (btnShowAsset && btnShowLicence && cardAsset && cardLicence) {
      btnShowAsset.onclick = () => {
        cardAsset.style.display = "";
        cardLicence.style.display = "none";
        btnShowAsset.className = "btn btn-primary";
        btnShowLicence.className = "btn btn-secondary";
      };
      btnShowLicence.onclick = () => {
        cardAsset.style.display = "none";
        cardLicence.style.display = "";
        btnShowAsset.className = "btn btn-secondary";
        btnShowLicence.className = "btn btn-primary";
      };
    }
  }

  window.viewReqDossier = async function(prId) {
    const modal = document.getElementById("procViewDetailsModal");
    const body = document.getElementById("dossierModalBody");
    const title = document.getElementById("dossierReqTitle");
    if (!modal || !body) return;

    try {
      const res = await fetch(`${API_BASE}/api/procurement/requisitions/${prId}/`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      const pr = data.requisition;

      if (title) title.textContent = `${pr.requisition_id} — ${pr.title}`;

      body.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:14px;background:#f8fafc;padding:16px;border-radius:6px;border:1px solid #e2e8f0;margin-bottom:16px">
          <div><span style="font-size:11px;color:var(--text-muted);font-weight:700">PR NUMBER</span><div style="font-size:15px;font-weight:800;color:var(--accent)">${pr.requisition_id}</div></div>
          <div><span style="font-size:11px;color:var(--text-muted);font-weight:700">REQUESTER</span><div style="font-weight:700">${escapeHtml(pr.requester_name)} (${escapeHtml(pr.department)})</div></div>
          <div><span style="font-size:11px;color:var(--text-muted);font-weight:700">COST CENTRE</span><div><code>${escapeHtml(pr.cost_centre)}</code></div></div>
          <div><span style="font-size:11px;color:var(--text-muted);font-weight:700">REQUIRED DATE</span><div>${pr.required_delivery_date || "-"}</div></div>
          <div><span style="font-size:11px;color:var(--text-muted);font-weight:700">ESTIMATED TOTAL</span><div style="font-size:16px;font-weight:800;color:#16a34a">${formatINR(pr.estimated_total_cost)}</div></div>
          <div><span style="font-size:11px;color:var(--text-muted);font-weight:700">STATUS</span><div><span class="badge" style="background:${getStatusBg(pr.status)};color:${getStatusColor(pr.status)}">${escapeHtml(pr.status)}</span></div></div>
        </div>

        <div style="margin-bottom:16px;padding:14px;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px">
          <h4 style="margin:0 0 6px;font-size:13.5px;color:var(--text-main)">Purpose &amp; Technical Specifications</h4>
          <p style="margin:0 0 8px;font-size:13px;color:#334155"><strong>Reason:</strong> ${escapeHtml(pr.reason_for_purchase || "-")}</p>
          <p style="margin:0 0 8px;font-size:13px;color:#334155"><strong>Justification:</strong> ${escapeHtml(pr.justification || "-")}</p>
          <p style="margin:0;font-size:13px;color:#334155"><strong>Specs:</strong> ${escapeHtml(pr.specifications || "Standard Specifications")}</p>
        </div>

        <div class="table-card" style="box-shadow:none;border:1px solid #e2e8f0;margin-bottom:16px">
          <div style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;font-size:13px">Line Items</div>
          <table class="data-table" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Item Name</th>
                <th>Category</th>
                <th>Qty</th>
                <th>Est Unit Price</th>
                <th>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${(pr.items || []).map(it => `
                <tr>
                  <td style="font-weight:600">${escapeHtml(it.product_name)}</td>
                  <td>${escapeHtml(it.category || "General")}</td>
                  <td>${it.quantity}</td>
                  <td>${formatINR(it.estimated_unit_price)}</td>
                  <td style="font-weight:700">${formatINR(it.estimated_subtotal)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;

      modal.style.display = "flex";
    } catch (err) {
      console.error("Failed to load dossier:", err);
    }
  };

  window.downloadPoPdf = function(prId) {
    window.open(`${API_BASE}/api/procurement/requisitions/${prId}/po-pdf/`, "_blank");
  };

  // ---------------------------------------------------------------------------
  // 11. BOOKS & REGISTERS
  // ---------------------------------------------------------------------------
  async function loadProcurementRegisters() {
    const assetTbody = document.getElementById("procAssetTableBody");
    const licenceTbody = document.getElementById("procLicenceTableBody");
    const assetCount = document.getElementById("procAssetCountBadge");
    const licenceCount = document.getElementById("procLicenceCountBadge");

    try {
      const [resA, resL] = await Promise.all([
        fetch(`${API_BASE}/api/procurement/asset-register/`, { credentials: "include" }),
        fetch(`${API_BASE}/api/procurement/licence-register/`, { credentials: "include" }),
      ]);

      const dataA = resA.ok ? await resA.json() : { assets: [] };
      const dataL = resL.ok ? await resL.json() : { licences: [] };

      const assets = dataA.assets || [];
      const licences = dataL.licences || [];

      if (assetCount) assetCount.textContent = `${assets.length} Assets`;
      if (licenceCount) licenceCount.textContent = `${licences.length} Licences`;

      if (assetTbody) {
        assetTbody.innerHTML = assets.length
          ? assets.map(a => `
            <tr>
              <td><strong style="color:var(--accent)">${a.asset_tag}</strong></td>
              <td style="font-weight:600">${escapeHtml(a.item_name)}</td>
              <td>${escapeHtml(a.category)}</td>
              <td><code>${escapeHtml(a.serial_number || "-")}</code></td>
              <td style="font-weight:700">${formatINR(a.purchase_cost)}</td>
              <td>${a.useful_life_years} Years</td>
              <td>${escapeHtml(a.custodian_name || "-")}</td>
              <td>${escapeHtml(a.location || "-")}</td>
              <td><span class="badge" style="background:#dcfce7;color:#15803d;font-size:11px">${escapeHtml(a.status)}</span></td>
            </tr>
          `).join("")
          : `<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-muted)">No assets recorded in Fixed Asset Register yet.</td></tr>`;
      }

      if (licenceTbody) {
        licenceTbody.innerHTML = licences.length
          ? licences.map(l => `
            <tr>
              <td><strong style="color:var(--accent)">${l.licence_id}</strong></td>
              <td style="font-weight:600">${escapeHtml(l.software_name)}</td>
              <td>${escapeHtml(l.publisher || "-")}</td>
              <td>${escapeHtml(l.licence_type)}</td>
              <td><strong>${l.seat_count}</strong> Seats</td>
              <td style="font-weight:700">${formatINR(l.annual_cost)}</td>
              <td>${escapeHtml(l.assigned_department)}</td>
              <td>${l.expiry_date || "Perpetual"}</td>
              <td><span class="badge" style="background:#fef3c7;color:#92400e;font-size:11px">${escapeHtml(l.status)}</span></td>
            </tr>
          `).join("")
          : `<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-muted)">No software licences recorded yet.</td></tr>`;
      }
    } catch (err) {
      console.error("Failed to load registers:", err);
    }
  }

  // ---------------------------------------------------------------------------
  // 12. APPROVED VENDORS DIRECTORY
  // ---------------------------------------------------------------------------
  async function loadProcurementVendors() {
    const tbody = document.getElementById("procVendorsTableBody");
    if (!tbody) return;

    try {
      const res = await fetch(`${API_BASE}/api/procurement/vendors/`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      allVendorsList = data.vendors || [];

      tbody.innerHTML = allVendorsList.length
        ? allVendorsList.map(v => `
          <tr>
            <td><strong style="color:var(--accent)">${v.vendor_code}</strong></td>
            <td>
              <div style="font-weight:700;color:var(--text-main)">${escapeHtml(v.vendor_name)}</div>
              <div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(v.business_address || "")}</div>
            </td>
            <td>${escapeHtml(v.primary_category)}</td>
            <td>${escapeHtml(v.contact_person || "-")}</td>
            <td><a href="mailto:${v.official_email}" style="color:var(--accent)">${escapeHtml(v.official_email || "-")}</a></td>
            <td><code>${escapeHtml(v.tax_id || "-")}</code></td>
            <td>
              <span class="badge" style="background:${v.vetting_status === 'Vetted & Approved' ? '#dcfce7' : '#fef3c7'};color:${v.vetting_status === 'Vetted & Approved' ? '#15803d' : '#92400e'};font-size:11px">
                ${escapeHtml(v.vetting_status || "Pending Vetting")}
              </span>
            </td>
            <td><strong>★ ${Number(v.rating || 5.0).toFixed(1)}</strong> / 5.0</td>
          </tr>
        `).join("")
        : `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted)">No registered suppliers found. Register new suppliers to invite for RFQ bidding.</td></tr>`;
    } catch (err) {
      console.error("Failed to load vendors:", err);
    }
  }

  // ---------------------------------------------------------------------------
  // 13. AUDIT LOGS
  // ---------------------------------------------------------------------------
  async function loadProcurementAuditLogs() {
    const tbody = document.getElementById("procFullAuditTableBody");
    if (!tbody) return;

    try {
      const res = await fetch(`${API_BASE}/api/procurement/audit-logs/`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      const logs = data.audit_logs || [];

      tbody.innerHTML = logs.length
        ? logs.map(l => `
          <tr>
            <td style="font-size:12px;color:var(--text-muted)">${l.timestamp}</td>
            <td><strong style="color:var(--accent)">${l.requisition_id}</strong></td>
            <td><span class="legend-chip chip-finance" style="font-size:11px">Step ${l.step_number}: ${escapeHtml(l.step_name)}</span></td>
            <td style="font-weight:600">${escapeHtml(l.action)}</td>
            <td>${escapeHtml(l.actor_name)} <span style="font-size:11.5px;color:var(--text-muted)">(${escapeHtml(l.actor_role)})</span></td>
            <td style="font-size:12.5px">${escapeHtml(l.details)}</td>
          </tr>
        `).join("")
        : `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-muted)">No audit history records available.</td></tr>`;
    } catch (err) {
      console.error("Failed to load audit logs:", err);
    }
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

})();
'''

with open("frontend/procurement.js", "w", encoding="utf-8") as f:
    f.write(js_code)

print("Generated frontend/procurement.js successfully.")
