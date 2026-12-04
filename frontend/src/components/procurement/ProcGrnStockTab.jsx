import React, { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../utils/api";
import StatusBadge from "./StatusBadge";

export default function ProcGrnStockTab({ role, reloadNonce, onReloadAll, showToast }) {
  const todayStr = new Date().toISOString().split("T")[0];

  const [grnRes, setGrnRes] = useState(null);
  const [stockRes, setStockRes] = useState(null);
  const [error, setError] = useState("");
  const canRecord = ["ADMIN", "STORE_USER"].includes(role);

  // Inline Goods Received Form State (matching Purchase -> Goods Received)
  const [selPoId, setSelPoId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [grnDate, setGrnDate] = useState(todayStr);
  const [grnDn, setGrnDn] = useState("");
  const [grnBatch, setGrnBatch] = useState("BATCH-2026-01");
  const [grnWh, setGrnWh] = useState("Central Store Warehouse A");
  const [grnItems, setGrnItems] = useState([]);
  const [confirmStock, setConfirmStock] = useState(true);
  const [isDisputed, setIsDisputed] = useState(false);
  const [grnRemarks, setGrnRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Search / Filter on GRN Log
  const [productSearch, setProductSearch] = useState("");
  const [grnSearch, setGrnSearch] = useState("");
  const [grnStatusFilter, setGrnStatusFilter] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    Promise.all([
      apiFetch("/api/procurement/goods-receipts/"),
      apiFetch("/api/procurement/stock/"),
    ])
      .then(([g, s]) => {
        if (!cancelled) {
          setGrnRes(g);
          setStockRes(s);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  const issuedPos = (grnRes && grnRes.issued_pos) || [];
  const grns = (grnRes && grnRes.goods_receipts) || [];
  const stockItems = (stockRes && stockRes.stock_items) || [];
  const txns = (stockRes && stockRes.transactions) || [];

  const filteredGrns = useMemo(() => {
    const q = grnSearch.trim().toLowerCase();
    return grns.filter((g) => {
      if (grnStatusFilter === "confirmed" && !g.stock_updated) return false;
      if (grnStatusFilter === "pending" && g.stock_updated) return false;
      if (!q) return true;
      return (
        (g.grn_number || "").toLowerCase().includes(q) ||
        (g.po_number || "").toLowerCase().includes(q) ||
        (g.vendor_name || "").toLowerCase().includes(q) ||
        (g.delivery_note_ref || "").toLowerCase().includes(q)
      );
    });
  }, [grns, grnSearch, grnStatusFilter]);

  const grnStats = useMemo(() => {
    const confirmedCount = grns.filter((g) => g.stock_updated).length;
    return {
      total: grns.length,
      confirmed: confirmedCount,
      openPos: issuedPos.length,
      stockCount: stockItems.length,
    };
  }, [grns, issuedPos, stockItems]);

  const qtySummary = useMemo(() => {
    let recv = 0;
    let acc = 0;
    let rej = 0;
    let dmg = 0;
    grnItems.forEach((it) => {
      recv += parseInt(it.received_quantity || 0, 10);
      acc += parseInt(it.accepted_quantity || 0, 10);
      rej += parseInt(it.rejected_quantity || 0, 10);
      dmg += parseInt(it.damaged_quantity || 0, 10);
    });
    return { recv, acc, rej, dmg };
  }, [grnItems]);

  if (error) {
    return (
      <div className="proc-section-card" style={{ borderLeft: "4px solid #dc2626", color: "#991b1b" }}>
        <strong>Error loading screen:</strong> {error}
      </div>
    );
  }

  function populateFromPo(po) {
    if (!po) {
      setSelPoId("");
      setSupplierName("");
      setGrnDn("");
      setGrnItems([]);
      return;
    }
    setSelPoId(String(po.id));
    setSupplierName(po.vendor_name || "");
    setGrnDate(todayStr);
    setGrnDn(`DN-${po.po_number}`);
    setGrnBatch("BATCH-2026-01");
    setGrnWh("Central Store Warehouse A");
    setConfirmStock(true);
    setIsDisputed(false);
    setGrnRemarks("");
    setGrnItems(
      (po.items || []).map((it) => {
        const defQty = po.remaining_qty <= it.quantity ? po.remaining_qty : it.quantity;
        return {
          po_item_id: it.id,
          item_name: it.item_name,
          category: it.category,
          unit_measure: it.unit_measure || "Units",
          ordered_quantity: it.quantity,
          received_quantity: defQty,
          accepted_quantity: defQty,
          rejected_quantity: 0,
          damaged_quantity: 0,
        };
      })
    );
  }

  function handlePoSelectChange(poIdVal) {
    const found = issuedPos.find((p) => String(p.id) === String(poIdVal));
    populateFromPo(found || null);
  }

  async function submitInlineGrn(e) {
    e.preventDefault();
    if (!selPoId) return showToast("Please link an Issued Purchase Order.", "error");
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/procurement/goods-receipts/", {
        method: "POST",
        body: JSON.stringify({
          po_id: selPoId,
          delivered_date: grnDate,
          delivery_note_ref: grnDn.trim(),
          batch_number: grnBatch.trim(),
          warehouse_location: grnWh.trim(),
          confirm_and_update_stock: !isDisputed && confirmStock,
          is_disputed: isDisputed,
          dispute_reason: isDisputed ? grnRemarks.trim() || "Damaged / Disputed delivery" : "",
          remarks: grnRemarks.trim(),
          items: grnItems.map((it) => ({
            ...it,
            received_quantity: parseInt(it.received_quantity || 0, 10),
            accepted_quantity: parseInt(it.accepted_quantity || 0, 10),
            rejected_quantity: parseInt(it.rejected_quantity || 0, 10),
            damaged_quantity: parseInt(it.damaged_quantity || 0, 10),
          })),
        }),
      });
      showToast(res.message, "success");
      populateFromPo(null);
      onReloadAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmGrnStock(grnId) {
    try {
      const res = await apiFetch(`/api/procurement/goods-receipts/${grnId}/confirm/`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      showToast(res.message, "success");
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dbeafe", color: "#1d4ed8" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="21 8 21 21 3 21 3 8" />
              <rect x="1" y="3" width="22" height="5" />
            </svg>
          </div>
          <div>
            <div className="stat-val">{grnStats.total}</div>
            <div className="stat-desc">Total Goods Receipts</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div>
            <div className="stat-val">{grnStats.confirmed}</div>
            <div className="stat-desc">Confirmed &amp; Stock Updated</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div>
            <div className="stat-val">{grnStats.openPos}</div>
            <div className="stat-desc">POs Awaiting Delivery</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#e0f2fe", color: "#0369a1" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            </svg>
          </div>
          <div>
            <div className="stat-val">{grnStats.stockCount}</div>
            <div className="stat-desc">Warehouse Stock SKUs</div>
          </div>
        </div>
      </div>

      {canRecord && (
        <section className="form-card" style={{ marginBottom: 18 }}>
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

          <form onSubmit={submitInlineGrn}>
            <div className="form-grid-po">
              <div className="form-group">
                <label className="form-label">Link Purchase Order (PO) *</label>
                <select
                  className="input-control"
                  value={selPoId}
                  onChange={(e) => handlePoSelectChange(e.target.value)}
                  required
                >
                  <option value="">-- Select Issued PO to Receive --</option>
                  {issuedPos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.po_number} — {p.vendor_name} (Remaining: {p.remaining_qty})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Supplier</label>
                <input
                  type="text"
                  className="input-control"
                  placeholder="Select a PO to auto-fill Supplier"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Date Received</label>
                <input
                  type="date"
                  className="input-control"
                  value={grnDate}
                  onChange={(e) => setGrnDate(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Delivery Note / Challan #</label>
                <input
                  type="text"
                  className="input-control"
                  placeholder="e.g. DN-PO-PROC-2026-0001"
                  value={grnDn}
                  onChange={(e) => setGrnDn(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Batch / Lot Number</label>
                <input
                  type="text"
                  className="input-control"
                  value={grnBatch}
                  onChange={(e) => setGrnBatch(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Delivery Bay / Warehouse</label>
                <input
                  type="text"
                  className="input-control"
                  value={grnWh}
                  onChange={(e) => setGrnWh(e.target.value)}
                />
              </div>
            </div>

            {grnItems.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Product / Item</th>
                        <th>Ordered</th>
                        <th style={{ width: 95 }}>Received</th>
                        <th style={{ width: 95 }}>Accepted</th>
                        <th style={{ width: 95 }}>Rejected</th>
                        <th style={{ width: 95 }}>Damaged</th>
                      </tr>
                    </thead>
                    <tbody>
                      {grnItems.map((it, idx) => (
                        <tr key={idx}>
                          <td>
                            <strong>{it.item_name}</strong>
                          </td>
                          <td>{it.ordered_quantity}</td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              className="input-control"
                              value={it.received_quantity}
                              onChange={(e) =>
                                setGrnItems((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, received_quantity: e.target.value, accepted_quantity: e.target.value } : x
                                  )
                                )
                              }
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              className="input-control"
                              value={it.accepted_quantity}
                              onChange={(e) =>
                                setGrnItems((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, accepted_quantity: e.target.value } : x))
                                )
                              }
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              className="input-control"
                              value={it.rejected_quantity}
                              onChange={(e) =>
                                setGrnItems((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, rejected_quantity: e.target.value } : x))
                                )
                              }
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              className="input-control"
                              value={it.damaged_quantity}
                              onChange={(e) =>
                                setGrnItems((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, damaged_quantity: e.target.value } : x))
                                )
                              }
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="form-group" style={{ marginTop: 12 }}>
              <label className="form-label">Inspection / Delivery Remarks</label>
              <input
                type="text"
                className="input-control"
                placeholder="Notes on condition, packaging, or shortages..."
                value={grnRemarks}
                onChange={(e) => setGrnRemarks(e.target.value)}
              />
            </div>

            <div
              style={{
                marginTop: 12,
                padding: "12px 16px",
                background: "#f8fafc",
                border: "1px solid var(--border)",
                borderRadius: 10,
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
              }}
            >
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 13 }}>
                <span>Received: <strong>{qtySummary.recv}</strong></span>
                <span style={{ color: "#15803d" }}>Accepted: <strong>{qtySummary.acc}</strong></span>
                <span style={{ color: "#dc2626" }}>Rejected/Damaged: <strong>{qtySummary.rej + qtySummary.dmg}</strong></span>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
                <label style={{ fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={confirmStock}
                    disabled={isDisputed}
                    onChange={(e) => setConfirmStock(e.target.checked)}
                  />{" "}
                  Confirm &amp; Update Stock
                </label>
                <label style={{ fontSize: 13, color: "#dc2626" }}>
                  <input
                    type="checkbox"
                    checked={isDisputed}
                    onChange={(e) => setIsDisputed(e.target.checked)}
                  />{" "}
                  Flag Dispute (Hold)
                </label>
                <button type="submit" className="btn btn-primary" disabled={submitting || !selPoId}>
                  {submitting ? "Saving GRN..." : "Save Goods Receipt"}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      <div className="proc-section-card">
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
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Received Product List
          </h3>
          <input
            type="text"
            className="input-control"
            style={{ width: 250 }}
            placeholder="Filter received products (item, GRN #, PO #, supplier)..."
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
          />
        </div>
        {(() => {
          const pTerm = productSearch.trim().toLowerCase();
          const receivedRows = [];
          grns.forEach((g) => {
            (g.items || []).forEach((it, idx) => {
              const row = {
                key: `${g.id}-${it.id || idx}`,
                g,
                item_name: it.item_name || "-",
                category: it.category || "-",
                unit_measure: it.unit_measure || "Unit",
                ordered_quantity: it.ordered_quantity ?? 0,
                received_quantity: it.received_quantity ?? 0,
                accepted_quantity: it.accepted_quantity ?? 0,
                rejected_quantity: it.rejected_quantity ?? 0,
                damaged_quantity: it.damaged_quantity ?? 0,
              };
              if (
                !pTerm ||
                row.item_name.toLowerCase().includes(pTerm) ||
                row.category.toLowerCase().includes(pTerm) ||
                (g.grn_number || "").toLowerCase().includes(pTerm) ||
                (g.po_number || "").toLowerCase().includes(pTerm) ||
                (g.vendor_name || "").toLowerCase().includes(pTerm)
              ) {
                receivedRows.push(row);
              }
            });
          });
          return (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product / Item Name</th>
                    <th>Category</th>
                    <th>Ordered</th>
                    <th>Received</th>
                    <th>Accepted</th>
                    <th>Rejected / Damaged</th>
                    <th>GRN #</th>
                    <th>PO #</th>
                    <th>Supplier</th>
                    <th>Stock Status</th>
                  </tr>
                </thead>
                <tbody>
                  {receivedRows.length ? (
                    receivedRows.map((row) => (
                      <tr key={row.key}>
                        <td>
                          <strong>{row.item_name}</strong>
                        </td>
                        <td>{row.category}</td>
                        <td>
                          {row.ordered_quantity} {row.unit_measure}
                        </td>
                        <td>
                          <strong>{row.received_quantity}</strong>
                        </td>
                        <td style={{ color: "#15803d", fontWeight: 700 }}>{row.accepted_quantity}</td>
                        <td>
                          Rej: {row.rejected_quantity} / Dmg: {row.damaged_quantity}
                        </td>
                        <td>
                          <span className="id-badge">{row.g.grn_number}</span>
                        </td>
                        <td>{row.g.po_number}</td>
                        <td>{row.g.vendor_name}</td>
                        <td>
                          {row.g.stock_updated ? (
                            <span className="proc-badge proc-badge-green">Stock Updated</span>
                          ) : (
                            <StatusBadge status={row.g.inspection_status} />
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={10} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                        No received products found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>

      <div className="proc-section-card">
        <h3 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 700 }}>
          Issued POs Awaiting / Partially Received Goods
        </h3>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>PO #</th>
                <th>PR #</th>
                <th>Supplier</th>
                <th>Total Ordered</th>
                <th>Accepted So Far</th>
                <th>Remaining</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {issuedPos.length ? (
                issuedPos.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="id-badge">{p.po_number}</span>
                    </td>
                    <td>
                      {p.pr_number} — {p.pr_title}
                    </td>
                    <td>{p.vendor_name}</td>
                    <td>{p.ordered_qty}</td>
                    <td>{p.received_accepted_qty}</td>
                    <td>
                      <strong>{p.remaining_qty}</strong>
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    <td>
                      {canRecord ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            populateFromPo(p);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          Receive Goods
                        </button>
                      ) : (
                        <StatusBadge status={p.status} />
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                    No open Purchase Orders awaiting delivery.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="proc-section-card">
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
          <h4 style={{ margin: 0, fontSize: 14.5, fontWeight: 700 }}>
            Goods Receipt Notes (GRN) Log ({filteredGrns.length})
          </h4>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              type="text"
              className="input-control"
              style={{ width: 220 }}
              placeholder="Search GRN #, PO #, Supplier..."
              value={grnSearch}
              onChange={(e) => setGrnSearch(e.target.value)}
            />
            <select
              className="input-control"
              style={{ width: 165 }}
              value={grnStatusFilter}
              onChange={(e) => setGrnStatusFilter(e.target.value)}
            >
              <option value="">All GRN Statuses</option>
              <option value="confirmed">Stock Updated</option>
              <option value="pending">Pending Stock Update</option>
            </select>
          </div>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>GRN #</th>
                <th>PO #</th>
                <th>Supplier</th>
                <th>Date / Delivery Note</th>
                <th>Received / Accepted / Rejected / Damaged</th>
                <th>Stock Updated</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredGrns.length ? (
                filteredGrns.map((g) => (
                  <tr key={g.id}>
                    <td>
                      <span className="id-badge">{g.grn_number}</span>
                    </td>
                    <td>{g.po_number}</td>
                    <td>{g.vendor_name}</td>
                    <td>
                      {g.delivered_date}
                      <br />
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        DN: {g.delivery_note_ref}
                      </span>
                    </td>
                    <td>
                      R:{g.received_quantity} | A:<strong>{g.accepted_quantity}</strong> | Rej:
                      {g.rejected_quantity} | Dmg:{g.damaged_quantity}
                    </td>
                    <td>
                      {g.stock_updated ? (
                        <span className="proc-badge proc-badge-green">Stock Updated</span>
                      ) : (
                        <StatusBadge status={g.inspection_status} />
                      )}
                    </td>
                    <td>
                      {!g.stock_updated &&
                      g.accepted_quantity > 0 &&
                      canRecord &&
                      g.decision !== "Disputed" ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => confirmGrnStock(g.id)}
                        >
                          Confirm &amp; Update Stock
                        </button>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                    No GRNs recorded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <div className="proc-section-card" style={{ marginBottom: 0 }}>
          <h4 style={{ margin: "0 0 10px", fontSize: 14.5, fontWeight: 700 }}>
            Live Warehouse Stock Inventory
          </h4>
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Item Name</th>
                <th>Available Qty</th>
                <th>Last Unit Cost</th>
                <th>Stock Value</th>
              </tr>
            </thead>
            <tbody>
              {stockItems.length ? (
                stockItems.map((s) => (
                  <tr key={s.id || s.item_code}>
                    <td>{s.item_code}</td>
                    <td>
                      <strong>{s.item_name}</strong>
                    </td>
                    <td>
                      <strong>
                        {s.available_quantity} {s.unit_measure}
                      </strong>
                    </td>
                    <td className="amount-text">{s.last_unit_cost_formatted}</td>
                    <td className="amount-text">{s.stock_value_formatted}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5}>No stock items recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="proc-section-card" style={{ marginBottom: 0 }}>
          <h4 style={{ margin: "0 0 10px", fontSize: 14.5, fontWeight: 700 }}>Stock Transaction Ledger</h4>
          <table className="data-table">
            <thead>
              <tr>
                <th>Txn #</th>
                <th>Item</th>
                <th>Qty Change</th>
                <th>Balance</th>
                <th>GRN / PO</th>
              </tr>
            </thead>
            <tbody>
              {txns.length ? (
                txns.slice(0, 15).map((t, idx) => (
                  <tr key={idx}>
                    <td>{t.transaction_number}</td>
                    <td>{t.item_name}</td>
                    <td>
                      <strong>+{t.quantity_change}</strong>
                    </td>
                    <td>{t.balance_after}</td>
                    <td>
                      {t.grn_number} / {t.po_number}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5}>No transactions yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
