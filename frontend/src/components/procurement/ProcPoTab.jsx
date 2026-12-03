import React, { useEffect, useState } from "react";
import { API_BASE, apiFetch } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

const DEFAULT_TERMS =
  "1. Quote PO number on all delivery notes and invoices.\n2. Goods subject to quality inspection upon receipt.\n3. Payment released strictly after 3-way matching.";

export default function ProcPoTab({ role, reloadNonce, onReloadAll, showToast }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const canCreate = ["ADMIN", "PROCUREMENT_OFFICER"].includes(role);

  const [poModalReq, setPoModalReq] = useState(null);
  const [poDue, setPoDue] = useState("");
  const [poPay, setPoPay] = useState("Net 30 Days");
  const [poShip, setPoShip] = useState(
    "Adhoc Enterprise Corp, Receiving Dock A, Tech Park, Bengaluru 560066"
  );
  const [poBill, setPoBill] = useState(
    "Adhoc Enterprise Corp Accounts Payable, Tech Park, Bengaluru 560066"
  );
  const [poTerms, setPoTerms] = useState(DEFAULT_TERMS);
  const [issueNow, setIssueNow] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/purchase-orders/")
      .then((res) => {
        if (!cancelled) setData(res);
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

  const ready = (data && data.ready_for_po) || [];
  const pos = (data && data.purchase_orders) || [];

  async function openCreatePoModal(prId) {
    try {
      const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
      const due = new Date(Date.now() + 14 * 86400000).toISOString().split("T")[0];
      setPoDue(due);
      setPoPay("Net 30 Days");
      setPoShip("Adhoc Enterprise Corp, Receiving Dock A, Tech Park, Bengaluru 560066");
      setPoBill("Adhoc Enterprise Corp Accounts Payable, Tech Park, Bengaluru 560066");
      setPoTerms(DEFAULT_TERMS);
      setIssueNow(true);
      setPoModalReq(res.requisition);
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function confirmCreatePo() {
    if (!poModalReq) return;
    try {
      const out = await apiFetch(`/api/procurement/requisitions/${poModalReq.id}/create-po/`, {
        method: "POST",
        body: JSON.stringify({
          delivery_due_date: poDue,
          payment_terms: poPay.trim(),
          shipping_address: poShip.trim(),
          billing_address: poBill.trim(),
          terms_and_conditions: poTerms.trim(),
          issue_immediately: issueNow,
        }),
      });
      showToast(out.message, "success");
      setPoModalReq(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function issuePoNow(poId) {
    try {
      const res = await apiFetch(`/api/procurement/purchase-orders/${poId}/issue/`, {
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
          Final HOD Approved PRs — Ready for Purchase Order Creation
        </h3>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>PR #</th>
                <th>Title</th>
                <th>Approved Vendor</th>
                <th>Approved Amount</th>
                <th>Final HOD Approver</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {ready.length ? (
                ready.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="id-badge">{r.requisition_id}</span>
                    </td>
                    <td>
                      <strong>{r.title}</strong>
                    </td>
                    <td>
                      <strong>{r.selected_vendor ? r.selected_vendor.name : "-"}</strong>
                    </td>
                    <td className="amount-text">
                      {r.comparative_statement
                        ? r.comparative_statement.recommended_landed_cost_formatted
                        : r.estimated_total_cost_formatted}
                    </td>
                    <td>{r.final_hod_user || "HOD Approved"}</td>
                    <td>
                      {canCreate ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openCreatePoModal(r.id)}
                        >
                          Create &amp; Issue PO
                        </button>
                      ) : (
                        <StatusBadge status="Ready for PO" />
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                    No PRs awaiting Purchase Order creation.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="proc-section-card">
        <h3 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 700 }}>
          Issued &amp; Draft Procurement Purchase Orders
        </h3>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>PO #</th>
                <th>PR #</th>
                <th>Vendor</th>
                <th>Total (INR)</th>
                <th>Delivery Due</th>
                <th>Fulfillment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pos.length ? (
                pos.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="id-badge">{p.po_number}</span>
                    </td>
                    <td>
                      {p.pr_number} — {p.pr_title}
                    </td>
                    <td>
                      <strong>{p.vendor_name}</strong>
                    </td>
                    <td className="amount-text">
                      <strong>{p.total_amount_formatted}</strong>
                    </td>
                    <td>{p.delivery_due_date}</td>
                    <td>
                      {p.received_accepted_qty || 0} / {p.ordered_qty || 1} units
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="actions-cell" style={{ whiteSpace: "nowrap" }}>
                      <div className="actions-wrapper">
                        <a
                          className="btn btn-secondary btn-sm"
                          href={`${API_BASE}/api/procurement/purchase-orders/${p.id}/pdf/`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          PO PDF
                        </a>
                        {p.status === "Draft" && canCreate && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => issuePoNow(p.id)}
                          >
                            Issue PO
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                    No Procurement Purchase Orders created yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ProcModal
        open={Boolean(poModalReq)}
        badge="MODULE 10: GENERATE PURCHASE ORDER"
        title={poModalReq ? `Create Purchase Order — ${poModalReq.requisition_id}` : ""}
        subtitle={
          poModalReq
            ? `Approved Vendor: ${poModalReq.selected_vendor ? poModalReq.selected_vendor.name : "-"} | Approved By: ${
                poModalReq.final_hod_user || "HOD"
              }`
            : ""
        }
        wide={false}
        onClose={() => setPoModalReq(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPoModalReq(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={confirmCreatePo}>
              Create Purchase Order
            </button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <label className="form-label">Delivery Due Date</label>
              <input
                type="date"
                className="input-control"
                value={poDue}
                onChange={(e) => setPoDue(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Payment Terms</label>
              <input className="input-control" value={poPay} onChange={(e) => setPoPay(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="form-label">Shipping Address</label>
            <input className="input-control" value={poShip} onChange={(e) => setPoShip(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Billing Address</label>
            <input className="input-control" value={poBill} onChange={(e) => setPoBill(e.target.value)} />
          </div>
          <div>
            <label className="form-label">PO Terms &amp; Conditions</label>
            <textarea
              className="input-control"
              rows={3}
              value={poTerms}
              onChange={(e) => setPoTerms(e.target.value)}
            />
          </div>
          <label style={{ fontSize: 13 }}>
            <input
              type="checkbox"
              checked={issueNow}
              onChange={(e) => setIssueNow(e.target.checked)}
            />{" "}
            Issue PO immediately to Vendor &amp; notify Store for Goods Receipt
          </label>
        </div>
      </ProcModal>
    </>
  );
}
