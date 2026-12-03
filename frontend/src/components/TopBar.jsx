import React, { useEffect, useRef, useState } from "react";
import { ROLE_LABELS, getRoleCode } from "../utils/api";

export default function TopBar({
  pageTitle,
  currentUser,
  notifications,
  unreadCount,
  onMarkAllRead,
  onNotificationClick,
  onRefreshNotifs,
  onRefreshPage,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const wrapperRef = useRef(null);
  const roleCode = getRoleCode(currentUser);
  const roleLabel = currentUser ? ROLE_LABELS[roleCode] || roleCode : "Authenticated";
  const showNotifs = currentUser && roleCode !== "ADMIN_LITE";

  useEffect(() => {
    function handleOutsideClick(e) {
      if (drawerOpen && wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setDrawerOpen(false);
      }
    }
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, [drawerOpen]);

  function toggleDrawer(e) {
    e.stopPropagation();
    const next = !drawerOpen;
    setDrawerOpen(next);
    if (next && onRefreshNotifs) {
      onRefreshNotifs();
    }
  }

  return (
    <header className="top-bar">
      <div className="top-bar-title" id="pageTitle">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
        </svg>
        <span id="pageTitleText">{pageTitle}</span>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div
          id="userRoleBadge"
          className="badge"
          style={{
            background: "#eff6ff",
            color: "#1e40af",
            padding: "6px 12px",
            fontSize: 12,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span
            style={{
              display: "inline-block",
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "#2563eb",
            }}
          />
          <span id="userRoleBadgeText">Role: {roleLabel}</span>
        </div>

        {showNotifs && (
          <div className="notif-wrapper" id="notifWrapper" ref={wrapperRef}>
            <button
              type="button"
              className="notif-bell-btn"
              id="notifBellBtn"
              title="Workflow Notifications"
              onClick={toggleDrawer}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <span>Alerts</span>
              {unreadCount > 0 && (
                <span className="notif-badge-count" id="notifUnreadBadge">
                  {unreadCount}
                </span>
              )}
            </button>

            {drawerOpen && (
              <div className="notif-drawer" id="notifDrawer" style={{ display: "flex" }}>
                <div className="notif-drawer-hdr">
                  <strong style={{ fontSize: 13.5, color: "#0f172a" }}>Procurement Notifications</strong>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    id="btnMarkAllNotifRead"
                    style={{ padding: "3px 9px", fontSize: 11.5 }}
                    onClick={onMarkAllRead}
                  >
                    Mark all read
                  </button>
                </div>
                <div className="notif-list" id="notifDrawerList">
                  {!notifications.length ? (
                    <div
                      style={{
                        padding: 22,
                        textAlign: "center",
                        color: "var(--text-muted)",
                        fontSize: 12.5,
                      }}
                    >
                      No workflow notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`notif-item ${n.is_read ? "" : "unread"}`}
                        onClick={() => {
                          setDrawerOpen(false);
                          onNotificationClick(n);
                        }}
                      >
                        <div className="notif-item-title">{n.title}</div>
                        <div className="notif-item-msg">{n.message}</div>
                        <div className="notif-item-meta">
                          <span>{n.pr_number || "Procurement"}</span>
                          <span>{n.created_at}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <button type="button" className="btn btn-secondary" id="refreshBtn" onClick={onRefreshPage}>
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
          </svg>
          <span>Refresh</span>
        </button>
      </div>
    </header>
  );
}
