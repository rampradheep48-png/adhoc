import React from "react";
import { ROLE_LABELS, getRoleCode } from "../utils/api";

export default function Sidebar({
  currentView,
  onSwitchView,
  currentUser,
  onLogout,
  showToast,
  onOpenProcPopup,
  procPopupOpen = false,
}) {
  const roleCode = getRoleCode(currentUser);
  const isAdminLite = roleCode === "ADMIN_LITE";
  const isAdmin = roleCode === "ADMIN";
  const canDashboard = ["ADMIN", "ADMIN_LITE", "HOD", "PROCUREMENT_HEAD", "ACCOUNTANT", "FINANCE"].includes(roleCode);
  const canEmployees = ["ADMIN", "ADMIN_LITE"].includes(roleCode);
  const canVendors = ["ADMIN", "ADMIN_LITE", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"].includes(roleCode);
  const canAccounting = ["ADMIN", "ADMIN_LITE", "ACCOUNTANT", "FINANCE"].includes(roleCode);
  const roleLabel = currentUser ? ROLE_LABELS[roleCode] || roleCode : "Authorized Access";
  const usernameText = currentUser ? `@${currentUser.username}` : "employee";
  const avatarLetter = currentUser ? (currentUser.username || "E")[0].toUpperCase() : "E";

  function handleProcurementClick(e) {
    if (isAdminLite) {
      e.preventDefault();
      showToast(
        "Access Denied: Procurement Management requires an authorized Procurement role or Admin.",
        "error"
      );
      return;
    }
    if (onOpenProcPopup) {
      onOpenProcPopup(null);
      return;
    }
    onSwitchView("procurement");
  }

  return (
    <aside className="sidebar" id="sidebar">
      <div className="sidebar-header">
        <div className="brand-badge">A</div>
        <div>
          <div className="brand-title">Adhoc</div>
          <div className="brand-sub">Enterprise Hub</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        <div className="nav-section-label">Main Modules</div>

        {canDashboard && (
          <button
            type="button"
            className={`nav-link-btn ${currentView === "dashboard" ? "active" : ""}`}
            id="navDashboardBtn"
            onClick={() => onSwitchView("dashboard")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="9" />
              <rect x="14" y="3" width="7" height="5" />
              <rect x="14" y="12" width="7" height="9" />
              <rect x="3" y="16" width="7" height="5" />
            </svg>
            <span>Dashboard &amp; Reports</span>
          </button>
        )}

        {canEmployees && (
          <button
            type="button"
            className={`nav-link-btn ${currentView === "employees" ? "active" : ""}`}
            id="navEmployeesBtn"
            onClick={() => onSwitchView("employees")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span>Employee Master</span>
          </button>
        )}

        {canVendors && (
          <button
            type="button"
            className={`nav-link-btn ${currentView === "vendors" ? "active" : ""}`}
            id="navVendorMasterBtn"
            onClick={() => onSwitchView("vendors")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 21h18" />
              <path d="M5 21V7l8-4v18" />
              <path d="M19 21V11l-6-4" />
              <path d="M9 9h.01" />
              <path d="M9 13h.01" />
              <path d="M9 17h.01" />
            </svg>
            <span>Vendor Master</span>
          </button>
        )}

        {isAdminLite && (
          <button
            type="button"
            className={`nav-link-btn ${currentView === "po" ? "active" : ""}`}
            id="navPoBtn"
            onClick={() => onSwitchView("po")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="3" width="20" height="14" rx="2" />
              <line x1="8" y1="21" x2="16" y2="21" />
              <line x1="12" y1="17" x2="12" y2="21" />
            </svg>
            <span>Purchase</span>
          </button>
        )}

        {canAccounting && (
          <button
            type="button"
            className={`nav-link-btn ${currentView === "accounting" ? "active" : ""}`}
            id="navAccountingBtn"
            onClick={() => onSwitchView("accounting")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              <line x1="9" y1="7" x2="15" y2="7" />
              <line x1="9" y1="11" x2="15" y2="11" />
            </svg>
            <span>Accounting</span>
          </button>
        )}

        {!isAdminLite && (
          <button
            type="button"
            className={`nav-link-btn ${currentView === "procurement" || procPopupOpen ? "active" : ""}`}
            id="navProcurementBtn"
            title={isAdmin ? "Full Enterprise Procurement Access" : "Role-Scoped Procurement Workspace"}
            onClick={handleProcurementClick}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="12 2 2 7 12 12 22 7 12 2" />
              <polyline points="2 17 12 22 22 17" />
              <polyline points="2 12 12 17 22 12" />
            </svg>
            <span>Procurement</span>
          </button>
        )}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-user-card">
          <div className="user-avatar-sq" id="userAvatar">
            {avatarLetter}
          </div>
          <div>
            <div className="user-meta-name" id="userNameText">
              {usernameText}
            </div>
            <div className="user-meta-role">{roleLabel}</div>
          </div>
        </div>

        <div className="sidebar-actions-row">
          <button
            type="button"
            className="btn btn-secondary btn-danger"
            id="logoutBtn"
            style={{ width: "100%", justifyContent: "center", padding: "6px 12px", fontSize: 12.5 }}
            title="Sign out"
            onClick={onLogout}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
