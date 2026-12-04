import React, { useCallback, useEffect, useMemo, useState } from "react";
import { API_BASE } from "../../utils/api";

const DEFAULT_GRN_ROW = {
  product_name: "",
  ordered_quantity: 1,
  received_quantity: 1,
  accepted_quantity: 1,
  rejected_quantity: 0,
  condition: "Good / Passed QC",
};

export default function GoodsReceivedTab({ active, allPurchaseOrders, refreshTrigger, showToast }) {
  const todayStr = new Date().toISOString().split("T")[0];

  const [receipts, setReceipts] = useState([]);
  const [stats, setStats] = useState({ total: 0, accepted: 0, partial: 0, rate: "100%" });
  const [loadError, setLoadError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [grnNumber, setGrnNumber] = useState("");
  const [poId, setPoId] = useState("");
  const [vendorName, setVendorName] = useState("");
  const [receivedDate, setReceivedDate] = useState(todayStr);
  const [challanNumber, setChallanNumber] = useState("");
  const [receivedBy, setReceivedBy] = useState("Marcus Brody (Supply Chain)");
  const [warehouseLocation, setWarehouseLocation] = useState("Central Warehouse Bay 3");
  const [qcStatus, setQcStatus] = useState("Accepted");
  const [remarks, setRemarks] = useState("");
  const [autoFilledNotice, setAutoFilledNotice] = useState(false);
  const [items, setItems] = useState([{ ...DEFAULT_GRN_ROW }]);

  const loadReceipts = useCallback(async (q = "", st = "") => {
    setLoadError("");
    try {
      const params = new URLSearchParams();
      if (q) params.append("q", q);
      if (st) params.append("status", st);
      const qs = params.toString();
      const res = await fetch(`${API_BASE}/api/goods-receipts/${qs ? `?${qs}` : ""}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to load Goods Receipts");
      const data = await res.json();
      const list = data.receipts || [];
      setReceipts(list);
      const total = data.total_count ?? list.length;
      const accepted = data.accepted_count ?? list.filter((g) => g.qc_status === "Accepted").length;
      const partial = data.partial_count ?? list.filter((g) => g.qc_status === "Partial").length;
      const rate = `${Math.round((accepted / (data.total_count || 1)) * 100)}%`;
      setStats({ total, accepted, partial, rate });
      setGrnNumber((prev) => prev || `GRN-2026-${String(list.length + 1).padStart(3, "0")}`);
    } catch (err) {
      console.error("Error loading Goods Receipts:", err);
      setLoadError("Error loading Goods Receipts");
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    loadReceipts(searchQuery.trim(), statusFilter);
  }, [active, searchQuery, statusFilter, refreshTrigger, loadReceipts]);

  const qtySummary = useMemo(() => {
    let totalRecv = 0;
    let totalAcc = 0;
    let totalRej = 0;
    items.forEach((r) => {
      totalRecv += parseInt(r.received_quantity || 0, 10);
      totalAcc += parseInt(r.accepted_quantity || 0, 10);
      totalRej += parseInt(r.rejected_quantity || 0, 10);
    });
    return { totalRecv, totalAcc, totalRej };
  }, [items]);

  function handlePoSelect(val) {
    setPoId(val);
    const selected = allPurchaseOrders.find((p) => p.id === parseInt(val, 10));
    if (selected) {
      setVendorName(selected.vendor_name || "");
      setAutoFilledNotice(true);
      if (selected.items && selected.items.length) {
        setItems(
          selected.items.map((it) => ({
            product_name: it.product_name,
            ordered_quantity: it.quantity,
            received_quantity: it.quantity,
            accepted_quantity: it.quantity,
            rejected_quantity: 0,
            condition: "Passed QC",
          }))
        );
      } else {
        setItems([
          {
            product_name: "Standard Product Delivery",
            ordered_quantity: 1,
            received_quantity: 1,
            accepted_quantity: 1,
            rejected_quantity: 0,
            condition: "Passed QC",
          },
        ]);
      }
    } else {
      setAutoFilledNotice(false);
    }
  }

  function updateItemRow(idx, field, val) {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (field === "received_quantity") {
          const recv = parseInt(val || 0, 10);
          return { ...row, received_quantity: recv, accepted_quantity: recv, rejected_quantity: 0 };
        }
        if (field === "accepted_quantity") {
          const acc = parseInt(val || 0, 10);
          const recv = parseInt(row.received_quantity || 0, 10);
          return { ...row, accepted_quantity: acc, rejected_quantity: Math.max(0, recv - acc) };
        }
        if (field === "ordered_quantity" || field === "rejected_quantity") {
          return { ...row, [field]: parseInt(val || 0, 10) };
        }
        return { ...row, [field]: val };
      })
    );
  }

  function removeItemRow(idx) {
    if (items.length > 1) {
      setItems((prev) => prev.filter((_, i) => i !== idx));
    } else {
      setItems([{ ...DEFAULT_GRN_ROW }]);
    }
  }

  function clearForm(nextListLen = receipts.length) {
    setPoId("");
    setVendorName("");
    setReceivedDate(new Date().toISOString().split("T")[0]);
    setChallanNumber("");
    setReceivedBy("Marcus Brody (Supply Chain)");
    setWarehouseLocation("Central Warehouse Bay 3");
    setQcStatus("Accepted");
    setRemarks("");
    setAutoFilledNotice(false);
    setItems([{ ...DEFAULT_GRN_ROW }]);
    setGrnNumber(`GRN-2026-${String(nextListLen + 1).padStart(3, "0")}`);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const validItems = items
      .filter((row) => (row.product_name || "").trim())
      .map((row) => ({
        product_name: row.product_name.trim(),
        ordered_quantity: parseInt(row.ordered_quantity || 1, 10),
        received_quantity: parseInt(row.received_quantity || 1, 10),
        accepted_quantity: parseInt(row.accepted_quantity ?? row.received_quantity ?? 1, 10),
        rejected_quantity: parseInt(row.rejected_quantity || 0, 10),
        condition: (row.condition || "").trim() || "Passed QC",
      }));

    const payload = {
      grn_number: grnNumber.trim(),
      po_id: poId ? parseInt(poId, 10) : null,
      vendor_name: vendorName.trim(),
      received_date: receivedDate,
      challan_number: challanNumber.trim(),
      received_by: receivedBy.trim(),
      warehouse_location: warehouseLocation.trim(),
      qc_status: qcStatus,
      remarks: remarks.trim(),
      items: validItems,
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
        showToast(data.message || "Goods Receipt created successfully!", "success");
        clearForm(receipts.length + 1);
        loadReceipts(searchQuery.trim(), statusFilter);
      } else {
        showToast(data.error || "Failed to save Goods Receipt", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this Goods Receipt record?")) return;
    try {
      const res = await fetch(`${API_BASE}/api/goods-receipts/${id}/`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || "Goods Receipt deleted!", "success");
        loadReceipts(searchQuery.trim(), statusFilter);
      } else {
        showToast(data.error || "Delete failed", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  if (!active) return null;

  return (
    <div id="purchaseSubpaneGoodsReceived" className="purchase-subpane" style={{ display: "block" }}>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#e0f2fe", color: "#0369a1" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="grStatCount">
              {stats.total}
            </div>
            <div className="stat-desc">Goods Receipts (GRN)</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="grStatAccepted">
              {stats.accepted}
            </div>
            <div className="stat-desc">Fully Accepted</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="grStatPartial">
              {stats.partial}
            </div>
            <div className="stat-desc">Partial Receipts</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#f3e8ff", color: "#7e22ce" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="grStatRate">
              {stats.rate}
            </div>
            <div className="stat-desc">Quality Pass Rate</div>
          </div>
        </div>
      </div>

      <section className="form-card" id="grFormCard">
        <div className="form-card-header">
          <div className="form-card-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="21 8 21 21 3 21 3 8" />
              <rect x="1" y="3" width="22" height="5" />
              <line x1="10" y1="12" x2="14" y2="12" />
            </svg>
            <span>Record Goods Receipt (GRN)</span>
          </div>
        </div>

        <form id="goodsReceiptForm" onSubmit={handleSubmit}>
          <div className="form-grid-po">
            <div className="form-group">
              <label className="form-label" htmlFor="fGrnNumber">
                <span className="field-badge" style={{ background: "#0284c7" }}>
                  GRN
                </span>
                <span>GRN Number</span>
              </label>
              <input
                type="text"
                id="fGrnNumber"
                className="input-control"
                placeholder="GRN-2026-003"
                value={grnNumber}
                onChange={(e) => setGrnNumber(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fGrnPoSelect">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                </svg>
                <span>Link Purchase Order (PO)</span>
              </label>
              <select
                id="fGrnPoSelect"
                className="input-control"
                value={poId}
                onChange={(e) => handlePoSelect(e.target.value)}
              >
                <option value="">-- Select Active PO to Receive --</option>
                {allPurchaseOrders.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.po_number} — {po.vendor_name} ($
                    {po.total_amount ? po.total_amount.toLocaleString() : "0.00"})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fGrnVendor">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>Supplier</span>
              </label>
              <input
                type="text"
                id="fGrnVendor"
                className="input-control"
                placeholder="Supplier Company Name"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fGrnDate">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>Date Received</span>
              </label>
              <input
                type="date"
                id="fGrnDate"
                className="input-control"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fGrnChallan">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="1" y="3" width="15" height="13" />
                  <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                </svg>
                <span>Delivery Challan / Tracking #</span>
              </label>
              <input
                type="text"
                id="fGrnChallan"
                className="input-control"
                placeholder="e.g. DC-992384 or FedEx #"
                value={challanNumber}
                onChange={(e) => setChallanNumber(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fGrnReceivedBy">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="8.5" cy="7" r="4" />
                </svg>
                <span>Received By (QC Inspector)</span>
              </label>
              <input
                type="text"
                id="fGrnReceivedBy"
                className="input-control"
                placeholder="e.g. Marcus Brody"
                value={receivedBy}
                onChange={(e) => setReceivedBy(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fGrnWarehouse">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                </svg>
                <span>Delivery Bay / Warehouse</span>
              </label>
              <input
                type="text"
                id="fGrnWarehouse"
                className="input-control"
                placeholder="e.g. Central Warehouse Bay 3"
                value={warehouseLocation}
                onChange={(e) => setWarehouseLocation(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fGrnStatus">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="9 11 12 14 22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
                <span>Inspection / QC Status</span>
              </label>
              <select
                id="fGrnStatus"
                className="input-control"
                value={qcStatus}
                onChange={(e) => setQcStatus(e.target.value)}
              >
                <option value="Accepted">Accepted (Passed Inspection)</option>
                <option value="Partial">Partial (Some items pending/short)</option>
                <option value="Pending QC">Pending QC Inspection</option>
                <option value="Rejected">Rejected (Damaged / Non-compliant)</option>
              </select>
            </div>
          </div>

          <div style={{ marginTop: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <h4 style={{ fontSize: 14, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                  Received Items &amp; Quality Check
                </h4>
                <span
                  id="grnTotalQtyBadge"
                  className="badge"
                  style={{ background: "#e0f2fe", color: "#0369a1", fontWeight: 700, fontSize: 12 }}
                >
                  Total Received: {qtySummary.totalRecv} units | Accepted: {qtySummary.totalAcc} | Rejected:{" "}
                  {qtySummary.totalRej}
                </span>
                {autoFilledNotice && (
                  <span
                    id="grnAutoFilledNotice"
                    className="badge"
                    style={{ background: "#f0fdf4", color: "#166534", fontSize: 11.5, fontWeight: 600 }}
                  >
                    • Auto-Filled &amp; Calculated from PO
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                id="btnGrnAddItem"
                style={{ padding: "6px 12px", fontSize: 12.5 }}
                onClick={() => setItems((prev) => [...prev, { ...DEFAULT_GRN_ROW }])}
              >
                + Add Item Row
              </button>
            </div>

            <div className="table-card" style={{ boxShadow: "none", border: "1px solid #e2e8f0", marginBottom: 16 }}>
              <table className="data-table" style={{ fontSize: 13 }}>
                <thead>
                  <tr>
                    <th>Product / Description</th>
                    <th style={{ width: 100 }}>Ordered Qty</th>
                    <th style={{ width: 100 }}>Received Qty</th>
                    <th style={{ width: 100 }}>Accepted Qty</th>
                    <th style={{ width: 100 }}>Rejected Qty</th>
                    <th style={{ width: 180 }}>Condition / QC Notes</th>
                    <th style={{ width: 45 }} />
                  </tr>
                </thead>
                <tbody id="grnItemsTableBody">
                  {items.map((row, idx) => (
                    <tr key={idx}>
                      <td>
                        <input
                          type="text"
                          className="input-control grn-item-name"
                          style={{ padding: "6px 10px", fontSize: 13 }}
                          placeholder="Product name or description"
                          value={row.product_name}
                          onChange={(e) => updateItemRow(idx, "product_name", e.target.value)}
                          required
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="1"
                          className="input-control grn-item-ord"
                          style={{ padding: "6px 10px", fontSize: 13, fontWeight: 700 }}
                          value={row.ordered_quantity}
                          onChange={(e) => updateItemRow(idx, "ordered_quantity", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          className="input-control grn-item-recv"
                          style={{ padding: "6px 10px", fontSize: 13, fontWeight: 700 }}
                          value={row.received_quantity}
                          onChange={(e) => updateItemRow(idx, "received_quantity", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          className="input-control grn-item-acc"
                          style={{ padding: "6px 10px", fontSize: 13, fontWeight: 700 }}
                          value={row.accepted_quantity}
                          onChange={(e) => updateItemRow(idx, "accepted_quantity", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          className="input-control grn-item-rej"
                          style={{ padding: "6px 10px", fontSize: 13, fontWeight: 700 }}
                          value={row.rejected_quantity}
                          onChange={(e) => updateItemRow(idx, "rejected_quantity", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input-control grn-item-cond"
                          style={{ padding: "6px 10px", fontSize: 13 }}
                          value={row.condition}
                          placeholder="Condition / Notes"
                          onChange={(e) => updateItemRow(idx, "condition", e.target.value)}
                        />
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-danger grn-del-btn"
                          style={{ padding: "4px 8px", fontSize: 12 }}
                          title="Remove"
                          onClick={() => removeItemRow(idx)}
                        >
                          &times;
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="form-group" style={{ marginTop: 12 }}>
            <label className="form-label" htmlFor="fGrnRemarks">
              Inspection / Receiving Remarks
            </label>
            <textarea
              id="fGrnRemarks"
              className="input-control"
              rows={2}
              placeholder="e.g. Delivery packaging verified intact, barcode serial numbers scanned."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>

          <div className="form-actions-row">
            <button type="button" className="btn btn-secondary" id="btnClearGrnForm" onClick={() => clearForm()}>
              Clear Form
            </button>
            <button type="submit" className="btn btn-primary" id="btnSaveGrn">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Record Goods Receipt</span>
            </button>
          </div>
        </form>
      </section>

      <section className="form-card" style={{ marginBottom: 18 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div className="form-card-title" style={{ margin: 0 }}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="21 8 21 21 3 21 3 8" />
              <rect x="1" y="3" width="22" height="5" />
            </svg>
            <span>Received Product List</span>
          </div>
          <input
            type="text"
            className="input-control"
            style={{ width: 260 }}
            placeholder="Filter received products (product, GRN #, PO #, supplier)..."
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
          />
        </div>
        {(() => {
          const pTerm = productSearch.trim().toLowerCase();
          const receivedProducts = [];
          receipts.forEach((r) => {
            (r.items || []).forEach((it, idx) => {
              const row = {
                key: `${r.id}-${it.id || idx}`,
                r,
                product_name: it.product_name || "-",
                ordered_quantity: it.ordered_quantity ?? 0,
                received_quantity: it.received_quantity ?? 0,
                accepted_quantity: it.accepted_quantity ?? 0,
                rejected_quantity: it.rejected_quantity ?? 0,
                condition: it.condition || "Good",
              };
              if (
                !pTerm ||
                row.product_name.toLowerCase().includes(pTerm) ||
                (r.grn_number || "").toLowerCase().includes(pTerm) ||
                (r.po_number || "").toLowerCase().includes(pTerm) ||
                (r.vendor_name || "").toLowerCase().includes(pTerm)
              ) {
                receivedProducts.push(row);
              }
            });
          });
          return (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product Name</th>
                    <th>Ordered Qty</th>
                    <th>Received Qty</th>
                    <th>Accepted Qty</th>
                    <th>Rejected Qty</th>
                    <th>Condition</th>
                    <th>GRN #</th>
                    <th>PO #</th>
                    <th>Supplier</th>
                    <th>Date Received</th>
                    <th>QC Status</th>
                  </tr>
                </thead>
                <tbody>
                  {receivedProducts.length ? (
                    receivedProducts.map((row) => (
                      <tr key={row.key}>
                        <td>
                          <strong>{row.product_name}</strong>
                        </td>
                        <td>{row.ordered_quantity}</td>
                        <td>
                          <strong>{row.received_quantity}</strong>
                        </td>
                        <td style={{ color: "#15803d", fontWeight: 700 }}>{row.accepted_quantity}</td>
                        <td style={{ color: row.rejected_quantity > 0 ? "#b91c1c" : "var(--text-muted)" }}>
                          {row.rejected_quantity}
                        </td>
                        <td>{row.condition}</td>
                        <td>
                          <span className="id-badge">{row.r.grn_number}</span>
                        </td>
                        <td>{row.r.po_number || "N/A"}</td>
                        <td>{row.r.vendor_name}</td>
                        <td>{row.r.received_date || "-"}</td>
                        <td>
                          <span
                            className={`status-badge ${
                              row.r.qc_status === "Accepted"
                                ? "status-approved"
                                : row.r.qc_status === "Partial"
                                ? "status-pending"
                                : row.r.qc_status === "Rejected"
                                ? "status-cancelled"
                                : "status-draft"
                            }`}
                          >
                            {row.r.qc_status}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={11} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                        No received products match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          );
        })()}
      </section>

      <div className="search-filter-bar">
        <div className="search-input-wrapper">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            id="grnSearchInput"
            className="input-control search-input"
            placeholder="Search Goods Receipts (GRN #, PO #, supplier, challan)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <select
          id="grnStatusFilter"
          className="input-control"
          style={{ width: 180 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All QC Statuses</option>
          <option value="Accepted">Accepted</option>
          <option value="Partial">Partial</option>
          <option value="Pending QC">Pending QC</option>
          <option value="Rejected">Rejected</option>
        </select>
        <span id="grnCountText" style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>
          Showing {receipts.length} GRN(s)
        </span>
      </div>

      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 130 }}>GRN Number</th>
              <th style={{ width: 120 }}>PO Reference</th>
              <th style={{ width: "20%" }}>Supplier</th>
              <th style={{ width: 105 }}>Date Received</th>
              <th style={{ width: 135 }}>Quantity</th>
              <th>Received By &amp; Bay</th>
              <th style={{ width: 120 }}>QC Status</th>
              <th style={{ textAlign: "right", width: 110 }}>Actions</th>
            </tr>
          </thead>
          <tbody id="grnTableBody">
            {loadError ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 24, color: "var(--danger)" }}>
                  {loadError}
                </td>
              </tr>
            ) : !receipts.length ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 36, color: "var(--text-muted)" }}>
                  No Goods Receipts recorded yet. Use the form above to record receipts.
                </td>
              </tr>
            ) : (
              receipts.map((r) => {
                let statusCls = "status-draft";
                if (r.qc_status === "Accepted") statusCls = "status-approved";
                else if (r.qc_status === "Partial") statusCls = "status-pending";
                else if (r.qc_status === "Rejected") statusCls = "status-cancelled";

                const recvQty =
                  r.total_received_qty !== undefined
                    ? r.total_received_qty
                    : r.items
                    ? r.items.reduce((s, it) => s + (it.received_quantity || 0), 0)
                    : 0;
                const ordQty =
                  r.total_ordered_qty !== undefined
                    ? r.total_ordered_qty
                    : r.items
                    ? r.items.reduce((s, it) => s + (it.ordered_quantity || 0), 0)
                    : 0;

                return (
                  <tr key={r.id}>
                    <td>
                      <strong style={{ color: "var(--accent)" }}>{r.grn_number}</strong>
                    </td>
                    <td>
                      <span className="badge" style={{ background: "#e0f2fe", color: "#0369a1" }}>
                        {r.po_number || "N/A"}
                      </span>
                    </td>
                    <td>
                      <strong>{r.vendor_name}</strong>
                    </td>
                    <td>{r.received_date || "-"}</td>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: 13, color: "var(--text-main)" }}>
                        {recvQty} Units Recv
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>({ordQty} Ordered)</div>
                    </td>
                    <td>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{r.received_by || "-"}</div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                        {r.warehouse_location || "-"}
                      </div>
                    </td>
                    <td>
                      <span className={`status-badge ${statusCls}`}>{r.qc_status}</span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-danger"
                        style={{ padding: "4px 8px", fontSize: 12 }}
                        onClick={() => handleDelete(r.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
