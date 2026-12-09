import React, { useEffect, useState } from "react";
import { API_BASE, apiFetch, formatINR } from "../../utils/api";
import ProcModal from "./ProcModal";
import ProcPoTab from "./ProcPoTab";
import StatusBadge from "./StatusBadge";

const PR_PRIORITIES = ["Low", "Standard", "High", "Urgent", "Critical"];
const PR_DEPTS = ["Engineering", "Operations", "Finance", "IT Infrastructure", "HR", "Sales"];
const ITEM_CATS = ["Hardware", "Networking", "Software", "Furniture", "Services", "Consumables"];

const EMPTY_PR_ITEM = {
  item_name: "",
  category: "Hardware",
  quantity: 1,
  unit_measure: "Units",
  estimated_unit_price: 0,
  specifications: "",
};

export function PrFormModal({ open, existingReq, currentUser, onClose, onSaved, showToast }) {
  const today = new Date().toISOString().split("T")[0];
  const future = new Date(Date.now() + 14 * 86400000).toISOString().split("T")[0];

  const [title, setTitle] = useState("");
  const [dept, setDept] = useState("Engineering");
  const [costCentre, setCostCentre] = useState("CC-ENG-101");
  const [reqName, setReqName] = useState("");
  const [reqDate, setReqDate] = useState(today);
  const [delDate, setDelDate] = useState(future);
  const [urgency, setUrgency] = useState("Standard");
  const [isEmergency, setIsEmergency] = useState(false);
  const [just, setJust] = useState("");
  const [specs, setSpecs] = useState("");
  const [items, setItems] = useState([{ ...EMPTY_PR_ITEM }]);

  useEffect(() => {
    if (!open) return;
    if (existingReq) {
      setTitle(existingReq.title || "");
      setDept(existingReq.department || "Engineering");
      setCostCentre(existingReq.cost_centre || "CC-ENG-101");
      setReqName(existingReq.requester_name || "");
      setReqDate(existingReq.requisition_date || today);
      setDelDate(existingReq.required_delivery_date || future);
      setUrgency(existingReq.urgency || "Standard");
      setIsEmergency(Boolean(existingReq.is_emergency));
      setJust(existingReq.business_justification || "");
      setSpecs(existingReq.specification_notes || "");
      setItems(
        existingReq.items?.length
          ? existingReq.items.map((it) => ({ ...it }))
          : [{ ...EMPTY_PR_ITEM }]
      );
    } else {
      setTitle("");
      setDept("Engineering");
      setCostCentre("CC-ENG-101");
      setReqName(currentUser?.name || "");
      setReqDate(today);
      setDelDate(future);
      setUrgency("Standard");
      setIsEmergency(false);
      setJust("");
      setSpecs("");
      setItems([{ ...EMPTY_PR_ITEM }]);
    }
  }, [open, existingReq, currentUser, today, future]);

  const grandTotal = items.reduce(
    (sum, it) => sum + (parseInt(it.quantity || 1, 10) || 0) * (parseFloat(it.estimated_unit_price || 0) || 0),
    0
  );

  async function savePr(asDraft) {
    if (!title.trim()) return showToast("Requisition Title is required.", "error");
    if (!items.length || items.some((it) => !String(it.item_name || "").trim())) {
      return showToast("Every line item must have a name.", "error");
    }
    const payload = {
      title: title.trim(),
      department: dept,
      cost_centre: costCentre.trim(),
      requester_name: reqName.trim(),
      requisition_date: reqDate,
      required_delivery_date: delDate,
      urgency,
      is_emergency: isEmergency,
      business_justification: just.trim(),
      specification_notes: specs.trim(),
      save_as_draft: asDraft,
      items: items.map((it) => ({
        item_name: it.item_name.trim(),
        category: it.category,
        quantity: parseInt(it.quantity || 1, 10),
        unit_measure: "Units",
        estimated_unit_price: parseFloat(it.estimated_unit_price || 0),
        specifications: (it.specifications || "").trim(),
      })),
    };
    try {
      if (existingReq) {
        await apiFetch(`/api/procurement/requisitions/${existingReq.id}/`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        if (!asDraft) {
          await apiFetch(`/api/procurement/requisitions/${existingReq.id}/submit/`, {
            method: "POST",
            body: JSON.stringify({}),
          });
        }
        showToast(asDraft ? "Draft PR updated." : "PR updated and submitted to HOD!", "success");
      } else {
        const res = await apiFetch("/api/procurement/requisitions/", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        showToast(res.message, "success");
      }
      onClose();
      onSaved();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  return (
    <ProcModal
      open={open}
      badge={existingReq ? `EDIT PR (${existingReq.requisition_id})` : "MODULE 1: NEW PURCHASE REQUISITION"}
      title={existingReq ? `Edit Purchase Requisition ${existingReq.requisition_id}` : "Create Purchase Requisition"}
      subtitle="Add line items, verify Indian Rupee totals, save as Draft or Submit for HOD Approval."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => savePr(true)}>
            Save as Draft
          </button>
          <button type="button" className="btn btn-primary" onClick={() => savePr(false)}>
            Submit for HOD Approval
          </button>
        </>
      }
    >
      <form id="procPrModalForm" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 10 }}>
          <div>
            <label className="form-label">Requisition Title *</label>
            <input
              className="input-control"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="e.g. Enterprise Firewall Upgrade"
            />
          </div>
          <div>
            <label className="form-label">Department</label>
            <select className="input-control" value={dept} onChange={(e) => setDept(e.target.value)}>
              {PR_DEPTS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Cost Centre Code</label>
            <input className="input-control" value={costCentre} onChange={(e) => setCostCentre(e.target.value)} />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
          <div>
            <label className="form-label">Requester Name</label>
            <input className="input-control" value={reqName} onChange={(e) => setReqName(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Requisition Date</label>
            <input type="date" className="input-control" value={reqDate} onChange={(e) => setReqDate(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Required Delivery Date *</label>
            <input
              type="date"
              className="input-control"
              value={delDate}
              onChange={(e) => setDelDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="form-label">Priority</label>
            <select className="input-control" value={urgency} onChange={(e) => setUrgency(e.target.value)}>
              {PR_PRIORITIES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, alignItems: "center" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
            <input type="checkbox" checked={isEmergency} onChange={(e) => setIsEmergency(e.target.checked)} />
            <span><strong>Emergency Purchase</strong> (expedited policy — post-facto audit logged)</span>
          </label>
          <div style={{ fontSize: 12, padding: "6px 10px", borderRadius: 6, background: grandTotal > 100000 ? "#fffbeb" : "#f0fdf4", color: grandTotal > 100000 ? "#92400e" : "#166534", border: "1px solid var(--border-color)" }}>
            <strong>Threshold Info:</strong> {grandTotal > 100000 ? "Est. > ₹1,00,000 (Escalates to Procurement Head)" : "Within Dept HOD Approval Limit"}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <label className="form-label">Business Justification *</label>
            <textarea className="input-control" rows={2} value={just} onChange={(e) => setJust(e.target.value)} required />
          </div>
          <div>
            <label className="form-label">Technical Specifications Summary</label>
            <textarea className="input-control" rows={2} value={specs} onChange={(e) => setSpecs(e.target.value)} />
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
          <h4 style={{ margin: 0, fontSize: 14 }}>Line Items</h4>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setItems((prev) => [...prev, { ...EMPTY_PR_ITEM }])}
          >
            + Add Line Item
          </button>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Item Name *</th>
                <th>Category</th>
                <th>Qty</th>
                <th>Est. Unit Price (&#8377;)</th>
                <th>Est. Total</th>
                <th>Specs</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((it, idx) => (
                <tr key={idx}>
                  <td>
                    <input
                      type="text"
                      className="input-control"
                      value={it.item_name}
                      placeholder="Item Name"
                      onChange={(e) =>
                        setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, item_name: e.target.value } : x)))
                      }
                      required
                    />
                  </td>
                  <td>
                    <select
                      className="input-control"
                      value={it.category}
                      onChange={(e) =>
                        setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x)))
                      }
                    >
                      {ITEM_CATS.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="number"
                      min="1"
                      className="input-control"
                      value={it.quantity}
                      style={{ width: 72 }}
                      onChange={(e) =>
                        setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="input-control"
                      value={it.estimated_unit_price}
                      style={{ width: 115 }}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, estimated_unit_price: e.target.value } : x))
                        )
                      }
                    />
                  </td>
                  <td className="amount-text">
                    {formatINR((parseInt(it.quantity || 1, 10) || 0) * (parseFloat(it.estimated_unit_price || 0) || 0))}
                  </td>
                  <td>
                    <input
                      type="text"
                      className="input-control"
                      value={it.specifications || ""}
                      placeholder="Technical spec"
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, specifications: e.target.value } : x))
                        )
                      }
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => {
                        if (items.length <= 1) return showToast("At least 1 line item is required.", "error");
                        setItems((prev) => prev.filter((_, i) => i !== idx));
                      }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ textAlign: "right", fontSize: 15, fontWeight: 800, color: "#1e3a8a" }}>
          Estimated Grand Total: <span>{formatINR(grandTotal)}</span>
        </div>
      </form>
    </ProcModal>
  );
}

export function PrDetailModal({ req, onClose }) {
  if (!req) return null;
  return (
    <ProcModal
      open={Boolean(req)}
      badge="PURCHASE REQUISITION DOSSIER"
      title={`${req.requisition_id} — ${req.title}`}
      subtitle={`Status: ${req.status} | Step ${req.current_step} / 14`}
      onClose={onClose}
      footer={
        <>
          <a
            className="btn btn-secondary"
            href={`${API_BASE}/api/procurement/requisitions/${req.id}/pdf/`}
            target="_blank"
            rel="noreferrer"
          >
            Download PR PDF
          </a>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 10,
          background: "#f8fafc",
          padding: 12,
          borderRadius: 8,
          border: "1px solid var(--border-color)",
          fontSize: 13,
          marginBottom: 14,
        }}
      >
        <div>
          <strong>Requester:</strong> {req.requester_name}
        </div>
        <div>
          <strong>Department / Cost Centre:</strong> {req.department} / {req.cost_centre}
        </div>
        <div>
          <strong>PR Date:</strong> {req.requisition_date} | <strong>Delivery Date:</strong>{" "}
          {req.required_delivery_date}
        </div>
        <div>
          <strong>Priority:</strong> {req.urgency} | <strong>Est. Total:</strong>{" "}
          <strong>{req.estimated_total_cost_formatted}</strong>
        </div>
        <div>
          <strong>HOD Status:</strong> {req.hod_approval_status} ({req.hod_remarks || "-"})
        </div>
        <div>
          <strong>Assigned Officer:</strong> {req.assigned_officer || "Unassigned"}
        </div>
        <div>
          <strong>Proc Head Decision:</strong> {req.procurement_approval_status} | <strong>Final HOD:</strong>{" "}
          {req.final_hod_approval_status}
        </div>
        <div>
          <strong>Selected Vendor:</strong> {req.selected_vendor ? req.selected_vendor.name : "Pending"}
        </div>
      </div>

      <div style={{ marginBottom: 12, fontSize: 13 }}>
        <strong>Business Justification:</strong> {req.business_justification || "-"}
        <br />
        <strong>Technical Specifications:</strong> {req.specification_notes || "-"}
      </div>

      <h4 style={{ fontSize: 13.5, margin: "10px 0 6px" }}>Line Items</h4>
      <table className="data-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Category</th>
            <th>Qty</th>
            <th>Unit Price</th>
            <th>Est. Total</th>
            <th>Specs</th>
          </tr>
        </thead>
        <tbody>
          {(req.items || []).map((it, idx) => (
            <tr key={idx}>
              <td>
                <strong>{it.item_name}</strong>
              </td>
              <td>{it.category}</td>
              <td>
                {it.quantity} {it.unit_measure}
              </td>
              <td className="amount-text">{it.estimated_unit_price_formatted}</td>
              <td className="amount-text">
                <strong>{it.estimated_total_formatted}</strong>
              </td>
              <td>{it.specifications}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ProcModal>
  );
}

export default function ProcRequisitionsTab({
  role,
  reloadNonce,
  onReloadAll,
  onOpenNewPrModal,
  onOpenEditPrModal,
  onOpenViewPrModal,
  showToast,
  controlledSubView,
  hideSubnav = false,
}) {
  const [subView, setSubView] = useState("pr-list");
  const activeSubView = controlledSubView || subView;
  const [reqs, setReqs] = useState([]);
  const [searchQ, setSearchQ] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    const qs = searchQ.trim() ? `?q=${encodeURIComponent(searchQ.trim())}&page_size=50` : "?page_size=50";
    apiFetch(`/api/procurement/requisitions/${qs}`)
      .then((res) => {
        if (!cancelled) setReqs(res.requisitions || []);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce, searchQ]);

  async function submitPrNow(prId) {
    try {
      const res = await apiFetch(`/api/procurement/requisitions/${prId}/submit/`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      showToast(res.message || "PR submitted to HOD.", "success");
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  const canReviseRole = ["ADMIN", "REQUESTER"].includes(role);
  const canUseDirectForm = ["ADMIN", "REQUESTER"].includes(role);

  return (
    <>
      {!hideSubnav && (
      <div className="purchase-subnav-container" style={{ marginBottom: 16 }}>
        <div className="purchase-subnav-buttons">
          <button
            type="button"
            className={`btn-purchase-sub ${activeSubView === "pr-list" ? "active" : ""}`}
            onClick={() => setSubView("pr-list")}
          >
            <span>Purchase Requisitions ({reqs.length})</span>
          </button>
          {canUseDirectForm && (
            <button
              type="button"
              className={`btn-purchase-sub ${activeSubView === "po-form" ? "active" : ""}`}
              onClick={() => setSubView("po-form")}
            >
              <span>Purchase Request Form &amp; Line Items</span>
            </button>
          )}
        </div>
      </div>
      )}

      {activeSubView === "pr-list" ? (
        <div className="proc-section-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16 }}>Step 1: Need Identification &amp; Purchase Requisitions</h3>
              <p className="proc-card-desc" style={{ margin: "3px 0 0" }}>
                Create, revise, and submit Purchase Requisitions with cost centre budget codes, required delivery dates, and estimated totals.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="text"
                className="input-control"
                style={{ width: 220 }}
                placeholder="Filter PR #, title, cost centre..."
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
              />
              {canReviseRole && onOpenNewPrModal && (
                <button type="button" className="btn btn-primary btn-sm" onClick={onOpenNewPrModal}>
                  + New PR
                </button>
              )}
            </div>
          </div>

          {error ? (
            <div style={{ color: "#b91c1c", fontSize: 13 }}>{error}</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>PR # / Title</th>
                    <th>Dept / Cost Centre</th>
                    <th>Delivery &amp; Priority</th>
                    <th>Est. Cost &amp; Threshold</th>
                    <th>Workflow Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reqs.length ? (
                    reqs.map((r) => {
                      const canEditThis =
                        canReviseRole &&
                        ["Draft", "Clarification Required", "Revision Required", "HOD Rejected", "Dept Rejected"].includes(r.status);
                      return (
                        <tr key={r.id}>
                          <td>
                            <strong>{r.requisition_id}</strong>
                            <div style={{ fontWeight: 600 }}>{r.title}</div>
                            <div className="proc-muted-xs">Requester: {r.requester_name} &middot; {r.items_count} item(s)</div>
                          </td>
                          <td>
                            <div>{r.department}</div>
                            <div className="proc-muted-xs">{r.cost_centre}</div>
                          </td>
                          <td>
                            <div>Due: {r.required_delivery_date}</div>
                            <div className="proc-muted-xs">
                              {r.urgency}
                              {r.is_emergency && (
                                <span className="badge badge-red" style={{ marginLeft: 5, fontSize: 10 }}>
                                  Emergency
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="amount-text">
                            <strong>{r.estimated_total_cost_formatted}</strong>
                            <div className="proc-muted-xs">{r.spending_threshold_note}</div>
                          </td>
                          <td>
                            <StatusBadge status={r.status} />
                            {r.po_number && (
                              <div className="proc-muted-xs">PO: {r.po_number}</div>
                            )}
                          </td>
                          <td className="text-right" style={{ whiteSpace: "nowrap" }}>
                            {onOpenViewPrModal && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ marginRight: 4 }}
                                onClick={() => onOpenViewPrModal(r.id)}
                              >
                                View
                              </button>
                            )}
                            {canEditThis && onOpenEditPrModal && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ marginRight: 4 }}
                                onClick={() => onOpenEditPrModal(r.id)}
                              >
                                Revise
                              </button>
                            )}
                            {canEditThis && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                style={{ marginRight: 4 }}
                                onClick={() => submitPrNow(r.id)}
                              >
                                Submit
                              </button>
                            )}
                            <a
                              className="btn btn-secondary btn-sm"
                              href={`${API_BASE}/api/procurement/requisitions/${r.id}/pdf/`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              PDF
                            </a>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        No Purchase Requisitions found. Click &ldquo;+ New Purchase Requisition&rdquo; above to create one.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <ProcPoTab
          role={role}
          stepMode="step1"
          controlledSection="po-form"
          hideSubnav
          reloadNonce={reloadNonce}
          onReloadAll={onReloadAll}
          showToast={showToast}
        />
      )}
    </>
  );
}
