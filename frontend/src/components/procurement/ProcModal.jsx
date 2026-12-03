import React, { useEffect, useRef } from "react";

export default function ProcModal({
  open,
  badge = "PROCUREMENT ACTION",
  title,
  subtitle = "",
  wide = true,
  onClose,
  children,
  footer,
}) {
  const bodyRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add("modal-open");
    document.body.style.overflow = "hidden";
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    function handleKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.classList.remove("modal-open");
      document.body.style.overflow = "";
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay"
      id="procModalOverlay"
      style={{ display: "flex" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card proc-modal-wide"
        id="procModalCard"
        style={{
          maxWidth: wide ? 940 : 620,
          width: "95vw",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div className="modal-header">
          <div>
            <span
              className="badge"
              id="procModalBadge"
              style={{
                background: "#dbeafe",
                color: "#1e40af",
                marginBottom: 6,
                display: "inline-block",
              }}
            >
              {badge}
            </span>
            <h3 id="procModalTitle" style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              {title || "Details"}
            </h3>
            {subtitle && (
              <p id="procModalSubtitle" style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                {subtitle}
              </p>
            )}
          </div>
          <button type="button" className="btn-icon" id="btnCloseProcModal" title="Close" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div
          ref={bodyRef}
          className="modal-body"
          id="procModalBody"
          style={{
            maxHeight: "calc(90vh - 130px)",
            overflowY: "auto",
            overscrollBehavior: "contain",
            WebkitOverflowScrolling: "touch",
          }}
        >
          {children}
        </div>
        <div className="modal-footer" id="procModalFooter">
          {footer || (
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
