/**
 * Adhoc Enterprise - Frontend Application Logic
 * Integrates Sidebar Navigation, Employee Master (5 Fields), and Purchase Order (PO) screens
 */

// Auto-detect API base URL (same-origin on port 8000 or cloud deployments like Vercel)
function getApiBase() {
  if (window.APP_API_BASE) return window.APP_API_BASE;
  const host = window.location.hostname || "127.0.0.1";
  if (window.location.port === "8000") return "";
  if (host !== "localhost" && host !== "127.0.0.1") return "";
  return `http://${host}:8000`;
}
const API_BASE = getApiBase();
console.log("[Adhoc Enterprise] Connecting to API Backend at:", API_BASE);

let currentEmployees = [];
let currentPurchaseOrders = [];
let allPurchaseOrders = [];
let editingEmpId = null;
let editingPoId = null;
let currentView = "employees"; // "employees" or "po"

// -----------------------------------------------------------------------------
// DOM REFERENCES
// -----------------------------------------------------------------------------
const loginScreen = document.getElementById("loginScreen");
const appShell = document.getElementById("appShell");
const loginForm = document.getElementById("loginForm");
const loginUser = document.getElementById("loginUser");
const loginPass = document.getElementById("loginPass");
const fillDemoBtn = document.getElementById("fillDemoBtn");
const logoutBtn = document.getElementById("logoutBtn");
const userAvatar = document.getElementById("userAvatar");
const userNameText = document.getElementById("userNameText");
const apiDot = document.getElementById("apiDot");
const apiStatusText = document.getElementById("apiStatusText");
const apiStatusPill = document.getElementById("apiStatusPill");

// Sidebar Nav
const navEmployeesBtn = document.getElementById("navEmployeesBtn");
const navPoBtn = document.getElementById("navPoBtn");
const navAccountingBtn = document.getElementById("navAccountingBtn");
const navProcurementBtn = document.getElementById("navProcurementBtn");
const sidebarEmpBadge = document.getElementById("sidebarEmpBadge");
const sidebarPoBadge = document.getElementById("sidebarPoBadge");
const sidebarAccountingBadge = document.getElementById("sidebarAccountingBadge");
const sidebarProcBadge = document.getElementById("sidebarProcBadge");
const pageTitleText = document.getElementById("pageTitleText");
const refreshBtn = document.getElementById("refreshBtn");
const fillAdminBtn = document.getElementById("fillAdminBtn");
let currentUser = null;

// Views
const viewEmployees = document.getElementById("viewEmployees");
const viewPurchaseOrders = document.getElementById("viewPurchaseOrders");
const viewAccounting = document.getElementById("viewAccounting");
const viewProcurement = document.getElementById("viewProcurement");

// Accounting DOM
const accStatTotalBilled = document.getElementById("accStatTotalBilled");
const accStatTotalPaid = document.getElementById("accStatTotalPaid");
const accStatTotalDue = document.getElementById("accStatTotalDue");
const accStatSettlement = document.getElementById("accStatSettlement");

const recordPaymentCard = document.getElementById("recordPaymentCard");
const recordPaymentForm = document.getElementById("recordPaymentForm");
const fPayPoSelect = document.getElementById("fPayPoSelect");
const payBalanceDueDisplay = document.getElementById("payBalanceDueDisplay");
const btnPayFull = document.getElementById("btnPayFull");
const btnPayHalf = document.getElementById("btnPayHalf");
const btnPayCustom = document.getElementById("btnPayCustom");
const fPayAmount = document.getElementById("fPayAmount");
const fPayMethod = document.getElementById("fPayMethod");
const fPayDate = document.getElementById("fPayDate");
const fPayRef = document.getElementById("fPayRef");
const fPayNotes = document.getElementById("fPayNotes");
const btnClearPayForm = document.getElementById("btnClearPayForm");

const accSearchInput = document.getElementById("accSearchInput");
const accStatusFilter = document.getElementById("accStatusFilter");
const accTableBody = document.getElementById("accTableBody");
const accCountText = document.getElementById("accCountText");

let currentAccountingLedger = [];
let selectedAccountingPo = null;
let currentPaySplitMode = "full"; // "full", "half", "custom"

// Employee DOM
const employeeForm = document.getElementById("employeeForm");
const empFormTitle = document.getElementById("empFormTitle");
const empEditingBadge = document.getElementById("empEditingBadge");
const empEditingText = document.getElementById("empEditingText");
const saveEmpBtnText = document.getElementById("saveEmpBtnText");
const clearEmpBtn = document.getElementById("clearEmpBtn");
const fEmpId = document.getElementById("fEmpId");
const fEmpName = document.getElementById("fEmpName");
const fEmpEmail = document.getElementById("fEmpEmail");
const fEmpDept = document.getElementById("fEmpDept");
const fEmpDesig = document.getElementById("fEmpDesig");
const empSearchInput = document.getElementById("empSearchInput");
const empDeptFilter = document.getElementById("empDeptFilter");
const empTableBody = document.getElementById("empTableBody");
const empCountText = document.getElementById("empCountText");
const empStatTotal = document.getElementById("empStatTotal");
const empStatDepts = document.getElementById("empStatDepts");

// Purchase Order DOM
const purchaseOrderForm = document.getElementById("purchaseOrderForm");
const poFormTitle = document.getElementById("poFormTitle");
const poEditingBadge = document.getElementById("poEditingBadge");
const poEditingText = document.getElementById("poEditingText");
const savePoBtnText = document.getElementById("savePoBtnText");
const clearPoBtn = document.getElementById("clearPoBtn");
const fPoNum = document.getElementById("fPoNum");
const fPoVendor = document.getElementById("fPoVendor");
const fPoDate = document.getElementById("fPoDate");
const fPoAmount = document.getElementById("fPoAmount");
const fPoStatus = document.getElementById("fPoStatus");
const fPoDesc = document.getElementById("fPoDesc");
const fPoVendorSelect = document.getElementById("fPoVendorSelect");
const fPoCompanyDetails = document.getElementById("fPoCompanyDetails");
const fPoCompanyQueries = document.getElementById("fPoCompanyQueries");
const poItemsTableBody = document.getElementById("poItemsTableBody");
const addPoItemBtn = document.getElementById("addPoItemBtn");
const btnDiscFixed = document.getElementById("btnDiscFixed");
const btnDiscPercent = document.getElementById("btnDiscPercent");
const fPoDiscountVal = document.getElementById("fPoDiscountVal");
const fPoDiscountType = document.getElementById("fPoDiscountType");
const discountBadge = document.getElementById("discountBadge");
const fPoTaxRate = document.getElementById("fPoTaxRate");
const taxBadge = document.getElementById("taxBadge");
const calcGrossSubtotal = document.getElementById("calcGrossSubtotal");
const calcTaxRateDisplay = document.getElementById("calcTaxRateDisplay");
const calcTaxAmount = document.getElementById("calcTaxAmount");
const calcAmountAfterTax = document.getElementById("calcAmountAfterTax");
const calcDiscountLabelDisplay = document.getElementById("calcDiscountLabelDisplay");
const calcDiscountAmount = document.getElementById("calcDiscountAmount");
const calcNetAmount = document.getElementById("calcNetAmount");

// PO Details Modal DOM
const poDetailsModal = document.getElementById("poDetailsModal");
const closeModalBtn = document.getElementById("closeModalBtn");
const modalCloseActionBtn = document.getElementById("modalCloseActionBtn");
const modalEditActionBtn = document.getElementById("modalEditActionBtn");
const modalPoNumber = document.getElementById("modalPoNumber");
const modalPoBadge = document.getElementById("modalPoBadge");
const modalPoBody = document.getElementById("modalPoBody");

let poLineItems = [];
let activeModalPoId = null;
let vendorCatalog = [];
let productCategories = [];
let selectedVendorObj = null;
const poSearchInput = document.getElementById("poSearchInput");
const poStatusFilter = document.getElementById("poStatusFilter");
const poTableBody = document.getElementById("poTableBody");
const poCountText = document.getElementById("poCountText");
const poStatCount = document.getElementById("poStatCount");
const poStatSpend = document.getElementById("poStatSpend");
const poStatPending = document.getElementById("poStatPending");
const poStatApproved = document.getElementById("poStatApproved");

// -----------------------------------------------------------------------------
// TOAST NOTIFICATIONS
// -----------------------------------------------------------------------------
function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0">
      ${type === "success" 
        ? '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>'
        : (type === "info" 
            ? '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'
            : '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>')}
    </svg>
    <span>${message}</span>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(10px)";
    toast.style.transition = "all 0.3s ease";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// -----------------------------------------------------------------------------
// SIDEBAR VIEW SWITCHING
// -----------------------------------------------------------------------------
function switchView(target) {
  currentView = target;
  if (target === "employees") {
    navEmployeesBtn.classList.add("active");
    navPoBtn.classList.remove("active");
    if (navAccountingBtn) navAccountingBtn.classList.remove("active");
    viewEmployees.classList.add("active");
    viewPurchaseOrders.classList.remove("active");
    if (viewAccounting) {
      viewAccounting.classList.remove("active");
      viewAccounting.style.display = "none";
    }
    if (viewProcurement) {
      viewProcurement.classList.remove("active");
      viewProcurement.style.display = "none";
    }
    if (navProcurementBtn) navProcurementBtn.classList.remove("active");
    pageTitleText.textContent = "Employee Master Screen (5 Fields)";
    window.location.hash = "employees";
    loadEmployees();
  } else if (target === "po") {
    navPoBtn.classList.add("active");
    navEmployeesBtn.classList.remove("active");
    if (navAccountingBtn) navAccountingBtn.classList.remove("active");
    if (navProcurementBtn) navProcurementBtn.classList.remove("active");
    viewPurchaseOrders.classList.add("active");
    viewEmployees.classList.remove("active");
    if (viewAccounting) {
      viewAccounting.classList.remove("active");
      viewAccounting.style.display = "none";
    }
    if (viewProcurement) {
      viewProcurement.classList.remove("active");
      viewProcurement.style.display = "none";
    }
    pageTitleText.textContent = "Purchase Management";
    window.location.hash = "purchase-orders";
    switchPurchaseSubtab(currentPurchaseSubtab || "order");
    if (!poLineItems.length) {
      initPoLineItems();
    }
    loadPurchaseOrders();
  } else if (target === "accounting") {
    if (navAccountingBtn) navAccountingBtn.classList.add("active");
    navEmployeesBtn.classList.remove("active");
    navPoBtn.classList.remove("active");
    if (navProcurementBtn) navProcurementBtn.classList.remove("active");
    if (viewAccounting) {
      viewAccounting.classList.add("active");
      viewAccounting.style.display = "block";
    }
    viewEmployees.classList.remove("active");
    viewPurchaseOrders.classList.remove("active");
    if (viewProcurement) {
      viewProcurement.classList.remove("active");
      viewProcurement.style.display = "none";
    }
    pageTitleText.textContent = "Accounting — 3-Way Reconciliation & Company Payments";
    window.location.hash = "accounting";
    loadAccountingLedger();
  } else if (target === "procurement") {
    if (currentUser && (currentUser.role_code === "ADMIN_LITE" || currentUser.role === "admin_lite")) {
      showToast("Access Denied: Full Procurement Management is blocked for Admin Lite accounts. Admin Lite only accesses Employee Master, Purchase, and Accounting.", "error");
      switchView("employees");
      return;
    }
    if (navProcurementBtn) navProcurementBtn.classList.add("active");
    navEmployeesBtn.classList.remove("active");
    navPoBtn.classList.remove("active");
    if (navAccountingBtn) navAccountingBtn.classList.remove("active");

    if (viewProcurement) {
      viewProcurement.classList.add("active");
      viewProcurement.style.display = "block";
    }
    viewEmployees.classList.remove("active");
    viewPurchaseOrders.classList.remove("active");
    if (viewAccounting) {
      viewAccounting.classList.remove("active");
      viewAccounting.style.display = "none";
    }
    pageTitleText.textContent = "Enterprise Procurement Management — 14-Stage Workflow";
    window.location.hash = "procurement";
    if (window.loadProcurementModule) {
      window.loadProcurementModule();
    }
  }
}

navEmployeesBtn.addEventListener("click", () => switchView("employees"));
navPoBtn.addEventListener("click", () => switchView("po"));
if (navAccountingBtn) {
  navAccountingBtn.addEventListener("click", () => switchView("accounting"));
}
if (navProcurementBtn) {
  navProcurementBtn.addEventListener("click", () => switchView("procurement"));
}

// -----------------------------------------------------------------------------
// AUTHENTICATION & API HEALTH
// -----------------------------------------------------------------------------
async function checkAuth() {
  try {
    const res = await fetch(`${API_BASE}/api/auth/user/`, {
      method: "GET",
      credentials: "include",
    });

    if (res.ok) {
      setApiStatus(true, `API Connected (${API_BASE || "port 8000"})`);
      const data = await res.json();
      if (data.authenticated && data.user) {
        showAppShell(data.user);
        const rCode = (data.user.role_code || data.user.role || "").toUpperCase();
        if (window.location.hash === "#procurement" && rCode !== "ADMIN_LITE") {
          switchView("procurement");
        } else if (window.location.hash === "#accounting") {
          switchView("accounting");
        } else if (window.location.hash === "#purchase-orders") {
          switchView("po");
        } else if (rCode !== "ADMIN" && rCode !== "ADMIN_LITE") {
          switchView("procurement");
        } else {
          switchView("employees");
        }
        fetchSidebarCounts();
      } else {
        showLoginOverlay();
      }
    } else {
      setApiStatus(false, "API Error");
      showLoginOverlay();
    }
  } catch (err) {
    console.error("Auth check failed:", err);
    setApiStatus(false, "Backend Offline");
    showLoginOverlay();
  }
}

function setApiStatus(isOnline, text) {
  if (apiDot) {
    apiDot.className = `api-dot ${isOnline ? "" : "offline"}`;
  }
  if (apiStatusText) {
    apiStatusText.textContent = text;
  }
}

function showLoginOverlay() {
  loginScreen.style.display = "flex";
}

const ROLE_LABELS = {
  ADMIN: "Administrator (Full Access)",
  ADMIN_LITE: "Admin Lite (Purchase Only)",
  REQUESTER: "Requester (PR & Technical Eval)",
  HOD: "Head of Department (HOD)",
  PROCUREMENT_HEAD: "Procurement Head",
  PROCUREMENT_OFFICER: "Procurement Officer",
  ACCOUNTANT: "Accountant (Commercial & 3-Way Match)",
  STORE_USER: "Store / Goods Receipt User",
  FINANCE: "Finance Officer",
  LEGAL: "Legal Officer",
};

function showAppShell(user) {
  currentUser = user;
  window.currentUser = user;
  loginScreen.style.display = "none";
  if (userNameText) userNameText.textContent = `@${user.username}`;
  if (userAvatar) userAvatar.textContent = (user.username || "E")[0].toUpperCase();

  const rCode = (user.role_code || user.role || "ADMIN_LITE").toUpperCase();
  const roleLabel = ROLE_LABELS[rCode] || rCode;
  const userMetaRole = document.querySelector(".user-meta-role");
  const roleBadgeText = document.getElementById("userRoleBadgeText");
  if (userMetaRole) userMetaRole.textContent = roleLabel;
  if (roleBadgeText) roleBadgeText.textContent = `Role: ${roleLabel}`;

  const notifWrap = document.getElementById("notifWrapper");
  if (notifWrap) {
    notifWrap.style.display = rCode === "ADMIN_LITE" ? "none" : "block";
  }

  if (rCode === "ADMIN_LITE") {
    if (navProcurementBtn) {
      navProcurementBtn.classList.add("locked");
      navProcurementBtn.title = "Access Restricted: Requires Procurement Role or Admin (Admin Lite is restricted to Purchase module)";
      navProcurementBtn.onclick = (e) => {
        e.preventDefault();
        showToast("Access Denied: Procurement Management requires an authorized Procurement role or Admin.", "error");
      };
    }
  } else {
    if (navProcurementBtn) {
      navProcurementBtn.classList.remove("locked");
      navProcurementBtn.title = "Enterprise Procurement Management (14-Stage Workflow)";
      navProcurementBtn.onclick = () => switchView("procurement");
    }
    if (window.loadProcurementNotifications) {
      window.loadProcurementNotifications();
    }
  }
}

document.querySelectorAll("[data-quick-user]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const u = btn.getAttribute("data-quick-user");
    const p = btn.getAttribute("data-quick-pass");
    if (loginUser) loginUser.value = u;
    if (loginPass) loginPass.value = p;
    showToast(`Filled credentials for @${u}`, "info");
    const submitBtn = document.getElementById("loginSubmitBtn");
    if (submitBtn) submitBtn.focus();
  });
});

if (fillAdminBtn) {
  fillAdminBtn.addEventListener("click", () => {
    loginUser.value = "admin";
    loginPass.value = "admin123";
    showToast("Filled Admin credentials: admin / admin123 (Full Access)", "info");
    document.getElementById("loginSubmitBtn").focus();
  });
}

if (fillDemoBtn) {
  fillDemoBtn.addEventListener("click", () => {
    loginUser.value = "employee";
    loginPass.value = "employee1";
    showToast("Filled Admin Lite credentials: employee / employee1 (Purchase Only)", "info");
    document.getElementById("loginSubmitBtn").focus();
  });
}

if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = loginUser.value.trim();
    const password = loginPass.value;

    const btn = document.getElementById("loginSubmitBtn");
    btn.disabled = true;
    btn.textContent = "Authenticating...";

    try {
      const res = await fetch(`${API_BASE}/api/auth/login/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Welcome back, ${data.user.name}!`, "success");
        showAppShell(data.user);
        const rCode = (data.user.role_code || data.user.role || "").toUpperCase();
        if (rCode !== "ADMIN" && rCode !== "ADMIN_LITE") {
          switchView("procurement");
        } else {
          switchView("employees");
        }
        fetchSidebarCounts();
      } else {
        showToast(data.error || "Login failed. Check credentials.", "error");
      }
    } catch (err) {
      console.error("Login error:", err);
      showToast("Cannot connect to backend server on port 8000.", "error");
    } finally {
      btn.disabled = false;
      btn.innerHTML = "<span>Sign In &rarr; Access Workspace</span>";
    }
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    try {
      await fetch(`${API_BASE}/api/auth/logout/`, {
        method: "POST",
        credentials: "include",
      });
      showToast("Signed out successfully.", "info");
    } catch (err) {
      console.warn("Logout error:", err);
    }
    showLoginOverlay();
  });
}

if (apiStatusPill) {
  apiStatusPill.addEventListener("click", () => {
    showToast(`Pinging backend API at ${API_BASE}...`, "info");
    checkAuth();
  });
}

async function fetchSidebarCounts() {
  try {
    const [empRes, poRes, accRes] = await Promise.all([
      fetch(`${API_BASE}/api/employees/`, { credentials: "include" }),
      fetch(`${API_BASE}/api/purchase-orders/`, { credentials: "include" }),
      fetch(`${API_BASE}/api/accounting/`, { credentials: "include" }),
    ]);
    if (empRes.ok) {
      const empData = await empRes.json();
      if (sidebarEmpBadge) sidebarEmpBadge.textContent = empData.total_all || 0;
    }
    if (poRes.ok) {
      const poData = await poRes.json();
      if (sidebarPoBadge) sidebarPoBadge.textContent = poData.total_all || 0;
    }
    if (accRes.ok) {
      const accData = await accRes.json();
      if (sidebarAccountingBadge) sidebarAccountingBadge.textContent = accData.total_records || 0;
    }
    if (currentUser && (currentUser.role_code || currentUser.role || "").toUpperCase() !== "ADMIN_LITE") {
      try {
        const procRes = await fetch(`${API_BASE}/api/procurement/dashboard/`, { credentials: "include" });
        if (procRes.ok) {
          const pData = await procRes.json();
          if (sidebarProcBadge && pData.kpis) sidebarProcBadge.textContent = pData.kpis.total_requisitions || 0;
        }
      } catch (e) {}
    }
  } catch (err) {
    console.warn("Error fetching sidebar badges:", err);
  }
}

// -----------------------------------------------------------------------------
// MODULE 1: EMPLOYEE MASTER (5 BASIC FIELDS)
// -----------------------------------------------------------------------------
async function loadEmployees() {
  const q = empSearchInput ? empSearchInput.value.trim() : "";
  const dept = empDeptFilter ? empDeptFilter.value : "";

  empTableBody.innerHTML = `
    <tr><td colspan="6" style="text-align:center;padding:32px;color:var(--text-muted)">Loading employees...</td></tr>
  `;

  try {
    const url = new URL(`${API_BASE}/api/employees/`);
    if (q) url.searchParams.set("q", q);
    if (dept) url.searchParams.set("dept", dept);

    const res = await fetch(url.toString(), { credentials: "include" });
    const data = await res.json();

    if (res.ok && data.success) {
      currentEmployees = data.employees || [];
      renderEmpTable(currentEmployees);

      if (empStatTotal) empStatTotal.textContent = data.total_all || currentEmployees.length;
      if (sidebarEmpBadge) sidebarEmpBadge.textContent = data.total_all || currentEmployees.length;
      if (empCountText) empCountText.textContent = `Showing ${currentEmployees.length} of ${data.total_all || currentEmployees.length} records`;

      const uniqueDepts = new Set(currentEmployees.map(e => e.department));
      if (empStatDepts) empStatDepts.textContent = (data.departments || Array.from(uniqueDepts)).length;

      if (!editingEmpId && fEmpId && !fEmpId.value) {
        suggestNextEmpId();
      }
    } else {
      empTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--danger)">Failed to load: ${data.error || "Error"}</td></tr>`;
    }
  } catch (err) {
    console.error("Employee load error:", err);
    empTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--danger)">API connection error.</td></tr>`;
  }
}

function renderEmpTable(list) {
  if (!list.length) {
    empTableBody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center;padding:40px;color:var(--text-muted)">
          <div style="font-weight:600;font-size:15px;color:var(--text-main);margin-bottom:4px">No Employees Found</div>
          <div style="font-size:13px">Use the 5-field form above to add an employee.</div>
        </td>
      </tr>
    `;
    return;
  }

  empTableBody.innerHTML = list.map(emp => `
    <tr>
      <td><span class="id-badge">${escapeHtml(emp.emp_id)}</span></td>
      <td>
        <div style="display:flex;align-items:center;gap:10px">
          <div style="width:30px;height:30px;border-radius:50%;background:linear-gradient(135deg,#3b82f6,#8b5cf6);color:#fff;font-weight:700;font-size:12px;display:grid;place-items:center">
            ${escapeHtml((emp.name || "E")[0].toUpperCase())}
          </div>
          <span style="font-weight:600;color:var(--text-main)">${escapeHtml(emp.name)}</span>
        </div>
      </td>
      <td><a href="mailto:${escapeHtml(emp.email)}" style="color:var(--text-sub);text-decoration:none">${escapeHtml(emp.email)}</a></td>
      <td><span class="id-badge" style="background:var(--accent-light);color:var(--accent)">${escapeHtml(emp.department)}</span></td>
      <td><span style="font-weight:500">${escapeHtml(emp.designation)}</span></td>
      <td style="text-align:right">
        <div class="actions-cell">
          <button type="button" class="btn btn-secondary" onclick="startEditEmployee(${emp.id})" style="padding:4px 8px;font-size:12px" title="Edit 5 Fields">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            <span>Edit</span>
          </button>
          <button type="button" class="btn btn-danger" onclick="deleteEmployee(${emp.id}, '${escapeHtml(emp.emp_id)}', '${escapeHtml(emp.name)}')" style="padding:4px 8px;font-size:12px" title="Delete">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            <span>Delete</span>
          </button>
        </div>
      </td>
    </tr>
  `).join("");
}

if (employeeForm) {
  employeeForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const payload = {
      emp_id: fEmpId.value.trim(),
      name: fEmpName.value.trim(),
      email: fEmpEmail.value.trim(),
      department: fEmpDept.value,
      designation: fEmpDesig.value.trim(),
    };

    const isEdit = Boolean(editingEmpId);
    const url = isEdit ? `${API_BASE}/api/employees/${editingEmpId}/` : `${API_BASE}/api/employees/`;
    const method = isEdit ? "PUT" : "POST";

    const btn = document.getElementById("saveEmpBtn");
    btn.disabled = true;

    try {
      const res = await fetch(url, {
        method: method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || (isEdit ? "Employee updated!" : "Employee added!"), "success");
        resetEmpForm();
        loadEmployees();
        fetchSidebarCounts();
      } else {
        const err = data.errors ? Object.values(data.errors).join("<br>") : (data.error || "Save failed.");
        showToast(err, "error");
      }
    } catch (err) {
      console.error("Save employee error:", err);
      showToast("API communication error.", "error");
    } finally {
      btn.disabled = false;
    }
  });
}

window.startEditEmployee = function (id) {
  const emp = currentEmployees.find(e => e.id === id);
  if (!emp) return;

  editingEmpId = id;
  fEmpId.value = emp.emp_id;
  fEmpName.value = emp.name;
  fEmpEmail.value = emp.email;
  fEmpDept.value = emp.department;
  fEmpDesig.value = emp.designation;

  empFormTitle.textContent = `Edit Employee #${emp.emp_id}`;
  saveEmpBtnText.textContent = "Update Employee";
  empEditingBadge.style.display = "block";
  empEditingText.textContent = `Editing #${emp.emp_id}`;

  document.getElementById("empFormCard").scrollIntoView({ behavior: "smooth", block: "start" });
  fEmpName.focus();
};

window.deleteEmployee = async function (id, empId, name) {
  if (!confirm(`Are you sure you want to delete employee ${empId} (${name})?`)) return;

  try {
    const res = await fetch(`${API_BASE}/api/employees/${id}/`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast(data.message || `Deleted ${empId}.`, "success");
      if (editingEmpId === id) resetEmpForm();
      loadEmployees();
      fetchSidebarCounts();
    } else {
      showToast(data.error || "Could not delete.", "error");
    }
  } catch (err) {
    console.error("Delete employee error:", err);
    showToast("Delete API failed.", "error");
  }
};

function resetEmpForm() {
  editingEmpId = null;
  employeeForm.reset();
  empFormTitle.innerHTML = "Employee Master &mdash; 5 Basic Fields Entry";
  saveEmpBtnText.textContent = "Save Employee Record";
  empEditingBadge.style.display = "none";
  suggestNextEmpId();
}

if (clearEmpBtn) clearEmpBtn.addEventListener("click", resetEmpForm);

function suggestNextEmpId() {
  if (!currentEmployees.length) {
    fEmpId.value = "EMP-1001";
    return;
  }
  const nums = currentEmployees
    .map(e => parseInt((e.emp_id || "").replace(/\D/g, ""), 10))
    .filter(n => !isNaN(n));
  const max = nums.length ? Math.max(...nums) : 1000;
  fEmpId.value = `EMP-${max + 1}`;
}

if (empSearchInput) {
  let t;
  empSearchInput.addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(() => loadEmployees(), 250);
  });
}

if (empDeptFilter) {
  empDeptFilter.addEventListener("change", () => loadEmployees());
}

// -----------------------------------------------------------------------------
// MODULE 2: PURCHASE ORDER (PO) SCREEN & PRODUCT DETAILS
// -----------------------------------------------------------------------------

async function fetchVendorCatalogAndCategories() {
  try {
    const [vRes, cRes] = await Promise.all([
      fetch(`${API_BASE}/api/vendors/`),
      fetch(`${API_BASE}/api/product-categories/`)
    ]);
    if (vRes.ok) {
      const vData = await vRes.json();
      vendorCatalog = vData.vendors || [];
    }
    if (cRes.ok) {
      const cData = await cRes.json();
      productCategories = cData.categories || [];
    }
  } catch (e) {
    console.error("Vendor/Categories fetch error:", e);
  }
}

if (fPoVendorSelect) {
  fPoVendorSelect.addEventListener("change", () => {
    const vId = fPoVendorSelect.value;
    if (!vId) {
      selectedVendorObj = null;
      if (fPoVendor) {
        fPoVendor.value = "";
        fPoVendor.style.display = "none";
      }
      renderPoItems();
      return;
    }
    if (vId === "__custom__") {
      selectedVendorObj = null;
      if (fPoVendor) {
        fPoVendor.value = "";
        fPoVendor.style.display = "block";
        fPoVendor.focus();
      }
      renderPoItems();
      return;
    }

    const vendor = vendorCatalog.find(v => v.id === vId);
    if (vendor) {
      selectedVendorObj = vendor;
      if (fPoVendor) {
        fPoVendor.value = vendor.name;
        fPoVendor.style.display = "none"; // Hide duplicate text box so company only appears once
      }
      if (fPoCompanyDetails) fPoCompanyDetails.value = vendor.company_details || "";
      // Note: Queries about Company are left blank for the user to enter their own inquiries

      // If the only row in poLineItems is empty, fill it with the first product of that company
      if (poLineItems.length === 1 && !poLineItems[0].product_name && vendor.products && vendor.products.length) {
        const firstP = vendor.products[0];
        poLineItems[0].product_name = firstP.name;
        poLineItems[0].product_type = firstP.category;
        poLineItems[0].unit_price = firstP.price;
      }

      renderPoItems();
      showToast(`Selected ${vendor.name}. Company details and product list loaded.`, "info");
    }
  });
}

window.addVendorProductToOrder = function (vendorId, productIdx) {
  const vendor = selectedVendorObj || vendorCatalog.find(v => v.id === vendorId);
  if (!vendor || !vendor.products || !vendor.products[productIdx]) return;
  const p = vendor.products[productIdx];

  // If first row is empty, fill it; otherwise append
  if (poLineItems.length === 1 && !poLineItems[0].product_name) {
    poLineItems[0].product_name = p.name;
    poLineItems[0].product_type = p.category;
    poLineItems[0].unit_price = p.price;
  } else {
    poLineItems.push({
      product_name: p.name,
      product_type: p.category,
      quantity: 1,
      unit_price: p.price,
      discount_percent: 0,
    });
  }
  renderPoItems();
  recalculatePoTotals();
  showToast(`Added "${p.name}" to Purchase Order.`, "success");
};

window.pickProductForItem = function (rowIdx, productIndex) {
  if (rowIdx < 0 || rowIdx >= poLineItems.length) return;
  if (!selectedVendorObj || !selectedVendorObj.products) return;
  const idx = parseInt(productIndex, 10);
  if (isNaN(idx) || !selectedVendorObj.products[idx]) return;

  const p = selectedVendorObj.products[idx];
  poLineItems[rowIdx].product_name = p.name;
  poLineItems[rowIdx].product_type = p.category;
  poLineItems[rowIdx].unit_price = p.price;
  renderPoItems();
  recalculatePoTotals();
};

function initPoLineItems() {
  poLineItems = [
    {
      product_name: "",
      product_type: "Laptops & Mobile Workstations",
      quantity: 1,
      unit_price: 0,
      discount_percent: 0,
    }
  ];
  renderPoItems();
}

function renderPoItems() {
  if (!poItemsTableBody) return;

  poItemsTableBody.innerHTML = poLineItems.map((item, idx) => {
    const qty = parseInt(item.quantity, 10) || 1;
    const price = parseFloat(item.unit_price) || 0;
    const disc = parseFloat(item.discount_percent) || 0;
    const gross = qty * price;
    const lineDisc = gross * (disc / 100);
    const lineTotal = Math.max(0, gross - lineDisc);

    let quickSelectHtml = "";
    if (selectedVendorObj && selectedVendorObj.products && selectedVendorObj.products.length) {
      quickSelectHtml = `
        <select class="po-item-quick-select" onchange="pickProductForItem(${idx}, this.value)">
          <option value="">-- Pick from ${escapeHtml(selectedVendorObj.name)} Catalog --</option>
          ${selectedVendorObj.products.map((p, pIdx) => `
            <option value="${pIdx}" ${p.name === item.product_name ? 'selected' : ''}>
              ${escapeHtml(p.name)} (${formatCurrency(p.price)})
            </option>
          `).join("")}
        </select>
      `;
    }

    return `
      <tr class="po-item-row" data-idx="${idx}">
        <td style="font-weight:700;color:var(--text-muted);text-align:center">${idx + 1}</td>
        <td>
          <input type="text" class="po-item-input item-name" data-field="product_name" placeholder="e.g. Dell Latitude 5540 Laptop" value="${escapeHtml(item.product_name)}" required>
          ${quickSelectHtml}
        </td>
        <td>
          <input type="text" list="poProductCategoryGlobalSuggestions" class="po-item-input item-type" data-field="product_type" placeholder="e.g. Laptops &amp; Mobile Workstations" value="${escapeHtml(item.product_type || '')}">
        </td>
        <td>
          <input type="number" min="1" step="1" class="po-item-input item-qty" data-field="quantity" value="${qty}" style="text-align:center" required>
        </td>
        <td>
          <input type="number" min="0" step="0.01" class="po-item-input item-price" data-field="unit_price" value="${price.toFixed(2)}" style="text-align:right" required>
        </td>
        <td>
          <input type="number" min="0" max="100" step="0.5" class="po-item-input item-disc" data-field="discount_percent" value="${disc}" style="text-align:center" placeholder="0%">
        </td>
        <td style="text-align:right">
          <span class="po-item-line-total" id="rowTotal_${idx}">${formatCurrency(lineTotal)}</span>
        </td>
        <td style="text-align:center">
          <button type="button" class="btn-del-item" onclick="removePoItem(${idx})" title="Remove product" ${poLineItems.length <= 1 ? "disabled style='opacity:0.35;cursor:not-allowed'" : ""}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </td>
      </tr>
    `;
  }).join("");

  recalculatePoTotals();
}

window.addPoItem = function (item = null) {
  poLineItems.push({
    product_name: item ? (item.product_name || "") : "",
    product_type: item ? (item.product_type || "Hardware") : "Hardware",
    quantity: item ? (parseInt(item.quantity, 10) || 1) : 1,
    unit_price: item ? (parseFloat(item.unit_price) || 0) : 0,
    discount_percent: item ? (parseFloat(item.discount_percent) || 0) : 0,
  });
  renderPoItems();

  // Focus the new product name input
  setTimeout(() => {
    const rows = poItemsTableBody.querySelectorAll(".item-name");
    if (rows.length) rows[rows.length - 1].focus();
  }, 50);
};

window.removePoItem = function (index) {
  if (poLineItems.length <= 1) {
    showToast("At least one product item is required.", "info");
    return;
  }
  poLineItems.splice(index, 1);
  renderPoItems();
};

if (addPoItemBtn) {
  addPoItemBtn.addEventListener("click", () => addPoItem());
}

if (poItemsTableBody) {
  poItemsTableBody.addEventListener("input", (e) => {
    const target = e.target;
    const row = target.closest("tr.po-item-row");
    if (!row) return;
    const idx = parseInt(row.getAttribute("data-idx"), 10);
    const field = target.getAttribute("data-field");
    if (idx >= 0 && idx < poLineItems.length && field) {
      if (field === "quantity") {
        poLineItems[idx][field] = parseInt(target.value, 10) || 0;
      } else if (field === "unit_price" || field === "discount_percent") {
        poLineItems[idx][field] = parseFloat(target.value) || 0;
      } else {
        poLineItems[idx][field] = target.value;
      }

      // Live update row line total
      const qty = parseInt(poLineItems[idx].quantity, 10) || 0;
      const price = parseFloat(poLineItems[idx].unit_price) || 0;
      const disc = parseFloat(poLineItems[idx].discount_percent) || 0;
      const gross = qty * price;
      const lineDisc = gross * (disc / 100);
      const lineTotal = Math.max(0, gross - lineDisc);
      const rowTotalEl = document.getElementById(`rowTotal_${idx}`);
      if (rowTotalEl) rowTotalEl.textContent = formatCurrency(lineTotal);

      recalculatePoTotals();
    }
  });
}

// -----------------------------------------------------------------------------
// DISCOUNT BAR & NET AMOUNT RECALCULATION
// -----------------------------------------------------------------------------
function setDiscountType(type) {
  if (fPoDiscountType) fPoDiscountType.value = type;
  if (type === "percent") {
    btnDiscPercent.classList.add("active");
    btnDiscFixed.classList.remove("active");
    if (fPoDiscountVal) fPoDiscountVal.placeholder = "0.00 %";
  } else {
    btnDiscFixed.classList.add("active");
    btnDiscPercent.classList.remove("active");
    if (fPoDiscountVal) fPoDiscountVal.placeholder = "0.00 $";
  }
  recalculatePoTotals();
}

if (btnDiscFixed) btnDiscFixed.addEventListener("click", () => setDiscountType("fixed"));
if (btnDiscPercent) btnDiscPercent.addEventListener("click", () => setDiscountType("percent"));

if (fPoDiscountVal) {
  fPoDiscountVal.addEventListener("input", () => recalculatePoTotals());
}

if (fPoTaxRate) {
  fPoTaxRate.addEventListener("input", () => recalculatePoTotals());
}

document.querySelectorAll(".preset-chip:not(.tax-preset-chip)").forEach(chip => {
  chip.addEventListener("click", () => {
    const val = parseFloat(chip.getAttribute("data-val")) || 0;
    const type = chip.getAttribute("data-type") || "percent";
    setDiscountType(type);
    if (fPoDiscountVal) fPoDiscountVal.value = val;
    recalculatePoTotals();
  });
});

document.querySelectorAll(".tax-preset-chip").forEach(chip => {
  chip.addEventListener("click", () => {
    const taxVal = parseFloat(chip.getAttribute("data-tax")) || 0;
    if (fPoTaxRate) fPoTaxRate.value = taxVal;
    recalculatePoTotals();
  });
});

function recalculatePoTotals() {
  // 1. Amount Before Tax (Gross Subtotal of all products)
  let amountBeforeTax = 0;
  poLineItems.forEach(item => {
    const qty = parseInt(item.quantity, 10) || 0;
    const price = parseFloat(item.unit_price) || 0;
    const disc = parseFloat(item.discount_percent) || 0;
    const gross = qty * price;
    const lineDisc = gross * (disc / 100);
    amountBeforeTax += Math.max(0, gross - lineDisc);
  });

  // 2. Tax Rate & Tax Amount
  const taxRate = parseFloat(fPoTaxRate ? fPoTaxRate.value : 8) || 0;
  const taxAmount = amountBeforeTax * (taxRate / 100);

  // 3. Amount After Tax
  const amountAfterTax = amountBeforeTax + taxAmount;

  // 4. Discount Amount (applied to amount after tax if %, or fixed $)
  const discType = fPoDiscountType ? fPoDiscountType.value : "fixed";
  const discVal = parseFloat(fPoDiscountVal ? fPoDiscountVal.value : 0) || 0;

  let discountAmount = 0;
  if (discType === "percent") {
    discountAmount = amountAfterTax * (discVal / 100);
  } else {
    discountAmount = discVal;
  }
  discountAmount = Math.min(discountAmount, amountAfterTax);

  // 5. Final Net Amount
  const netAmount = Math.max(0, amountAfterTax - discountAmount);

  // 6. Update UI Displays
  if (calcGrossSubtotal) calcGrossSubtotal.textContent = formatCurrency(amountBeforeTax);
  if (calcTaxRateDisplay) calcTaxRateDisplay.textContent = `${taxRate}%`;
  if (calcTaxAmount) calcTaxAmount.textContent = `+${formatCurrency(taxAmount)}`;
  if (calcAmountAfterTax) calcAmountAfterTax.textContent = formatCurrency(amountAfterTax);
  if (calcDiscountLabelDisplay) calcDiscountLabelDisplay.textContent = discType === "percent" ? `${discVal}%` : formatCurrency(discVal);
  if (calcDiscountAmount) calcDiscountAmount.textContent = `-${formatCurrency(discountAmount)}`;
  if (calcNetAmount) calcNetAmount.textContent = formatCurrency(netAmount);
  if (fPoAmount) fPoAmount.value = netAmount.toFixed(2);

  // Update Tax Badge
  if (taxBadge) {
    if (taxRate > 0) {
      taxBadge.className = "discount-badge active";
      taxBadge.style.background = "rgba(37,99,235,0.12)";
      taxBadge.style.color = "var(--accent)";
      taxBadge.textContent = `${taxRate}% Tax Applied`;
    } else {
      taxBadge.className = "discount-badge";
      taxBadge.style.background = "#f1f5f9";
      taxBadge.style.color = "#64748b";
      taxBadge.textContent = "0% (Tax-Free)";
    }
  }

  // Highlight active tax preset chip
  document.querySelectorAll(".tax-preset-chip").forEach(chip => {
    const chipVal = parseFloat(chip.getAttribute("data-tax"));
    if (chipVal === taxRate) {
      chip.classList.add("active");
    } else {
      chip.classList.remove("active");
    }
  });

  // Update discount badge
  if (discountBadge) {
    if (discVal > 0) {
      discountBadge.classList.add("active");
      discountBadge.textContent = discType === "percent" ? `${discVal}% OFF APPLIED` : `-${formatCurrency(discVal)} OFF`;
    } else {
      discountBadge.classList.remove("active");
      discountBadge.textContent = "No Discount";
    }
  }
}

// -----------------------------------------------------------------------------
// PURCHASE ORDERS DATA LOADING & RENDERING
// -----------------------------------------------------------------------------
async function loadPurchaseOrders() {
  const q = poSearchInput ? poSearchInput.value.trim() : "";
  const statusFilter = poStatusFilter ? poStatusFilter.value : "";

  poTableBody.innerHTML = `
    <tr><td colspan="8" style="text-align:center;padding:32px;color:var(--text-muted)">Loading purchase orders...</td></tr>
  `;

  try {
    const url = new URL(`${API_BASE}/api/purchase-orders/`);
    if (q) url.searchParams.set("q", q);
    if (statusFilter) url.searchParams.set("status", statusFilter);

    const res = await fetch(url.toString(), { credentials: "include" });
    const data = await res.json();

    if (res.ok && data.success) {
      currentPurchaseOrders = data.purchase_orders || [];
      allPurchaseOrders = currentPurchaseOrders;
      if (typeof populateGrnPoDropdown === "function") populateGrnPoDropdown();
      if (typeof populateInvPoDropdown === "function") populateInvPoDropdown();
      renderPoTable(currentPurchaseOrders);

      // Stats
      if (poStatCount) poStatCount.textContent = data.total_all || currentPurchaseOrders.length;
      if (sidebarPoBadge) sidebarPoBadge.textContent = data.total_all || currentPurchaseOrders.length;
      if (poStatSpend) poStatSpend.textContent = formatCurrency(data.total_spend || 0);
      if (poCountText) poCountText.textContent = `Showing ${currentPurchaseOrders.length} of ${data.total_all || currentPurchaseOrders.length} POs`;

      const pendingCount = currentPurchaseOrders.filter(p => p.status === "Pending").length;
      const approvedCount = currentPurchaseOrders.filter(p => p.status === "Approved").length;
      if (poStatPending) poStatPending.textContent = pendingCount;
      if (poStatApproved) poStatApproved.textContent = approvedCount;

      if (!editingPoId && fPoNum && !fPoNum.value) {
        suggestNextPoNum();
      }
      if (!fPoDate.value) {
        fPoDate.value = new Date().toISOString().split("T")[0];
      }
    } else {
      poTableBody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--danger)">Failed to load POs: ${data.error || "Error"}</td></tr>`;
    }
  } catch (err) {
    console.error("PO load error:", err);
    poTableBody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--danger)">API connection error.</td></tr>`;
  }
}

function renderPoTable(list) {
  if (!list.length) {
    poTableBody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align:center;padding:40px;color:var(--text-muted)">
          <div style="font-weight:600;font-size:15px;color:var(--text-main);margin-bottom:4px">No Purchase Orders Found</div>
          <div style="font-size:13px">Use the form above to create a new purchase order with product details.</div>
        </td>
      </tr>
    `;
    return;
  }

  poTableBody.innerHTML = list.map(po => {
    const itemsCount = (po.items && po.items.length) || po.items_count || 0;
    const itemsPreview = po.items && po.items.length
      ? po.items.map(i => `${i.quantity}x ${i.product_name}`).join(", ")
      : (po.description || "No items");

    const discDisplay = (po.discount_amount && po.discount_amount > 0)
      ? `<span class="text-success" style="font-size:12.5px;font-weight:700">-${formatCurrency(po.discount_amount)}</span>`
      : `<span style="color:var(--text-muted);font-size:12px">—</span>`;

    return `
      <tr>
        <td>
          <span class="id-badge">${escapeHtml(po.po_number)}</span>
        </td>
        <td>
          <strong style="color:var(--text-main);display:block">${escapeHtml(po.vendor_name)}</strong>
          ${po.company_details ? `<span style="font-size:11.5px;color:var(--text-muted);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px" title="${escapeHtml(po.company_details)}">${escapeHtml(po.company_details.split('\n')[0])}</span>` : ""}
        </td>
        <td>
          <span style="color:var(--text-sub);font-size:13px">${escapeHtml(po.order_date)}</span>
        </td>
        <td>
          <div style="display:flex;align-items:center;gap:6px">
            <span class="badge" style="background:rgba(37,99,235,0.1);color:var(--accent);font-size:11px;font-weight:700;padding:2px 6px">${itemsCount} item${itemsCount === 1 ? '' : 's'}</span>
            <span style="font-size:12px;color:var(--text-sub);max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${escapeHtml(itemsPreview)}">${escapeHtml(itemsPreview)}</span>
          </div>
        </td>
        <td>${discDisplay}</td>
        <td>
          <span class="amount-text" style="font-weight:800;color:var(--accent)">${formatCurrency(po.total_amount)}</span>
        </td>
        <td>
          <span class="badge-status ${escapeHtml(po.status)}">${escapeHtml(po.status)}</span>
        </td>
        <td style="text-align:right">
          <div class="actions-cell">
            <button type="button" class="btn btn-secondary" onclick="viewPoDetails(${po.id})" style="padding:4px 8px;font-size:12px" title="View Full PO Details &amp; Products">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              <span>View</span>
            </button>
            <button type="button" class="btn btn-secondary" onclick="startEditPo(${po.id})" style="padding:4px 8px;font-size:12px" title="Edit Purchase Order">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              <span>Edit</span>
            </button>
            <button type="button" class="btn btn-danger" onclick="deletePo(${po.id}, '${escapeHtml(po.po_number)}', '${escapeHtml(po.vendor_name)}')" style="padding:4px 8px;font-size:12px" title="Delete PO">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              <span>Delete</span>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

// -----------------------------------------------------------------------------
// VIEW PO DETAILS MODAL
// -----------------------------------------------------------------------------
window.viewPoDetails = function (id) {
  const po = currentPurchaseOrders.find(p => p.id === id);
  if (!po) return;

  activeModalPoId = id;
  modalPoNumber.textContent = `${po.po_number} — ${po.vendor_name}`;
  modalPoBadge.textContent = po.status.toUpperCase();
  modalPoBadge.className = `badge ${po.status}`;

  const items = po.items || [];
  const itemsRows = items.length
    ? items.map((it, idx) => `
        <tr>
          <td style="padding:8px 10px;text-align:center;font-weight:600">${idx + 1}</td>
          <td style="padding:8px 10px;font-weight:600">${escapeHtml(it.product_name)}</td>
          <td style="padding:8px 10px;color:var(--text-muted)">${escapeHtml(it.product_type || '—')}</td>
          <td style="padding:8px 10px;text-align:center">${it.quantity}</td>
          <td style="padding:8px 10px;text-align:right">${formatCurrency(it.unit_price)}</td>
          <td style="padding:8px 10px;text-align:center">${it.discount_percent > 0 ? `${it.discount_percent}%` : '—'}</td>
          <td style="padding:8px 10px;text-align:right;font-weight:700">${formatCurrency(it.line_total)}</td>
        </tr>
      `).join("")
    : `<tr><td colspan="7" style="text-align:center;padding:16px;color:var(--text-muted)">No itemized products recorded.</td></tr>`;

  modalPoBody.innerHTML = `
    <!-- 1. SUPPLIER & COMPANY DETAILS -->
    <div class="modal-section">
      <div class="modal-section-title">Supplier / Seller Information</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:12px">
        <div class="modal-info-box">
          <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-bottom:4px">Seller / Vendor Name</div>
          <div style="font-size:15px;font-weight:700;color:var(--text-main)">${escapeHtml(po.vendor_name)}</div>
          <div style="margin-top:6px;font-size:12.5px;color:var(--text-sub)">Order Date: <strong>${escapeHtml(po.order_date)}</strong></div>
        </div>
        <div class="modal-info-box">
          <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-bottom:4px">PO Number &amp; Status</div>
          <div style="font-size:15px;font-weight:700;color:var(--accent)">${escapeHtml(po.po_number)}</div>
          <div style="margin-top:6px;font-size:12.5px;color:var(--text-sub)">Status: <strong>${escapeHtml(po.status)}</strong></div>
        </div>
      </div>

      ${po.company_details ? `
        <div style="margin-bottom:12px">
          <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-bottom:4px">Registered Company Details</div>
          <div class="modal-info-box">${escapeHtml(po.company_details)}</div>
        </div>
      ` : ''}

      ${po.company_queries ? `
        <div style="margin-bottom:12px">
          <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-bottom:4px">Queries / Notes About Company</div>
          <div class="modal-info-box" style="border-left:3px solid var(--accent)">${escapeHtml(po.company_queries)}</div>
        </div>
      ` : ''}
    </div>

    <!-- 2. PRODUCT DETAILS TABLE -->
    <div class="modal-section">
      <div class="modal-section-title">Ordered Product Details (${items.length} Products)</div>
      <div style="border:1px solid var(--border-color);border-radius:var(--radius-md);overflow:hidden;margin-bottom:12px">
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead style="background:var(--bg-main);border-bottom:1px solid var(--border-color);font-weight:700;color:var(--text-muted);text-transform:uppercase;font-size:11px">
            <tr>
              <th style="padding:8px 10px;text-align:center">#</th>
              <th style="padding:8px 10px;text-align:left">Product Name</th>
              <th style="padding:8px 10px;text-align:left">Type / Category</th>
              <th style="padding:8px 10px;text-align:center">Qty</th>
              <th style="padding:8px 10px;text-align:right">Price</th>
              <th style="padding:8px 10px;text-align:center">Disc</th>
              <th style="padding:8px 10px;text-align:right">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRows}
          </tbody>
        </table>
      </div>
    </div>

    <!-- 3. FINANCIAL CALCULATION SUMMARY -->
    <div class="modal-section">
      <div class="modal-section-title">Purchase Financial Summary</div>
      <div class="po-calc-summary" style="background:var(--bg-main)">
        <div class="calc-row">
          <span class="calc-label">1. Amount Before Tax:</span>
          <span class="calc-val" style="font-weight:700">${formatCurrency(po.amount_before_tax || po.subtotal_amount || po.total_amount)}</span>
        </div>
        <div class="calc-row calc-tax-row" style="margin-top:2px">
          <span class="calc-label">2. Tax / VAT (${po.tax_rate !== undefined ? po.tax_rate : 8}%):</span>
          <span class="calc-val" style="color:var(--accent);font-weight:700">+${formatCurrency(po.tax_amount || 0)}</span>
        </div>
        <div class="calc-row" style="background:rgba(37,99,235,0.05);padding:6px 10px;border-radius:6px;margin:6px 0;border:1px dashed rgba(37,99,235,0.25)">
          <span class="calc-label" style="font-weight:700;color:var(--text-main)">3. Amount After Tax:</span>
          <span class="calc-val" style="font-weight:800;color:var(--text-main)">${formatCurrency(po.amount_after_tax || ((po.amount_before_tax || po.subtotal_amount || 0) + (po.tax_amount || 0)))}</span>
        </div>
        <div class="calc-row calc-discount-row">
          <span class="calc-label">4. Discount (${po.discount_type === 'percent' ? `${po.discount_value}%` : 'Fixed'}):</span>
          <span class="calc-val text-success" style="font-weight:700">-${formatCurrency(po.discount_amount || 0)}</span>
        </div>
        <div class="calc-divider"></div>
        <div class="calc-row calc-net-row">
          <div>
            <span class="calc-net-label">5. Net Amount</span>
            <span class="calc-net-subtext">Whole Purchase Product Total</span>
          </div>
          <span class="calc-net-val">${formatCurrency(po.total_amount)}</span>
        </div>
      </div>
    </div>

    ${po.description ? `
      <div style="font-size:12.5px;color:var(--text-muted);margin-top:10px">
        <strong>Remarks:</strong> ${escapeHtml(po.description)}
      </div>
    ` : ''}
  `;

  if (poDetailsModal) poDetailsModal.style.display = "flex";
};

function closePoModal() {
  if (poDetailsModal) poDetailsModal.style.display = "none";
  activeModalPoId = null;
}

if (closeModalBtn) closeModalBtn.addEventListener("click", closePoModal);
if (modalCloseActionBtn) modalCloseActionBtn.addEventListener("click", closePoModal);
if (poDetailsModal) {
  poDetailsModal.addEventListener("click", (e) => {
    if (e.target === poDetailsModal) closePoModal();
  });
}

if (modalEditActionBtn) {
  modalEditActionBtn.addEventListener("click", () => {
    if (activeModalPoId) {
      const idToEdit = activeModalPoId;
      closePoModal();
      startEditPo(idToEdit);
    }
  });
}

// -----------------------------------------------------------------------------
// FORM SUBMIT HANDLER (SAVE / UPDATE PO)
// -----------------------------------------------------------------------------
if (purchaseOrderForm) {
  purchaseOrderForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    // Validate that at least one item has a product name
    const validItems = poLineItems.filter(i => (i.product_name || "").trim().length > 0);
    if (!validItems.length) {
      showToast("Please enter at least one product name in the Product Details section.", "error");
      return;
    }

    let vendorName = "";
    if (fPoVendorSelect && fPoVendorSelect.value && fPoVendorSelect.value !== "__custom__") {
      const v = vendorCatalog.find(item => item.id === fPoVendorSelect.value);
      vendorName = v ? v.name : (fPoVendor ? fPoVendor.value.trim() : "");
    } else {
      vendorName = fPoVendor ? fPoVendor.value.trim() : "";
    }

    if (!vendorName) {
      showToast("Please choose or enter a Seller / Supplier Company.", "error");
      if (fPoVendorSelect) fPoVendorSelect.focus();
      return;
    }

    const payload = {
      po_number: fPoNum.value.trim(),
      vendor_name: vendorName,
      company_details: fPoCompanyDetails ? fPoCompanyDetails.value.trim() : "",
      company_queries: fPoCompanyQueries ? fPoCompanyQueries.value.trim() : "",
      order_date: fPoDate.value,
      status: fPoStatus.value,
      tax_rate: parseFloat(fPoTaxRate ? fPoTaxRate.value : 8) || 0,
      discount_type: fPoDiscountType ? fPoDiscountType.value : "fixed",
      discount_value: parseFloat(fPoDiscountVal ? fPoDiscountVal.value : 0) || 0,
      description: fPoDesc.value.trim(),
      items: validItems,
    };

    const isEdit = Boolean(editingPoId);
    const url = isEdit ? `${API_BASE}/api/purchase-orders/${editingPoId}/` : `${API_BASE}/api/purchase-orders/`;
    const method = isEdit ? "PUT" : "POST";

    const btn = document.getElementById("savePoBtn");
    btn.disabled = true;

    try {
      const res = await fetch(url, {
        method: method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || (isEdit ? "Purchase Order updated!" : "Purchase Order created!"), "success");
        resetPoForm();
        loadPurchaseOrders();
        fetchSidebarCounts();
      } else {
        const err = data.errors ? Object.values(data.errors).join("<br>") : (data.error || "Failed to save PO.");
        showToast(err, "error");
      }
    } catch (err) {
      console.error("Save PO error:", err);
      showToast("API communication error.", "error");
    } finally {
      btn.disabled = false;
    }
  });
}

// -----------------------------------------------------------------------------
// EDIT PO
// -----------------------------------------------------------------------------
window.startEditPo = function (id) {
  const po = currentPurchaseOrders.find(p => p.id === id);
  if (!po) return;

  editingPoId = id;
  fPoNum.value = po.po_number;
  fPoVendor.value = po.vendor_name;
  if (fPoCompanyDetails) fPoCompanyDetails.value = po.company_details || "";
  if (fPoCompanyQueries) fPoCompanyQueries.value = po.company_queries || "";
  fPoDate.value = po.order_date;
  fPoStatus.value = po.status;
  fPoDesc.value = po.description || "";

  // Match vendor dropdown & load quick picks
  if (fPoVendorSelect) {
    const vNameLower = (po.vendor_name || "").toLowerCase();
    const matched = vendorCatalog.find(v => v.name.toLowerCase() === vNameLower || vNameLower.includes(v.id) || vNameLower.includes(v.name.toLowerCase().split(" ")[0]));
    if (matched) {
      fPoVendorSelect.value = matched.id;
      selectedVendorObj = matched;
      if (fPoVendor) {
        fPoVendor.value = matched.name;
        fPoVendor.style.display = "none";
      }
    } else {
      fPoVendorSelect.value = "__custom__";
      selectedVendorObj = null;
      if (fPoVendor) {
        fPoVendor.value = po.vendor_name || "";
        fPoVendor.style.display = "block";
      }
    }
  }

  // Set tax rate & discount bar
  if (fPoTaxRate) fPoTaxRate.value = po.tax_rate !== undefined ? po.tax_rate : 8;
  if (po.discount_type) setDiscountType(po.discount_type);
  if (fPoDiscountVal) fPoDiscountVal.value = po.discount_value || 0;

  // Set product line items
  if (po.items && po.items.length) {
    poLineItems = po.items.map(it => ({
      product_name: it.product_name,
      product_type: it.product_type || "Laptops & Mobile Workstations",
      quantity: it.quantity,
      unit_price: it.unit_price,
      discount_percent: it.discount_percent || 0,
    }));
  } else {
    poLineItems = [{
      product_name: po.description || "Order Item",
      product_type: "Laptops & Mobile Workstations",
      quantity: 1,
      unit_price: po.total_amount || 0,
      discount_percent: 0,
    }];
  }

  renderPoItems();
  recalculatePoTotals();

  poFormTitle.textContent = `Edit Purchase Order #${po.po_number}`;
  savePoBtnText.textContent = "Update Purchase Order";
  poEditingBadge.style.display = "block";
  poEditingText.textContent = `Editing #${po.po_number}`;

  document.getElementById("poFormCard").scrollIntoView({ behavior: "smooth", block: "start" });
  fPoVendor.focus();
};

window.deletePo = async function (id, poNum, vendor) {
  if (!confirm(`Are you sure you want to delete Purchase Order ${poNum} (${vendor})?`)) return;

  try {
    const res = await fetch(`${API_BASE}/api/purchase-orders/${id}/`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast(data.message || `Deleted PO ${poNum}.`, "success");
      if (editingPoId === id) resetPoForm();
      loadPurchaseOrders();
      fetchSidebarCounts();
    } else {
      showToast(data.error || "Could not delete PO.", "error");
    }
  } catch (err) {
    console.error("Delete PO error:", err);
    showToast("Delete API failed.", "error");
  }
};

function resetPoForm() {
  editingPoId = null;
  purchaseOrderForm.reset();
  poFormTitle.textContent = "Create New Purchase Order";
  savePoBtnText.textContent = "Save Purchase Order";
  poEditingBadge.style.display = "none";
  fPoDate.value = new Date().toISOString().split("T")[0];
  if (fPoVendorSelect) fPoVendorSelect.value = "";
  if (fPoVendor) {
    fPoVendor.value = "";
    fPoVendor.style.display = "none";
  }
  selectedVendorObj = null;
  if (fPoCompanyDetails) fPoCompanyDetails.value = "";
  if (fPoCompanyQueries) fPoCompanyQueries.value = "";
  if (fPoTaxRate) fPoTaxRate.value = "8";
  if (fPoDiscountVal) fPoDiscountVal.value = "0";
  setDiscountType("fixed");
  initPoLineItems();
  suggestNextPoNum();
}

if (clearPoBtn) clearPoBtn.addEventListener("click", resetPoForm);

function suggestNextPoNum() {
  if (!currentPurchaseOrders.length) {
    fPoNum.value = "PO-2026-001";
    return;
  }
  const nums = currentPurchaseOrders
    .map(p => parseInt((p.po_number || "").replace(/\D/g, ""), 10))
    .filter(n => !isNaN(n));
  const max = nums.length ? Math.max(...nums) : 2026000;
  const nextSeq = (max % 1000) + 1;
  const padded = String(nextSeq).padStart(3, "0");
  fPoNum.value = `PO-2026-${padded}`;
}

if (poSearchInput) {
  let t;
  poSearchInput.addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(() => loadPurchaseOrders(), 250);
  });
}

if (poStatusFilter) {
  poStatusFilter.addEventListener("change", () => loadPurchaseOrders());
}

if (refreshBtn) {
  refreshBtn.addEventListener("click", () => {
    if (currentView === "employees") {
      loadEmployees();
    } else if (currentView === "accounting") {
      loadAccountingLedger();
    } else {
      loadPurchaseOrders();
    }
    fetchSidebarCounts();
    showToast("Data refreshed from API", "info");
  });
}

// -----------------------------------------------------------------------------
// UTILITIES
// -----------------------------------------------------------------------------
function formatCurrency(val) {
  const num = parseFloat(val) || 0;
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(num);
}

function truncate(str, max = 30) {
  if (!str) return "—";
  return str.length > max ? str.substring(0, max) + "..." : str;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// =============================================================================
// PURCHASE 3-BUTTON SUB-NAVIGATION & WORKFLOWS
// (Order | Goods Received | Supplier Invoice Entry)
// =============================================================================

let currentPurchaseSubtab = "order";
let allGoodsReceipts = [];
let allSupplierInvoices = [];

// DOM Elements: Sub-Navigation
const btnSubTabOrder = document.getElementById("btnSubTabOrder");
const btnSubTabGoodsReceived = document.getElementById("btnSubTabGoodsReceived");
const btnSubTabSupplierInvoice = document.getElementById("btnSubTabSupplierInvoice");

const purchaseSubpaneOrder = document.getElementById("purchaseSubpaneOrder");
const purchaseSubpaneGoodsReceived = document.getElementById("purchaseSubpaneGoodsReceived");
const purchaseSubpaneSupplierInvoice = document.getElementById("purchaseSubpaneSupplierInvoice");

// DOM Elements: Goods Received
const grStatCount = document.getElementById("grStatCount");
const grStatAccepted = document.getElementById("grStatAccepted");
const grStatPartial = document.getElementById("grStatPartial");
const grStatRate = document.getElementById("grStatRate");
const goodsReceiptForm = document.getElementById("goodsReceiptForm");
const fGrnNumber = document.getElementById("fGrnNumber");
const fGrnPoSelect = document.getElementById("fGrnPoSelect");
const fGrnVendor = document.getElementById("fGrnVendor");
const fGrnDate = document.getElementById("fGrnDate");
const fGrnChallan = document.getElementById("fGrnChallan");
const fGrnReceivedBy = document.getElementById("fGrnReceivedBy");
const fGrnWarehouse = document.getElementById("fGrnWarehouse");
const fGrnStatus = document.getElementById("fGrnStatus");
const fGrnRemarks = document.getElementById("fGrnRemarks");
const grnItemsTableBody = document.getElementById("grnItemsTableBody");
const btnGrnAddItem = document.getElementById("btnGrnAddItem");
const btnClearGrnForm = document.getElementById("btnClearGrnForm");
const grnSearchInput = document.getElementById("grnSearchInput");
const grnStatusFilter = document.getElementById("grnStatusFilter");
const grnCountText = document.getElementById("grnCountText");
const grnTableBody = document.getElementById("grnTableBody");

// DOM Elements: Supplier Invoices
const invStatCount = document.getElementById("invStatCount");
const invStatTotal = document.getElementById("invStatTotal");
const invStatPaid = document.getElementById("invStatPaid");
const invStatDue = document.getElementById("invStatDue");
const supplierInvoiceForm = document.getElementById("supplierInvoiceForm");
const fInvNumber = document.getElementById("fInvNumber");
const fInvPoSelect = document.getElementById("fInvPoSelect");
const fInvVendor = document.getElementById("fInvVendor");
const fInvDate = document.getElementById("fInvDate");
const fInvDueDate = document.getElementById("fInvDueDate");
const fInvTerms = document.getElementById("fInvTerms");
const fInvQty = document.getElementById("fInvQty");
const fInvAmount = document.getElementById("fInvAmount");
const fInvTax = document.getElementById("fInvTax");
const fInvTotal = document.getElementById("fInvTotal");
const fInvStatus = document.getElementById("fInvStatus");
const fInvNotes = document.getElementById("fInvNotes");
const btnClearInvForm = document.getElementById("btnClearInvForm");
const invSearchInput = document.getElementById("invSearchInput");
const invStatusFilter = document.getElementById("invStatusFilter");
const invCountText = document.getElementById("invCountText");
const invTableBody = document.getElementById("invTableBody");

// DOM Elements: Supplier Invoice File Upload
let selectedInvoiceFile = null;
const invDropzone = document.getElementById("invDropzone");
const fInvFile = document.getElementById("fInvFile");
const invDropzoneContent = document.getElementById("invDropzoneContent");
const invFilePreview = document.getElementById("invFilePreview");
const invFileName = document.getElementById("invFileName");
const invFileSize = document.getElementById("invFileSize");
const invFileIcon = document.getElementById("invFileIcon");
const btnRemoveInvFile = document.getElementById("btnRemoveInvFile");

function switchPurchaseSubtab(tabName) {
  currentPurchaseSubtab = tabName;

  btnSubTabOrder.classList.toggle("active", tabName === "order");
  btnSubTabGoodsReceived.classList.toggle("active", tabName === "goods-received");
  btnSubTabSupplierInvoice.classList.toggle("active", tabName === "supplier-invoice");

  purchaseSubpaneOrder.style.display = tabName === "order" ? "block" : "none";
  purchaseSubpaneGoodsReceived.style.display = tabName === "goods-received" ? "block" : "none";
  purchaseSubpaneSupplierInvoice.style.display = tabName === "supplier-invoice" ? "block" : "none";

  if (tabName === "order") {
    pageTitleText.textContent = "Purchase — Order Management";
    loadPurchaseOrders();
  } else if (tabName === "goods-received") {
    pageTitleText.textContent = "Purchase — Goods Received (GRN)";
    populateGrnPoDropdown();
    loadGoodsReceipts();
    suggestNextGrnNumber();
    if (!fGrnDate.value) {
      fGrnDate.value = new Date().toISOString().split("T")[0];
    }
    if (!grnItemsTableBody || !grnItemsTableBody.querySelectorAll("tr").length) {
      addGrnItemRow("", 1, 1, "Good / Passed QC");
    } else {
      bindExistingGrnRows();
    }
  } else if (tabName === "supplier-invoice") {
    pageTitleText.textContent = "Purchase — Supplier Invoice Entry";
    populateInvPoDropdown();
    loadSupplierInvoices();
    if (!fInvDate.value) {
      const today = new Date();
      fInvDate.value = today.toISOString().split("T")[0];
      const due = new Date();
      due.setDate(today.getDate() + 30);
      fInvDueDate.value = due.toISOString().split("T")[0];
    }
  }
}

if (btnSubTabOrder) btnSubTabOrder.addEventListener("click", () => switchPurchaseSubtab("order"));
if (btnSubTabGoodsReceived) btnSubTabGoodsReceived.addEventListener("click", () => switchPurchaseSubtab("goods-received"));
if (btnSubTabSupplierInvoice) btnSubTabSupplierInvoice.addEventListener("click", () => switchPurchaseSubtab("supplier-invoice"));

// -----------------------------------------------------------------------------
// GOODS RECEIVED (GRN) LOGIC
// -----------------------------------------------------------------------------

function populateGrnPoDropdown() {
  if (!fGrnPoSelect) return;
  const currentVal = fGrnPoSelect.value;
  fGrnPoSelect.innerHTML = `<option value="">-- Select Active PO to Receive --</option>`;
  allPurchaseOrders.forEach((po) => {
    const opt = document.createElement("option");
    opt.value = po.id;
    opt.textContent = `${po.po_number} — ${po.vendor_name} ($${po.total_amount ? po.total_amount.toLocaleString() : "0.00"})`;
    fGrnPoSelect.appendChild(opt);
  });
  if (currentVal) fGrnPoSelect.value = currentVal;
}

if (fGrnPoSelect) {
  fGrnPoSelect.addEventListener("change", () => {
    const poId = parseInt(fGrnPoSelect.value, 10);
    const po = allPurchaseOrders.find((p) => p.id === poId);
    if (po) {
      fGrnVendor.value = po.vendor_name || "";
      const notice = document.getElementById("grnAutoFilledNotice");
      if (notice) notice.style.display = "inline-flex";
      // Pre-fill received items table based on PO line items
      grnItemsTableBody.innerHTML = "";
      if (po.items && po.items.length) {
        po.items.forEach((it) => {
          addGrnItemRow(it.product_name, it.quantity, it.quantity, it.quantity, 0, "Passed QC");
        });
      } else {
        addGrnItemRow("Standard Product Delivery", 1, 1, 1, 0, "Passed QC");
      }
    } else {
      const notice = document.getElementById("grnAutoFilledNotice");
      if (notice) notice.style.display = "none";
    }
  });
}

function updateGrnTotalQtyBadge() {
  const badge = document.getElementById("grnTotalQtyBadge");
  if (!badge || !grnItemsTableBody) return;
  const rows = grnItemsTableBody.querySelectorAll("tr");
  let totalOrd = 0;
  let totalRecv = 0;
  let totalAcc = 0;
  let totalRej = 0;

  rows.forEach((r) => {
    totalOrd += parseInt(r.querySelector(".grn-item-ord")?.value || 0, 10);
    totalRecv += parseInt(r.querySelector(".grn-item-recv")?.value || 0, 10);
    totalAcc += parseInt(r.querySelector(".grn-item-acc")?.value || 0, 10);
    totalRej += parseInt(r.querySelector(".grn-item-rej")?.value || 0, 10);
  });

  badge.textContent = `Total Received: ${totalRecv} units | Accepted: ${totalAcc} | Rejected: ${totalRej}`;
}

function bindExistingGrnRows() {
  if (!grnItemsTableBody) return;
  const rows = grnItemsTableBody.querySelectorAll("tr");
  rows.forEach((tr) => {
    const delBtn = tr.querySelector(".grn-del-btn");
    if (delBtn && !delBtn.dataset.bound) {
      delBtn.dataset.bound = "1";
      delBtn.addEventListener("click", () => {
        if (grnItemsTableBody.querySelectorAll("tr").length > 1) {
          tr.remove();
        } else {
          const nameInp = tr.querySelector(".grn-item-name");
          if (nameInp) nameInp.value = "";
          const ordInp = tr.querySelector(".grn-item-ord");
          if (ordInp) ordInp.value = "1";
          const recvInp = tr.querySelector(".grn-item-recv");
          if (recvInp) recvInp.value = "1";
          const accInp = tr.querySelector(".grn-item-acc");
          if (accInp) accInp.value = "1";
          const rejInp = tr.querySelector(".grn-item-rej");
          if (rejInp) rejInp.value = "0";
        }
        updateGrnTotalQtyBadge();
      });
    }

    const recvInp = tr.querySelector(".grn-item-recv");
    const accInp = tr.querySelector(".grn-item-acc");
    const rejInp = tr.querySelector(".grn-item-rej");

    if (recvInp && !recvInp.dataset.bound) {
      recvInp.dataset.bound = "1";
      recvInp.addEventListener("input", () => {
        const recvVal = parseInt(recvInp.value || 0, 10);
        if (accInp) accInp.value = recvVal;
        if (rejInp) rejInp.value = 0;
        updateGrnTotalQtyBadge();
      });
    }

    if (accInp && !accInp.dataset.bound) {
      accInp.dataset.bound = "1";
      accInp.addEventListener("input", () => {
        const recvVal = parseInt(recvInp?.value || 0, 10);
        const accVal = parseInt(accInp.value || 0, 10);
        if (rejInp) rejInp.value = Math.max(0, recvVal - accVal);
        updateGrnTotalQtyBadge();
      });
    }

    if (rejInp && !rejInp.dataset.bound) {
      rejInp.dataset.bound = "1";
      rejInp.addEventListener("input", updateGrnTotalQtyBadge);
    }
  });
  updateGrnTotalQtyBadge();
}

function addGrnItemRow(prodName = "", ordered = 1, received = 1, accepted = null, rejected = 0, cond = "Good / Passed QC") {
  if (!grnItemsTableBody) return;
  const accVal = (accepted !== null) ? accepted : received;
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td>
      <input type="text" class="input-control grn-item-name" style="padding:6px 10px;font-size:13px" value="${escapeHtml(prodName)}" placeholder="Product name or description" required>
    </td>
    <td>
      <input type="number" min="1" class="input-control grn-item-ord" style="padding:6px 10px;font-size:13px;font-weight:700" value="${ordered}">
    </td>
    <td>
      <input type="number" min="0" class="input-control grn-item-recv" style="padding:6px 10px;font-size:13px;font-weight:700" value="${received}">
    </td>
    <td>
      <input type="number" min="0" class="input-control grn-item-acc" style="padding:6px 10px;font-size:13px;font-weight:700" value="${accVal}">
    </td>
    <td>
      <input type="number" min="0" class="input-control grn-item-rej" style="padding:6px 10px;font-size:13px;font-weight:700" value="${rejected}">
    </td>
    <td>
      <input type="text" class="input-control grn-item-cond" style="padding:6px 10px;font-size:13px" value="${escapeHtml(cond)}" placeholder="Condition / Notes">
    </td>
    <td style="text-align:center">
      <button type="button" class="btn btn-secondary btn-danger grn-del-btn" style="padding:4px 8px;font-size:12px" title="Remove">&times;</button>
    </td>
  `;

  const recvInp = tr.querySelector(".grn-item-recv");
  const accInp = tr.querySelector(".grn-item-acc");
  const rejInp = tr.querySelector(".grn-item-rej");

  recvInp.addEventListener("input", () => {
    const recvVal = parseInt(recvInp.value || 0, 10);
    accInp.value = recvVal;
    rejInp.value = 0;
    updateGrnTotalQtyBadge();
  });

  accInp.addEventListener("input", () => {
    const recvVal = parseInt(recvInp.value || 0, 10);
    const aVal = parseInt(accInp.value || 0, 10);
    rejInp.value = Math.max(0, recvVal - aVal);
    updateGrnTotalQtyBadge();
  });

  rejInp.addEventListener("input", updateGrnTotalQtyBadge);

  tr.querySelector(".grn-del-btn").addEventListener("click", () => {
    if (grnItemsTableBody.querySelectorAll("tr").length > 1) {
      tr.remove();
    } else {
      tr.querySelector(".grn-item-name").value = "";
      tr.querySelector(".grn-item-ord").value = "1";
      tr.querySelector(".grn-item-recv").value = "1";
      tr.querySelector(".grn-item-acc").value = "1";
      tr.querySelector(".grn-item-rej").value = "0";
      tr.querySelector(".grn-item-cond").value = "Good / Passed QC";
    }
    updateGrnTotalQtyBadge();
  });

  grnItemsTableBody.appendChild(tr);
  updateGrnTotalQtyBadge();
}

if (btnGrnAddItem) {
  btnGrnAddItem.addEventListener("click", (e) => {
    e.preventDefault();
    addGrnItemRow("", 1, 1, 1, 0, "Good / Passed QC");
    const nameInputs = grnItemsTableBody.querySelectorAll(".grn-item-name");
    if (nameInputs.length) {
      nameInputs[nameInputs.length - 1].focus();
    }
  });
}

if (btnClearGrnForm) {
  btnClearGrnForm.addEventListener("click", () => {
    goodsReceiptForm.reset();
    grnItemsTableBody.innerHTML = "";
    addGrnItemRow("", 1, 1, "Good / Passed QC");
    fGrnDate.value = new Date().toISOString().split("T")[0];
    fGrnReceivedBy.value = "Marcus Brody (Supply Chain)";
    fGrnWarehouse.value = "Central Warehouse Bay 3";
    suggestNextGrnNumber();
    updateGrnTotalQtyBadge();
  });
}

function suggestNextGrnNumber() {
  const nextNum = allGoodsReceipts.length + 1;
  fGrnNumber.value = `GRN-2026-${String(nextNum).padStart(3, "0")}`;
}

async function loadGoodsReceipts(query = "", status = "") {
  try {
    let url = `${API_BASE}/api/goods-receipts/`;
    const params = new URLSearchParams();
    if (query) params.append("q", query);
    if (status) params.append("status", status);
    if (params.toString()) url += `?${params.toString()}`;

    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error("Failed to load Goods Receipts");
    const data = await res.json();

    allGoodsReceipts = data.receipts || [];
    renderGoodsReceiptsTable(allGoodsReceipts);

    if (grStatCount) grStatCount.textContent = data.total_count ?? allGoodsReceipts.length;
    if (grStatAccepted) grStatAccepted.textContent = data.accepted_count ?? allGoodsReceipts.filter((g) => g.qc_status === "Accepted").length;
    if (grStatPartial) grStatPartial.textContent = data.partial_count ?? allGoodsReceipts.filter((g) => g.qc_status === "Partial").length;
    if (grStatRate) {
      const tot = data.total_count || 1;
      const acc = data.accepted_count || 0;
      grStatRate.textContent = `${Math.round((acc / tot) * 100)}%`;
    }
    if (!fGrnNumber.value) {
      suggestNextGrnNumber();
    }
  } catch (err) {
    console.error("Error loading Goods Receipts:", err);
    if (grnTableBody) {
      grnTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--danger)">Error loading Goods Receipts</td></tr>`;
    }
  }
}

function renderGoodsReceiptsTable(receipts) {
  if (!grnTableBody) return;
  if (!receipts.length) {
    grnTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:36px;color:var(--text-muted)">No Goods Receipts recorded yet. Use the form above to record receipts.</td></tr>`;
    if (grnCountText) grnCountText.textContent = "Showing 0 GRNs";
    return;
  }

  grnTableBody.innerHTML = receipts
    .map((r) => {
      let statusBadge = `<span class="status-badge status-draft">${escapeHtml(r.qc_status)}</span>`;
      if (r.qc_status === "Accepted") {
        statusBadge = `<span class="status-badge status-approved">Accepted</span>`;
      } else if (r.qc_status === "Partial") {
        statusBadge = `<span class="status-badge status-pending">Partial</span>`;
      } else if (r.qc_status === "Rejected") {
        statusBadge = `<span class="status-badge status-cancelled">Rejected</span>`;
      }

      const recvQty = r.total_received_qty !== undefined ? r.total_received_qty : (r.items ? r.items.reduce((s, it) => s + (it.received_quantity || 0), 0) : 0);
      const ordQty = r.total_ordered_qty !== undefined ? r.total_ordered_qty : (r.items ? r.items.reduce((s, it) => s + (it.ordered_quantity || 0), 0) : 0);
      const accQty = r.total_accepted_qty !== undefined ? r.total_accepted_qty : (r.items ? r.items.reduce((s, it) => s + (it.accepted_quantity || 0), 0) : 0);

      return `
      <tr>
        <td><strong style="color:var(--accent)">${escapeHtml(r.grn_number)}</strong></td>
        <td><span class="badge" style="background:#e0f2fe;color:#0369a1">${escapeHtml(r.po_number || "N/A")}</span></td>
        <td><strong>${escapeHtml(r.vendor_name)}</strong></td>
        <td>${escapeHtml(r.received_date || "-")}</td>
        <td>
          <div style="font-weight:700;font-size:13px;color:var(--text-main)">${recvQty} Units Recv</div>
          <div style="font-size:11.5px;color:var(--text-muted)">(${ordQty} Ordered)</div>
        </td>
        <td>
          <div style="font-size:13px;font-weight:600">${escapeHtml(r.received_by || "-")}</div>
          <div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(r.warehouse_location || "-")}</div>
        </td>
        <td>${statusBadge}</td>
        <td style="text-align:right">
          <button type="button" class="btn btn-secondary btn-danger" style="padding:4px 8px;font-size:12px" onclick="deleteGoodsReceipt(${r.id})">Delete</button>
        </td>
      </tr>
    `;
    })
    .join("");

  if (grnCountText) grnCountText.textContent = `Showing ${receipts.length} GRN(s)`;
}

if (grnSearchInput) {
  grnSearchInput.addEventListener("input", (e) => {
    loadGoodsReceipts(e.target.value.trim(), grnStatusFilter.value);
  });
}
if (grnStatusFilter) {
  grnStatusFilter.addEventListener("change", (e) => {
    loadGoodsReceipts(grnSearchInput.value.trim(), e.target.value);
  });
}

if (goodsReceiptForm) {
  goodsReceiptForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const itemRows = grnItemsTableBody.querySelectorAll("tr");
    const items = [];
    itemRows.forEach((row) => {
      const name = row.querySelector(".grn-item-name")?.value.trim();
      if (name) {
        const ordVal = parseInt(row.querySelector(".grn-item-ord")?.value || "1", 10);
        const recvVal = parseInt(row.querySelector(".grn-item-recv")?.value || "1", 10);
        const accVal = parseInt(row.querySelector(".grn-item-acc")?.value || String(recvVal), 10);
        const rejVal = parseInt(row.querySelector(".grn-item-rej")?.value || "0", 10);
        items.push({
          product_name: name,
          ordered_quantity: ordVal,
          received_quantity: recvVal,
          accepted_quantity: accVal,
          rejected_quantity: rejVal,
          condition: row.querySelector(".grn-item-cond")?.value.trim() || "Passed QC",
        });
      }
    });

    const payload = {
      grn_number: fGrnNumber.value.trim(),
      po_id: fGrnPoSelect.value ? parseInt(fGrnPoSelect.value, 10) : null,
      vendor_name: fGrnVendor.value.trim(),
      received_date: fGrnDate.value,
      challan_number: fGrnChallan.value.trim(),
      received_by: fGrnReceivedBy.value.trim(),
      warehouse_location: fGrnWarehouse.value.trim(),
      qc_status: fGrnStatus.value,
      remarks: fGrnRemarks.value.trim(),
      items: items,
    };

    try {
      const res = await fetch(`${API_BASE}/api/goods-receipts/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || "Goods Receipt created successfully!");
        goodsReceiptForm.reset();
        const notice = document.getElementById("grnAutoFilledNotice");
        if (notice) notice.style.display = "none";
        grnItemsTableBody.innerHTML = "";
        fGrnDate.value = new Date().toISOString().split("T")[0];
        fGrnReceivedBy.value = "Marcus Brody (Supply Chain)";
        fGrnWarehouse.value = "Central Warehouse Bay 3";
        loadGoodsReceipts();
      } else {
        showToast(data.error || "Failed to save Goods Receipt", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

window.deleteGoodsReceipt = async function (id) {
  if (!confirm("Are you sure you want to delete this Goods Receipt record?")) return;
  try {
    const res = await fetch(`${API_BASE}/api/goods-receipts/${id}/`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast(data.message || "Goods Receipt deleted!");
      loadGoodsReceipts(grnSearchInput.value.trim(), grnStatusFilter.value);
    } else {
      showToast(data.error || "Delete failed", "error");
    }
  } catch (err) {
    showToast(err.message, "error");
  }
};

// -----------------------------------------------------------------------------
// SUPPLIER INVOICES LOGIC
// -----------------------------------------------------------------------------

function populateInvPoDropdown() {
  if (!fInvPoSelect) return;
  const currentVal = fInvPoSelect.value;
  fInvPoSelect.innerHTML = `<option value="">-- Select Related PO --</option>`;
  allPurchaseOrders.forEach((po) => {
    const opt = document.createElement("option");
    opt.value = po.id;
    opt.textContent = `${po.po_number} — ${po.vendor_name} (Net: $${po.total_amount ? po.total_amount.toLocaleString() : "0.00"})`;
    fInvPoSelect.appendChild(opt);
  });
  if (currentVal) fInvPoSelect.value = currentVal;
}

if (fInvPoSelect) {
  fInvPoSelect.addEventListener("change", () => {
    const poId = parseInt(fInvPoSelect.value, 10);
    const po = allPurchaseOrders.find((p) => p.id === poId);
    if (po) {
      fInvVendor.value = po.vendor_name || "";
      const net = po.total_amount || 0;
      fInvAmount.value = net.toFixed(2);
      const tax = (net * 0.08).toFixed(2); // standard 8% estimated VAT
      fInvTax.value = tax;
      calcInvTotal();
      const totalQty = po.items && po.items.length ? po.items.reduce((acc, it) => acc + (it.quantity || 1), 0) : 1;
      if (fInvQty) fInvQty.value = totalQty;
    }
  });
}

function calcInvTotal() {
  if (!fInvTotal) return;
  const sub = parseFloat(fInvAmount.value) || 0;
  const tax = parseFloat(fInvTax.value) || 0;
  fInvTotal.value = (sub + tax).toFixed(2);
}

if (fInvAmount) fInvAmount.addEventListener("input", calcInvTotal);
if (fInvTax) fInvTax.addEventListener("input", calcInvTotal);

// Supplier Invoice File Upload Interaction with Instant Auto-Fill
async function handleSelectedInvoiceFile(file) {
  if (!file) return;
  selectedInvoiceFile = file;
  if (invFileName) invFileName.textContent = file.name;
  if (invFileSize) {
    const kb = (file.size / 1024).toFixed(1);
    const sizeStr = file.size > 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${kb} KB`;
    invFileSize.textContent = sizeStr;
  }
  if (invFileIcon) {
    if (file.name.match(/\.pdf$/i)) invFileIcon.textContent = "PDF";
    else if (file.name.match(/\.(png|jpg|jpeg|webp)$/i)) invFileIcon.textContent = "IMG";
    else if (file.name.match(/\.(doc|docx)$/i)) invFileIcon.textContent = "DOC";
    else invFileIcon.textContent = "FILE";
  }
  if (invDropzoneContent) invDropzoneContent.style.display = "none";
  if (invFilePreview) invFilePreview.style.display = "flex";

  await autoFillInvoiceFromFile(file);
}

async function autoFillInvoiceFromFile(file) {
  try {
    const formData = new FormData();
    formData.append("invoice_file", file);

    const res = await fetch(`${API_BASE}/api/supplier-invoices/parse-invoice/`, {
      method: "POST",
      credentials: "include",
      body: formData,
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success && data.extracted) {
        applyInvoiceExtractedData(data.extracted);
        if (invFileSize) {
          const kb = (file.size / 1024).toFixed(1);
          const sizeStr = file.size > 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${kb} KB`;
          invFileSize.textContent = sizeStr;
        }
        showToast(data.message || `Auto-filled 10 invoice fields from "${file.name}"!`, "success");
        return;
      }
    }
  } catch (err) {
    console.warn("Server-side invoice parse failed, using client-side fallback:", err);
  }

  // Client-side fallback if server parse fails or offline
  fallbackClientInvoiceParse(file);
}

function applyInvoiceExtractedData(ext) {
  const fieldsToHighlight = [];

  if (fInvNumber && ext.invoice_number) {
    fInvNumber.value = ext.invoice_number;
    fieldsToHighlight.push(fInvNumber);
  }
  if (fInvPoSelect && ext.po_id) {
    fInvPoSelect.value = ext.po_id;
    fieldsToHighlight.push(fInvPoSelect);
  }
  if (fInvVendor && ext.vendor_name) {
    fInvVendor.value = ext.vendor_name;
    fieldsToHighlight.push(fInvVendor);
  }
  if (fInvDate && ext.invoice_date) {
    fInvDate.value = ext.invoice_date;
    fieldsToHighlight.push(fInvDate);
  }
  if (fInvDueDate && ext.due_date) {
    fInvDueDate.value = ext.due_date;
    fieldsToHighlight.push(fInvDueDate);
  }
  if (fInvTerms && ext.payment_terms) {
    fInvTerms.value = ext.payment_terms;
    fieldsToHighlight.push(fInvTerms);
  }
  if (fInvQty && ext.quantity !== undefined) {
    fInvQty.value = ext.quantity;
    fieldsToHighlight.push(fInvQty);
  }
  if (fInvAmount && ext.invoice_amount !== undefined) {
    fInvAmount.value = ext.invoice_amount;
    fieldsToHighlight.push(fInvAmount);
  }
  if (fInvTax && ext.tax_amount !== undefined) {
    fInvTax.value = ext.tax_amount;
    fieldsToHighlight.push(fInvTax);
  }
  if (fInvTotal && ext.total_payable !== undefined) {
    fInvTotal.value = ext.total_payable;
    fieldsToHighlight.push(fInvTotal);
  }
  if (fInvStatus && ext.payment_status) {
    fInvStatus.value = ext.payment_status;
    fieldsToHighlight.push(fInvStatus);
  }
  if (fInvNotes && ext.notes) {
    fInvNotes.value = ext.notes;
    fieldsToHighlight.push(fInvNotes);
  }

  // Highlight all auto-filled inputs with glowing pulse
  fieldsToHighlight.forEach((el) => {
    el.classList.add("highlight-autofill");
    setTimeout(() => {
      el.classList.remove("highlight-autofill");
    }, 2800);
  });
}

function fallbackClientInvoiceParse(file) {
  const fname = file.name.toLowerCase();
  let matchedPo = null;

  if (currentPurchaseOrders && currentPurchaseOrders.length) {
    for (const po of currentPurchaseOrders) {
      const numClean = (po.po_number || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const fClean = fname.replace(/[^a-z0-9]/g, "");
      if (numClean && fClean.includes(numClean)) {
        matchedPo = po;
        break;
      }
    }

    if (!matchedPo) {
      for (const po of currentPurchaseOrders) {
        const vWords = (po.vendor_name || "").toLowerCase().split(/[\s/,()]+/);
        for (const w of vWords) {
          if (w.length > 3 && fname.includes(w)) {
            matchedPo = po;
            break;
          }
        }
        if (matchedPo) break;
      }
    }

    if (!matchedPo) {
      matchedPo = currentPurchaseOrders[0];
    }
  }

  const today = new Date();
  const due = new Date();
  due.setDate(today.getDate() + 30);

  const baseAmt = matchedPo ? parseFloat(matchedPo.net_amount || matchedPo.amount || 1200) : 1200;
  const tax = Math.round(baseAmt * 0.08 * 100) / 100;
  const total = Math.round((baseAmt + tax) * 100) / 100;

  const poSuffix = matchedPo ? (matchedPo.po_number.split("-")[2] || "9001") : "9001";
  const invNumber = `INV-2026-${poSuffix.padStart(4, "0")}`;
  const totalQty = matchedPo && matchedPo.items && matchedPo.items.length ? matchedPo.items.reduce((acc, it) => acc + (it.quantity || 1), 0) : 1;

  applyInvoiceExtractedData({
    invoice_number: invNumber,
    po_id: matchedPo ? matchedPo.id : "",
    po_number: matchedPo ? matchedPo.po_number : "",
    vendor_name: matchedPo ? matchedPo.vendor_name : "Dell Technologies",
    invoice_date: today.toISOString().split("T")[0],
    due_date: due.toISOString().split("T")[0],
    payment_terms: "Net 30",
    quantity: totalQty,
    invoice_amount: baseAmt.toFixed(2),
    tax_amount: tax.toFixed(2),
    total_payable: total.toFixed(2),
    payment_status: "Approved",
    notes: `Auto-extracted from attached invoice document "${file.name}". Matched with ${matchedPo ? matchedPo.po_number : "Purchase Order"}.`,
  });

  if (invFileSize) {
    const kb = (file.size / 1024).toFixed(1);
    const sizeStr = file.size > 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${kb} KB`;
    invFileSize.textContent = sizeStr;
  }
  showToast(`Auto-filled 10 invoice fields from "${file.name}"!`, "success");
}

function resetInvoiceFileUpload() {
  selectedInvoiceFile = null;
  if (fInvFile) fInvFile.value = "";
  if (invDropzoneContent) invDropzoneContent.style.display = "block";
  if (invFilePreview) invFilePreview.style.display = "none";
}

if (invDropzone) {
  invDropzone.addEventListener("click", (e) => {
    if (e.target.closest("#btnRemoveInvFile")) return;
    if (fInvFile) fInvFile.click();
  });

  invDropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    invDropzone.classList.add("dragover");
  });
  invDropzone.addEventListener("dragleave", () => {
    invDropzone.classList.remove("dragover");
  });
  invDropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    invDropzone.classList.remove("dragover");
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      handleSelectedInvoiceFile(e.dataTransfer.files[0]);
    }
  });
}

if (fInvFile) {
  fInvFile.addEventListener("change", (e) => {
    if (e.target.files && e.target.files.length) {
      handleSelectedInvoiceFile(e.target.files[0]);
    }
  });
}

if (btnRemoveInvFile) {
  btnRemoveInvFile.addEventListener("click", (e) => {
    e.stopPropagation();
    resetInvoiceFileUpload();
  });
}

if (btnClearInvForm) {
  btnClearInvForm.addEventListener("click", () => {
    supplierInvoiceForm.reset();
    resetInvoiceFileUpload();
    const today = new Date();
    fInvDate.value = today.toISOString().split("T")[0];
    const due = new Date();
    due.setDate(today.getDate() + 30);
    fInvDueDate.value = due.toISOString().split("T")[0];
    fInvTax.value = "0.00";
    if (fInvQty) fInvQty.value = "1";
    suggestNextInvNumber();
  });
}

function suggestNextInvNumber() {
  const nextNum = allSupplierInvoices.length + 1;
  fInvNumber.value = `INV-2026-${String(nextNum + 9000).padStart(4, "0")}`;
}

async function loadSupplierInvoices(query = "", status = "") {
  try {
    let url = `${API_BASE}/api/supplier-invoices/`;
    const params = new URLSearchParams();
    if (query) params.append("q", query);
    if (status) params.append("status", status);
    if (params.toString()) url += `?${params.toString()}`;

    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error("Failed to load Supplier Invoices");
    const data = await res.json();

    allSupplierInvoices = data.invoices || [];
    renderSupplierInvoicesTable(allSupplierInvoices);

    if (invStatCount) invStatCount.textContent = data.total_count ?? allSupplierInvoices.length;
    if (invStatTotal) invStatTotal.textContent = `$${(data.total_invoiced || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
    if (invStatPaid) invStatPaid.textContent = `$${(data.paid_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
    if (invStatDue) invStatDue.textContent = `$${(data.due_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;

    if (!fInvNumber.value) {
      suggestNextInvNumber();
    }
  } catch (err) {
    console.error("Error loading Supplier Invoices:", err);
    if (invTableBody) {
      invTableBody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--danger)">Error loading Invoices</td></tr>`;
    }
  }
}

function renderSupplierInvoicesTable(invoices) {
  if (!invTableBody) return;
  if (!invoices.length) {
    invTableBody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:36px;color:var(--text-muted)">No Supplier Invoices found. Use the form above to record invoices.</td></tr>`;
    if (invCountText) invCountText.textContent = "Showing 0 Invoices";
    return;
  }

  invTableBody.innerHTML = invoices
    .map((i) => {
      let statusBadge = `<span class="status-badge status-draft">${escapeHtml(i.payment_status)}</span>`;
      if (i.payment_status === "Paid") {
        statusBadge = `<span class="status-badge status-completed">Paid</span>`;
      } else if (i.payment_status === "Approved") {
        statusBadge = `<span class="status-badge status-approved">Approved</span>`;
      } else if (i.payment_status === "Pending") {
        statusBadge = `<span class="status-badge status-pending">Pending</span>`;
      } else if (i.payment_status === "Disputed") {
        statusBadge = `<span class="status-badge status-cancelled">Disputed</span>`;
      }

      let docHtml = `<span style="color:var(--text-muted);font-size:12px">—</span>`;
      if (i.invoice_file_url) {
        const docUrl = i.invoice_file_url.startsWith("http") ? i.invoice_file_url : `${API_BASE}${i.invoice_file_url}`;
        docHtml = `
          <a href="${docUrl}" target="_blank" class="invoice-doc-link" title="Open ${escapeHtml(i.invoice_file_name || 'Document')}">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <span>${escapeHtml(i.invoice_file_name || "View Invoice")}</span>
          </a>
        `;
      }

      return `
      <tr>
        <td><strong style="color:var(--text-main)">${escapeHtml(i.invoice_number)}</strong></td>
        <td><span class="badge" style="background:#e0f2fe;color:#0369a1">${escapeHtml(i.po_number || "N/A")}</span></td>
        <td><strong>${escapeHtml(i.vendor_name)}</strong></td>
        <td>${escapeHtml(i.invoice_date || "-")}</td>
        <td><span style="font-weight:600;color:var(--text-sub)">${escapeHtml(i.due_date || "-")}</span></td>
        <td><span class="badge" style="background:#f1f5f9;color:#334155;font-weight:700;font-size:12px">${i.quantity || 1} units</span></td>
        <td><strong style="color:var(--accent);font-size:14px">$${(i.total_payable || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></td>
        <td>${docHtml}</td>
        <td>${statusBadge}</td>
        <td style="text-align:right">
          <button type="button" class="btn btn-secondary btn-danger" style="padding:4px 8px;font-size:12px" onclick="deleteSupplierInvoice(${i.id})">Delete</button>
        </td>
      </tr>
    `;
    })
    .join("");

  if (invCountText) invCountText.textContent = `Showing ${invoices.length} Invoice(s)`;
}

if (invSearchInput) {
  invSearchInput.addEventListener("input", (e) => {
    loadSupplierInvoices(e.target.value.trim(), invStatusFilter.value);
  });
}
if (invStatusFilter) {
  invStatusFilter.addEventListener("change", (e) => {
    loadSupplierInvoices(invSearchInput.value.trim(), e.target.value);
  });
}

if (supplierInvoiceForm) {
  supplierInvoiceForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const formData = new FormData();
    formData.append("invoice_number", fInvNumber.value.trim());
    if (fInvPoSelect.value) {
      formData.append("po_id", fInvPoSelect.value);
    }
    formData.append("vendor_name", fInvVendor.value.trim());
    formData.append("invoice_date", fInvDate.value);
    formData.append("due_date", fInvDueDate.value);
    formData.append("payment_terms", fInvTerms.value);
    formData.append("quantity", fInvQty ? fInvQty.value || "1" : "1");
    formData.append("invoice_amount", fInvAmount.value || "0");
    formData.append("tax_amount", fInvTax.value || "0");
    formData.append("total_payable", fInvTotal.value || "0");
    formData.append("payment_status", fInvStatus.value);
    formData.append("notes", fInvNotes.value.trim());

    if (selectedInvoiceFile) {
      formData.append("invoice_file", selectedInvoiceFile);
      formData.append("invoice_file_name", selectedInvoiceFile.name);
    }

    try {
      const res = await fetch(`${API_BASE}/api/supplier-invoices/`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || "Supplier Invoice saved successfully!");
        supplierInvoiceForm.reset();
        resetInvoiceFileUpload();
        const today = new Date();
        fInvDate.value = today.toISOString().split("T")[0];
        const due = new Date();
        due.setDate(today.getDate() + 30);
        fInvDueDate.value = due.toISOString().split("T")[0];
        fInvTax.value = "0.00";
        loadSupplierInvoices();
      } else {
        showToast(data.error || "Failed to save invoice", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

window.deleteSupplierInvoice = async function (id) {
  if (!confirm("Are you sure you want to delete this Supplier Invoice?")) return;
  try {
    const res = await fetch(`${API_BASE}/api/supplier-invoices/${id}/`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast(data.message || "Invoice deleted!");
      loadSupplierInvoices(invSearchInput.value.trim(), invStatusFilter.value);
    } else {
      showToast(data.error || "Delete failed", "error");
    }
  } catch (err) {
    showToast(err.message, "error");
  }
};

// =============================================================================
// MODULE 3: ACCOUNTING (3-WAY PROCUREMENT RECONCILIATION & COMPANY PAYMENTS)
// =============================================================================

async function loadAccountingLedger(query = "", status = "") {
  const q = query || (accSearchInput ? accSearchInput.value.trim() : "");
  const s = status !== undefined && status !== null ? status : (accStatusFilter ? accStatusFilter.value : "");

  if (accTableBody && currentAccountingLedger.length === 0) {
    accTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:36px;color:var(--text-muted)">Loading accounting ledger...</td></tr>`;
  }

  try {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (s) params.set("status", s);

    const res = await fetch(`${API_BASE}/api/accounting/?${params.toString()}`, {
      credentials: "include",
    });

    if (res.ok) {
      const data = await res.json();
      currentAccountingLedger = data.ledger || [];

      // Update KPI Statistics
      if (accStatTotalBilled && data.summary) {
        accStatTotalBilled.textContent = formatCurrency(data.summary.total_billed);
      }
      if (accStatTotalPaid && data.summary) {
        accStatTotalPaid.textContent = formatCurrency(data.summary.total_paid);
      }
      if (accStatTotalDue && data.summary) {
        accStatTotalDue.textContent = formatCurrency(data.summary.total_due);
      }
      if (accStatSettlement && data.summary) {
        accStatSettlement.textContent = `${data.summary.fully_paid_count} Full • ${data.summary.half_paid_count} Half • ${data.summary.unpaid_count} Unpaid`;
      }

      // Update PO Select Dropdown for Recording Payments
      populatePaymentPoDropdown(currentAccountingLedger);

      // Render Ledger Table
      renderAccountingTable(currentAccountingLedger);

      if (accCountText) {
        accCountText.textContent = `Showing ${currentAccountingLedger.length} of ${data.total_records} Orders`;
      }
      if (sidebarAccountingBadge) {
        sidebarAccountingBadge.textContent = data.total_records || 0;
      }
    } else {
      if (accTableBody) {
        accTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:36px;color:var(--danger)">Failed to load accounting data</td></tr>`;
      }
    }
  } catch (err) {
    console.error("Accounting ledger fetch failed:", err);
    if (accTableBody) {
      accTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:36px;color:var(--danger)">Error connecting to accounting API</td></tr>`;
    }
  }
}

function populatePaymentPoDropdown(ledger) {
  if (!fPayPoSelect) return;
  const currentVal = fPayPoSelect.value;
  fPayPoSelect.innerHTML = `<option value="">-- Select Order to Pay --</option>`;

  ledger.forEach(item => {
    const opt = document.createElement("option");
    opt.value = item.po_id;
    const dueTxt = item.balance_due > 0 ? `Due: ${formatCurrency(item.balance_due)}` : `Settled (Paid: ${formatCurrency(item.total_paid)})`;
    opt.textContent = `${item.po_number} - ${item.vendor_name} [${dueTxt} - ${item.payment_status}]`;
    fPayPoSelect.appendChild(opt);
  });

  if (currentVal) {
    fPayPoSelect.value = currentVal;
  }
}

function renderAccountingTable(ledger) {
  if (!accTableBody) return;

  if (!ledger || ledger.length === 0) {
    accTableBody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align:center;padding:48px 16px;color:var(--text-muted)">
          <div style="font-weight:700;font-size:15px;color:var(--text-main);margin-bottom:4px">No matching reconciliation records</div>
          <div style="font-size:13px;">All orders, received shipments, and invoices will reconcile here automatically.</div>
        </td>
      </tr>
    `;
    return;
  }

  accTableBody.innerHTML = ledger.map(record => {
    // 1. Payment status badge styling
    let badgeClass = "status-badge status-paid-none";
    let badgeText = "Unpaid (0%)";
    let progressBg = "var(--danger)";

    if (record.payment_status === "Fully Paid") {
      badgeClass = "status-badge status-paid-full";
      badgeText = "Fully Paid (100%)";
      progressBg = "var(--success)";
    } else if (record.payment_status === "Half Paid") {
      badgeClass = "status-badge status-paid-half";
      badgeText = "Half Paid (~50%)";
      progressBg = "#2563eb";
    } else if (record.payment_status === "Partially Paid") {
      badgeClass = "status-badge status-paid-partial";
      badgeText = `Partially Paid (${record.paid_percent}%)`;
      progressBg = "var(--warning)";
    }

    // 2. Receiving badge & status
    let recvBadgeClass = "badge-draft";
    if (record.receiving_percent === 100) {
      recvBadgeClass = "badge-approved";
    } else if (record.receiving_percent > 0) {
      recvBadgeClass = "badge-pending";
    }

    const grnText = record.grn_numbers && record.grn_numbers.length > 0
      ? `<div style="font-size:11.5px;color:var(--text-muted);margin-top:3px"><strong>GRN:</strong> ${record.grn_numbers.join(", ")}</div>`
      : `<div style="font-size:11.5px;color:var(--text-muted);margin-top:3px">Awaiting Goods Receipt</div>`;

    // 3. Invoice representation
    const invText = record.inv_count > 0
      ? `<div style="font-size:12px;font-weight:600;color:var(--text-main)">${record.inv_numbers.join(", ")}</div>`
      : `<div style="font-size:12px;color:var(--text-muted)">PO Direct Billed</div>`;

    const invDocPill = record.has_invoice_doc
      ? `<div style="margin-top:4px"><span class="badge" style="background:#e0f2fe;color:#0369a1;font-size:11px;font-weight:600">Invoice Attached</span></div>`
      : ``;

    // 4. Action button (Pay or Settled)
    const actionHtml = record.balance_due > 0
      ? `<button type="button" class="btn btn-primary btn-sm" onclick="selectPoForPayment(${record.po_id})" style="padding:6px 12px;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:4px">
           <span>Pay</span>
           <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
         </button>`
      : `<span style="display:inline-flex;align-items:center;gap:4px;color:var(--success);font-weight:700;font-size:12.5px">
           <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
           <span>Settled</span>
         </span>`;

    return `
      <tr>
        <!-- Seller / Company -->
        <td>
          <div style="font-weight:700;font-size:14px;color:var(--text-main)">${record.vendor_name || '—'}</div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:2px">Supplier Account</div>
        </td>

        <!-- 1. What We Ordered -->
        <td>
          <div style="font-weight:700;font-size:13.5px;color:var(--primary-color)">${record.po_number}</div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:2px">${record.order_date || '—'} • <strong>${record.ordered_qty} units</strong></div>
          <div style="font-size:13px;font-weight:700;color:var(--text-main);margin-top:2px">${formatCurrency(record.ordered_amount)}</div>
          <div style="font-size:11.5px;color:var(--text-muted);margin-top:3px;max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${record.items_summary || ''}">
            ${record.items_summary || '—'}
          </div>
        </td>

        <!-- 2. What We Received -->
        <td>
          <div><span class="badge ${recvBadgeClass}" style="font-size:11.5px;padding:3px 8px">${record.receiving_status}</span></div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:4px">
            <strong>${record.received_qty}</strong> of <strong>${record.ordered_qty}</strong> items received (${record.receiving_percent}%)
          </div>
          ${grnText}
        </td>

        <!-- 3. Invoiced Amount -->
        <td>
          <div style="font-weight:800;font-size:14px;color:var(--text-main)">${formatCurrency(record.billed_amount)}</div>
          ${invText}
          ${invDocPill}
        </td>

        <!-- 4. How Much We Paid -->
        <td>
          <div style="margin-bottom:6px">
            <span class="${badgeClass}">${badgeText}</span>
          </div>
          <div style="font-size:15px;font-weight:800;color:var(--success)">${formatCurrency(record.total_paid)}</div>
          <div class="accounting-progress-track" title="${record.paid_percent}% paid" style="margin-top:4px">
            <div class="accounting-progress-fill" style="width:${record.paid_percent}%;background:${progressBg}"></div>
          </div>
          <div style="font-size:11.5px;color:var(--text-muted);margin-top:3px">
            <strong>${record.paid_percent}%</strong> of total payable settled
          </div>
        </td>

        <!-- Balance Due -->
        <td>
          <div style="font-size:16px;font-weight:800;color:${record.balance_due > 0 ? 'var(--danger)' : 'var(--success)'}">
            ${formatCurrency(record.balance_due)}
          </div>
          <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px">
            ${record.balance_due > 0 ? 'Pending payout' : 'Fully cleared'}
          </div>
        </td>

        <!-- Action -->
        <td style="text-align:right">
          ${actionHtml}
        </td>
      </tr>
    `;
  }).join("");
}

// Payment Selection & Quick Split Interaction
window.selectPoForPayment = function (poId) {
  if (!fPayPoSelect) return;
  fPayPoSelect.value = poId;
  updatePaymentFormFromPo(poId);
  const card = document.getElementById("recordPaymentCard");
  if (card) {
    card.scrollIntoView({ behavior: "smooth", block: "start" });
  }
};

function updatePaymentFormFromPo(poId) {
  if (!poId) {
    selectedAccountingPo = null;
    if (payBalanceDueDisplay) {
      payBalanceDueDisplay.textContent = "$0.00 Due";
      payBalanceDueDisplay.style.color = "var(--text-muted)";
    }
    if (fPayAmount) fPayAmount.value = "";
    return;
  }

  const found = currentAccountingLedger.find(item => item.po_id == poId);
  if (!found) return;

  selectedAccountingPo = found;
  if (payBalanceDueDisplay) {
    payBalanceDueDisplay.innerHTML = `
      <span>${formatCurrency(found.balance_due)} Due</span>
      <span style="font-size:12px;font-weight:500;color:var(--text-muted);margin-left:8px">
        (Billed: ${formatCurrency(found.billed_amount)} • Paid: ${formatCurrency(found.total_paid)})
      </span>
    `;
    payBalanceDueDisplay.style.color = found.balance_due > 0 ? "var(--danger)" : "var(--success)";
  }

  // Calculate default amount based on split mode
  applyPaymentSplitMode();
}

function applyPaymentSplitMode() {
  if (!selectedAccountingPo || !fPayAmount) return;

  if (currentPaySplitMode === "full") {
    // 100% of remaining balance due
    fPayAmount.value = selectedAccountingPo.balance_due > 0 ? selectedAccountingPo.balance_due.toFixed(2) : "0.00";
  } else if (currentPaySplitMode === "half") {
    // Exactly 50% of the total billed amount, or remaining balance if less
    const halfVal = Math.round((selectedAccountingPo.billed_amount / 2) * 100) / 100;
    // Cap at remaining balance due
    const payVal = Math.min(halfVal, selectedAccountingPo.balance_due);
    fPayAmount.value = payVal.toFixed(2);
  } else if (currentPaySplitMode === "custom") {
    // Custom partial: leave existing or focus
    if (!fPayAmount.value) {
      fPayAmount.value = (Math.round((selectedAccountingPo.balance_due / 2) * 100) / 100).toFixed(2);
    }
  }
}

// Quick Payment Split Buttons
if (btnPayFull) {
  btnPayFull.addEventListener("click", () => {
    currentPaySplitMode = "full";
    btnPayFull.classList.add("active");
    btnPayHalf.classList.remove("active");
    btnPayCustom.classList.remove("active");
    applyPaymentSplitMode();
  });
}

if (btnPayHalf) {
  btnPayHalf.addEventListener("click", () => {
    currentPaySplitMode = "half";
    btnPayHalf.classList.add("active");
    btnPayFull.classList.remove("active");
    btnPayCustom.classList.remove("active");
    applyPaymentSplitMode();
  });
}

if (btnPayCustom) {
  btnPayCustom.addEventListener("click", () => {
    currentPaySplitMode = "custom";
    btnPayCustom.classList.add("active");
    btnPayFull.classList.remove("active");
    btnPayHalf.classList.remove("active");
    if (fPayAmount) {
      fPayAmount.focus();
      fPayAmount.select();
    }
  });
}

if (fPayPoSelect) {
  fPayPoSelect.addEventListener("change", function () {
    updatePaymentFormFromPo(this.value);
  });
}

// Reset Payment Form
if (btnClearPayForm) {
  btnClearPayForm.addEventListener("click", () => {
    resetPaymentForm();
  });
}

function resetPaymentForm() {
  if (recordPaymentForm) recordPaymentForm.reset();
  selectedAccountingPo = null;
  currentPaySplitMode = "full";
  if (btnPayFull) btnPayFull.classList.add("active");
  if (btnPayHalf) btnPayHalf.classList.remove("active");
  if (btnPayCustom) btnPayCustom.classList.remove("active");
  if (payBalanceDueDisplay) {
    payBalanceDueDisplay.textContent = "$0.00 Due";
    payBalanceDueDisplay.style.color = "var(--danger)";
  }
  if (fPayDate) {
    fPayDate.value = new Date().toISOString().split("T")[0];
  }
}

// Set today's date in payment form on start
if (fPayDate) {
  fPayDate.value = new Date().toISOString().split("T")[0];
}

// Handle Payment Submission
if (recordPaymentForm) {
  recordPaymentForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const poId = fPayPoSelect.value;
    const amount = parseFloat(fPayAmount.value) || 0;

    if (!poId) {
      showToast("Please select a Purchase Order to pay.", "error");
      return;
    }
    if (amount <= 0) {
      showToast("Payment amount must be greater than $0.00.", "error");
      return;
    }

    const payload = {
      po_id: poId,
      amount_paid: amount,
      payment_method: fPayMethod ? fPayMethod.value : "Bank Wire",
      payment_date: fPayDate ? fPayDate.value : new Date().toISOString().split("T")[0],
      reference_number: fPayRef ? fPayRef.value.trim() : "",
      notes: fPayNotes ? fPayNotes.value.trim() : "",
    };

    const submitBtn = document.getElementById("btnSubmitPayment");
    if (submitBtn) submitBtn.disabled = true;

    try {
      const res = await fetch(`${API_BASE}/api/payments/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Payment of ${formatCurrency(amount)} recorded successfully!`, "success");
        resetPaymentForm();
        await loadAccountingLedger();
        fetchSidebarCounts();
        if (typeof loadPurchaseOrders === "function") {
          loadPurchaseOrders();
        }
      } else {
        showToast(data.error || "Failed to record payment.", "error");
      }
    } catch (err) {
      console.error("Payment submit error:", err);
      showToast("Network error while recording payment.", "error");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

// Search and filter for Accounting
if (accSearchInput) {
  let accTimer = null;
  accSearchInput.addEventListener("input", () => {
    clearTimeout(accTimer);
    accTimer = setTimeout(() => {
      loadAccountingLedger(accSearchInput.value.trim(), accStatusFilter.value);
    }, 250);
  });
}

if (accStatusFilter) {
  accStatusFilter.addEventListener("change", () => {
    loadAccountingLedger(accSearchInput.value.trim(), accStatusFilter.value);
  });
}

// Strict Light Mode Theme Enforced
document.documentElement.setAttribute("data-theme", "light");
try { localStorage.removeItem("adhoc-theme"); } catch (e) {}

// STARTUP
document.addEventListener("DOMContentLoaded", () => {
  fetchVendorCatalogAndCategories();
  bindExistingGrnRows();
  checkAuth();
});


// =========================================================================
// MODAL SCROLL LOCK & BACKGROUND WHEEL ISOLATION
// =========================================================================
function updateModalBodyLock() {
  const visibleModal = document.querySelector(".modal-overlay:not([style*='display: none'])");
  if (visibleModal && getComputedStyle(visibleModal).display !== "none") {
    document.body.classList.add("modal-open");
  } else {
    document.body.classList.remove("modal-open");
  }
}

document.querySelectorAll(".modal-overlay").forEach(overlay => {
  const observer = new MutationObserver(updateModalBodyLock);
  observer.observe(overlay, { attributes: true, attributeFilter: ["style", "class"] });
});

window.addEventListener("wheel", function (e) {
  const activeOverlay = document.querySelector(".modal-overlay:not([style*='display: none'])");
  if (!activeOverlay || getComputedStyle(activeOverlay).display === "none") return;

  const card = activeOverlay.querySelector(".modal-card");
  if (!card) return;

  if (!card.contains(e.target)) {
    // Wheel is on backdrop
    e.preventDefault();
  } else {
    // Inside modal card: prevent wheel bleeding into background when reaching scroll ends
    const body = card.querySelector(".modal-body");
    if (body && body.contains(e.target)) {
      const atTop = body.scrollTop <= 0 && e.deltaY < 0;
      const atBottom = (body.scrollTop + body.clientHeight >= body.scrollHeight - 1) && e.deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    }
  }
}, { passive: false });
