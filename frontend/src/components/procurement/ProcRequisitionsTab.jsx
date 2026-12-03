import React, { useEffect, useState } from "react";
import { API_BASE, apiFetch, formatINR } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

const PR_STATUSES = [
  "Draft",
  "Pending HOD Approval",
  "Clarification Required",
  "HOD Rejected",
  "HOD Approved",
  "Officer Assigned",
  "RFQ Sent",
  "Technical Evaluation Pending",
  "Commercial Evaluation Pending",
  "Comparative Statement Pending",
  "Procurement Approval Pending",
  "Final HOD Approval Pending",
  "Ready for PO",
  "PO Issued",
  "Partially Received",
  "Goods Received",
  "Invoice Exception",
  "Process Complete",
];

const PR_PRIORITIES = ["Low", "Standard", "High", "Urgent", "Critical"];
const PR_DEPTS = ["Engineering", "Operations", "Finance", "IT Infrastructure", "HR", "Sales"];
const ITEM_CATS = ["Hardware", "Networking", "Software", "Furniture", "Services", "Consumables"];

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
  const [just, setJust] = useState("");
  const [specs, setSpecs] = useState("");
  const [items, setItems] = useState([
    { item_name: "", category: "Hardware", quantity: 1, unit_measure: "Units", estimated_unit_price: 0, specifications: "" },
  ]);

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
      setJust(existingReq.business_justification || "");
      setSpecs(existingReq.specification_notes || "");
      setItems(
        existingReq.items?.length
          ? existingReq.items.map((it) => ({ ...it }))
          : [{ item_name: "", category: "Hardware", quantity: 1, unit_measure: "Units", estimated_unit_price: 0, specifications: "" }]
      );
    } else {
      setTitle("");
      setDept("Engineering");
      setCostCentre("CC-ENG-101");
      setReqName(currentUser?.name || "");
      setReqDate(today);
      setDelDate(future);
      setUrgency("Standard");
      setJust("");
      setSpecs("");
      setItems([
        { item_name: "", category: "Hardware", quantity: 1, unit_measure: "Units", estimated_unit_price: 0, specifications: "" },
      ]);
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
            onClick={() =>
              setItems((prev) => [
                ...prev,
                { item_name: "", category: "Hardware", quantity: 1, unit_measure: "Units", estimated_unit_price: 0, specifications: "" },
              ])
            }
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
  onOpenNewPrModal,
  onOpenEditPrModal,
  onOpenViewPrModal,
}) {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [statusInput, setStatusInput] = useState("");
  const [priorityInput, setPriorityInput] = useState("");
  const [appliedFilters, setAppliedFilters] = useState({ q: "", status: "", priority: "" });
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page, page_size: 15 });
    if (appliedFilters.q) params.set("q", appliedFilters.q);
    if (appliedFilters.status) params.set("status", appliedFilters.status);
    if (appliedFilters.priority) params.set("priority", appliedFilters.priority);
    apiFetch(`/api/procurement/requisitions/?${params.toString()}`)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [page, appliedFilters, reloadNonce]);

  const rows = (data && data.requisitions) || [];

  return (
    <div className="proc-section-card">
      <div
        style={{
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
        }}
      >
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input
            type="text"
            className="input-control"
            placeholder="Search PR #, title, requester..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            style={{ width: 240 }}
          />
          <select
            className="input-control"
            style={{ width: 200 }}
            value={statusInput}
            onChange={(e) => setStatusInput(e.target.value)}
          >
            <option value="">All Workflow Statuses</option>
            {PR_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            className="input-control"
            style={{ width: 140 }}
            value={priorityInput}
            onChange={(e) => setPriorityInput(e.target.value)}
          >
            <option value="">All Priorities</option>
            {PR_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setPage(1);
              setAppliedFilters({
                q: searchInput.trim(),
                status: statusInput,
                priority: priorityInput,
              });
            }}
          >
            Search
          </button>
        </div>

        {(role === "ADMIN" || role === "REQUESTER") && (
          <button type="button" className="btn btn-primary" onClick={onOpenNewPrModal}>
            + Create Purchase Requisition
          </button>
        )}
      </div>

      <div className="table-responsive">
        <table className="data-table">
          <thead>
            <tr>
              <th>PR Number</th>
              <th>Title</th>
              <th>Requester</th>
              <th>Dept / Cost Centre</th>
              <th>Req. Date</th>
              <th>Estimated Amount</th>
              <th>Priority</th>
              <th>BPM Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((r) => {
                const canEdit =
                  (role === "ADMIN" || role === "REQUESTER") &&
                  ["Draft", "Clarification Required", "Revision Required"].includes(r.status);
                return (
                  <tr key={r.id}>
                    <td>
                      <span className="id-badge">{r.requisition_id}</span>
                    </td>
                    <td>
                      <strong>{r.title}</strong>
                      <br />
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {r.items_count || 0} item(s) | Officer: {r.assigned_officer || "Unassigned"}
                      </span>
                    </td>
                    <td>{r.requester_name}</td>
                    <td>
                      {r.department}
                      <br />
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{r.cost_centre}</span>
                    </td>
                    <td>{r.required_delivery_date}</td>
                    <td className="amount-text">
                      <strong>{r.estimated_total_cost_formatted}</strong>
                    </td>
                    <td>{r.urgency}</td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="actions-cell" style={{ whiteSpace: "nowrap" }}>
                      <div className="actions-wrapper">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onOpenViewPrModal(r.id)}
                        >
                          View
                        </button>
                        <a
                          className="btn btn-secondary btn-sm"
                          href={`${API_BASE}/api/procurement/requisitions/${r.id}/pdf/`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          PDF
                        </a>
                        {canEdit && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onOpenEditPrModal(r.id)}
                          >
                            Edit / Submit
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={9} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>
                  No Purchase Requisitions match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="proc-pagination">
        <span>
          Showing page {data?.page || 1} of {data?.total_pages || 1} (Total: {data?.count || 0} PRs)
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={(data?.page || 1) <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={(data?.page || 1) >= (data?.total_pages || 1)}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
