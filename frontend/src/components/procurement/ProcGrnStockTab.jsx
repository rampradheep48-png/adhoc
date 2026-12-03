import React, { useEffect, useState } from "react";
import { apiFetch } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

export default function ProcGrnStockTab({ role, reloadNonce, onReloadAll, showToast }) {
  const [grnRes, setGrnRes] = useState(null);
  const [stockRes, setStockRes] = useState(null);
  const [error, setError] = useState("");
  const canRecord = ["ADMIN", "STORE_USER"].includes(role);

  const [grnPo, setGrnPo] = useState(null);
  const [grnDate, setGrnDate] = useState("");
  const [grnDn, setGrnDn] = useState("");
  const [grnBatch, setGrnBatch] = useState("BATCH-2026-01");
  const [grnWh, setGrnWh] = useState("Central Store Warehouse A");
  const [grnItems, setGrnItems] = useState([]);
  const [confirmStock, setConfirmStock] = useState(true);
  const [isDisputed, setIsDisputed] = useState(false);
  const [grnRemarks, setGrnRemarks] = useState("");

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

  if (error) {
    return (
      <div className="proc-section-card" style={{ borderLeft: "4px solid #dc2626", color: "#991b1b" }}>
        <strong>Error loading screen:</strong> {error}
      </div>
    );
  }

  const issuedPos = (grnRes && grnRes.issued_pos) || [];
  const grns = (grnRes && grnRes.goods_receipts) || [];
  const stockItems = (stockRes && stockRes.stock_items) || [];
  const txns = (stockRes && stockRes.transactions) || [];

  function openRecordGrnModal(po) {
    const today = new Date().toISOString().split("T")[0];
    setGrnDate(today);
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
          unit_measure: it.unit_measure,
          ordered_quantity: it.quantity,
          received_quantity: defQty,
          accepted_quantity: defQty,
          rejected_quantity: 0,
          damaged_quantity: 0,
        };
      })
    );
    setGrnPo(po);
  }

  async function submitGrn() {
    if (!grnPo) return;
    try {
      const res = await apiFetch("/api/procurement/goods-receipts/", {
        method: "POST",
        body: JSON.stringify({
          po_id: grnPo.id,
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
      setGrnPo(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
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
                <th>Vendor</th>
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
                          onClick={() => openRecordGrnModal(p)}
                        >
                          Record Goods Receipt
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
        <h4 style={{ margin: "0 0 10px", fontSize: 14.5, fontWeight: 700 }}>
          Goods Receipt Notes (GRN) Log
        </h4>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>GRN #</th>
                <th>PO #</th>
                <th>Vendor</th>
                <th>Date / Delivery Note</th>
                <th>Received / Accepted / Rejected / Damaged</th>
                <th>Stock Updated</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {grns.length ? (
                grns.map((g) => (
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
                  <td colSpan={7}>No GRNs recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <div className="proc-section-card" style={{ marginBottom: 0 }}>
          <h4 style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700 }}>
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
          <h4 style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700 }}>Stock Transaction Ledger</h4>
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

      <ProcModal
        open={Boolean(grnPo)}
        badge="MODULE 11: GOODS RECEIPT & STOCK UPDATE"
        title={grnPo ? `Record Goods Receipt — ${grnPo.po_number}` : ""}
        subtitle={grnPo ? `Vendor: ${grnPo.vendor_name} | Ordered: ${grnPo.ordered_qty} | Remaining: ${grnPo.remaining_qty}` : ""}
        onClose={() => setGrnPo(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setGrnPo(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={submitGrn}>
              Save Goods Receipt
            </button>
          </>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10, marginBottom: 12 }}>
          <div>
            <label className="form-label">Delivery Date</label>
            <input type="date" className="input-control" value={grnDate} onChange={(e) => setGrnDate(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Delivery Note / Challan *</label>
            <input className="input-control" value={grnDn} onChange={(e) => setGrnDn(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Batch / Lot #</label>
            <input className="input-control" value={grnBatch} onChange={(e) => setGrnBatch(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Warehouse</label>
            <input className="input-control" value={grnWh} onChange={(e) => setGrnWh(e.target.value)} />
          </div>
        </div>

        <table className="data-table" style={{ marginBottom: 12 }}>
          <thead>
            <tr>
              <th>Item Name</th>
              <th>Ordered Qty</th>
              <th>Received Qty</th>
              <th>Accepted Qty (Stock +)</th>
              <th>Rejected Qty</th>
              <th>Damaged Qty</th>
            </tr>
          </thead>
          <tbody>
            {grnItems.map((it, idx) => (
              <tr key={idx}>
                <td>
                  <strong>{it.item_name}</strong>
                </td>
                <td>
                  {it.ordered_quantity} {it.unit_measure}
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    style={{ width: 78 }}
                    value={it.received_quantity}
                    onChange={(e) =>
                      setGrnItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, received_quantity: e.target.value } : x))
                      )
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    style={{ width: 78 }}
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
                    style={{ width: 70 }}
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
                    style={{ width: 70 }}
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

        <div style={{ display: "flex", gap: 16, alignItems: "center", fontSize: 13 }}>
          <label>
            <input
              type="checkbox"
              checked={confirmStock}
              onChange={(e) => setConfirmStock(e.target.checked)}
            />{" "}
            Confirm Receipt &amp; Update Stock Automatically
          </label>
          <label>
            <input
              type="checkbox"
              checked={isDisputed}
              onChange={(e) => setIsDisputed(e.target.checked)}
            />{" "}
            Mark Delivery Disputed (Damaged / Rejected)
          </label>
        </div>

        <div style={{ marginTop: 8 }}>
          <label className="form-label">Inspection Remarks</label>
          <textarea
            className="input-control"
            rows={2}
            value={grnRemarks}
            onChange={(e) => setGrnRemarks(e.target.value)}
          />
        </div>
      </ProcModal>
    </>
  );
}
