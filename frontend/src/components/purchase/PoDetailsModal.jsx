import React, { useEffect } from "react";
import { formatCurrency } from "../../utils/api";

export default function PoDetailsModal({ po, onClose, onEdit }) {
  useEffect(() => {
    if (!po) return;
    document.body.classList.add("modal-open");
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("modal-open");
      document.removeEventListener("keydown", onKey);
    };
  }, [po, onClose]);

  if (!po) return null;

  const items = po.items || [];
  const amountBeforeTax = po.amount_before_tax || po.subtotal_amount || po.total_amount;
  const taxRate = po.tax_rate !== undefined ? po.tax_rate : 8;
  const taxAmount = po.tax_amount || 0;
  const amountAfterTax = po.amount_after_tax || (amountBeforeTax || 0) + taxAmount;

  return (
    <div
      className="modal-overlay"
      id="poDetailsModal"
      style={{ display: "flex" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <span className={`badge ${po.status}`} id="modalPoBadge" style={{ marginBottom: 6, display: "inline-block" }}>
              {String(po.status || "").toUpperCase()}
            </span>
            <h3 id="modalPoNumber" style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              {po.po_number} — {po.vendor_name}
            </h3>
          </div>
          <button type="button" className="btn-icon" id="closeModalBtn" title="Close" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="modal-body" id="modalPoBody">
          <div className="modal-section">
            <div className="modal-section-title">Supplier / Seller Information</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 12 }}>
              <div className="modal-info-box">
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 4 }}>
                  Seller / Vendor Name
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)" }}>{po.vendor_name}</div>
                <div style={{ marginTop: 6, fontSize: 12.5, color: "var(--text-sub)" }}>
                  Order Date: <strong>{po.order_date}</strong>
                </div>
              </div>
              <div className="modal-info-box">
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 4 }}>
                  PO Number &amp; Status
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--accent)" }}>{po.po_number}</div>
                <div style={{ marginTop: 6, fontSize: 12.5, color: "var(--text-sub)" }}>
                  Status: <strong>{po.status}</strong>
                </div>
              </div>
            </div>

            {po.company_details && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 4 }}>
                  Registered Company Details
                </div>
                <div className="modal-info-box">{po.company_details}</div>
              </div>
            )}

            {po.company_queries && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 4 }}>
                  Queries / Notes About Company
                </div>
                <div className="modal-info-box" style={{ borderLeft: "3px solid var(--accent)" }}>
                  {po.company_queries}
                </div>
              </div>
            )}
          </div>

          <div className="modal-section">
            <div className="modal-section-title">Ordered Product Details ({items.length} Products)</div>
            <div style={{ border: "1px solid var(--border-color)", borderRadius: "var(--radius-md)", overflow: "hidden", marginBottom: 12 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead style={{ background: "var(--bg-main)", borderBottom: "1px solid var(--border-color)", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", fontSize: 11 }}>
                  <tr>
                    <th style={{ padding: "8px 10px", textAlign: "center" }}>#</th>
                    <th style={{ padding: "8px 10px", textAlign: "left" }}>Product Name</th>
                    <th style={{ padding: "8px 10px", textAlign: "left" }}>Type / Category</th>
                    <th style={{ padding: "8px 10px", textAlign: "center" }}>Qty</th>
                    <th style={{ padding: "8px 10px", textAlign: "right" }}>Price</th>
                    <th style={{ padding: "8px 10px", textAlign: "center" }}>Disc</th>
                    <th style={{ padding: "8px 10px", textAlign: "right" }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length ? (
                    items.map((it, idx) => (
                      <tr key={idx}>
                        <td style={{ padding: "8px 10px", textAlign: "center", fontWeight: 600 }}>{idx + 1}</td>
                        <td style={{ padding: "8px 10px", fontWeight: 600 }}>{it.product_name}</td>
                        <td style={{ padding: "8px 10px", color: "var(--text-muted)" }}>{it.product_type || "—"}</td>
                        <td style={{ padding: "8px 10px", textAlign: "center" }}>{it.quantity}</td>
                        <td style={{ padding: "8px 10px", textAlign: "right" }}>{formatCurrency(it.unit_price)}</td>
                        <td style={{ padding: "8px 10px", textAlign: "center" }}>
                          {it.discount_percent > 0 ? `${it.discount_percent}%` : "—"}
                        </td>
                        <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 700 }}>
                          {formatCurrency(it.line_total)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} style={{ textAlign: "center", padding: 16, color: "var(--text-muted)" }}>
                        No itemized products recorded.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="modal-section">
            <div className="modal-section-title">Purchase Financial Summary</div>
            <div className="po-calc-summary" style={{ background: "var(--bg-main)" }}>
              <div className="calc-row">
                <span className="calc-label">1. Amount Before Tax:</span>
                <span className="calc-val" style={{ fontWeight: 700 }}>
                  {formatCurrency(amountBeforeTax)}
                </span>
              </div>
              <div className="calc-row calc-tax-row" style={{ marginTop: 2 }}>
                <span className="calc-label">2. Tax / VAT ({taxRate}%):</span>
                <span className="calc-val" style={{ color: "var(--accent)", fontWeight: 700 }}>
                  +{formatCurrency(taxAmount)}
                </span>
              </div>
              <div
                className="calc-row"
                style={{
                  background: "rgba(37,99,235,0.05)",
                  padding: "6px 10px",
                  borderRadius: 6,
                  margin: "6px 0",
                  border: "1px dashed rgba(37,99,235,0.25)",
                }}
              >
                <span className="calc-label" style={{ fontWeight: 700, color: "var(--text-main)" }}>
                  3. Amount After Tax:
                </span>
                <span className="calc-val" style={{ fontWeight: 800, color: "var(--text-main)" }}>
                  {formatCurrency(amountAfterTax)}
                </span>
              </div>
              <div className="calc-row calc-discount-row">
                <span className="calc-label">
                  4. Discount ({po.discount_type === "percent" ? `${po.discount_value}%` : "Fixed"}):
                </span>
                <span className="calc-val text-success" style={{ fontWeight: 700 }}>
                  -{formatCurrency(po.discount_amount || 0)}
                </span>
              </div>
              <div className="calc-divider" />
              <div className="calc-row calc-net-row">
                <div>
                  <span className="calc-net-label">5. Net Amount</span>
                  <span className="calc-net-subtext">Whole Purchase Product Total</span>
                </div>
                <span className="calc-net-val">{formatCurrency(po.total_amount)}</span>
              </div>
            </div>
          </div>

          {po.description && (
            <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 10 }}>
              <strong>Remarks:</strong> {po.description}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" id="modalCloseActionBtn" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            id="modalEditActionBtn"
            onClick={() => {
              onClose();
              onEdit(po);
            }}
          >
            Edit Purchase Order
          </button>
        </div>
      </div>
    </div>
  );
}
