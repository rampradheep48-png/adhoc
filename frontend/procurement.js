/**
 * Enterprise End-to-End Procurement Management System (14-Stage Connected Workflow)
 * Connected to real Django REST APIs & PostgreSQL (adhoc_db).
 * Strict Light Mode UI, Zero Emojis, Indian Rupee (₹) Formatting.
 */

(function () {
  "use strict";

  const _host = window.location.hostname || "127.0.0.1";
  const API_BASE = window.APP_API_BASE || ((window.location.port === "8000" || (_host !== "localhost" && _host !== "127.0.0.1")) ? "" : `http://${_host}:8000`);

  const state = {
    activeTab: "dashboard",
    dashboard: null,
    reports: null,
    prPage: 1,
    prPageSize: 15,
    prSearch: "",
    prStatusFilter: "",
    prPriorityFilter: "",
    prData: null,
    hodData: null,
    headData: null,
    assignments: [],
    officers: [],
    officerAssignments: null,
    rfqs: [],
    techEvalQueue: [],
    commEvalQueue: [],
    csData: null,
    procApprovalQueue: null,
    finalHodQueue: null,
    poData: null,
    grnData: null,
    stockData: null,
    invoiceData: null,
    vendors: [],
    auditLogs: [],
    usersData: null,
    flowchartData: null,
    selectedFlowReqId: "",
  };

  function getRole() {
    const u = window.currentUser;
    if (!u) return "ANONYMOUS";
    return (u.role_code || u.role || "ADMIN_LITE").toUpperCase();
  }

  function formatINR(val) {
    const n = parseFloat(val) || 0;
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
  }

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function toast(msg, type = "info") {
    if (window.showToast) {
      window.showToast(msg, type);
    } else {
      console.log(`[Procurement ${type}]`, msg);
    }
  }

  async function apiFetch(path, opts = {}) {
    const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
    const isForm = opts.body instanceof FormData;
    const headers = isForm ? (opts.headers || {}) : { "Content-Type": "application/json", ...(opts.headers || {}) };
    const res = await fetch(url, { credentials: "include", ...opts, headers });
    let data = {};
    try {
      data = await res.json();
    } catch (e) {}
    if (!res.ok || data.success === false) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function statusBadge(status) {
    const s = String(status || "");
    let cls = "proc-badge-slate";
    if (/Complete|Approved|Issued|Fulfilled|Verified|Matched|Accepted|Active/i.test(s)) cls = "proc-badge-green";
    if (/Rejected|Disputed|Exception|Failed|Hold|Cancelled/i.test(s)) cls = "proc-badge-red";
    if (/Pending|Clarification|Assigned|Sent|Partial|Revised|Draft/i.test(s)) cls = "proc-badge-amber";
    if (/Ready for PO|Comparative|Evaluation|RFQ/i.test(s)) cls = "proc-badge-blue";
    return `<span class="proc-badge ${cls}">${esc(s)}</span>`;
  }

  // ---------------------------------------------------------------------------
  // MODAL HELPERS
  // ---------------------------------------------------------------------------
  function openModal({ badge = "PROCUREMENT ACTION", title, subtitle = "", bodyHtml, footerHtml, wide = true }) {
    const overlay = document.getElementById("procModalOverlay");
    const card = document.getElementById("procModalCard");
    if (!overlay) return;
    if (card) card.style.maxWidth = wide ? "940px" : "620px";
    document.getElementById("procModalBadge").textContent = badge;
    document.getElementById("procModalTitle").textContent = title || "Details";
    document.getElementById("procModalSubtitle").textContent = subtitle || "";
    document.getElementById("procModalBody").innerHTML = bodyHtml || "";
    document.getElementById("procModalFooter").innerHTML = footerHtml || `<button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Close</button>`;
    overlay.style.display = "flex";
    document.body.classList.add("modal-open");
    document.body.style.overflow = "hidden";
    const bodyEl = document.getElementById("procModalBody");
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  function closeModal() {
    const overlay = document.getElementById("procModalOverlay");
    if (overlay) overlay.style.display = "none";
    document.body.classList.remove("modal-open");
    document.body.style.overflow = "";
  }
  window.closeProcModal = closeModal;

  document.addEventListener("click", (e) => {
    if (e.target && e.target.id === "btnCloseProcModal") closeModal();
    if (e.target && e.target.id === "procModalOverlay") closeModal();
  });

  const procOverlayEl = document.getElementById("procModalOverlay");
  if (procOverlayEl) {
    procOverlayEl.addEventListener("wheel", (e) => {
      const modalBody = document.getElementById("procModalBody");
      if (!modalBody || !modalBody.contains(e.target)) {
        e.preventDefault();
      }
    }, { passive: false });
  }

  const _procOverlayEl = document.getElementById("procModalOverlay");
  if (_procOverlayEl) {
    _procOverlayEl.addEventListener("wheel", (e) => {
      const b = document.getElementById("procModalBody");
      if (!b || !b.contains(e.target)) {
        e.preventDefault();
      }
    }, { passive: false });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  // ---------------------------------------------------------------------------
  // ROLE-SCOPED TABS DEFINITION
  // ---------------------------------------------------------------------------
  const ALL_TABS = [
    { id: "dashboard", label: "Dashboard & Reports", roles: ["ADMIN", "REQUESTER", "HOD", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER", "ACCOUNTANT", "STORE_USER", "FINANCE", "LEGAL"] },
    { id: "flowchart", label: "BPM Flowchart", roles: ["ADMIN", "REQUESTER", "HOD", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER", "ACCOUNTANT", "STORE_USER", "FINANCE", "LEGAL"] },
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
    { id: "invoices", label: "Invoices & 3-Way Match", roles: ["ADMIN", "ACCOUNTANT", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
    { id: "vendors", label: "Vendors", roles: ["ADMIN", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"] },
    { id: "audit", label: "Audit Trail", roles: ["ADMIN", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT"] },
    { id: "users", label: "Admin Users & Roles", roles: ["ADMIN"] },
  ];

  function getVisibleTabs() {
    const role = getRole();
    return ALL_TABS.filter((t) => t.roles.includes(role));
  }

  function renderTabsBar() {
    const listEl = document.getElementById("procNavTabsList");
    if (!listEl) return;
    const tabs = getVisibleTabs();
    if (!tabs.some((t) => t.id === state.activeTab)) {
      state.activeTab = tabs[0] ? tabs[0].id : "dashboard";
    }
    const k = (state.dashboard && state.dashboard.kpis) || {};
    const badgeMap = {
      hod: k.pending_hod_pr || 0,
      head: k.unassigned_prs || 0,
      techeval: k.pending_tech_eval || 0,
      commeval: k.pending_comm_eval || 0,
      procapproval: k.pending_procurement_approval || 0,
      finalhod: k.pending_final_hod || 0,
      invoices: k.pending_invoices || 0,
    };

    listEl.innerHTML = tabs
      .map((t) => {
        const cnt = badgeMap[t.id] || 0;
        const badgeHtml = cnt > 0 ? `<span class="badge" style="background:#ef4444;color:#fff;margin-left:6px;font-size:10px;padding:1px 6px">${cnt}</span>` : "";
        return `<button type="button" class="proc-tab-btn ${state.activeTab === t.id ? "active" : ""}" data-ptab="${t.id}"><span>${esc(t.label)}</span>${badgeHtml}</button>`;
      })
      .join("");

    listEl.querySelectorAll("[data-ptab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeTab = btn.getAttribute("data-ptab");
        renderTabsBar();
        loadActiveTabContent();
      });
    });

    const newPrBtn = document.getElementById("btnOpenNewReqModal");
    if (newPrBtn) {
      const role = getRole();
      newPrBtn.style.display = role === "ADMIN" || role === "REQUESTER" ? "inline-flex" : "none";
      newPrBtn.onclick = () => openPrModal(null);
    }
    const refreshBtn = document.getElementById("btnProcRefreshAll");
    if (refreshBtn) {
      refreshBtn.onclick = () => window.loadProcurementModule();
    }
  }

  // ---------------------------------------------------------------------------
  // GLOBAL ENTRYPOINT & NOTIFICATIONS
  // ---------------------------------------------------------------------------
  window.loadProcurementModule = async function () {
    const role = getRole();
    if (role === "ADMIN_LITE" || role === "ANONYMOUS") return;
    try {
      state.dashboard = await apiFetch("/api/procurement/dashboard/");
    } catch (err) {
      toast(err.message, "error");
    }
    renderTabsBar();
    await loadActiveTabContent();
    window.loadProcurementNotifications();
  };

  window.loadProcurementNotifications = async function () {
    const role = getRole();
    if (role === "ADMIN_LITE" || role === "ANONYMOUS") return;
    try {
      const data = await apiFetch("/api/procurement/notifications/");
      const badge = document.getElementById("notifUnreadBadge");
      const list = document.getElementById("notifDrawerList");
      if (badge) {
        badge.textContent = data.unread_count || 0;
        badge.style.display = (data.unread_count || 0) > 0 ? "inline-block" : "none";
      }
      if (list) {
        const items = data.notifications || [];
        if (!items.length) {
          list.innerHTML = `<div style="padding:22px;text-align:center;color:var(--text-muted);font-size:12.5px">No workflow notifications yet.</div>`;
        } else {
          list.innerHTML = items
            .map(
              (n) => `
            <div class="notif-item ${n.is_read ? "" : "unread"}" data-nid="${n.id}" data-screen="${esc(n.target_screen || "dashboard")}">
              <div class="notif-item-title">${esc(n.title)}</div>
              <div class="notif-item-msg">${esc(n.message)}</div>
              <div class="notif-item-meta">
                <span>${n.pr_number ? esc(n.pr_number) : "Procurement"}</span>
                <span>${esc(n.created_at)}</span>
              </div>
            </div>`
            )
            .join("");
          list.querySelectorAll(".notif-item").forEach((el) => {
            el.addEventListener("click", async () => {
              const nid = el.getAttribute("data-nid");
              const rawScr = el.getAttribute("data-screen");
              const alias = { officer: "rfq", hod_pr: "hod", proc_approval: "procapproval", final_hod: "finalhod" };
              const scr = alias[rawScr] || rawScr;
              try {
                await apiFetch("/api/procurement/notifications/mark-read/", { method: "POST", body: JSON.stringify({ notification_id: nid }) });
              } catch (e) {}
              const drawer = document.getElementById("notifDrawer");
              if (drawer) drawer.style.display = "none";
              if (window.switchView) window.switchView("procurement");
              if (scr && ALL_TABS.some((t) => t.id === scr) && getVisibleTabs().some((t) => t.id === scr)) {
                state.activeTab = scr;
              }
              window.loadProcurementModule();
            });
          });
        }
      }
    } catch (e) {}
  };

  (function bindNotificationControls() {
    const bell = document.getElementById("notifBellBtn");
    const drawer = document.getElementById("notifDrawer");
    const markAll = document.getElementById("btnMarkAllNotifRead");
    if (bell && drawer) {
      bell.addEventListener("click", (e) => {
        e.stopPropagation();
        const show = drawer.style.display === "none";
        drawer.style.display = show ? "flex" : "none";
        if (show) window.loadProcurementNotifications();
      });
      document.addEventListener("click", (e) => {
        if (drawer.style.display !== "none" && !drawer.contains(e.target) && !bell.contains(e.target)) {
          drawer.style.display = "none";
        }
      });
    }
    if (markAll) {
      markAll.addEventListener("click", async () => {
        await apiFetch("/api/procurement/notifications/mark-read/", { method: "POST", body: JSON.stringify({}) });
        window.loadProcurementNotifications();
      });
    }
  })();

  // ---------------------------------------------------------------------------
  // MAIN TAB ROUTER
  // ---------------------------------------------------------------------------
  async function loadActiveTabContent() {
    const host = document.getElementById("procWorkspaceHost");
    if (!host) return;
    host.innerHTML = `<div class="proc-section-card" style="text-align:center;padding:32px;color:var(--text-muted)">Loading data from PostgreSQL...</div>`;
    try {
      switch (state.activeTab) {
        case "dashboard": await renderDashboardTab(host); break;
        case "flowchart": await renderFlowchartTab(host); break;
        case "requisitions": await renderRequisitionsTab(host); break;
        case "hod": await renderHodTab(host); break;
        case "head": await renderHeadAssignTab(host); break;
        case "rfq": await renderRfqTab(host); break;
        case "techeval": await renderTechEvalTab(host); break;
        case "commeval": await renderCommEvalTab(host); break;
        case "cs": await renderCsTab(host); break;
        case "procapproval": await renderProcApprovalTab(host); break;
        case "finalhod": await renderFinalHodTab(host); break;
        case "po": await renderPoTab(host); break;
        case "grn": await renderGrnStockTab(host); break;
        case "invoices": await renderInvoicesTab(host); break;
        case "vendors": await renderVendorsTab(host); break;
        case "audit": await renderAuditTab(host); break;
        case "users": await renderUsersTab(host); break;
        default: await renderDashboardTab(host);
      }
    } catch (err) {
      host.innerHTML = `<div class="proc-section-card" style="border-left:4px solid #dc2626;color:#991b1b"><strong>Error loading screen:</strong> ${esc(err.message)}</div>`;
    }
  }

  // ---------------------------------------------------------------------------
  // 1. DASHBOARD & REPORTS TAB
  // ---------------------------------------------------------------------------
  async function renderDashboardTab(host) {
    const role = getRole();
    const dash = await apiFetch("/api/procurement/dashboard/");
    state.dashboard = dash;
    const k = dash.kpis || {};
    let reportsHtml = "";
    if (["ADMIN", "PROCUREMENT_HEAD", "ACCOUNTANT", "HOD"].includes(role)) {
      try {
        const rep = await apiFetch("/api/procurement/reports/");
        state.reports = rep;
        reportsHtml = `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px;">
            <div class="proc-section-card" style="margin-bottom:0">
              <h4 style="margin:0 0 10px;font-size:14px;font-weight:700">Department Requisition Spend</h4>
              <table class="data-table">
                <thead><tr><th>Department</th><th>PRs</th><th>Estimated Budget</th></tr></thead>
                <tbody>
                  ${(rep.department_spend || []).map((d) => `<tr><td><strong>${esc(d.department)}</strong></td><td>${d.pr_count}</td><td class="amount-text">${esc(d.estimated_total_formatted)}</td></tr>`).join("") || `<tr><td colspan="3">No data</td></tr>`}
                </tbody>
              </table>
            </div>
            <div class="proc-section-card" style="margin-bottom:0">
              <h4 style="margin:0 0 10px;font-size:14px;font-weight:700">Vendor PO Spend &amp; Reconciliation Summary</h4>
              <div style="display:flex;gap:12px;margin-bottom:10px;flex-wrap:wrap;font-size:12.5px">
                <span class="proc-badge proc-badge-blue">Stock Value: ${esc(rep.stock_valuation || "₹0.00")}</span>
                <span class="proc-badge proc-badge-green">Matched Invoices: ${rep.total_invoices_matched || 0}</span>
                <span class="proc-badge proc-badge-red">Exceptions: ${rep.total_invoices_exception || 0}</span>
              </div>
              <table class="data-table">
                <thead><tr><th>Vendor</th><th>POs</th><th>Total PO Value</th></tr></thead>
                <tbody>
                  ${(rep.vendor_spend || []).map((v) => `<tr><td><strong>${esc(v.vendor_name || "Vendor")}</strong></td><td>${v.po_count}</td><td class="amount-text">${esc(v.po_total_formatted)}</td></tr>`).join("") || `<tr><td colspan="3">No POs issued yet</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>`;
      } catch (e) {}
    }

    host.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon" style="background:#dbeafe;color:#1e40af;font-weight:800">PR</div><div><div class="stat-val">${k.total_requisitions || 0}</div><div class="stat-desc">Total Requisitions (${k.completed_requisitions || 0} Complete)</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#fef3c7;color:#b45309;font-weight:800">APR</div><div><div class="stat-val">${k.pending_approvals || 0}</div><div class="stat-desc">Pending Approvals (HOD: ${k.pending_hod_pr || 0} | Head: ${k.pending_procurement_approval || 0} | Final: ${k.pending_final_hod || 0})</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#dcfce7;color:#15803d;font-weight:800">&#8377;</div><div><div class="stat-val">${esc(k.total_procurement_spend_formatted || "₹0.00")}</div><div class="stat-desc">Total Estimated Pipeline Value</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#f3e8ff;color:#6b21a8;font-weight:800">PO</div><div><div class="stat-val">${k.active_pos || 0}</div><div class="stat-desc">Purchase Orders | Stock Items: ${k.stock_items_count || 0}</div></div></div>
      </div>

      <div class="stats-grid" style="margin-top:-6px">
        <div class="stat-card"><div class="stat-icon" style="background:#f1f5f9;color:#334155;font-weight:700">RFQ</div><div><div class="stat-val">${k.active_rfqs || 0}</div><div class="stat-desc">Open RFQs | Unassigned PRs: ${k.unassigned_prs || 0}</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#e0f2fe;color:#0369a1;font-weight:700">EVL</div><div><div class="stat-val">${k.pending_evaluations || 0}</div><div class="stat-desc">Pending Tech (${k.pending_tech_eval || 0}) + Comm (${k.pending_comm_eval || 0}) Evals</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#dcfce7;color:#15803d;font-weight:700">CS</div><div><div class="stat-val">${k.comparative_statements || 0}</div><div class="stat-desc">Comparative Statements | Ready: ${k.pending_cs || 0}</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#fee2e2;color:#b91c1c;font-weight:700">3WM</div><div><div class="stat-val">${k.pending_invoices || 0}</div><div class="stat-desc">Invoices Exceptions/Hold: ${k.invoice_exceptions || 0} | Total: ${k.total_invoices || 0}</div></div></div>
      </div>

      ${reportsHtml}

      <div class="proc-section-card" style="margin-top:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <h4 style="margin:0;font-size:15px;font-weight:700">Recent Workflow Audit Activity</h4>
          <span style="font-size:12px;color:var(--text-muted)">Active Role: <strong>${esc(role)}</strong></span>
        </div>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>Timestamp</th><th>PR #</th><th>Stage</th><th>Action</th><th>Actor</th><th>Details</th></tr></thead>
            <tbody>
              ${(dash.recent_audit_logs || []).map((l) => `<tr><td>${esc(l.timestamp)}</td><td><strong>${esc(l.requisition_id)}</strong></td><td>${esc(l.step_name)}</td><td>${esc(l.action)}</td><td>${esc(l.actor_name)} (${esc(l.actor_role)})</td><td>${esc(l.details)}</td></tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--text-muted)">No audit records yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // 2. INTERACTIVE 14-STAGE BPM FLOWCHART TAB
  // ---------------------------------------------------------------------------
  async function renderFlowchartTab(host) {
    const prsRes = await apiFetch("/api/procurement/requisitions/?page_size=50");
    const prs = prsRes.requisitions || [];
    if (!state.selectedFlowReqId && prs.length) state.selectedFlowReqId = prs[0].requisition_id;
    const fc = await apiFetch(`/api/procurement/flowchart-data/${state.selectedFlowReqId ? `?req_id=${encodeURIComponent(state.selectedFlowReqId)}` : ""}`);
    state.flowchartData = fc;
    const curReq = fc.requisition;

    host.innerHTML = `
      <div class="proc-section-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:800">Interactive End-to-End Procurement BPM Flowchart</h3>
            <p style="font-size:12.5px;color:var(--text-sub);margin-top:2px">Live PostgreSQL workflow state visualizer across all 14 stages &amp; 8 decision branches.</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <label style="font-size:12.5px;font-weight:600">Inspect Requisition:</label>
            <select id="procFlowPrSelect" class="input-control" style="min-width:260px">
              ${prs.map((p) => `<option value="${esc(p.requisition_id)}" ${p.requisition_id === state.selectedFlowReqId ? "selected" : ""}>${esc(p.requisition_id)} — ${esc(p.title)} (${esc(p.status)})</option>`).join("") || `<option value="">No PRs Found</option>`}
            </select>
          </div>
        </div>
        ${curReq ? `<div style="background:#f8fafc;border:1px solid var(--border-color);border-radius:8px;padding:10px 14px;display:flex;gap:16px;flex-wrap:wrap;font-size:12.5px;margin-bottom:12px">
          <span><strong>PR #:</strong> ${esc(curReq.requisition_id)}</span>
          <span><strong>Requester:</strong> ${esc(curReq.requester_name)} (${esc(curReq.department)})</span>
          <span><strong>Est. Cost:</strong> ${esc(curReq.estimated_total_cost_formatted)}</span>
          <span><strong>Status:</strong> ${statusBadge(curReq.status)}</span>
          <span><strong>Stage:</strong> Step ${curReq.current_step} / 14</span>
        </div>` : ""}

        <div class="bpm-flow-grid-14">
          ${(fc.steps || []).map((st) => {
            const cls = st.state === "completed" ? "done" : st.state === "in_progress" ? "active" : st.state === "rejected_or_disputed" ? "active" : "";
            const borderOverride = st.state === "rejected_or_disputed" ? "border-color:#dc2626;background:#fef2f2;" : "";
            return `
              <div class="bpm-node ${cls}" style="${borderOverride}">
                <div class="bpm-node-step">Stage ${st.step} &bull; ${esc(st.state.replace(/_/g, " "))}</div>
                <div class="bpm-node-title">${esc(st.name)}</div>
                <span class="bpm-node-role">${esc(st.role)}</span>
                <div style="font-size:11.5px;color:#475569;margin-top:2px">${esc(st.desc)}</div>
              </div>`;
          }).join("")}
        </div>

        <h4 style="margin:20px 0 8px;font-size:14px;font-weight:700">8 Connected Exception &amp; Decision Branches</h4>
        <div class="bpm-branches-grid">
          ${(fc.decision_branches || []).map((b) => `
            <div class="bpm-branch-box" style="${b.active ? "border-left-color:#dc2626;background:#fef2f2;" : ""}">
              <div style="font-size:11.5px;font-weight:800;color:#b45309">${esc(b.id)} (Stage ${b.from_step}) ${b.active ? "— CURRENTLY TRIGGERED" : ""}</div>
              <div style="font-size:12.5px;font-weight:700;margin:2px 0">${esc(b.condition)}</div>
              <div style="font-size:12px;color:#475569">${esc(b.action)}</div>
            </div>`).join("")}
        </div>
      </div>
    `;

    const sel = document.getElementById("procFlowPrSelect");
    if (sel) {
      sel.addEventListener("change", () => {
        state.selectedFlowReqId = sel.value;
        loadActiveTabContent();
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. PURCHASE REQUISITIONS TAB + MODAL (MODULE 1)
  // ---------------------------------------------------------------------------
  async function renderRequisitionsTab(host) {
    const params = new URLSearchParams({ page: state.prPage, page_size: state.prPageSize });
    if (state.prSearch) params.set("q", state.prSearch);
    if (state.prStatusFilter) params.set("status", state.prStatusFilter);
    if (state.prPriorityFilter) params.set("priority", state.prPriorityFilter);

    const data = await apiFetch(`/api/procurement/requisitions/?${params.toString()}`);
    state.prData = data;
    const rows = data.requisitions || [];
    const role = getRole();

    host.innerHTML = `
      <div class="proc-section-card">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:14px">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <input type="text" id="prSearchBox" class="input-control" placeholder="Search PR #, title, requester..." value="${esc(state.prSearch)}" style="width:240px">
            <select id="prStatusSelect" class="input-control" style="width:200px">
              <option value="">All Workflow Statuses</option>
              ${["Draft", "Pending HOD Approval", "Clarification Required", "HOD Rejected", "HOD Approved", "Officer Assigned", "RFQ Sent", "Technical Evaluation Pending", "Commercial Evaluation Pending", "Comparative Statement Pending", "Procurement Approval Pending", "Final HOD Approval Pending", "Ready for PO", "PO Issued", "Partially Received", "Goods Received", "Invoice Exception", "Process Complete"].map((s) => `<option value="${s}" ${state.prStatusFilter === s ? "selected" : ""}>${s}</option>`).join("")}
            </select>
            <select id="prPrioritySelect" class="input-control" style="width:140px">
              <option value="">All Priorities</option>
              ${["Low", "Standard", "High", "Urgent", "Critical"].map((p) => `<option value="${p}" ${state.prPriorityFilter === p ? "selected" : ""}>${p}</option>`).join("")}
            </select>
            <button type="button" class="btn btn-secondary" id="btnPrApplyFilter">Search</button>
          </div>
          ${role === "ADMIN" || role === "REQUESTER" ? `<button type="button" class="btn btn-primary" id="btnNewPrInside">+ Create Purchase Requisition</button>` : ""}
        </div>

        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>PR Number</th><th>Title</th><th>Requester</th><th>Dept / Cost Centre</th>
                <th>Req. Date</th><th>Estimated Amount</th><th>Priority</th><th>BPM Status</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r) => {
                const canEdit = (role === "ADMIN" || role === "REQUESTER") && ["Draft", "Clarification Required", "Revision Required"].includes(r.status);
                return `
                  <tr>
                    <td><span class="id-badge">${esc(r.requisition_id)}</span></td>
                    <td><strong>${esc(r.title)}</strong><br><span style="font-size:11px;color:var(--text-muted)">${r.items_count || 0} item(s) | Officer: ${esc(r.assigned_officer || "Unassigned")}</span></td>
                    <td>${esc(r.requester_name)}</td>
                    <td>${esc(r.department)}<br><span style="font-size:11px;color:var(--text-muted)">${esc(r.cost_centre)}</span></td>
                    <td>${esc(r.required_delivery_date)}</td>
                    <td class="amount-text"><strong>${esc(r.estimated_total_cost_formatted)}</strong></td>
                    <td>${esc(r.urgency)}</td>
                    <td>${statusBadge(r.status)}</td>
                    <td class="actions-cell" style="white-space:nowrap">
                      <div class="actions-wrapper">
                        <button type="button" class="btn btn-secondary btn-sm" onclick="window.viewPrDetailModal(${r.id})">View</button>
                        <a class="btn btn-secondary btn-sm" href="${API_BASE}/api/procurement/requisitions/${r.id}/pdf/" target="_blank">PDF</a>
                        ${canEdit ? `<button type="button" class="btn btn-primary btn-sm" onclick="window.openEditPrModal(${r.id})">Edit / Submit</button>` : ""}
                      </div>
                    </td>
                  </tr>`;
              }).join("") || `<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-muted)">No Purchase Requisitions match the current filters.</td></tr>`}
            </tbody>
          </table>
        </div>

        <div class="proc-pagination">
          <span>Showing page ${data.page || 1} of ${data.total_pages || 1} (Total: ${data.count || 0} PRs)</span>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-secondary btn-sm" id="btnPrPrev" ${(data.page || 1) <= 1 ? "disabled" : ""}>Previous</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnPrNext" ${(data.page || 1) >= (data.total_pages || 1) ? "disabled" : ""}>Next</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById("btnPrApplyFilter").onclick = () => {
      state.prSearch = document.getElementById("prSearchBox").value.trim();
      state.prStatusFilter = document.getElementById("prStatusSelect").value;
      state.prPriorityFilter = document.getElementById("prPrioritySelect").value;
      state.prPage = 1;
      loadActiveTabContent();
    };
    const bNew = document.getElementById("btnNewPrInside");
    if (bNew) bNew.onclick = () => openPrModal(null);
    document.getElementById("btnPrPrev").onclick = () => { if (state.prPage > 1) { state.prPage--; loadActiveTabContent(); } };
    document.getElementById("btnPrNext").onclick = () => { if (state.prPage < (data.total_pages || 1)) { state.prPage++; loadActiveTabContent(); } };
  }

  window.viewPrDetailModal = async function (prId) {
    const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
    const r = res.requisition;
    openModal({
      badge: "PURCHASE REQUISITION DOSSIER",
      title: `${r.requisition_id} — ${r.title}`,
      subtitle: `Status: ${r.status} | Step ${r.current_step} / 14`,
      bodyHtml: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;background:#f8fafc;padding:12px;border-radius:8px;border:1px solid var(--border-color);font-size:13px;margin-bottom:14px">
          <div><strong>Requester:</strong> ${esc(r.requester_name)}</div>
          <div><strong>Department / Cost Centre:</strong> ${esc(r.department)} / ${esc(r.cost_centre)}</div>
          <div><strong>PR Date:</strong> ${esc(r.requisition_date)} | <strong>Delivery Date:</strong> ${esc(r.required_delivery_date)}</div>
          <div><strong>Priority:</strong> ${esc(r.urgency)} | <strong>Est. Total:</strong> <strong>${esc(r.estimated_total_cost_formatted)}</strong></div>
          <div><strong>HOD Status:</strong> ${esc(r.hod_approval_status)} (${esc(r.hod_remarks || "-")})</div>
          <div><strong>Assigned Officer:</strong> ${esc(r.assigned_officer || "Unassigned")}</div>
          <div><strong>Proc Head Decision:</strong> ${esc(r.procurement_approval_status)} | <strong>Final HOD:</strong> ${esc(r.final_hod_approval_status)}</div>
          <div><strong>Selected Vendor:</strong> ${esc(r.selected_vendor ? r.selected_vendor.name : "Pending")}</div>
        </div>
        <div style="margin-bottom:12px;font-size:13px">
          <strong>Business Justification:</strong> ${esc(r.business_justification || "-")}<br>
          <strong>Technical Specifications:</strong> ${esc(r.specification_notes || "-")}
        </div>
        <h4 style="font-size:13.5px;margin:10px 0 6px">Line Items</h4>
        <table class="data-table">
          <thead><tr><th>Item</th><th>Category</th><th>Qty</th><th>Unit Price</th><th>Est. Total</th><th>Specs</th></tr></thead>
          <tbody>
            ${(r.items || []).map((it) => `<tr><td><strong>${esc(it.item_name)}</strong></td><td>${esc(it.category)}</td><td>${it.quantity} ${esc(it.unit_measure)}</td><td class="amount-text">${esc(it.estimated_unit_price_formatted)}</td><td class="amount-text"><strong>${esc(it.estimated_total_formatted)}</strong></td><td>${esc(it.specifications)}</td></tr>`).join("")}
          </tbody>
        </table>
      `,
      footerHtml: `
        <a class="btn btn-secondary" href="${API_BASE}/api/procurement/requisitions/${r.id}/pdf/" target="_blank">Download PR PDF</a>
        <button type="button" class="btn btn-primary" onclick="window.closeProcModal()">Close</button>
      `,
    });
  };

  window.openEditPrModal = async function (prId) {
    const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
    openPrModal(res.requisition);
  };

  function openPrModal(existingReq) {
    const today = new Date().toISOString().split("T")[0];
    const future = new Date(Date.now() + 14 * 86400000).toISOString().split("T")[0];
    const items = (existingReq && existingReq.items && existingReq.items.length)
      ? existingReq.items
      : [{ item_name: "", category: "Hardware", quantity: 1, unit_measure: "Units", estimated_unit_price: 0, specifications: "" }];

    function renderPrItemsRows(list) {
      return list.map((it, idx) => `
        <tr class="pr-item-row" data-idx="${idx}">
          <td><input type="text" class="input-control pr-it-name" value="${esc(it.item_name)}" placeholder="Item Name" required></td>
          <td><select class="input-control pr-it-cat">${["Hardware", "Networking", "Software", "Furniture", "Services", "Consumables"].map((c) => `<option ${it.category === c ? "selected" : ""}>${c}</option>`).join("")}</select></td>
          <td><input type="number" min="1" class="input-control pr-it-qty" value="${it.quantity || 1}" style="width:72px"></td>
          <td><input type="number" min="0" step="0.01" class="input-control pr-it-price" value="${it.estimated_unit_price || 0}" style="width:115px"></td>
          <td class="amount-text pr-it-total">${formatINR((it.quantity || 1) * (it.estimated_unit_price || 0))}</td>
          <td><input type="text" class="input-control pr-it-specs" value="${esc(it.specifications)}" placeholder="Technical spec"></td>
          <td><button type="button" class="btn btn-danger btn-sm pr-it-remove">Remove</button></td>
        </tr>`).join("");
    }

    openModal({
      badge: existingReq ? `EDIT PR (${existingReq.requisition_id})` : "MODULE 1: NEW PURCHASE REQUISITION",
      title: existingReq ? `Edit Purchase Requisition ${existingReq.requisition_id}` : "Create Purchase Requisition",
      subtitle: "Add line items, verify Indian Rupee totals, save as Draft or Submit for HOD Approval.",
      bodyHtml: `
        <form id="procPrModalForm" style="display:flex;flex-direction:column;gap:12px">
          <div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px">
            <div><label class="form-label">Requisition Title *</label><input id="mPrTitle" class="input-control" value="${esc(existingReq ? existingReq.title : "")}" required placeholder="e.g. Enterprise Firewall Upgrade"></div>
            <div><label class="form-label">Department</label><select id="mPrDept" class="input-control">${["Engineering", "Operations", "Finance", "IT Infrastructure", "HR", "Sales"].map((d) => `<option ${existingReq && existingReq.department === d ? "selected" : ""}>${d}</option>`).join("")}</select></div>
            <div><label class="form-label">Cost Centre Code</label><input id="mPrCC" class="input-control" value="${esc(existingReq ? existingReq.cost_centre : "CC-ENG-101")}"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:10px">
            <div><label class="form-label">Requester Name</label><input id="mPrReqName" class="input-control" value="${esc(existingReq ? existingReq.requester_name : (window.currentUser ? window.currentUser.name : ""))}"></div>
            <div><label class="form-label">Requisition Date</label><input type="date" id="mPrDate" class="input-control" value="${esc(existingReq ? existingReq.requisition_date : today)}"></div>
            <div><label class="form-label">Required Delivery Date *</label><input type="date" id="mPrDelDate" class="input-control" value="${esc(existingReq ? existingReq.required_delivery_date : future)}" required></div>
            <div><label class="form-label">Priority</label><select id="mPrUrgency" class="input-control">${["Low", "Standard", "High", "Urgent", "Critical"].map((p) => `<option ${existingReq && existingReq.urgency === p ? "selected" : ""}>${p}</option>`).join("")}</select></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label class="form-label">Business Justification *</label><textarea id="mPrJust" class="input-control" rows="2" required>${esc(existingReq ? existingReq.business_justification : "")}</textarea></div>
            <div><label class="form-label">Technical Specifications Summary</label><textarea id="mPrSpecs" class="input-control" rows="2">${esc(existingReq ? existingReq.specification_notes : "")}</textarea></div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px">
            <h4 style="margin:0;font-size:14px">Line Items</h4>
            <button type="button" class="btn btn-secondary btn-sm" id="btnAddPrItemRow">+ Add Line Item</button>
          </div>
          <div class="table-responsive">
            <table class="data-table">
              <thead><tr><th>Item Name *</th><th>Category</th><th>Qty</th><th>Est. Unit Price (&#8377;)</th><th>Est. Total</th><th>Specs</th><th></th></tr></thead>
              <tbody id="mPrItemsTbody">${renderPrItemsRows(items)}</tbody>
            </table>
          </div>
          <div style="text-align:right;font-size:15px;font-weight:800;color:#1e3a8a">Estimated Grand Total: <span id="mPrGrandTotal">&#8377;0.00</span></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-secondary" id="btnPrSaveDraft">Save as Draft</button>
        <button type="button" class="btn btn-primary" id="btnPrSubmitHod">Submit for HOD Approval</button>
      `,
    });

    function recalcPr() {
      let grand = 0;
      document.querySelectorAll("#mPrItemsTbody .pr-item-row").forEach((tr) => {
        const q = parseInt(tr.querySelector(".pr-it-qty").value || "1", 10);
        const up = parseFloat(tr.querySelector(".pr-it-price").value || "0");
        const lt = q * up;
        grand += lt;
        tr.querySelector(".pr-it-total").textContent = formatINR(lt);
      });
      document.getElementById("mPrGrandTotal").textContent = formatINR(grand);
    }

    function bindRowEvents() {
      document.querySelectorAll("#mPrItemsTbody .pr-it-qty, #mPrItemsTbody .pr-it-price").forEach((el) => {
        el.oninput = recalcPr;
      });
      document.querySelectorAll("#mPrItemsTbody .pr-it-remove").forEach((btn) => {
        btn.onclick = () => {
          const all = document.querySelectorAll("#mPrItemsTbody .pr-item-row");
          if (all.length <= 1) return toast("At least 1 line item is required.", "error");
          btn.closest("tr").remove();
          recalcPr();
        };
      });
      recalcPr();
    }
    bindRowEvents();

    document.getElementById("btnAddPrItemRow").onclick = () => {
      document.getElementById("mPrItemsTbody").insertAdjacentHTML("beforeend", renderPrItemsRows([{ item_name: "", category: "Hardware", quantity: 1, unit_measure: "Units", estimated_unit_price: 0, specifications: "" }]));
      bindRowEvents();
    };

    async function savePr(asDraft) {
      const title = document.getElementById("mPrTitle").value.trim();
      if (!title) return toast("Requisition Title is required.", "error");
      const itemRows = [];
      let valid = true;
      document.querySelectorAll("#mPrItemsTbody .pr-item-row").forEach((tr) => {
        const name = tr.querySelector(".pr-it-name").value.trim();
        if (!name) valid = false;
        itemRows.push({
          item_name: name,
          category: tr.querySelector(".pr-it-cat").value,
          quantity: parseInt(tr.querySelector(".pr-it-qty").value || "1", 10),
          unit_measure: "Units",
          estimated_unit_price: parseFloat(tr.querySelector(".pr-it-price").value || "0"),
          specifications: tr.querySelector(".pr-it-specs").value.trim(),
        });
      });
      if (!valid || !itemRows.length) return toast("Every line item must have a name.", "error");

      const payload = {
        title,
        department: document.getElementById("mPrDept").value,
        cost_centre: document.getElementById("mPrCC").value.trim(),
        requester_name: document.getElementById("mPrReqName").value.trim(),
        requisition_date: document.getElementById("mPrDate").value,
        required_delivery_date: document.getElementById("mPrDelDate").value,
        urgency: document.getElementById("mPrUrgency").value,
        business_justification: document.getElementById("mPrJust").value.trim(),
        specification_notes: document.getElementById("mPrSpecs").value.trim(),
        save_as_draft: asDraft,
        items: itemRows,
      };

      try {
        if (existingReq) {
          await apiFetch(`/api/procurement/requisitions/${existingReq.id}/`, { method: "PUT", body: JSON.stringify(payload) });
          if (!asDraft) {
            await apiFetch(`/api/procurement/requisitions/${existingReq.id}/submit/`, { method: "POST", body: JSON.stringify({}) });
          }
          toast(asDraft ? "Draft PR updated." : "PR updated and submitted to HOD!", "success");
        } else {
          const res = await apiFetch("/api/procurement/requisitions/", { method: "POST", body: JSON.stringify(payload) });
          toast(res.message, "success");
        }
        closeModal();
        window.loadProcurementModule();
      } catch (err) {
        toast(err.message, "error");
      }
    }

    document.getElementById("btnPrSaveDraft").onclick = () => savePr(true);
    document.getElementById("btnPrSubmitHod").onclick = () => savePr(false);
  }

  // ---------------------------------------------------------------------------
  // 4. HOD PR APPROVAL TAB (MODULE 2)
  // ---------------------------------------------------------------------------
  async function renderHodTab(host) {
    const [pendingRes, approvedRes] = await Promise.all([
      apiFetch("/api/procurement/hod/pending/"),
      apiFetch("/api/procurement/hod/approved/"),
    ]);
    state.hodData = pendingRes;
    const st = pendingRes.stats || {};
    const pending = pendingRes.pending_requisitions || [];
    const approved = approvedRes.approved_requisitions || [];
    const rejected = pendingRes.rejected_requisitions || [];

    host.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon" style="background:#fef3c7;color:#b45309;font-weight:800">PND</div><div><div class="stat-val">${st.awaiting_count || 0}</div><div class="stat-desc">Pending HOD Approval</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#dcfce7;color:#15803d;font-weight:800">APR</div><div><div class="stat-val">${st.approved_count || 0}</div><div class="stat-desc">Approved PRs</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#fee2e2;color:#b91c1c;font-weight:800">REJ</div><div><div class="stat-val">${st.rejected_count || 0}</div><div class="stat-desc">Rejected PRs</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#dbeafe;color:#1e40af;font-weight:800">&#8377;</div><div><div class="stat-val">${esc(st.total_value_under_review_formatted || "₹0.00")}</div><div class="stat-desc">Pending Value Under Review</div></div></div>
      </div>

      <div class="proc-section-card">
        <h3 style="margin:0 0 12px;font-size:16px;font-weight:700">Requisitions Awaiting HOD Approval</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>PR #</th><th>Title &amp; Items</th><th>Requester</th><th>Dept / Cost Centre</th><th>Req. Date</th><th>Est. Value</th><th>Action</th></tr></thead>
            <tbody>
              ${pending.map((r) => `
                <tr>
                  <td><span class="id-badge">${esc(r.requisition_id)}</span></td>
                  <td><strong>${esc(r.title)}</strong> (${r.items_count || 0} items)</td>
                  <td>${esc(r.requester_name)}</td>
                  <td>${esc(r.department)} / ${esc(r.cost_centre)}</td>
                  <td>${esc(r.required_delivery_date)}</td>
                  <td class="amount-text"><strong>${esc(r.estimated_total_cost_formatted)}</strong></td>
                  <td><button type="button" class="btn btn-primary btn-sm" onclick="window.openHodDecisionModal(${r.id})">Review &amp; Decide</button></td>
                </tr>`).join("") || `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-muted)">No pending PRs awaiting HOD approval.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div class="proc-section-card" style="margin-bottom:0">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:700">Approved PRs (Forwarded to Procurement Team)</h4>
          <table class="data-table">
            <thead><tr><th>PR #</th><th>Title</th><th>Est. Value</th><th>Status</th></tr></thead>
            <tbody>
              ${approved.slice(0, 12).map((r) => `<tr><td>${esc(r.requisition_id)}</td><td>${esc(r.title)}</td><td class="amount-text">${esc(r.estimated_total_cost_formatted)}</td><td>${statusBadge(r.status)}</td></tr>`).join("") || `<tr><td colspan="4">None yet</td></tr>`}
            </tbody>
          </table>
        </div>
        <div class="proc-section-card" style="margin-bottom:0">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:700">Rejected PRs</h4>
          <table class="data-table">
            <thead><tr><th>PR #</th><th>Title</th><th>Reason</th></tr></thead>
            <tbody>
              ${rejected.slice(0, 12).map((r) => `<tr><td>${esc(r.requisition_id)}</td><td>${esc(r.title)}</td><td>${esc(r.hod_remarks)}</td></tr>`).join("") || `<tr><td colspan="3">None rejected</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  window.openHodDecisionModal = async function (prId) {
    const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
    const r = res.requisition;
    openModal({
      badge: "MODULE 2: HOD PR APPROVAL",
      title: `Review ${r.requisition_id} — ${r.title}`,
      subtitle: `Requester: ${r.requester_name} (${r.department}) | Est. Budget: ${r.estimated_total_cost_formatted}`,
      bodyHtml: `
        <div style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid var(--border-color);font-size:13px;margin-bottom:12px">
          <div><strong>Justification:</strong> ${esc(r.business_justification || "-")}</div>
          <div style="margin-top:4px"><strong>Specifications:</strong> ${esc(r.specification_notes || "-")}</div>
        </div>
        <table class="data-table" style="margin-bottom:14px">
          <thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Est. Total</th><th>Specs</th></tr></thead>
          <tbody>${(r.items || []).map((i) => `<tr><td><strong>${esc(i.item_name)}</strong></td><td>${i.quantity} ${esc(i.unit_measure)}</td><td class="amount-text">${esc(i.estimated_unit_price_formatted)}</td><td class="amount-text">${esc(i.estimated_total_formatted)}</td><td>${esc(i.specifications)}</td></tr>`).join("")}</tbody>
        </table>
        <div>
          <label class="form-label">HOD Decision Comments / Rejection Reason *</label>
          <textarea id="hodDecRemarks" class="input-control" rows="3" placeholder="Mandatory for Rejection or Clarification Request..."></textarea>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-secondary" id="btnHodClarify">Request Clarification</button>
        <button type="button" class="btn btn-danger" id="btnHodReject">Reject PR</button>
        <button type="button" class="btn btn-primary" id="btnHodApprove">Approve &amp; Forward to Procurement Team</button>
      `,
    });

    document.getElementById("btnHodApprove").onclick = async () => {
      try {
        const resA = await apiFetch(`/api/procurement/hod/${r.id}/approve/`, { method: "POST", body: JSON.stringify({ comments: document.getElementById("hodDecRemarks").value.trim() }) });
        toast(resA.message, "success");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
    document.getElementById("btnHodReject").onclick = async () => {
      const reason = document.getElementById("hodDecRemarks").value.trim();
      if (!reason) return toast("Rejection reason is mandatory.", "error");
      try {
        const resR = await apiFetch(`/api/procurement/hod/${r.id}/reject/`, { method: "POST", body: JSON.stringify({ reason }) });
        toast(resR.message, "info");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
    document.getElementById("btnHodClarify").onclick = async () => {
      const clarification_notes = document.getElementById("hodDecRemarks").value.trim();
      if (!clarification_notes) return toast("Clarification remarks are mandatory.", "error");
      try {
        const resC = await apiFetch(`/api/procurement/hod/${r.id}/clarify/`, { method: "POST", body: JSON.stringify({ clarification_notes }) });
        toast(resC.message, "info");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
  };

  // ---------------------------------------------------------------------------
  // 5. PROCUREMENT TEAM & OFFICER ASSIGNMENT TAB (MODULE 3)
  // ---------------------------------------------------------------------------
  async function renderHeadAssignTab(host) {
    const [headRes, assignRes, offRes] = await Promise.all([
      apiFetch("/api/procurement/head/approved-prs/"),
      apiFetch("/api/procurement/head/assignments/"),
      apiFetch("/api/procurement/officers/"),
    ]);
    state.headData = headRes;
    state.assignments = assignRes.assignments || [];
    state.officers = offRes.officers || [];
    const st = headRes.stats || {};
    const awaiting = headRes.awaiting_assignment || [];
    const assigned = headRes.assigned_requests || [];

    host.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon" style="background:#dbeafe;color:#1e40af;font-weight:800">HOD</div><div><div class="stat-val">${st.hod_approved_total || 0}</div><div class="stat-desc">HOD-Approved PRs</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#fef3c7;color:#b45309;font-weight:800">UN</div><div><div class="stat-val">${st.unassigned_count || 0}</div><div class="stat-desc">Awaiting Officer Assignment</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#dcfce7;color:#15803d;font-weight:800">ASN</div><div><div class="stat-val">${st.assigned_count || 0}</div><div class="stat-desc">Assigned to Officers</div></div></div>
        <div class="stat-card"><div class="stat-icon" style="background:#f3e8ff;color:#6b21a8;font-weight:800">CS</div><div><div class="stat-val">${st.pending_procurement_approval || 0}</div><div class="stat-desc">Awaiting Proc Head Approval</div></div></div>
      </div>

      <div class="proc-section-card">
        <h3 style="margin:0 0 12px;font-size:16px;font-weight:700">HOD-Approved PRs — Pending Assignment / Reassignment</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>PR #</th><th>Title</th><th>Requester / Dept</th><th>Est. Value</th><th>HOD Status</th><th>Assigned Officer</th><th>Assignment Status</th><th>Action</th></tr></thead>
            <tbody>
              ${[...awaiting, ...assigned].map((r) => {
                const isReassign = !!r.assigned_officer_id;
                return `
                  <tr>
                    <td><span class="id-badge">${esc(r.requisition_id)}</span></td>
                    <td><strong>${esc(r.title)}</strong> (${r.items_count || 0} items)</td>
                    <td>${esc(r.requester_name)} (${esc(r.department)})</td>
                    <td class="amount-text">${esc(r.estimated_total_cost_formatted)}</td>
                    <td>${statusBadge(r.hod_approval_status)}</td>
                    <td><strong>${esc(r.assigned_officer || "Unassigned")}</strong></td>
                    <td>${statusBadge(r.assignment_status)}</td>
                    <td><button type="button" class="btn btn-${isReassign ? "secondary" : "primary"} btn-sm" onclick="window.openAssignOfficerModal(${r.id}, ${isReassign})">${isReassign ? "Reassign Officer" : "Assign Officer"}</button></td>
                  </tr>`;
              }).join("") || `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted)">No HOD-approved PRs yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="proc-section-card">
        <h4 style="margin:0 0 10px;font-size:14px;font-weight:700">Officer Assignment &amp; Reassignment Audit History</h4>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>PR #</th><th>Officer</th><th>Assigned By</th><th>Date</th><th>Status</th><th>Instructions / Reassignment Reason</th></tr></thead>
            <tbody>
              ${state.assignments.map((a) => `<tr><td><strong>${esc(a.pr_number)}</strong></td><td>${esc(a.assigned_officer_name)}</td><td>${esc(a.assigned_by)}</td><td>${esc(a.assigned_date)}</td><td>${statusBadge(a.assignment_status)}</td><td>${esc(a.instructions || a.reassignment_reason || "-")}</td></tr>`).join("") || `<tr><td colspan="6">No assignments recorded.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  window.openAssignOfficerModal = async function (prId, isReassign) {
    const officers = state.officers || [];
    const targetDate = new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0];
    openModal({
      badge: isReassign ? "REASSIGN OFFICER (AUDIT LOGGED)" : "MODULE 3: ASSIGN PROCUREMENT OFFICER",
      title: `${isReassign ? "Reassign" : "Assign"} Officer for PR #${prId}`,
      subtitle: "Only the assigned officer sees and handles this requisition in their login.",
      wide: false,
      bodyHtml: `
        <div style="display:flex;flex-direction:column;gap:12px">
          <div>
            <label class="form-label">Select Procurement Officer *</label>
            <select id="mAssignOfficerSel" class="input-control">
              ${officers.map((o) => `<option value="${o.id}">${esc(o.name)} (@${esc(o.username)}) — Active tasks: ${o.active_tasks_count}</option>`).join("")}
            </select>
          </div>
          ${isReassign ? `<div><label class="form-label">Mandatory Reassignment Reason *</label><textarea id="mAssignReason" class="input-control" rows="2" placeholder="Explain why this PR is being reassigned..."></textarea></div>` : `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label class="form-label">Priority</label><select id="mAssignPriority" class="input-control"><option>Standard</option><option>Urgent</option><option>Critical</option></select></div>
            <div><label class="form-label">Target Completion Date</label><input type="date" id="mAssignDate" class="input-control" value="${targetDate}"></div>
          </div>`}
          <div>
            <label class="form-label">Assignment Instructions</label>
            <textarea id="mAssignInst" class="input-control" rows="2" placeholder="Provide sourcing instructions, minimum 3 vendor quotes..."></textarea>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="btnConfirmAssignOfficer">${isReassign ? "Confirm Reassignment" : "Assign Officer"}</button>
      `,
    });

    document.getElementById("btnConfirmAssignOfficer").onclick = async () => {
      const officer_id = parseInt(document.getElementById("mAssignOfficerSel").value, 10);
      const instructions = document.getElementById("mAssignInst").value.trim();
      try {
        if (isReassign) {
          const reassignment_reason = document.getElementById("mAssignReason").value.trim();
          if (!reassignment_reason) return toast("Reassignment reason is mandatory.", "error");
          const res = await apiFetch("/api/procurement/head/reassign/", { method: "POST", body: JSON.stringify({ requisition_id: prId, new_officer_id: officer_id, reassignment_reason, instructions }) });
          toast(res.message, "success");
        } else {
          const res = await apiFetch("/api/procurement/head/assign/", {
            method: "POST",
            body: JSON.stringify({
              requisition_id: prId,
              officer_id,
              priority: document.getElementById("mAssignPriority").value,
              expected_completion_date: document.getElementById("mAssignDate").value,
              instructions,
            }),
          });
          toast(res.message, "success");
        }
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
  };

  // ---------------------------------------------------------------------------
  // 6. RFQ & VENDOR QUOTATIONS TAB (MODULE 4)
  // ---------------------------------------------------------------------------
  async function renderRfqTab(host) {
    const [assignRes, rfqRes, vendRes] = await Promise.all([
      apiFetch("/api/procurement/officer/my-assignments/"),
      apiFetch("/api/procurement/rfqs/"),
      apiFetch("/api/procurement/vendors/"),
    ]);
    state.officerAssignments = assignRes;
    state.rfqs = rfqRes.rfqs || [];
    state.vendors = vendRes.vendors || [];
    const role = getRole();

    const myPrs = assignRes.assigned_requisitions || [];
    host.innerHTML = `
      <div class="proc-section-card">
        <h3 style="margin:0 0 10px;font-size:16px;font-weight:700">${role === "PROCUREMENT_OFFICER" ? "My Assigned PRs (Strict Officer Scope)" : "Officer Assigned Requisitions"}</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>PR #</th><th>Title</th><th>Dept</th><th>Est. Budget</th><th>Officer</th><th>PR Status</th><th>RFQ Status</th><th>Action</th></tr></thead>
            <tbody>
              ${myPrs.map((a) => `
                <tr>
                  <td><span class="id-badge">${esc(a.pr_number)}</span></td>
                  <td><strong>${esc(a.title)}</strong></td>
                  <td>${esc(a.department)}</td>
                  <td class="amount-text">${esc(a.estimated_budget_formatted)}</td>
                  <td>${esc(a.assigned_officer_name)}</td>
                  <td>${statusBadge(a.pr_status)}</td>
                  <td>${esc(a.rfq_number || "Not Created")} (${esc(a.rfq_status)}, ${a.quotes_count || 0} quotes)</td>
                  <td>${a.can_start_rfq && ["ADMIN", "PROCUREMENT_OFFICER"].includes(role) ? `<button type="button" class="btn btn-primary btn-sm" onclick="window.openCreateRfqModal(${a.id})">Create RFQ</button>` : `<button type="button" class="btn btn-secondary btn-sm" onclick="window.viewPrDetailModal(${a.id})">View PR</button>`}</td>
                </tr>`).join("") || `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted)">No PRs assigned yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="proc-section-card">
        <h3 style="margin:0 0 10px;font-size:16px;font-weight:700">Active Requests For Quotation (RFQs) &amp; Vendor Responses</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>RFQ #</th><th>PR # &amp; Title</th><th>Deadline</th><th>Invited Vendors</th><th>Quotes Received</th><th>RFQ Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${state.rfqs.map((r) => {
                const lateBadge = r.is_past_deadline ? (r.allow_late_submission ? `<span class="proc-badge proc-badge-amber">Late Override Active</span>` : `<span class="proc-badge proc-badge-red">Deadline Passed</span>`) : "";
                return `
                  <tr>
                    <td><span class="id-badge">${esc(r.rfq_number)}</span></td>
                    <td><strong>${esc(r.pr_number)}</strong> — ${esc(r.pr_title)}</td>
                    <td>${esc(r.submission_deadline)}<br>${lateBadge}</td>
                    <td>${r.invited_vendors_count || 0} vendor(s)</td>
                    <td><strong>${r.quotations_count || 0}</strong> quote(s)</td>
                    <td>${statusBadge(r.rfq_status)}</td>
                    <td class="actions-cell" style="white-space:nowrap">
                      <div class="actions-wrapper">
                        <a class="btn btn-secondary btn-sm" href="${API_BASE}/api/procurement/rfqs/${r.id}/pdf/" target="_blank">RFQ PDF</a>
                        ${r.rfq_status === "Draft" && ["ADMIN", "PROCUREMENT_OFFICER"].includes(role) ? `<button type="button" class="btn btn-primary btn-sm" onclick="window.dispatchRfqNow(${r.id})">Send RFQ</button>` : ""}
                        <button type="button" class="btn btn-primary btn-sm" onclick="window.openUploadQuoteModal(${r.id})">+ Upload Quotation</button>
                        ${r.is_past_deadline && !r.allow_late_submission && ["ADMIN", "PROCUREMENT_HEAD"].includes(role) ? `<button type="button" class="btn btn-secondary btn-sm" onclick="window.allowLateRfqSubmission(${r.id})">Permit Late Quote</button>` : ""}
                      </div>
                    </td>
                  </tr>`;
              }).join("") || `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-muted)">No RFQs generated yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  window.openCreateRfqModal = async function (prId) {
    const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
    const r = res.requisition;
    const dl = new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0];
    openModal({
      badge: "MODULE 4: CREATE REQUEST FOR QUOTATION",
      title: `Create RFQ for ${r.requisition_id} — ${r.title}`,
      subtitle: "Select multiple invited vendors, specifications, submission deadline & commercial terms.",
      bodyHtml: `
        <div style="display:flex;flex-direction:column;gap:12px">
          <div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px">
            <div><label class="form-label">RFQ Title *</label><input id="mRfqTitle" class="input-control" value="RFQ for ${esc(r.title)}"></div>
            <div><label class="form-label">Submission Deadline *</label><input type="date" id="mRfqDeadline" class="input-control" value="${dl}"></div>
            <div><label class="form-label">Required Delivery Date</label><input type="date" id="mRfqDelDate" class="input-control" value="${esc(r.required_delivery_date)}"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">
            <div><label class="form-label">Payment Terms</label><input id="mRfqPayTerms" class="input-control" value="Net 30 Days"></div>
            <div><label class="form-label">Warranty Terms</label><input id="mRfqWarranty" class="input-control" value="24 Months OEM On-site Warranty"></div>
            <div><label class="form-label">Delivery Location</label><input id="mRfqLoc" class="input-control" value="Bengaluru Central Hub"></div>
          </div>
          <div><label class="form-label">Technical Specifications &amp; Commercial Requirements</label><textarea id="mRfqSpecs" class="input-control" rows="2">${esc(r.specification_notes || r.business_justification)}</textarea></div>
          <div>
            <label class="form-label">Select Vendors to Invite *</label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;max-height:160px;overflow-y:auto;border:1px solid var(--border-color);padding:10px;border-radius:8px;background:#f8fafc">
              ${state.vendors.map((v) => `<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer"><input type="checkbox" class="m-rfq-vend" value="${v.id}" checked> <strong>${esc(v.name)}</strong> (${esc(v.category)})</label>`).join("")}
            </div>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="btnSubmitCreateRfq">Generate RFQ</button>
      `,
    });

    document.getElementById("btnSubmitCreateRfq").onclick = async () => {
      const vendor_ids = Array.from(document.querySelectorAll(".m-rfq-vend:checked")).map((cb) => parseInt(cb.value, 10));
      if (!vendor_ids.length) return toast("Select at least one vendor.", "error");
      try {
        const created = await apiFetch("/api/procurement/rfqs/", {
          method: "POST",
          body: JSON.stringify({
            requisition_id: r.id,
            title: document.getElementById("mRfqTitle").value.trim(),
            submission_deadline: document.getElementById("mRfqDeadline").value,
            required_delivery_date: document.getElementById("mRfqDelDate").value,
            payment_terms_requested: document.getElementById("mRfqPayTerms").value.trim(),
            warranty_requirements: document.getElementById("mRfqWarranty").value.trim(),
            delivery_location: document.getElementById("mRfqLoc").value.trim(),
            specifications: document.getElementById("mRfqSpecs").value.trim(),
            vendor_ids,
          }),
        });
        toast(created.message, "success");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
  };

  window.dispatchRfqNow = async function (rfqId) {
    try {
      const res = await apiFetch(`/api/procurement/rfqs/${rfqId}/dispatch/`, { method: "POST", body: JSON.stringify({}) });
      toast(res.message, "success");
      window.loadProcurementModule();
    } catch (e) { toast(e.message, "error"); }
  };

  window.allowLateRfqSubmission = async function (rfqId) {
    const reason = prompt("Enter mandatory authorization reason for allowing late quotation submission:");
    if (!reason || !reason.trim()) return;
    try {
      const res = await apiFetch(`/api/procurement/rfqs/${rfqId}/allow-late/`, { method: "POST", body: JSON.stringify({ reason }) });
      toast(res.message, "success");
      window.loadProcurementModule();
    } catch (e) { toast(e.message, "error"); }
  };

  window.openUploadQuoteModal = async function (rfqId) {
    const rfqRes = await apiFetch(`/api/procurement/rfqs/${rfqId}/`);
    const rfq = rfqRes.rfq;
    const totalReqQty = (rfq.line_items || []).reduce((s, i) => s + (i.quantity || 0), 0) || 1;
    const vendOpts = (rfq.invited_vendors && rfq.invited_vendors.length ? rfq.invited_vendors.map((v) => ({ id: v.vendor_id, name: v.vendor_name })) : state.vendors);
    const today = new Date().toISOString().split("T")[0];
    const validTill = new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];

    openModal({
      badge: `UPLOAD QUOTATION — ${rfq.rfq_number}`,
      title: `Vendor Quotation Entry (${rfq.pr_number})`,
      subtitle: `Deadline: ${rfq.submission_deadline} | Existing Quotes: ${rfq.quotations_count || 0}`,
      bodyHtml: `
        ${rfq.quotations && rfq.quotations.length ? `<div style="background:#f8fafc;border:1px solid var(--border-color);padding:10px;border-radius:8px;margin-bottom:12px;font-size:12px"><strong>Submitted Quotations:</strong> ${rfq.quotations.map((q) => `${esc(q.vendor_name)} (${esc(q.quote_number)}: ${esc(q.total_landed_cost_formatted)} | Tech: ${esc(q.technical_status)})`).join(" ; ")}</div>` : ""}
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:10px">
          <div><label class="form-label">Vendor *</label><select id="mQVendor" class="input-control">${vendOpts.map((v) => `<option value="${v.id}">${esc(v.name)}</option>`).join("")}</select></div>
          <div><label class="form-label">Quotation Ref # *</label><input id="mQNum" class="input-control" value="QT-${rfq.rfq_number}-${(rfq.quotations_count || 0) + 1}"></div>
          <div><label class="form-label">Quotation Date</label><input type="date" id="mQDate" class="input-control" value="${today}"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:10px;margin-bottom:10px">
          <div><label class="form-label">Quoted Qty</label><input type="number" min="1" id="mQQty" class="input-control" value="${totalReqQty}"></div>
          <div><label class="form-label">Unit Price (&#8377;)</label><input type="number" step="0.01" id="mQUnitPrice" class="input-control" value="10000"></div>
          <div><label class="form-label">Discount (&#8377;)</label><input type="number" step="0.01" id="mQDisc" class="input-control" value="0"></div>
          <div><label class="form-label">GST (%)</label><input type="number" step="0.01" id="mQGstPct" class="input-control" value="18"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:10px;margin-bottom:10px">
          <div><label class="form-label">Freight Charges (&#8377;)</label><input type="number" step="0.01" id="mQFreight" class="input-control" value="1500"></div>
          <div><label class="form-label">Installation (&#8377;)</label><input type="number" step="0.01" id="mQInstall" class="input-control" value="0"></div>
          <div><label class="form-label">Other Charges/Taxes (&#8377;)</label><input type="number" step="0.01" id="mQOther" class="input-control" value="0"></div>
          <div><label class="form-label">Est. Landed Cost</label><div id="mQLandedPreview" style="padding:8px 10px;background:#eff6ff;border-radius:6px;font-weight:800;color:#1e3a8a">&#8377;0.00</div></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:10px;margin-bottom:10px">
          <div><label class="form-label">Delivery Lead Days</label><input type="number" id="mQLead" class="input-control" value="10"></div>
          <div><label class="form-label">Warranty (Months)</label><input type="number" id="mQWarranty" class="input-control" value="24"></div>
          <div><label class="form-label">Payment Terms</label><input id="mQPayTerms" class="input-control" value="Net 30 Days"></div>
          <div><label class="form-label">Valid Until</label><input type="date" id="mQValid" class="input-control" value="${validTill}"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">
          <div><label class="form-label">Offered Brand / Model</label><input id="mQBrand" class="input-control" placeholder="e.g. Dell PowerEdge / Cisco Catalyst"></div>
          <div><label class="form-label">Upload Quotation PDF</label><input type="file" id="mQFile" class="input-control" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"></div>
        </div>
        <div><label class="form-label">Offered Technical Specifications</label><textarea id="mQSpecs" class="input-control" rows="2" placeholder="Describe offered product specs and compliance..."></textarea></div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="btnSubmitUploadQuote">Upload &amp; Forward for Technical Eval</button>
      `,
    });

    function recalcQuote() {
      const qty = parseFloat(document.getElementById("mQQty").value || "1");
      const up = parseFloat(document.getElementById("mQUnitPrice").value || "0");
      const disc = parseFloat(document.getElementById("mQDisc").value || "0");
      const gstPct = parseFloat(document.getElementById("mQGstPct").value || "18");
      const fr = parseFloat(document.getElementById("mQFreight").value || "0");
      const inst = parseFloat(document.getElementById("mQInstall").value || "0");
      const oth = parseFloat(document.getElementById("mQOther").value || "0");
      const gross = qty * up;
      const taxable = Math.max(0, gross - disc);
      const gstAmt = taxable * (gstPct / 100);
      const landed = taxable + gstAmt + fr + inst + oth;
      document.getElementById("mQLandedPreview").textContent = formatINR(landed);
    }
    ["mQQty", "mQUnitPrice", "mQDisc", "mQGstPct", "mQFreight", "mQInstall", "mQOther"].forEach((id) => {
      document.getElementById(id).oninput = recalcQuote;
    });
    recalcQuote();

    document.getElementById("btnSubmitUploadQuote").onclick = async () => {
      const fd = new FormData();
      const qty = parseInt(document.getElementById("mQQty").value || "1", 10);
      const up = parseFloat(document.getElementById("mQUnitPrice").value || "0");
      const gross = qty * up;
      const disc = parseFloat(document.getElementById("mQDisc").value || "0");
      const gstPct = parseFloat(document.getElementById("mQGstPct").value || "18");
      const gstAmt = Math.max(0, gross - disc) * (gstPct / 100);
      fd.append("vendor_id", document.getElementById("mQVendor").value);
      fd.append("quote_number", document.getElementById("mQNum").value.trim());
      fd.append("quotation_date", document.getElementById("mQDate").value);
      fd.append("quoted_quantity", String(qty));
      fd.append("unit_price", String(up));
      fd.append("gross_amount", String(gross));
      fd.append("discount_amount", String(disc));
      fd.append("gst_percentage", String(gstPct));
      fd.append("gst_amount", gstAmt.toFixed(2));
      fd.append("delivery_charges", document.getElementById("mQFreight").value || "0");
      fd.append("installation_charges", document.getElementById("mQInstall").value || "0");
      fd.append("other_charges", document.getElementById("mQOther").value || "0");
      fd.append("delivery_lead_time_days", document.getElementById("mQLead").value || "14");
      fd.append("warranty_months", document.getElementById("mQWarranty").value || "24");
      fd.append("payment_terms", document.getElementById("mQPayTerms").value.trim());
      fd.append("valid_until", document.getElementById("mQValid").value);
      fd.append("brand_model", document.getElementById("mQBrand").value.trim());
      fd.append("offered_specifications", document.getElementById("mQSpecs").value.trim());
      const fileInput = document.getElementById("mQFile");
      if (fileInput && fileInput.files && fileInput.files[0]) {
        fd.append("quotation_file", fileInput.files[0]);
      }
      try {
        const res = await apiFetch(`/api/procurement/rfqs/${rfqId}/quotations/`, { method: "POST", body: fd });
        toast(res.message, "success");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
  };

  // ---------------------------------------------------------------------------
  // 7. TECHNICAL EVALUATION TAB (MODULE 5 — REQUESTER)
  // ---------------------------------------------------------------------------
  async function renderTechEvalTab(host) {
    const data = await apiFetch("/api/procurement/technical-eval/");
    state.techEvalQueue = data.items || [];
    const role = getRole();
    const canSubmit = ["ADMIN", "REQUESTER"].includes(role);

    host.innerHTML = state.techEvalQueue.length
      ? state.techEvalQueue.map((item) => {
          const r = item.requisition;
          const quotes = item.quotations || [];
          return `
            <div class="proc-section-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
                <div>
                  <h3 style="margin:0;font-size:16px;font-weight:700">${esc(r.requisition_id)} — ${esc(r.title)} (RFQ: ${esc(item.rfq_number)})</h3>
                  <div style="font-size:12px;color:var(--text-sub);margin-top:2px"><strong>Requested Specs:</strong> ${esc(r.specification_notes || "-")}</div>
                </div>
                <div style="display:flex;gap:8px;align-items:center">${statusBadge(r.status)}</div>
              </div>
              <div class="table-responsive">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Vendor / Quote #</th><th>Offered Brand &amp; Specs</th><th>Quote PDF</th>
                      <th>Spec / Quality / Performance</th><th>Warranty &amp; Certs</th>
                      <th>Tech Decision</th><th>Mandatory Technical Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${quotes.map((q) => {
                      const ev = q.technical_evaluation || {};
                      return `
                        <tr class="tech-eval-row" data-prid="${r.id}" data-qid="${q.id}">
                          <td><strong>${esc(q.vendor_name)}</strong><br><span style="font-size:11px;color:var(--text-muted)">${esc(q.quote_number)}</span></td>
                          <td><strong>${esc(q.brand_model || "-")}</strong><br><span style="font-size:11.5px;color:#475569">${esc(q.offered_specifications || "-")}</span></td>
                          <td>${q.quotation_file_url ? `<a href="${API_BASE}/api/procurement/quotations/${q.id}/file/" target="_blank" class="btn btn-secondary btn-sm">View PDF</a>` : esc(q.quote_doc_name || "No File")}</td>
                          <td>
                            <select class="input-control te-spec" style="margin-bottom:4px;font-size:12px"><option ${ev.spec_compliance === "Compliant" ? "selected" : ""}>Compliant</option><option ${ev.spec_compliance === "Partially Compliant" ? "selected" : ""}>Partially Compliant</option><option ${ev.spec_compliance === "Non-Compliant" ? "selected" : ""}>Non-Compliant</option></select>
                            <select class="input-control te-qual" style="font-size:12px"><option ${ev.quality_rating === "High / Meets Standard" ? "selected" : ""}>High / Meets Standard</option><option ${ev.quality_rating === "Acceptable" ? "selected" : ""}>Acceptable</option><option ${ev.quality_rating === "Below Standard" ? "selected" : ""}>Below Standard</option></select>
                          </td>
                          <td style="font-size:11.5px">
                            <label><input type="checkbox" class="te-brand" ${ev.brand_model_verified !== false ? "checked" : ""}> Brand/Model OK</label><br>
                            <label><input type="checkbox" class="te-warr" ${ev.warranty_compliance !== false ? "checked" : ""}> Warranty (${q.warranty_months}m)</label><br>
                            <label><input type="checkbox" class="te-cert" ${ev.certifications_verified !== false ? "checked" : ""}> Certs (${esc(q.certifications)})</label>
                          </td>
                          <td>
                            <select class="input-control te-decision" style="font-size:12px">
                              <option value="Technically Accepted" ${q.technical_status === "Technically Accepted" ? "selected" : ""}>Technically Accepted</option>
                              <option value="Technically Rejected" ${q.technical_status === "Technically Rejected" ? "selected" : ""}>Technically Rejected</option>
                              <option value="Clarification Required" ${q.technical_status === "Clarification Required" ? "selected" : ""}>Clarification Required</option>
                            </select>
                            <div style="margin-top:4px">${statusBadge(q.technical_status)}</div>
                          </td>
                          <td><textarea class="input-control te-remarks" rows="2" placeholder="Mandatory evaluation remarks...">${esc(ev.remarks || "")}</textarea></td>
                        </tr>`;
                    }).join("")}
                  </tbody>
                </table>
              </div>
              ${canSubmit ? `<div style="text-align:right;margin-top:12px"><button type="button" class="btn btn-primary btn-submit-tech-eval" data-prid="${r.id}">Submit Technical Evaluation</button></div>` : `<div style="font-size:12px;color:var(--text-muted);margin-top:8px">Read-only view (Original Requester performs Technical Evaluation).</div>`}
            </div>`;
        }).join("")
      : `<div class="proc-section-card" style="text-align:center;padding:32px;color:var(--text-muted)">No quotations awaiting Technical Evaluation right now.</div>`;

    host.querySelectorAll(".btn-submit-tech-eval").forEach((btn) => {
      btn.onclick = async () => {
        const prId = parseInt(btn.getAttribute("data-prid"), 10);
        const rows = host.querySelectorAll(`.tech-eval-row[data-prid="${prId}"]`);
        const evaluations = [];
        for (const tr of rows) {
          const remarks = tr.querySelector(".te-remarks").value.trim();
          if (!remarks) return toast("Evaluation remarks are mandatory for every vendor quotation.", "error");
          evaluations.push({
            quotation_id: parseInt(tr.getAttribute("data-qid"), 10),
            spec_compliance: tr.querySelector(".te-spec").value,
            quality_rating: tr.querySelector(".te-qual").value,
            brand_model_verified: tr.querySelector(".te-brand").checked,
            performance_rating: "Meets SLA",
            warranty_compliance: tr.querySelector(".te-warr").checked,
            certifications_verified: tr.querySelector(".te-cert").checked,
            other_requirements_met: true,
            decision: tr.querySelector(".te-decision").value,
            remarks,
          });
        }
        try {
          const res = await apiFetch(`/api/procurement/requisitions/${prId}/technical-eval/`, { method: "POST", body: JSON.stringify({ evaluations }) });
          toast(res.message, "success");
          window.loadProcurementModule();
        } catch (e) { toast(e.message, "error"); }
      };
    });
  }

  // ---------------------------------------------------------------------------
  // 8. COMMERCIAL EVALUATION TAB (MODULE 6 — ACCOUNTANT)
  // ---------------------------------------------------------------------------
  async function renderCommEvalTab(host) {
    const data = await apiFetch("/api/procurement/commercial-eval/");
    state.commEvalQueue = data.items || [];
    const role = getRole();
    const canEval = ["ADMIN", "ACCOUNTANT"].includes(role);

    host.innerHTML = state.commEvalQueue.length
      ? state.commEvalQueue.map((item) => {
          const r = item.requisition;
          const quotes = item.quotations || [];
          return `
            <div class="proc-section-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
                <div>
                  <h3 style="margin:0;font-size:16px;font-weight:700">${esc(r.requisition_id)} — ${esc(r.title)} (Technically Accepted Offers Only)</h3>
                  <div style="font-size:12px;color:var(--text-sub)">PR Est. Budget: <strong>${esc(r.estimated_total_cost_formatted)}</strong> | Rejected quotes are excluded automatically.</div>
                </div>
                ${statusBadge(r.status)}
              </div>
              <div class="table-responsive">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Vendor / Quote #</th><th>Basic &times; Qty</th><th>Discount</th><th>GST &amp; Taxes</th>
                      <th>Freight / Install / Other</th><th>Total Landed Cost (INR)</th><th>Terms</th>
                      <th>Commercial Decision</th><th>Remarks &amp; Corrections</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${quotes.map((q) => {
                      const ce = q.commercial_evaluation || {};
                      return `
                        <tr class="comm-eval-row" data-prid="${r.id}" data-qid="${q.id}">
                          <td><strong>${esc(q.vendor_name)}</strong><br><span style="font-size:11px">${esc(q.quote_number)}</span></td>
                          <td>${esc(q.unit_price_formatted)} &times; ${q.quoted_quantity}<br><span style="font-size:11px;color:var(--text-muted)">Gross: ${esc(q.gross_amount_formatted)}</span></td>
                          <td class="amount-text">${esc(q.discount_amount_formatted)}</td>
                          <td class="amount-text">${esc(q.gst_amount_formatted)} (${q.gst_percentage}%)<br><span style="font-size:11px">Other Tax: ${formatINR(q.other_taxes)}</span></td>
                          <td class="amount-text">Freight: ${esc(q.delivery_charges_formatted)}<br><span style="font-size:11px">Inst: ${formatINR(q.installation_charges)} | Oth: ${formatINR(q.other_charges)}</span></td>
                          <td class="amount-text"><strong style="color:#1e3a8a;font-size:14px">${esc(q.total_landed_cost_formatted)}</strong></td>
                          <td style="font-size:11.5px">Pay: ${esc(q.payment_terms)}<br>Lead: ${q.delivery_lead_time_days}d | Warr: ${q.warranty_months}m</td>
                          <td>
                            <select class="input-control ce-decision" style="font-size:12px">
                              <option value="Commercially Accepted" ${q.commercial_status === "Commercially Accepted" ? "selected" : ""}>Commercially Accepted</option>
                              <option value="Commercially Rejected" ${q.commercial_status === "Commercially Rejected" ? "selected" : ""}>Commercially Rejected</option>
                              <option value="Clarification Required" ${q.commercial_status === "Clarification Required" ? "selected" : ""}>Clarification Required</option>
                            </select>
                            <div style="margin-top:4px">${statusBadge(q.commercial_status)}</div>
                          </td>
                          <td>
                            <textarea class="input-control ce-remarks" rows="2" placeholder="Verify tax/freight calculations & remarks...">${esc(ce.remarks || "")}</textarea>
                            ${canEval ? `<button type="button" class="btn btn-secondary btn-sm" style="margin-top:4px" onclick="window.openQuoteCorrectionModal(${q.id})">Log Quotation Correction (${(q.correction_history || []).length})</button>` : ""}
                          </td>
                        </tr>`;
                    }).join("")}
                  </tbody>
                </table>
              </div>
              ${canEval ? `<div style="text-align:right;margin-top:12px"><button type="button" class="btn btn-primary btn-submit-comm-eval" data-prid="${r.id}">Submit Commercial Evaluation</button></div>` : ""}
            </div>`;
        }).join("")
      : `<div class="proc-section-card" style="text-align:center;padding:32px;color:var(--text-muted)">No technically accepted quotations awaiting Commercial Evaluation.</div>`;

    host.querySelectorAll(".btn-submit-comm-eval").forEach((btn) => {
      btn.onclick = async () => {
        const prId = parseInt(btn.getAttribute("data-prid"), 10);
        const rows = host.querySelectorAll(`.comm-eval-row[data-prid="${prId}"]`);
        const evaluations = [];
        for (const tr of rows) {
          const remarks = tr.querySelector(".ce-remarks").value.trim();
          if (!remarks) return toast("Commercial verification remarks are mandatory.", "error");
          evaluations.push({
            quotation_id: parseInt(tr.getAttribute("data-qid"), 10),
            calculations_verified: true,
            payment_terms_acceptable: true,
            delivery_period_acceptable: true,
            warranty_terms_acceptable: true,
            decision: tr.querySelector(".ce-decision").value,
            remarks,
          });
        }
        try {
          const res = await apiFetch(`/api/procurement/requisitions/${prId}/commercial-eval/`, { method: "POST", body: JSON.stringify({ evaluations }) });
          toast(res.message, "success");
          window.loadProcurementModule();
        } catch (e) { toast(e.message, "error"); }
      };
    });
  }

  window.openQuoteCorrectionModal = function (quoteId) {
    openModal({
      badge: "AUDIT-LOGGED QUOTATION CORRECTION",
      title: `Log Commercial Figure Correction (Quote #${quoteId})`,
      subtitle: "Original figures are preserved in immutable correction history.",
      wide: false,
      bodyHtml: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">
          <div><label class="form-label">Revised Discount (&#8377;)</label><input type="number" step="0.01" id="mCorrDisc" class="input-control" placeholder="Leave blank if unchanged"></div>
          <div><label class="form-label">Revised Freight (&#8377;)</label><input type="number" step="0.01" id="mCorrFreight" class="input-control" placeholder="Leave blank if unchanged"></div>
          <div><label class="form-label">Revised GST Amount (&#8377;)</label><input type="number" step="0.01" id="mCorrGst" class="input-control" placeholder="Leave blank if unchanged"></div>
          <div><label class="form-label">Revised Payment Terms</label><input id="mCorrPay" class="input-control" placeholder="Leave blank if unchanged"></div>
        </div>
        <div><label class="form-label">Mandatory Correction Reason *</label><textarea id="mCorrReason" class="input-control" rows="2" required placeholder="Explain commercial clarification / calculation fix..."></textarea></div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="btnSaveQuoteCorr">Save Correction &amp; Audit Log</button>
      `,
    });
    document.getElementById("btnSaveQuoteCorr").onclick = async () => {
      const reason = document.getElementById("mCorrReason").value.trim();
      if (!reason) return toast("Correction reason is mandatory.", "error");
      const body = { reason };
      const d = document.getElementById("mCorrDisc").value; if (d !== "") body.discount_amount = d;
      const f = document.getElementById("mCorrFreight").value; if (f !== "") body.delivery_charges = f;
      const g = document.getElementById("mCorrGst").value; if (g !== "") body.gst_amount = g;
      const p = document.getElementById("mCorrPay").value.trim(); if (p !== "") body.payment_terms = p;
      try {
        const res = await apiFetch(`/api/procurement/quotations/${quoteId}/correct/`, { method: "POST", body: JSON.stringify(body) });
        toast(res.message, "success");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
  };

  // ---------------------------------------------------------------------------
  // 9. COMPARATIVE STATEMENT (CS) TAB (MODULE 7)
  // ---------------------------------------------------------------------------
  function buildCsMatrixHtml(quotes, recommendedVendorId, lowestVendorId) {
    return `
      <div class="table-responsive">
        <table class="data-table cs-matrix-table">
          <thead>
            <tr>
              <th>Vendor Name</th><th>Basic Price</th><th>Discount</th><th>GST</th><th>Freight</th>
              <th>Addl. Charges</th><th>Total Landed Cost</th><th>Delivery</th><th>Warranty</th>
              <th>Payment Terms</th><th>Tech Status</th><th>Comm Status</th>
            </tr>
          </thead>
          <tbody>
            ${(quotes || []).map((q) => {
              const isL1 = lowestVendorId ? (q.vendor_id === lowestVendorId) : false;
              const isRec = recommendedVendorId ? (q.vendor_id === recommendedVendorId) : false;
              const cls = isRec ? "cs-row-recommended" : isL1 ? "cs-row-l1" : "";
              return `
                <tr class="${cls}">
                  <td>
                    <strong>${esc(q.vendor_name)}</strong>
                    ${isL1 ? `<span class="proc-badge proc-badge-green" style="margin-left:4px">L1 Lowest</span>` : ""}
                    ${isRec ? `<span class="proc-badge proc-badge-blue" style="margin-left:4px">Recommended</span>` : ""}
                  </td>
                  <td class="amount-text">${esc(q.gross_amount_formatted)}</td>
                  <td class="amount-text">${esc(q.discount_amount_formatted)}</td>
                  <td class="amount-text">${esc(q.gst_amount_formatted)}</td>
                  <td class="amount-text">${esc(q.delivery_charges_formatted)}</td>
                  <td class="amount-text">${esc(q.additional_charges_formatted)}</td>
                  <td class="amount-text"><strong>${esc(q.total_landed_cost_formatted)}</strong></td>
                  <td>${q.delivery_lead_time_days} days</td>
                  <td>${q.warranty_months} mos</td>
                  <td>${esc(q.payment_terms)}</td>
                  <td>${statusBadge(q.technical_status)}</td>
                  <td>${statusBadge(q.commercial_status)}</td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  async function renderCsTab(host) {
    const data = await apiFetch("/api/procurement/comparative-statements/");
    state.csData = data;
    const ready = data.ready_for_cs || [];
    const statements = data.comparative_statements || [];
    const role = getRole();
    const canPrepare = ["ADMIN", "PROCUREMENT_OFFICER"].includes(role);

    host.innerHTML = `
      <div class="proc-section-card">
        <h3 style="margin:0 0 10px;font-size:16px;font-weight:700">Requisitions Ready for Comparative Statement (CS)</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>PR #</th><th>Title</th><th>Est. Budget</th><th>Commercially Verified Quotes</th><th>Action</th></tr></thead>
            <tbody>
              ${ready.map((r) => `
                <tr>
                  <td><span class="id-badge">${esc(r.requisition_id)}</span></td>
                  <td><strong>${esc(r.title)}</strong></td>
                  <td class="amount-text">${esc(r.estimated_total_cost_formatted)}</td>
                  <td>${(r.rfq && r.rfq.quotations ? r.rfq.quotations.filter((q) => q.commercial_status === "Commercially Accepted").length : 0)} compliant offer(s)</td>
                  <td>${canPrepare ? `<button type="button" class="btn btn-primary btn-sm" onclick="window.openPrepareCsModal(${r.id})">Prepare Comparative Statement</button>` : `<span style="font-size:12px;color:var(--text-muted)">Officer action pending</span>`}</td>
                </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-muted)">No PRs currently awaiting CS preparation.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      ${statements.map((cs) => `
        <div class="proc-section-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
            <div>
              <h4 style="margin:0;font-size:15.5px;font-weight:800">${esc(cs.cs_number)} — ${esc(cs.pr_number)} (${esc(cs.pr_title)})</h4>
              <div style="font-size:12px;color:var(--text-sub)">Recommended: <strong>${esc(cs.recommended_vendor_name)}</strong> (${esc(cs.recommended_landed_cost_formatted)}) | L1 Lowest: <strong>${esc(cs.lowest_landed_vendor_name)}</strong> (${esc(cs.lowest_landed_cost_formatted)})</div>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              ${statusBadge(cs.pr_status)}
              <a class="btn btn-primary btn-sm" href="${API_BASE}/api/procurement/comparative-statements/${cs.id}/pdf/" target="_blank">Download CS PDF</a>
            </div>
          </div>
          ${buildCsMatrixHtml(cs.quotations, cs.recommended_vendor_id, cs.lowest_landed_vendor_id)}
          <div style="margin-top:10px;background:#f8fafc;padding:10px 12px;border-radius:8px;font-size:12.5px">
            <strong>Officer Selection Justification:</strong> ${esc(cs.selection_justification)}<br>
            <span style="color:var(--text-muted)">Proc Head: ${esc(cs.procurement_head_status)} (${esc(cs.procurement_head_remarks || "-")}) | Final HOD: ${esc(cs.final_hod_status)} (${esc(cs.final_hod_remarks || "-")})</span>
          </div>
        </div>`).join("")}
    `;
  }

  window.openPrepareCsModal = async function (prId) {
    const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
    const r = res.requisition;
    const allQuotes = (r.rfq && r.rfq.quotations) || [];
    const compliant = allQuotes.filter((q) => q.technical_status === "Technically Accepted" && q.commercial_status === "Commercially Accepted");
    let minCost = Infinity;
    let l1VendorId = null;
    compliant.forEach((q) => {
      if (q.total_landed_cost < minCost) { minCost = q.total_landed_cost; l1VendorId = q.vendor_id; }
    });

    openModal({
      badge: "MODULE 7: COMPARATIVE STATEMENT GENERATION",
      title: `Prepare CS — ${r.requisition_id} (${r.title})`,
      subtitle: "L1 Lowest Cost is highlighted for visibility only. Choose recommended vendor explicitly with justification.",
      bodyHtml: `
        ${buildCsMatrixHtml(allQuotes, null, l1VendorId)}
        <div style="margin-top:14px;display:flex;flex-direction:column;gap:10px">
          <div>
            <label class="form-label">Recommend Compliant Vendor * (Not auto-selected)</label>
            <select id="mCsRecVendor" class="input-control">
              <option value="">-- Explicitly Select Recommended Vendor --</option>
              ${compliant.map((q) => `<option value="${q.vendor_id}">${esc(q.vendor_name)} — ${esc(q.total_landed_cost_formatted)} ${q.vendor_id === l1VendorId ? "(Lowest L1)" : ""}</option>`).join("")}
            </select>
          </div>
          <div>
            <label class="form-label">Mandatory Selection Justification *</label>
            <textarea id="mCsJust" class="input-control" rows="3" placeholder="Justify selection on cost, quality, SLA, delivery timeline, and compliance..."></textarea>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="btnSubmitCs">Generate CS &amp; Forward to Procurement Head</button>
      `,
    });

    document.getElementById("btnSubmitCs").onclick = async () => {
      const recommended_vendor_id = document.getElementById("mCsRecVendor").value;
      const selection_justification = document.getElementById("mCsJust").value.trim();
      if (!recommended_vendor_id) return toast("Please explicitly select a compliant vendor.", "error");
      if (!selection_justification) return toast("Selection justification is mandatory.", "error");
      try {
        const out = await apiFetch(`/api/procurement/requisitions/${r.id}/comparative-statement/`, {
          method: "POST",
          body: JSON.stringify({ recommended_vendor_id: parseInt(recommended_vendor_id, 10), selection_justification }),
        });
        toast(out.message, "success");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
  };

  // ---------------------------------------------------------------------------
  // 10. PROCUREMENT APPROVAL TAB (MODULE 8 — PROCUREMENT HEAD)
  // ---------------------------------------------------------------------------
  async function renderProcApprovalTab(host) {
    const data = await apiFetch("/api/procurement/procurement-approval/");
    state.procApprovalQueue = data;
    const pending = data.pending_approvals || [];
    const hist = data.approval_history || [];

    host.innerHTML = `
      <div class="proc-section-card">
        <h3 style="margin:0 0 12px;font-size:16px;font-weight:700">Comparative Statements Awaiting Procurement Head Approval</h3>
        ${pending.map((cs) => `
          <div style="border:1px solid var(--border-color);border-radius:10px;padding:14px;margin-bottom:14px;background:#f8fafc">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">
              <div>
                <strong>${esc(cs.cs_number)}</strong> | PR: <strong>${esc(cs.pr_number)} — ${esc(cs.pr_title)}</strong> (${esc(cs.department)})<br>
                <span style="font-size:12.5px">Recommended Vendor: <strong style="color:#1e3a8a">${esc(cs.recommended_vendor_name)}</strong> (${esc(cs.recommended_landed_cost_formatted)}) | L1: ${esc(cs.lowest_landed_vendor_name)} (${esc(cs.lowest_landed_cost_formatted)})</span>
              </div>
              <a class="btn btn-secondary btn-sm" href="${API_BASE}/api/procurement/comparative-statements/${cs.id}/pdf/" target="_blank">View CS PDF</a>
            </div>
            ${buildCsMatrixHtml(cs.quotations, cs.recommended_vendor_id, cs.lowest_landed_vendor_id)}
            <div style="margin:10px 0;font-size:12.5px"><strong>Officer Justification:</strong> ${esc(cs.selection_justification)}</div>
            <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
              <textarea id="paRem-${cs.id}" class="input-control" rows="2" placeholder="Procurement Head review remarks..." style="flex:1;min-width:260px"></textarea>
              <button type="button" class="btn btn-primary btn-sm" onclick="window.decideProcApproval(${cs.id}, 'Approve')">Approve &amp; Forward to Final HOD</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="window.decideProcApproval(${cs.id}, 'Revised CS')">Request Revised CS</button>
              <button type="button" class="btn btn-danger btn-sm" onclick="window.decideProcApproval(${cs.id}, 'Reject')">Reject</button>
            </div>
          </div>`).join("") || `<p style="color:var(--text-muted);text-align:center;padding:20px">No Comparative Statements pending Procurement Head approval.</p>`}
      </div>

      <div class="proc-section-card">
        <h4 style="margin:0 0 10px;font-size:14px;font-weight:700">Procurement Head Decision History</h4>
        <table class="data-table">
          <thead><tr><th>CS #</th><th>PR #</th><th>Recommended Vendor</th><th>Decision</th><th>Remarks</th><th>Decided At</th></tr></thead>
          <tbody>
            ${hist.map((c) => `<tr><td>${esc(c.cs_number)}</td><td>${esc(c.pr_number)}</td><td>${esc(c.recommended_vendor_name)}</td><td>${statusBadge(c.procurement_head_status)}</td><td>${esc(c.procurement_head_remarks)}</td><td>${esc(c.procurement_head_decided_at || "-")}</td></tr>`).join("") || `<tr><td colspan="6">None yet</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  window.decideProcApproval = async function (csId, decision) {
    const remarks = (document.getElementById(`paRem-${csId}`)?.value || "").trim();
    if (decision !== "Approve" && !remarks) return toast("Remarks are mandatory when rejecting or requesting revision.", "error");
    try {
      const res = await apiFetch(`/api/procurement/comparative-statements/${csId}/procurement-decide/`, { method: "POST", body: JSON.stringify({ decision, remarks }) });
      toast(res.message, "success");
      window.loadProcurementModule();
    } catch (e) { toast(e.message, "error"); }
  };

  // ---------------------------------------------------------------------------
  // 11. FINAL HOD VENDOR APPROVAL TAB (MODULE 9)
  // ---------------------------------------------------------------------------
  async function renderFinalHodTab(host) {
    const data = await apiFetch("/api/procurement/final-hod-approval/");
    state.finalHodQueue = data;
    const pending = data.pending_approvals || [];
    const hist = data.approval_history || [];

    host.innerHTML = `
      <div class="proc-section-card">
        <h3 style="margin:0 0 12px;font-size:16px;font-weight:700">Final HOD Approval for Selected Vendor (Unlocks PO Creation)</h3>
        ${pending.map((cs) => `
          <div style="border:1.5px solid #93c5fd;border-radius:10px;padding:14px;margin-bottom:14px;background:#eff6ff">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">
              <div>
                <strong>${esc(cs.cs_number)}</strong> | PR: <strong>${esc(cs.pr_number)} — ${esc(cs.pr_title)}</strong><br>
                <span style="font-size:13px">Selected Vendor: <strong style="color:#1e3a8a">${esc(cs.recommended_vendor_name)}</strong> | Landed Cost: <strong>${esc(cs.recommended_landed_cost_formatted)}</strong></span>
              </div>
              <a class="btn btn-secondary btn-sm" href="${API_BASE}/api/procurement/comparative-statements/${cs.id}/pdf/" target="_blank">CS PDF</a>
            </div>
            ${buildCsMatrixHtml(cs.quotations, cs.recommended_vendor_id, cs.lowest_landed_vendor_id)}
            <div style="margin:10px 0;font-size:12.5px">
              <strong>Officer Justification:</strong> ${esc(cs.selection_justification)}<br>
              <strong>Procurement Head Endorsement:</strong> ${esc(cs.procurement_head_remarks)}
            </div>
            <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
              <textarea id="fhRem-${cs.id}" class="input-control" rows="2" placeholder="Final HOD approval remarks or rejection reason..." style="flex:1;min-width:260px"></textarea>
              <button type="button" class="btn btn-primary btn-sm" onclick="window.decideFinalHod(${cs.id}, 'Approve')">Approve Selected Vendor (Unlock PO)</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="window.decideFinalHod(${cs.id}, 'Clarification')">Clarification</button>
              <button type="button" class="btn btn-danger btn-sm" onclick="window.decideFinalHod(${cs.id}, 'Reject')">Reject Vendor</button>
            </div>
          </div>`).join("") || `<p style="color:var(--text-muted);text-align:center;padding:20px">No final vendor approvals pending HOD sign-off.</p>`}
      </div>

      <div class="proc-section-card">
        <h4 style="margin:0 0 10px;font-size:14px;font-weight:700">Final HOD Vendor Approval History</h4>
        <table class="data-table">
          <thead><tr><th>CS #</th><th>PR #</th><th>Selected Vendor</th><th>Decision</th><th>HOD Remarks</th><th>Timestamp</th></tr></thead>
          <tbody>
            ${hist.map((c) => `<tr><td>${esc(c.cs_number)}</td><td>${esc(c.pr_number)}</td><td>${esc(c.recommended_vendor_name)}</td><td>${statusBadge(c.final_hod_status)}</td><td>${esc(c.final_hod_remarks)}</td><td>${esc(c.final_hod_decided_at || "-")}</td></tr>`).join("") || `<tr><td colspan="6">None yet</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  window.decideFinalHod = async function (csId, decision) {
    const remarks = (document.getElementById(`fhRem-${csId}`)?.value || "").trim();
    if (decision !== "Approve" && !remarks) return toast("Remarks are mandatory when rejecting or requesting clarification.", "error");
    try {
      const res = await apiFetch(`/api/procurement/comparative-statements/${csId}/final-hod-decide/`, { method: "POST", body: JSON.stringify({ decision, remarks }) });
      toast(res.message, "success");
      window.loadProcurementModule();
    } catch (e) { toast(e.message, "error"); }
  };

  // ---------------------------------------------------------------------------
  // 12. PURCHASE ORDERS TAB (MODULE 10)
  // ---------------------------------------------------------------------------
  async function renderPoTab(host) {
    const data = await apiFetch("/api/procurement/purchase-orders/");
    state.poData = data;
    const ready = data.ready_for_po || [];
    const pos = data.purchase_orders || [];
    const role = getRole();
    const canCreate = ["ADMIN", "PROCUREMENT_OFFICER"].includes(role);

    host.innerHTML = `
      <div class="proc-section-card">
        <h3 style="margin:0 0 10px;font-size:16px;font-weight:700">Final HOD Approved PRs — Ready for Purchase Order Creation</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>PR #</th><th>Title</th><th>Approved Vendor</th><th>Approved Amount</th><th>Final HOD Approver</th><th>Action</th></tr></thead>
            <tbody>
              ${ready.map((r) => `
                <tr>
                  <td><span class="id-badge">${esc(r.requisition_id)}</span></td>
                  <td><strong>${esc(r.title)}</strong></td>
                  <td><strong>${esc(r.selected_vendor ? r.selected_vendor.name : "-")}</strong></td>
                  <td class="amount-text">${esc(r.comparative_statement ? r.comparative_statement.recommended_landed_cost_formatted : r.estimated_total_cost_formatted)}</td>
                  <td>${esc(r.final_hod_user || "HOD Approved")}</td>
                  <td>${canCreate ? `<button type="button" class="btn btn-primary btn-sm" onclick="window.openCreateProcPoModal(${r.id})">Create &amp; Issue PO</button>` : statusBadge("Ready for PO")}</td>
                </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-muted)">No PRs awaiting Purchase Order creation.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="proc-section-card">
        <h3 style="margin:0 0 10px;font-size:16px;font-weight:700">Issued &amp; Draft Procurement Purchase Orders</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>PO #</th><th>PR #</th><th>Vendor</th><th>Total (INR)</th><th>Delivery Due</th><th>Fulfillment</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${pos.map((p) => `
                <tr>
                  <td><span class="id-badge">${esc(p.po_number)}</span></td>
                  <td>${esc(p.pr_number)} — ${esc(p.pr_title)}</td>
                  <td><strong>${esc(p.vendor_name)}</strong></td>
                  <td class="amount-text"><strong>${esc(p.total_amount_formatted)}</strong></td>
                  <td>${esc(p.delivery_due_date)}</td>
                  <td>${p.received_accepted_qty || 0} / ${p.ordered_qty || 1} units</td>
                  <td>${statusBadge(p.status)}</td>
                  <td class="actions-cell" style="white-space:nowrap">
                    <div class="actions-wrapper">
                      <a class="btn btn-secondary btn-sm" href="${API_BASE}/api/procurement/purchase-orders/${p.id}/pdf/" target="_blank">PO PDF</a>
                      ${p.status === "Draft" && canCreate ? `<button type="button" class="btn btn-primary btn-sm" onclick="window.issueProcPoNow(${p.id})">Issue PO</button>` : ""}
                    </div>
                  </td>
                </tr>`).join("") || `<tr><td colspan="8" style="text-align:center;padding:20px;color:var(--text-muted)">No Procurement Purchase Orders created yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  window.openCreateProcPoModal = async function (prId) {
    const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
    const r = res.requisition;
    const due = new Date(Date.now() + 14 * 86400000).toISOString().split("T")[0];
    openModal({
      badge: "MODULE 10: GENERATE PURCHASE ORDER",
      title: `Create Purchase Order — ${r.requisition_id}`,
      subtitle: `Approved Vendor: ${r.selected_vendor ? r.selected_vendor.name : "-"} | Approved By: ${r.final_hod_user || "HOD"}`,
      wide: false,
      bodyHtml: `
        <div style="display:flex;flex-direction:column;gap:10px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label class="form-label">Delivery Due Date</label><input type="date" id="mPoDue" class="input-control" value="${due}"></div>
            <div><label class="form-label">Payment Terms</label><input id="mPoPay" class="input-control" value="Net 30 Days"></div>
          </div>
          <div><label class="form-label">Shipping Address</label><input id="mPoShip" class="input-control" value="Adhoc Enterprise Corp, Receiving Dock A, Tech Park, Bengaluru 560066"></div>
          <div><label class="form-label">Billing Address</label><input id="mPoBill" class="input-control" value="Adhoc Enterprise Corp Accounts Payable, Tech Park, Bengaluru 560066"></div>
          <div><label class="form-label">PO Terms &amp; Conditions</label><textarea id="mPoTerms" class="input-control" rows="3">1. Quote PO number on all delivery notes and invoices.\n2. Goods subject to quality inspection upon receipt.\n3. Payment released strictly after 3-way matching.</textarea></div>
          <label style="font-size:13px"><input type="checkbox" id="mPoIssueNow" checked> Issue PO immediately to Vendor &amp; notify Store for Goods Receipt</label>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="btnConfirmCreatePo">Create Purchase Order</button>
      `,
    });
    document.getElementById("btnConfirmCreatePo").onclick = async () => {
      try {
        const out = await apiFetch(`/api/procurement/requisitions/${r.id}/create-po/`, {
          method: "POST",
          body: JSON.stringify({
            delivery_due_date: document.getElementById("mPoDue").value,
            payment_terms: document.getElementById("mPoPay").value.trim(),
            shipping_address: document.getElementById("mPoShip").value.trim(),
            billing_address: document.getElementById("mPoBill").value.trim(),
            terms_and_conditions: document.getElementById("mPoTerms").value.trim(),
            issue_immediately: document.getElementById("mPoIssueNow").checked,
          }),
        });
        toast(out.message, "success");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
  };

  window.issueProcPoNow = async function (poId) {
    try {
      const res = await apiFetch(`/api/procurement/purchase-orders/${poId}/issue/`, { method: "POST", body: JSON.stringify({}) });
      toast(res.message, "success");
      window.loadProcurementModule();
    } catch (e) { toast(e.message, "error"); }
  };

  // ---------------------------------------------------------------------------
  // 13. GOODS RECEIPT (GRN) & AUTOMATIC STOCK MANAGEMENT TAB (MODULE 11)
  // ---------------------------------------------------------------------------
  async function renderGrnStockTab(host) {
    const [grnRes, stockRes] = await Promise.all([
      apiFetch("/api/procurement/goods-receipts/"),
      apiFetch("/api/procurement/stock/"),
    ]);
    state.grnData = grnRes;
    state.stockData = stockRes;
    const issuedPos = grnRes.issued_pos || [];
    const grns = grnRes.goods_receipts || [];
    const stockItems = stockRes.stock_items || [];
    const txns = stockRes.transactions || [];
    const role = getRole();
    const canRecord = ["ADMIN", "STORE_USER"].includes(role);

    host.innerHTML = `
      <div class="proc-section-card">
        <h3 style="margin:0 0 10px;font-size:16px;font-weight:700">Issued POs Awaiting / Partially Received Goods</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>PO #</th><th>PR #</th><th>Vendor</th><th>Total Ordered</th><th>Accepted So Far</th><th>Remaining</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${issuedPos.map((p) => `
                <tr>
                  <td><span class="id-badge">${esc(p.po_number)}</span></td>
                  <td>${esc(p.pr_number)} — ${esc(p.pr_title)}</td>
                  <td>${esc(p.vendor_name)}</td>
                  <td>${p.ordered_qty}</td>
                  <td>${p.received_accepted_qty}</td>
                  <td><strong>${p.remaining_qty}</strong></td>
                  <td>${statusBadge(p.status)}</td>
                  <td>${canRecord ? `<button type="button" class="btn btn-primary btn-sm" onclick="window.openRecordGrnModal(${p.id})">Record Goods Receipt</button>` : statusBadge(p.status)}</td>
                </tr>`).join("") || `<tr><td colspan="8" style="text-align:center;padding:20px;color:var(--text-muted)">No open Purchase Orders awaiting delivery.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="proc-section-card">
        <h4 style="margin:0 0 10px;font-size:14.5px;font-weight:700">Goods Receipt Notes (GRN) Log</h4>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>GRN #</th><th>PO #</th><th>Vendor</th><th>Date / Delivery Note</th><th>Received / Accepted / Rejected / Damaged</th><th>Stock Updated</th><th>Action</th></tr></thead>
            <tbody>
              ${grns.map((g) => `
                <tr>
                  <td><span class="id-badge">${esc(g.grn_number)}</span></td>
                  <td>${esc(g.po_number)}</td>
                  <td>${esc(g.vendor_name)}</td>
                  <td>${esc(g.delivered_date)}<br><span style="font-size:11px;color:var(--text-muted)">DN: ${esc(g.delivery_note_ref)}</span></td>
                  <td>R:${g.received_quantity} | A:<strong>${g.accepted_quantity}</strong> | Rej:${g.rejected_quantity} | Dmg:${g.damaged_quantity}</td>
                  <td>${g.stock_updated ? `<span class="proc-badge proc-badge-green">Stock Updated</span>` : statusBadge(g.inspection_status)}</td>
                  <td>${!g.stock_updated && g.accepted_quantity > 0 && canRecord && g.decision !== "Disputed" ? `<button type="button" class="btn btn-primary btn-sm" onclick="window.confirmGrnStock(${g.id})">Confirm &amp; Update Stock</button>` : "-"}</td>
                </tr>`).join("") || `<tr><td colspan="7">No GRNs recorded.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div class="proc-section-card" style="margin-bottom:0">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:700">Live Warehouse Stock Inventory</h4>
          <table class="data-table">
            <thead><tr><th>Code</th><th>Item Name</th><th>Available Qty</th><th>Last Unit Cost</th><th>Stock Value</th></tr></thead>
            <tbody>
              ${stockItems.map((s) => `<tr><td>${esc(s.item_code)}</td><td><strong>${esc(s.item_name)}</strong></td><td><strong>${s.available_quantity} ${esc(s.unit_measure)}</strong></td><td class="amount-text">${esc(s.last_unit_cost_formatted)}</td><td class="amount-text">${esc(s.stock_value_formatted)}</td></tr>`).join("") || `<tr><td colspan="5">No stock items recorded yet.</td></tr>`}
            </tbody>
          </table>
        </div>
        <div class="proc-section-card" style="margin-bottom:0">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:700">Stock Transaction Ledger</h4>
          <table class="data-table">
            <thead><tr><th>Txn #</th><th>Item</th><th>Qty Change</th><th>Balance</th><th>GRN / PO</th></tr></thead>
            <tbody>
              ${txns.slice(0, 15).map((t) => `<tr><td>${esc(t.transaction_number)}</td><td>${esc(t.item_name)}</td><td><strong>+${t.quantity_change}</strong></td><td>${t.balance_after}</td><td>${esc(t.grn_number)} / ${esc(t.po_number)}</td></tr>`).join("") || `<tr><td colspan="5">No transactions yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  window.openRecordGrnModal = function (poId) {
    const po = (state.grnData.issued_pos || []).find((p) => p.id === poId);
    if (!po) return;
    const today = new Date().toISOString().split("T")[0];
    openModal({
      badge: "MODULE 11: GOODS RECEIPT & STOCK UPDATE",
      title: `Record Goods Receipt — ${po.po_number}`,
      subtitle: `Vendor: ${po.vendor_name} | Ordered: ${po.ordered_qty} | Remaining: ${po.remaining_qty}`,
      bodyHtml: `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:10px;margin-bottom:12px">
          <div><label class="form-label">Delivery Date</label><input type="date" id="mGrnDate" class="input-control" value="${today}"></div>
          <div><label class="form-label">Delivery Note / Challan *</label><input id="mGrnDn" class="input-control" value="DN-${po.po_number}"></div>
          <div><label class="form-label">Batch / Lot #</label><input id="mGrnBatch" class="input-control" value="BATCH-2026-01"></div>
          <div><label class="form-label">Warehouse</label><input id="mGrnWh" class="input-control" value="Central Store Warehouse A"></div>
        </div>
        <table class="data-table" style="margin-bottom:12px">
          <thead><tr><th>Item Name</th><th>Ordered Qty</th><th>Received Qty</th><th>Accepted Qty (Stock +)</th><th>Rejected Qty</th><th>Damaged Qty</th></tr></thead>
          <tbody>
            ${(po.items || []).map((it) => `
              <tr class="m-grn-row" data-poid="${it.id}" data-name="${esc(it.item_name)}" data-cat="${esc(it.category)}" data-unit="${esc(it.unit_measure)}" data-ord="${it.quantity}">
                <td><strong>${esc(it.item_name)}</strong></td>
                <td>${it.quantity} ${esc(it.unit_measure)}</td>
                <td><input type="number" min="0" class="input-control grn-recv" value="${po.remaining_qty <= it.quantity ? po.remaining_qty : it.quantity}" style="width:78px"></td>
                <td><input type="number" min="0" class="input-control grn-acc" value="${po.remaining_qty <= it.quantity ? po.remaining_qty : it.quantity}" style="width:78px"></td>
                <td><input type="number" min="0" class="input-control grn-rej" value="0" style="width:70px"></td>
                <td><input type="number" min="0" class="input-control grn-dmg" value="0" style="width:70px"></td>
              </tr>`).join("")}
          </tbody>
        </table>
        <div style="display:flex;gap:16px;align-items:center;font-size:13px">
          <label><input type="checkbox" id="mGrnConfirmStock" checked> Confirm Receipt &amp; Update Stock Automatically</label>
          <label><input type="checkbox" id="mGrnDispute"> Mark Delivery Disputed (Damaged / Rejected)</label>
        </div>
        <div style="margin-top:8px"><label class="form-label">Inspection Remarks</label><textarea id="mGrnRemarks" class="input-control" rows="2"></textarea></div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="btnSubmitGrn">Save Goods Receipt</button>
      `,
    });
    document.getElementById("btnSubmitGrn").onclick = async () => {
      const items = [];
      document.querySelectorAll(".m-grn-row").forEach((tr) => {
        items.push({
          po_item_id: parseInt(tr.getAttribute("data-poid"), 10),
          item_name: tr.getAttribute("data-name"),
          category: tr.getAttribute("data-cat"),
          unit_measure: tr.getAttribute("data-unit"),
          ordered_quantity: parseInt(tr.getAttribute("data-ord"), 10),
          received_quantity: parseInt(tr.querySelector(".grn-recv").value || "0", 10),
          accepted_quantity: parseInt(tr.querySelector(".grn-acc").value || "0", 10),
          rejected_quantity: parseInt(tr.querySelector(".grn-rej").value || "0", 10),
          damaged_quantity: parseInt(tr.querySelector(".grn-dmg").value || "0", 10),
        });
      });
      const is_disputed = document.getElementById("mGrnDispute").checked;
      try {
        const res = await apiFetch("/api/procurement/goods-receipts/", {
          method: "POST",
          body: JSON.stringify({
            po_id: po.id,
            delivered_date: document.getElementById("mGrnDate").value,
            delivery_note_ref: document.getElementById("mGrnDn").value.trim(),
            batch_number: document.getElementById("mGrnBatch").value.trim(),
            warehouse_location: document.getElementById("mGrnWh").value.trim(),
            confirm_and_update_stock: !is_disputed && document.getElementById("mGrnConfirmStock").checked,
            is_disputed,
            dispute_reason: is_disputed ? (document.getElementById("mGrnRemarks").value.trim() || "Damaged / Disputed delivery") : "",
            remarks: document.getElementById("mGrnRemarks").value.trim(),
            items,
          }),
        });
        toast(res.message, "success");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
  };

  window.confirmGrnStock = async function (grnId) {
    try {
      const res = await apiFetch(`/api/procurement/goods-receipts/${grnId}/confirm/`, { method: "POST", body: JSON.stringify({}) });
      toast(res.message, "success");
      window.loadProcurementModule();
    } catch (e) { toast(e.message, "error"); }
  };

  // ---------------------------------------------------------------------------
  // 14. SUPPLIER INVOICES & 3-WAY MATCHING TAB (MODULE 12 — ACCOUNTANT)
  // ---------------------------------------------------------------------------
  async function renderInvoicesTab(host) {
    const data = await apiFetch("/api/procurement/invoices/");
    state.invoiceData = data;
    const grns = data.confirmed_grns || [];
    const invoices = data.invoices || [];
    const role = getRole();
    const canEnter = ["ADMIN", "ACCOUNTANT"].includes(role);

    host.innerHTML = `
      <div class="proc-section-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div>
            <h3 style="margin:0;font-size:16px;font-weight:700">Confirmed GRNs Ready for Supplier Invoice &amp; 3-Way Match</h3>
            <span style="font-size:12px;color:var(--text-sub)">Verifies PO vs Confirmed GRN vs Supplier Invoice across Vendor, Item, Qty, Unit Price, GST &amp; Total.</span>
          </div>
          ${canEnter && grns.length ? `<button type="button" class="btn btn-primary" onclick="window.openEnterInvoiceModal()">+ Enter Supplier Invoice</button>` : ""}
        </div>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>Invoice #</th><th>PO / GRN</th><th>Supplier</th><th>Qty</th><th>Invoice Total (INR)</th><th>3-Way Checks</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${invoices.map((inv) => `
                <tr>
                  <td><span class="id-badge">${esc(inv.invoice_number)}</span></td>
                  <td>${esc(inv.po_number)}<br><span style="font-size:11px;color:var(--text-muted)">GRN: ${esc(inv.grn_number)}</span></td>
                  <td><strong>${esc(inv.supplier_name)}</strong></td>
                  <td>${inv.invoiced_quantity}</td>
                  <td class="amount-text"><strong>${esc(inv.total_invoice_amount_formatted)}</strong></td>
                  <td style="font-size:11px">V:${inv.vendor_matches ? "OK" : "ERR"} | Q:${inv.quantity_matches ? "OK" : "ERR"} | P:${inv.unit_price_matches ? "OK" : "ERR"} | T:${inv.tax_matches ? "OK" : "ERR"} | Tot:${inv.total_matches ? "OK" : "ERR"}</td>
                  <td>${statusBadge(inv.match_status)}${inv.mismatch_reasons ? `<div style="font-size:11px;color:#b91c1c;max-width:240px;margin-top:2px">${esc(inv.mismatch_reasons)}</div>` : ""}</td>
                  <td class="actions-cell" style="white-space:nowrap">
                    <div class="actions-wrapper">
                      ${inv.invoice_file_url ? `<a class="btn btn-secondary btn-sm" href="${API_BASE}/api/procurement/invoices/${inv.id}/file/" target="_blank">PDF</a>` : ""}
                      ${inv.match_status === "Exception / On Hold" && canEnter ? `<button type="button" class="btn btn-primary btn-sm" onclick="window.openInvestigateInvoiceModal(${inv.id})">Investigate</button>` : ""}
                    </div>
                  </td>
                </tr>`).join("") || `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted)">No Supplier Invoices entered yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  window.openEnterInvoiceModal = async function () {
    const grns = (state.invoiceData && state.invoiceData.confirmed_grns) || [];
    const poRes = await apiFetch("/api/procurement/purchase-orders/");
    const poMap = {};
    (poRes.purchase_orders || []).forEach((p) => { poMap[p.id] = p; });
    const today = new Date().toISOString().split("T")[0];
    const due = new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];

    openModal({
      badge: "MODULE 12: SUPPLIER INVOICE ENTRY & 3-WAY MATCH",
      title: "Enter Supplier Invoice",
      subtitle: "System performs automated 3-way match against PO & confirmed GRN.",
      bodyHtml: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">
          <div><label class="form-label">Select Confirmed GRN / PO *</label><select id="mInvGrnSel" class="input-control">${grns.map((g) => `<option value="${g.id}" data-poid="${g.po_id}">${esc(g.grn_number)} — ${esc(g.po_number)} (${esc(g.vendor_name)}, Acc Qty: ${g.accepted_quantity})</option>`).join("")}</select></div>
          <div><label class="form-label">Supplier Name *</label><input id="mInvSupp" class="input-control" value="${grns[0] ? esc(grns[0].vendor_name) : ""}"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:10px">
          <div><label class="form-label">Invoice Number *</label><input id="mInvNum" class="input-control" value="INV-SUP-${Date.now().toString().slice(-5)}"></div>
          <div><label class="form-label">Invoice Date</label><input type="date" id="mInvDate" class="input-control" value="${today}"></div>
          <div><label class="form-label">Due Date</label><input type="date" id="mInvDue" class="input-control" value="${due}"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr 1fr;gap:10px;margin-bottom:10px">
          <div><label class="form-label">Invoiced Qty</label><input type="number" id="mInvQty" class="input-control"></div>
          <div><label class="form-label">Basic Amount (&#8377;)</label><input type="number" step="0.01" id="mInvBasic" class="input-control"></div>
          <div><label class="form-label">Discount (&#8377;)</label><input type="number" step="0.01" id="mInvDisc" class="input-control" value="0"></div>
          <div><label class="form-label">GST Amount (&#8377;)</label><input type="number" step="0.01" id="mInvGst" class="input-control"></div>
          <div><label class="form-label">Addl. Charges (&#8377;)</label><input type="number" step="0.01" id="mInvAddl" class="input-control" value="0"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div><label class="form-label">Total Invoice Amount (&#8377;) *</label><input type="number" step="0.01" id="mInvTotal" class="input-control" style="font-weight:800"></div>
          <div><label class="form-label">Attach Supplier Invoice PDF</label><input type="file" id="mInvFile" class="input-control" accept=".pdf,.png,.jpg,.jpeg"></div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="btnSubmitProcInvoice">Save &amp; Run 3-Way Match</button>
      `,
    });

    function prefillFromGrn() {
      const sel = document.getElementById("mInvGrnSel");
      const gid = parseInt(sel.value, 10);
      const g = grns.find((x) => x.id === gid);
      if (!g) return;
      const po = poMap[g.po_id];
      document.getElementById("mInvSupp").value = g.vendor_name || "";
      document.getElementById("mInvQty").value = g.accepted_quantity || 1;
      if (po) {
        document.getElementById("mInvBasic").value = po.subtotal_amount;
        document.getElementById("mInvDisc").value = po.discount_amount;
        document.getElementById("mInvGst").value = po.tax_amount;
        document.getElementById("mInvAddl").value = po.additional_charges;
        document.getElementById("mInvTotal").value = po.total_amount;
      }
    }
    document.getElementById("mInvGrnSel").onchange = prefillFromGrn;
    prefillFromGrn();

    document.getElementById("btnSubmitProcInvoice").onclick = async () => {
      const sel = document.getElementById("mInvGrnSel");
      const opt = sel.options[sel.selectedIndex];
      const fd = new FormData();
      fd.append("grn_id", sel.value);
      fd.append("po_id", opt.getAttribute("data-poid"));
      fd.append("invoice_number", document.getElementById("mInvNum").value.trim());
      fd.append("supplier_name", document.getElementById("mInvSupp").value.trim());
      fd.append("invoice_date", document.getElementById("mInvDate").value);
      fd.append("due_date", document.getElementById("mInvDue").value);
      fd.append("invoiced_quantity", document.getElementById("mInvQty").value || "1");
      fd.append("basic_amount", document.getElementById("mInvBasic").value || "0");
      fd.append("discount_amount", document.getElementById("mInvDisc").value || "0");
      fd.append("gst_amount", document.getElementById("mInvGst").value || "0");
      fd.append("additional_charges", document.getElementById("mInvAddl").value || "0");
      fd.append("total_invoice_amount", document.getElementById("mInvTotal").value || "0");
      const fi = document.getElementById("mInvFile");
      if (fi && fi.files && fi.files[0]) fd.append("invoice_file", fi.files[0]);

      try {
        const res = await apiFetch("/api/procurement/invoices/", { method: "POST", body: fd });
        toast(res.message, res.invoice && res.invoice.match_status === "Matched / Verified" ? "success" : "error");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
  };

  window.openInvestigateInvoiceModal = function (invId) {
    openModal({
      badge: "3-WAY MATCH EXCEPTION INVESTIGATION",
      title: `Investigate Invoice Exception #${invId}`,
      wide: false,
      bodyHtml: `
        <div><label class="form-label">Mandatory Investigation / Resolution Notes *</label><textarea id="mInvNotes" class="input-control" rows="3" required></textarea></div>
        <label style="margin-top:8px;display:block;font-size:13px"><input type="checkbox" id="mInvResolve"> Mark resolved &amp; close Procurement Process</label>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="btnSubmitInvInvestigate">Save Investigation</button>
      `,
    });
    document.getElementById("btnSubmitInvInvestigate").onclick = async () => {
      const notes = document.getElementById("mInvNotes").value.trim();
      if (!notes) return toast("Investigation notes are mandatory.", "error");
      const resolve = document.getElementById("mInvResolve").checked;
      try {
        const res = await apiFetch(`/api/procurement/invoices/${invId}/investigate/`, {
          method: "POST",
          body: JSON.stringify({ investigation_notes: notes, action: resolve ? "Resolve" : "Note", confirm_verified: resolve }),
        });
        toast(res.message, "success");
        closeModal();
        window.loadProcurementModule();
      } catch (e) { toast(e.message, "error"); }
    };
  };

  // ---------------------------------------------------------------------------
  // 15. VENDORS, AUDIT LOG & ADMIN USERS TABS
  // ---------------------------------------------------------------------------
  async function renderVendorsTab(host) {
    const res = await apiFetch("/api/procurement/vendors/");
    state.vendors = res.vendors || [];
    host.innerHTML = `
      <div class="proc-section-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <h3 style="margin:0;font-size:16px;font-weight:700">Approved Suppliers &amp; Vendors (${state.vendors.length})</h3>
          <button type="button" class="btn btn-primary btn-sm" id="btnAddVendorInside">+ Register Vendor</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Code</th><th>Vendor Name</th><th>Category</th><th>Email</th><th>Tax / GSTIN</th><th>Vetting</th><th>Rating</th></tr></thead>
          <tbody>
            ${state.vendors.map((v) => `<tr><td>${esc(v.vendor_code)}</td><td><strong>${esc(v.name)}</strong></td><td>${esc(v.category)}</td><td>${esc(v.email)}</td><td>${esc(v.tax_id)}</td><td>${statusBadge(v.vetting_status)}</td><td>${v.rating} / 5.0</td></tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;
    document.getElementById("btnAddVendorInside").onclick = () => {
      openModal({
        badge: "VENDOR MASTER",
        title: "Register Procurement Vendor",
        wide: false,
        bodyHtml: `
          <div style="display:flex;flex-direction:column;gap:10px">
            <div><label class="form-label">Vendor Name *</label><input id="mVName" class="input-control" required></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <div><label class="form-label">Category</label><input id="mVCat" class="input-control" value="Hardware & Compute"></div>
              <div><label class="form-label">Official Email</label><input id="mVEmail" class="input-control" value="sales@vendor.in"></div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <div><label class="form-label">GSTIN / Tax ID</label><input id="mVTax" class="input-control"></div>
              <div><label class="form-label">Phone</label><input id="mVPhone" class="input-control"></div>
            </div>
            <div><label class="form-label">Address</label><input id="mVAddr" class="input-control"></div>
          </div>
        `,
        footerHtml: `<button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button><button type="button" class="btn btn-primary" id="btnSaveVendor">Register Vendor</button>`,
      });
      document.getElementById("btnSaveVendor").onclick = async () => {
        try {
          const out = await apiFetch("/api/procurement/vendors/", {
            method: "POST",
            body: JSON.stringify({
              name: document.getElementById("mVName").value.trim(),
              category: document.getElementById("mVCat").value.trim(),
              email: document.getElementById("mVEmail").value.trim(),
              tax_id: document.getElementById("mVTax").value.trim(),
              phone: document.getElementById("mVPhone").value.trim(),
              address: document.getElementById("mVAddr").value.trim(),
            }),
          });
          toast(out.message, "success");
          closeModal();
          window.loadProcurementModule();
        } catch (e) { toast(e.message, "error"); }
      };
    };
  }

  async function renderAuditTab(host) {
    const res = await apiFetch("/api/procurement/audit-logs/");
    state.auditLogs = res.audit_logs || [];
    host.innerHTML = `
      <div class="proc-section-card">
        <h3 style="margin:0 0 12px;font-size:16px;font-weight:700">Complete Enterprise Procurement Audit Trail (${state.auditLogs.length})</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead><tr><th>Timestamp</th><th>PR #</th><th>Step #</th><th>Stage</th><th>Action</th><th>Actor</th><th>Details</th></tr></thead>
            <tbody>
              ${state.auditLogs.map((l) => `<tr><td>${esc(l.timestamp)}</td><td><strong>${esc(l.requisition_id)}</strong></td><td>${l.step_number}</td><td>${esc(l.step_name)}</td><td>${esc(l.action)}</td><td>${esc(l.actor_name)} (${esc(l.actor_role)})</td><td>${esc(l.details)}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  async function renderUsersTab(host) {
    const res = await apiFetch("/api/procurement/users/");
    state.usersData = res;
    const roles = res.roles || [];
    const users = res.users || [];

    host.innerHTML = `
      <div class="proc-section-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:16px;font-weight:700">Admin User &amp; Role Management</h3>
            <span style="font-size:12px;color:var(--text-sub)">Manage RBAC roles across Admin, Admin Lite, Requester, HOD, Procurement Head, Officer, Accountant &amp; Store.</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btnAddUserAdmin">+ Create User</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Username</th><th>Full Name</th><th>Email</th><th>Department</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${users.map((u) => `
              <tr>
                <td><strong>@${esc(u.username)}</strong></td>
                <td>${esc(u.name)}</td>
                <td>${esc(u.email)}</td>
                <td>${esc(u.department)}</td>
                <td><select class="input-control usr-role-sel" data-uid="${u.id}" style="font-size:12px">${roles.map((r) => `<option value="${r}" ${u.role === r ? "selected" : ""}>${r}</option>`).join("")}</select></td>
                <td>${u.is_active ? `<span class="proc-badge proc-badge-green">Active</span>` : `<span class="proc-badge proc-badge-red">Inactive</span>`}</td>
                <td><button type="button" class="btn btn-secondary btn-sm btn-save-user-role" data-uid="${u.id}">Update Role</button></td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;

    host.querySelectorAll(".btn-save-user-role").forEach((btn) => {
      btn.onclick = async () => {
        const uid = btn.getAttribute("data-uid");
        const role = host.querySelector(`.usr-role-sel[data-uid="${uid}"]`).value;
        try {
          const out = await apiFetch(`/api/procurement/users/${uid}/`, { method: "POST", body: JSON.stringify({ role }) });
          toast(out.message, "success");
          window.loadProcurementModule();
        } catch (e) { toast(e.message, "error"); }
      };
    });

    document.getElementById("btnAddUserAdmin").onclick = () => {
      openModal({
        badge: "ADMIN USER CREATION",
        title: "Create User Account",
        wide: false,
        bodyHtml: `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label class="form-label">Username *</label><input id="mUName" class="input-control" required></div>
            <div><label class="form-label">Password *</label><input type="password" id="mUPass" class="input-control" value="pass1234"></div>
            <div><label class="form-label">First Name</label><input id="mUFirst" class="input-control"></div>
            <div><label class="form-label">Last Name</label><input id="mULast" class="input-control"></div>
            <div><label class="form-label">Email</label><input id="mUEmail" class="input-control"></div>
            <div><label class="form-label">Role</label><select id="mURole" class="input-control">${roles.map((r) => `<option value="${r}">${r}</option>`).join("")}</select></div>
            <div><label class="form-label">Department</label><input id="mUDept" class="input-control" value="Engineering"></div>
          </div>
        `,
        footerHtml: `<button type="button" class="btn btn-secondary" onclick="window.closeProcModal()">Cancel</button><button type="button" class="btn btn-primary" id="btnSubmitCreateUser">Create User</button>`,
      });
      document.getElementById("btnSubmitCreateUser").onclick = async () => {
        try {
          const out = await apiFetch("/api/procurement/users/", {
            method: "POST",
            body: JSON.stringify({
              username: document.getElementById("mUName").value.trim(),
              password: document.getElementById("mUPass").value,
              first_name: document.getElementById("mUFirst").value.trim(),
              last_name: document.getElementById("mULast").value.trim(),
              email: document.getElementById("mUEmail").value.trim(),
              role: document.getElementById("mURole").value,
              department: document.getElementById("mUDept").value.trim(),
            }),
          });
          toast(out.message, "success");
          closeModal();
          window.loadProcurementModule();
        } catch (e) { toast(e.message, "error"); }
      };
    };
  }
})();
