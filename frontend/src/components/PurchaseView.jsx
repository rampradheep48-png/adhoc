import React, { useCallback, useEffect, useState } from "react";
import { API_BASE } from "../utils/api";
import PurchaseOrderTab from "./purchase/PurchaseOrderTab";
import GoodsReceivedTab from "./purchase/GoodsReceivedTab";
import SupplierInvoiceTab from "./purchase/SupplierInvoiceTab";

export default function PurchaseView({
  active,
  subtab,
  onSubtabChange,
  vendorCatalog,
  refreshTrigger,
  showToast,
}) {
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [totalAll, setTotalAll] = useState(0);
  const [totalSpend, setTotalSpend] = useState(0);
  const [nextPoNumber, setNextPoNumber] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const loadPurchaseOrders = useCallback(
    async (q = searchQuery, st = statusFilter) => {
      setLoading(true);
      setLoadError("");
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (st) params.set("status", st);
        const qs = params.toString();
        const res = await fetch(`${API_BASE}/api/purchase-orders/${qs ? `?${qs}` : ""}`, {
          credentials: "include",
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setPurchaseOrders(data.purchase_orders || []);
          setTotalAll(data.total_all ?? (data.purchase_orders || []).length);
          setTotalSpend(data.total_spend || 0);
          setNextPoNumber(data.next_po_number || "");
        } else {
          setLoadError(`Failed to load POs: ${data.error || "Error"}`);
        }
      } catch (err) {
        console.error("PO load error:", err);
        setLoadError("API connection error.");
      } finally {
        setLoading(false);
      }
    },
    [searchQuery, statusFilter]
  );

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      loadPurchaseOrders(searchQuery, statusFilter);
    }, 200);
    return () => clearTimeout(timer);
  }, [active, searchQuery, statusFilter, refreshTrigger, loadPurchaseOrders]);

  if (!active) return null;

  return (
    <main className="main-content screen-view active" id="viewPurchaseOrders">
      <div className="purchase-subnav-container">
        <div className="purchase-subnav-buttons">
          <button
            type="button"
            className={`btn-purchase-sub ${subtab === "order" ? "active" : ""}`}
            id="btnSubTabOrder"
            onClick={() => onSubtabChange("order")}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>
            <span>Order</span>
          </button>
          <button
            type="button"
            className={`btn-purchase-sub ${subtab === "goods-received" ? "active" : ""}`}
            id="btnSubTabGoodsReceived"
            onClick={() => onSubtabChange("goods-received")}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="21 8 21 21 3 21 3 8" />
              <rect x="1" y="3" width="22" height="5" />
              <line x1="10" y1="12" x2="14" y2="12" />
            </svg>
            <span>Goods Received</span>
          </button>
          <button
            type="button"
            className={`btn-purchase-sub ${subtab === "supplier-invoice" ? "active" : ""}`}
            id="btnSubTabSupplierInvoice"
            onClick={() => onSubtabChange("supplier-invoice")}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="10" x2="16" y2="10" />
              <line x1="8" y1="14" x2="12" y2="14" />
            </svg>
            <span>Supplier Invoice Entry</span>
          </button>
        </div>
      </div>

      {subtab === "order" && (
        <PurchaseOrderTab
          purchaseOrders={purchaseOrders}
          nextPoNumber={nextPoNumber}
          totalAll={totalAll}
          totalSpend={totalSpend}
          loading={loading}
          loadError={loadError}
          vendorCatalog={vendorCatalog}
          searchQuery={searchQuery}
          statusFilter={statusFilter}
          onSearchChange={setSearchQuery}
          onStatusFilterChange={setStatusFilter}
          onReload={() => loadPurchaseOrders(searchQuery, statusFilter)}
          showToast={showToast}
        />
      )}

      <GoodsReceivedTab
        active={subtab === "goods-received"}
        allPurchaseOrders={purchaseOrders}
        refreshTrigger={refreshTrigger}
        showToast={showToast}
      />

      <SupplierInvoiceTab
        active={subtab === "supplier-invoice"}
        allPurchaseOrders={purchaseOrders}
        refreshTrigger={refreshTrigger}
        showToast={showToast}
      />
    </main>
  );
}
