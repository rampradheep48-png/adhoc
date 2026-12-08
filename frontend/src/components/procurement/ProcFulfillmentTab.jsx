import React, { useEffect, useState } from "react";
import { apiFetch } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

const SHIPMENT_STATES = [
  "Awaiting Shipment",
  "Dispatched",
  "In Transit",
  "Partially Delivered",
  "Delivered",
];

export default function ProcFulfillmentTab({
  role,
  reloadNonce,
  onReloadAll,
  onNavigateStep,
  showToast,
}) {
  const [pos, setPos] = useState([]);
  const [error, setError] = useState("");
  const [editPo, setEditPo] = useState(null);
  const [shipStatus, setShipStatus] = useState("Dispatched");
  const [trackingRef, setTrackingRef] = useState("");
  const [saving, setSaving] = useState(false);

  const canUpdate = ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "STORE_USER"].includes(role);
  const canGoGrn = ["ADMIN", "STORE_USER", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"].includes(role);

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/purchase-orders/")
      .then((res) => {
        if (!cancelled) {
          const all = res.purchase_orders || [];
          setPos(all.filter((p) => ["Issued", "Partially Fulfilled", "Fulfilled", "Completed"].includes(p.status)));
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
        <strong>Error loading Order Fulfillment:</strong> {error}
      </div>
    );
  }

  const todayIso = new Date().toISOString().split("T")[0];
  const deliveredCount = pos.filter((p) => p.shipment_status === "Delivered" || ["Fulfilled", "Completed"].includes(p.status)).length;
  const inTransitCount = pos.filter((p) => ["Dispatched", "In Transit", "Partially Delivered"].includes(p.shipment_status)).length;
  const confirmedCount = pos.filter((p) => p.supplier_confirmed).length;

  function openFulfillmentModal(po) {
    setEditPo(po);
    setShipStatus(po.shipment_status || "Dispatched");
    setTrackingRef(po.dispatch_tracking || "");
  }

  async function saveFulfillment() {
    if (!editPo) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/api/procurement/purchase-orders/${editPo.id}/fulfillment/`, {
        method: "POST",
        body: JSON.stringify({
          shipment_status: shipStatus,
          dispatch_tracking: trackingRef.trim(),
        }),
      });
      showToast(res.message, "success");
      setEditPo(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="stats-grid" style={{ marginBottom: 16 }}>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#eff6ff", color: "#2563eb", fontWeight: 800 }}>PO</div>
          <div>
            <div className="stat-val">{pos.length}</div>
            <div className="stat-desc">Active Fulfillment Orders</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#f0fdf4", color: "#15803d", fontWeight: 800 }}>ACK</div>
          <div>
            <div className="stat-val">{confirmedCount}</div>
            <div className="stat-desc">Supplier Acknowledged</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 800 }}>SHP</div>
          <div>
            <div className="stat-val">{inTransitCount}</div>
            <div className="stat-desc">Dispatched / In Transit</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#166534", fontWeight: 800 }}>DEL</div>
          <div>
            <div className="stat-val">{deliveredCount}</div>
            <div className="stat-desc">Delivered &amp; Fulfilled</div>
          </div>
        </div>
      </div>

      <div className="proc-section-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>Step 5: Order Fulfillment &amp; Delivery Tracking</h3>
            <p className="proc-card-desc" style={{ margin: "3px 0 0" }}>
              Monitor supplier dispatch, carrier tracking, delivery SLA dates, and hand off arrived shipments to Step 6 Goods Receipt &amp; Inspection.
            </p>
          </div>
          {canGoGrn && (
            <button type="button" className="btn btn-primary" onClick={() => onNavigateStep && onNavigateStep("step6")}>
              Proceed to Step 6: Goods Receipt (GRN) &rarr;
            </button>
          )}
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>PO # / PR #</th>
                <th>Supplier &amp; Ack</th>
                <th>Ordered vs Accepted</th>
                <th>Promised Delivery</th>
                <th>Shipment Status</th>
                <th>Tracking Ref</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pos.length ? (
                pos.map((po) => {
                  const isDelivered = po.shipment_status === "Delivered" || ["Fulfilled", "Completed"].includes(po.status);
                  const isOverdue = !isDelivered && po.delivery_due_date && po.delivery_due_date < todayIso;
                  return (
                    <tr key={po.id}>
                      <td>
                        <strong>{po.po_number}</strong>
                        <div className="proc-muted-xs">{po.pr_number} &middot; {po.department}</div>
                      </td>
                      <td>
                        <strong>{po.vendor_name}</strong>
                        <div className="proc-muted-xs">
                          {po.supplier_confirmed
                            ? `Acknowledged (${po.supplier_confirmation_ref || "Confirmed"})`
                            : "Awaiting supplier ack"}
                        </div>
                      </td>
                      <td>
                        <strong>{po.received_accepted_qty || 0}</strong> / {po.ordered_qty || 1} units
                        <div className="proc-muted-xs">PO Status: {po.status}</div>
                      </td>
                      <td>
                        <div>{po.delivery_due_date}</div>
                        <span className={`badge ${isDelivered ? "badge-green" : isOverdue ? "badge-red" : "badge-blue"}`}>
                          {isDelivered ? "Fulfilled" : isOverdue ? "Overdue" : "On Schedule"}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={po.shipment_status || "Awaiting Shipment"} />
                      </td>
                      <td className="proc-muted-xs">{po.dispatch_tracking || "-"}</td>
                      <td className="text-right" style={{ whiteSpace: "nowrap" }}>
                        {canUpdate && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ marginRight: 6 }}
                            onClick={() => openFulfillmentModal(po)}
                          >
                            Update Shipment
                          </button>
                        )}
                        {canGoGrn && !["Fulfilled", "Completed"].includes(po.status) && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onNavigateStep && onNavigateStep("step6")}
                          >
                            Receive Goods
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="empty-state">
                    No issued Purchase Orders awaiting fulfillment. Issue a PO in Step 4 first.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ProcModal
        open={Boolean(editPo)}
        onClose={() => setEditPo(null)}
        title={editPo ? `Update Order Fulfillment — ${editPo.po_number}` : "Update Fulfillment"}
        maxWidth={500}
      >
        {editPo && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <label className="form-label">Shipment / Delivery Status</label>
              <select
                className="input-control"
                value={shipStatus}
                onChange={(e) => setShipStatus(e.target.value)}
              >
                {SHIPMENT_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Carrier / Waybill / Dispatch Reference</label>
              <input
                className="input-control"
                placeholder="e.g. BLUEDART-88419022 / Challan #44"
                value={trackingRef}
                onChange={(e) => setTrackingRef(e.target.value)}
              />
            </div>
            <div className="form-actions-row">
              <button type="button" className="btn btn-secondary" onClick={() => setEditPo(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={saveFulfillment}>
                {saving ? "Saving..." : "Save Fulfillment Update"}
              </button>
            </div>
          </div>
        )}
      </ProcModal>
    </>
  );
}
