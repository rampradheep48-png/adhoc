import React, { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE, apiFetch, getRoleCode } from "./utils/api";
import ToastContainer from "./components/ToastContainer";
import LoginScreen from "./components/LoginScreen";
import Sidebar from "./components/Sidebar";
import TopBar from "./components/TopBar";
import EmployeesView from "./components/EmployeesView";
import VendorMasterView from "./components/VendorMasterView";
import DashboardView from "./components/DashboardView";
import PurchaseView from "./components/PurchaseView";
import AccountingView from "./components/AccountingView";
import ProcurementView, { PROCUREMENT_TABS, ProcurementPopupModal } from "./components/ProcurementView";

const HASH_MAP = {
  dashboard: "dashboard",
  employees: "employees",
  vendors: "vendor-master",
  po: "purchase-orders",
  accounting: "accounting",
  procurement: "procurement",
};

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [showLogin, setShowLogin] = useState(false);
  const [currentView, setCurrentView] = useState("dashboard");
  const [purchaseSubtab, setPurchaseSubtab] = useState("order");
  const [vendorCatalog, setVendorCatalog] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [requestedProcTab, setRequestedProcTab] = useState(null);
  const [procPopupOpen, setProcPopupOpen] = useState(false);
  const [procPopupStep, setProcPopupStep] = useState(null);
  const [procDashboard, setProcDashboard] = useState(null);
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  const showToast = useCallback((message, type = "success") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type, closing: false }]);
    setTimeout(() => {
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, closing: true } : t)));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 300);
    }, 3500);
  }, []);

  const loadNotifications = useCallback(async (userOverride) => {
    const user = userOverride || currentUserRef.current;
    const role = getRoleCode(user);
    if (!user || role === "ADMIN_LITE" || role === "ANONYMOUS") return;
    try {
      const data = await apiFetch("/api/procurement/notifications/");
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch (e) {
      // ignore background notification errors
    }
  }, []);

  const switchView = useCallback(
    (target, userOverride = null) => {
      const u = userOverride || currentUserRef.current;
      const rCode = getRoleCode(u);
      if (target === "procurement" && (rCode === "ADMIN_LITE" || u?.role === "admin_lite")) {
        showToast(
          "Access Denied: Full Procurement Management is blocked for Admin Lite accounts. Admin Lite only accesses Employee Master, Purchase, and Accounting.",
          "error"
        );
        setCurrentView("employees");
        window.location.hash = "employees";
        return;
      }
      if (target === "po" && rCode !== "ADMIN_LITE") {
        showToast("Access Denied: Purchase module is only available for Admin Lite accounts.", "error");
        const fallback = rCode !== "ADMIN" && rCode !== "ANONYMOUS" ? "procurement" : "employees";
        setCurrentView(fallback);
        window.location.hash = HASH_MAP[fallback] || "employees";
        return;
      }
      if (target === "employees" && !["ADMIN", "ADMIN_LITE"].includes(rCode)) {
        showToast("Access Denied: Employee Master is restricted to Administrators.", "error");
        setCurrentView("procurement");
        window.location.hash = "procurement";
        return;
      }
      if (target === "accounting" && !["ADMIN", "ADMIN_LITE", "ACCOUNTANT", "FINANCE"].includes(rCode)) {
        showToast("Access Denied: Accounting is restricted to Accountants and Administrators.", "error");
        setCurrentView("procurement");
        window.location.hash = "procurement";
        return;
      }
      if (target === "vendors" && !["ADMIN", "ADMIN_LITE", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"].includes(rCode)) {
        showToast("Access Denied: Vendor Master is restricted to Procurement & Admin roles.", "error");
        setCurrentView("procurement");
        window.location.hash = "procurement";
        return;
      }
      setCurrentView(target);
      if (HASH_MAP[target] && !(target === "procurement" && window.location.hash.startsWith("#procurement/"))) {
        window.location.hash = HASH_MAP[target];
      }
    },
    [showToast]
  );

  const openProcPopup = useCallback(
    async (initialStep = null, userOverride = null) => {
      const u = userOverride || currentUserRef.current;
      const rCode = getRoleCode(u);
      if (rCode === "ADMIN_LITE" || u?.role === "admin_lite") {
        showToast(
          "Access Denied: Full Procurement Management is blocked for Admin Lite accounts. Admin Lite only accesses Employee Master, Purchase, and Accounting.",
          "error"
        );
        return;
      }
      if (rCode === "ANONYMOUS") return;
      setProcPopupStep(initialStep || null);
      setProcPopupOpen(true);
      try {
        const dash = await apiFetch("/api/procurement/dashboard/");
        setProcDashboard(dash);
      } catch (e) {}
    },
    [showToast]
  );

  const handleSelectProcScreen = useCallback(
    (stepId, subId = null) => {
      setProcPopupOpen(false);
      setRequestedProcTab(subId ? `${stepId}:${subId}` : stepId);
      window.location.hash = subId ? `procurement/${stepId}/${subId}` : `procurement/${stepId}`;
      switchView("procurement");
    },
    [switchView]
  );

  const handleAuthenticatedUser = useCallback(
    (user) => {
      setCurrentUser(user);
      setShowLogin(false);
      const rCode = getRoleCode(user);
      const hash = window.location.hash;
      if (hash.startsWith("#procurement/") && rCode !== "ADMIN_LITE") {
        switchView("procurement", user);
      } else if ((hash === "#procurement" || hash === "#purchase-order") && rCode !== "ADMIN_LITE") {
        switchView("procurement", user);
        openProcPopup(null, user);
      } else if (hash === "#accounting" && ["ADMIN", "ADMIN_LITE", "ACCOUNTANT", "FINANCE"].includes(rCode)) {
        switchView("accounting", user);
      } else if (hash === "#employees" && ["ADMIN", "ADMIN_LITE"].includes(rCode)) {
        switchView("employees", user);
      } else if (hash === "#vendor-master" && ["ADMIN", "ADMIN_LITE", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"].includes(rCode)) {
        switchView("vendors", user);
      } else if (hash === "#purchase-orders" && rCode === "ADMIN_LITE") {
        switchView("po", user);
      } else if (!["ADMIN", "ADMIN_LITE"].includes(rCode)) {
        switchView("procurement", user);
        openProcPopup(null, user);
      } else {
        switchView("dashboard", user);
      }
      loadNotifications(user);
    },
    [switchView, loadNotifications, openProcPopup]
  );

  const handleAuthRef = useRef(handleAuthenticatedUser);
  handleAuthRef.current = handleAuthenticatedUser;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", "light");
    try {
      localStorage.removeItem("adhoc-theme");
    } catch (e) {}

    Promise.all([
      fetch(`${API_BASE}/api/vendors/`).then((r) => (r.ok ? r.json() : null)),
      fetch(`${API_BASE}/api/product-categories/`).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([vData]) => {
        if (vData?.vendors) setVendorCatalog(vData.vendors);
      })
      .catch((err) => console.error("Vendor/Categories fetch error:", err));

    fetch(`${API_BASE}/api/auth/user/`, { method: "GET", credentials: "include" })
      .then(async (res) => {
        if (!res.ok) {
          setShowLogin(true);
          return;
        }
        const data = await res.json();
        if (data.authenticated && data.user) {
          handleAuthRef.current(data.user);
        } else {
          setShowLogin(true);
        }
      })
      .catch((err) => {
        console.error("Auth check failed:", err);
        setShowLogin(true);
      });
  }, []);

  async function handleLogout() {
    try {
      await fetch(`${API_BASE}/api/auth/logout/`, {
        method: "POST",
        credentials: "include",
      });
      showToast("Signed out successfully.", "info");
    } catch (err) {
      console.warn("Logout error:", err);
    }
    setProcPopupOpen(false);
    setCurrentUser(null);
    setShowLogin(true);
  }

  async function handleMarkAllRead() {
    try {
      await apiFetch("/api/procurement/notifications/mark-read/", {
        method: "POST",
        body: JSON.stringify({}),
      });
      loadNotifications();
    } catch (e) {}
  }

  async function handleNotificationClick(n) {
    const alias = {
      officer: "rfq",
      hod_pr: "hod",
      proc_approval: "procapproval",
      final_hod: "finalhod",
      po: "requisitions",
    };
    const scr = alias[n.target_screen] || n.target_screen;
    try {
      await apiFetch("/api/procurement/notifications/mark-read/", {
        method: "POST",
        body: JSON.stringify({ notification_id: n.id }),
      });
    } catch (e) {}
    const rCode = getRoleCode(currentUser);
    const allowed = PROCUREMENT_TABS.some(
      (t) => t.id === scr && t.roles.includes(rCode)
    );
    setProcPopupOpen(false);
    if (allowed) setRequestedProcTab(scr);
    switchView("procurement");
    loadNotifications();
  }

  const pageTitle = (() => {
    if (currentView === "dashboard") return "Dashboard & Reports";
    if (currentView === "employees") return "Employee Master Screen";
    if (currentView === "vendors") return "Vendor Master Screen";
    if (currentView === "accounting") return "Accounting — 3-Way Reconciliation & Company Payments";
    if (currentView === "procurement") return "Enterprise Procurement Management";
    if (currentView === "po") {
      if (purchaseSubtab === "goods-received") return "Purchase — Goods Received (GRN)";
      if (purchaseSubtab === "supplier-invoice") return "Purchase — Supplier Invoice Entry";
      return "Purchase — Order Management";
    }
    return "Dashboard & Reports";
  })();

  return (
    <>
      <LoginScreen
        visible={showLogin}
        onLoginSuccess={handleAuthenticatedUser}
        showToast={showToast}
      />

      <div className="app-layout" id="appShell">
        <Sidebar
          currentView={currentView}
          onSwitchView={(target) => {
            setProcPopupOpen(false);
            if (target === "procurement" && window.location.hash.startsWith("#procurement/")) {
              window.location.hash = "procurement";
            }
            switchView(target);
          }}
          onOpenProcPopup={(stepId = null) => openProcPopup(stepId)}
          procPopupOpen={procPopupOpen}
          currentUser={currentUser}
          onLogout={handleLogout}
          showToast={showToast}
        />

        <div className="main-wrapper">
          <TopBar
            pageTitle={pageTitle}
            currentUser={currentUser}
            notifications={notifications}
            unreadCount={unreadCount}
            onMarkAllRead={handleMarkAllRead}
            onNotificationClick={handleNotificationClick}
            onRefreshNotifs={() => loadNotifications()}
            onRefreshPage={() => {
              setRefreshTrigger((n) => n + 1);
              showToast("Data refreshed from API", "info");
            }}
          />

          <DashboardView
            active={currentView === "dashboard"}
            currentUser={currentUser}
            refreshTrigger={refreshTrigger}
            onSwitchView={(target) => switchView(target)}
          />

          <EmployeesView
            active={currentView === "employees"}
            refreshTrigger={refreshTrigger}
            showToast={showToast}
          />

          <VendorMasterView
            active={currentView === "vendors"}
            refreshTrigger={refreshTrigger}
            showToast={showToast}
          />

          <PurchaseView
            active={currentView === "po" && getRoleCode(currentUser) === "ADMIN_LITE"}
            subtab={purchaseSubtab}
            onSubtabChange={setPurchaseSubtab}
            vendorCatalog={vendorCatalog}
            refreshTrigger={refreshTrigger}
            showToast={showToast}
          />

          <AccountingView
            active={currentView === "accounting"}
            refreshTrigger={refreshTrigger}
            showToast={showToast}
          />

          <ProcurementView
            active={currentView === "procurement"}
            currentUser={currentUser}
            requestedTab={requestedProcTab}
            onClearRequestedTab={() => setRequestedProcTab(null)}
            refreshTrigger={refreshTrigger}
            onRefreshNotifs={loadNotifications}
            onOpenProcPopup={(stepId = null) => openProcPopup(stepId)}
            onDashboardLoaded={setProcDashboard}
            showToast={showToast}
          />
        </div>
      </div>

      <ProcurementPopupModal
        open={procPopupOpen}
        currentUser={currentUser}
        initialStep={procPopupStep}
        dashboard={procDashboard}
        onClose={() => setProcPopupOpen(false)}
        onSelectScreen={handleSelectProcScreen}
      />

      <ToastContainer toasts={toasts} />
    </>
  );
}
