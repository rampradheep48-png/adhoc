import React, { useEffect, useMemo, useState } from "react";
import { API_BASE, apiFetch, formatCurrency } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

const DEFAULT_TERMS =
  "1. Quote PO number on all delivery notes and invoices.\n2. Goods subject to quality inspection upon receipt.\n3. Payment released strictly after 3-way matching.";

const PRODUCT_CATEGORIES = [
  "Laptops & Mobile Workstations",
  "Desktop Computers & All-in-Ones",
  "Servers & Datacenter Compute",
  "Cloud Infrastructure & Virtual Machines",
  "Enterprise Software Licenses & SaaS",
  "Networking Switches, Routers & Firewalls",
  "Cybersecurity & Endpoint Protection",
  "Computer Monitors & Display Solutions",
  "Office Furniture & Ergonomic Desks/Chairs",
  "Video Conferencing & Meeting Room Systems",
  "Peripherals, Keyboards, Mice & Docks",
  "Storage Systems, NAS & Backup Appliances",
  "IT Maintenance, Support SLAs & Consulting",
  "Printing, Consumables & Office Supplies",
];

const DEPARTMENTS = [
  "Engineering",
  "Operations",
  "Finance",
  "IT Infrastructure",
  "Procurement",
  "HR",
  "Sales",
];

const EMPTY_ITEM = {
  item_name: "",
  category: "Laptops & Mobile Workstations",
  specifications: "",
  quantity: 1,
  unit_price: "",
  discount_percent: 0,
};

export default function ProcPoTab({ role, reloadNonce, onReloadAll, showToast }) {
  const todayStr = new Date().toISOString().split("T")[0];
  const defaultDueStr = new Date(Date.now() + 14 * 86400000).toISOString().split("T")[0];

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const canCreate = ["ADMIN", "REQUESTER", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT"].includes(role);
  const canIssuePo = ["ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"].includes(role);
  const canHodReview = ["HOD", "ADMIN"].includes(role);
  const canAssignTeam = ["HOD", "PROCUREMENT_HEAD", "ADMIN"].includes(role);

  const [activeSection, setActiveSection] = useState(() => (canCreate ? "po-form" : "po-list"));
  useEffect(() => {
    if (!canCreate && activeSection === "po-form") {
      setActiveSection("po-list");
    }
  }, [canCreate, activeSection]);

  // Purchase Order Form State
  const [showOrderForm, setShowOrderForm] = useState(true);
  const [vendorSelect, setVendorSelect] = useState("");
  const [customVendorName, setCustomVendorName] = useState("");
  const [orderDept, setOrderDept] = useState("Engineering");
  const [directPoNum, setDirectPoNum] = useState("");
  const [orderDate, setOrderDate] = useState(todayStr);
  const [deliveryDueDate, setDeliveryDueDate] = useState(defaultDueStr);
  const [paymentTerms, setPaymentTerms] = useState("Net 30 Days");
  const [orderNotes, setOrderNotes] = useState("");
  const [taxRate, setTaxRate] = useState(18);
  const [discountType, setDiscountType] = useState("fixed");
  const [discountValue, setDiscountValue] = useState(0);
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [lineItems, setLineItems] = useState([{ ...EMPTY_ITEM }]);
  const [placingOrder, setPlacingOrder] = useState(false);

  // HOD Review / Procurement Team Assignment Modal State
  const [assignModalPo, setAssignModalPo] = useState(null);
  const [assignOfficerId, setAssignOfficerId] = useState("");
  const [assignPriority, setAssignPriority] = useState("Standard");
  const [assignRemarks, setAssignRemarks] = useState("");
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // HOD-approved PR -> PO Modal State
  const [poModalReq, setPoModalReq] = useState(null);
  const [productSearch, setProductSearch] = useState("");
  const [poSearch, setPoSearch] = useState("");
  const [poStatusFilter, setPoStatusFilter] = useState("");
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
        if (!cancelled) {
          setData(res);
          const vList = res.vendors || [];
          setVendorSelect((prev) => prev || (vList[0] ? String(vList[0].id) : "__custom__"));
          if (res.next_po_number) {
            setDirectPoNum(res.next_po_number);
          }
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  const vendors = (data && data.vendors) || [];
  const officers = (data && data.officers) || [];
  const ready = (data && data.ready_for_po) || [];
  const pos = (data && data.purchase_orders) || [];

  const filteredPos = useMemo(() => {
    const q = poSearch.trim().toLowerCase();
    return pos.filter((p) => {
      if (poStatusFilter && p.status !== poStatusFilter) return false;
      if (!q) return true;
      return (
        (p.po_number || "").toLowerCase().includes(q) ||
        (p.pr_number || "").toLowerCase().includes(q) ||
        (p.vendor_name || "").toLowerCase().includes(q) ||
        (p.pr_title || "").toLowerCase().includes(q)
      );
    });
  }, [pos, poSearch, poStatusFilter]);

  const poStats = useMemo(() => {
    const totalSpend = pos.reduce((s, p) => s + (parseFloat(p.total_amount) || 0), 0);
    const issuedCount = pos.filter((p) => ["Issued", "Fulfilled", "Partially Fulfilled"].includes(p.status)).length;
    const draftCount = pos.filter((p) => p.status === "Draft").length;
    return { count: pos.length, totalSpend, issuedCount, draftCount };
  }, [pos]);

  const totals = useMemo(() => {
    let subtotal = 0;
    lineItems.forEach((it) => {
      const qty = parseInt(it.quantity, 10) || 0;
      const price = parseFloat(it.unit_price) || 0;
      const discPct = parseFloat(it.discount_percent) || 0;
      const gross = qty * price;
      subtotal += Math.max(0, gross - gross * (discPct / 100));
    });
    const tRate = parseFloat(taxRate) || 0;
    const taxAmount = subtotal * (tRate / 100);
    const afterTax = subtotal + taxAmount;
    const dVal = parseFloat(discountValue) || 0;
    const discountAmount = Math.min(
      afterTax,
      discountType === "percent" ? afterTax * (dVal / 100) : dVal
    );
    const addl = parseFloat(additionalCharges) || 0;
    const netAmount = Math.max(0, afterTax - discountAmount + addl);
    return { subtotal, tRate, taxAmount, discountAmount, addl, netAmount };
  }, [lineItems, taxRate, discountType, discountValue, additionalCharges]);

  if (error) {
    return (
      <div className="proc-section-card" style={{ borderLeft: "4px solid #dc2626", color: "#991b1b" }}>
        <strong>Error loading screen:</strong> {error}
      </div>
    );
  }

  function updateItem(idx, field, val) {
    setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: val } : it)));
  }

  function addItemRow() {
    setLineItems((prev) => [...prev, { ...EMPTY_ITEM }]);
  }

  function removeItemRow(idx) {
    setLineItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  async function submitDirectOrder(e) {
    e.preventDefault();
    const isCustom = vendorSelect === "__custom__" || !vendors.length;
    if (isCustom && !customVendorName.trim()) {
      return showToast("Please select a supplier or enter a supplier name.", "error");
    }
    const validItems = lineItems
      .filter((it) => (it.item_name || "").trim())
      .map((it) => ({
        item_name: it.item_name.trim(),
        category: it.category,
        specifications: (it.specifications || "").trim(),
        quantity: parseInt(it.quantity, 10) || 1,
        unit_price: parseFloat(it.unit_price) || 0,
        discount_percent: parseFloat(it.discount_percent) || 0,
      }));
    if (!validItems.length) {
      return showToast("Add at least one product item to order.", "error");
    }

    setPlacingOrder(true);
    try {
      const payload = {
        po_number: "",
        department: orderDept,
        order_date: orderDate,
        delivery_due_date: deliveryDueDate,
        payment_terms: paymentTerms.trim() || "Net 30 Days",
        tax_rate: parseFloat(taxRate) || 0,
        discount_type: discountType,
        discount_value: parseFloat(discountValue) || 0,
        additional_charges: parseFloat(additionalCharges) || 0,
        notes: orderNotes.trim(),
        submit_for_hod: true,
        issue_immediately: false,
        items: validItems,
      };
      if (isCustom) {
        payload.vendor_name = customVendorName.trim();
      } else {
        payload.vendor_id = vendorSelect;
      }

      const res = await apiFetch("/api/procurement/purchase-orders/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      showToast(res.message || "Purchase Order created!", "success");
      setDirectPoNum(res.next_po_number || "");
      setCustomVendorName("");
      setOrderNotes("");
      setDiscountValue(0);
      setAdditionalCharges(0);
      setLineItems([{ ...EMPTY_ITEM }]);
      onReloadAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setPlacingOrder(false);
    }
  }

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

  function openAssignModal(po) {
    setAssignModalPo(po);
    setAssignOfficerId(
      po.assigned_officer_id
        ? String(po.assigned_officer_id)
        : officers[0]
        ? String(officers[0].id)
        : ""
    );
    setAssignPriority("Standard");
    setAssignRemarks("");
  }

  async function submitHodPoDecision(actionType) {
    if (!assignModalPo) return;
    const isPendingHod = assignModalPo.hod_approval_status === "Pending";
    setAssignSubmitting(true);
    try {
      if (isPendingHod && actionType === "reject") {
        if (!assignRemarks.trim()) {
          setAssignSubmitting(false);
          return showToast("Rejection reason is mandatory.", "error");
        }
        const res = await apiFetch(`/api/procurement/hod/${assignModalPo.requisition_id}/reject/`, {
          method: "POST",
          body: JSON.stringify({ reason: assignRemarks.trim() }),
        });
        showToast(res.message, "info");
      } else if (isPendingHod) {
        const res = await apiFetch(`/api/procurement/hod/${assignModalPo.requisition_id}/approve/`, {
          method: "POST",
          body: JSON.stringify({
            comments: assignRemarks.trim() || "Approved by HOD.",
            officer_id: assignOfficerId ? parseInt(assignOfficerId, 10) : null,
            priority: assignPriority,
            instructions: assignRemarks.trim(),
          }),
        });
        showToast(res.message, "success");
      } else if (assignModalPo.assigned_officer_id) {
        if (!assignOfficerId) {
          setAssignSubmitting(false);
          return showToast("Select a Procurement Officer.", "error");
        }
        const res = await apiFetch("/api/procurement/head/reassign/", {
          method: "POST",
          body: JSON.stringify({
            requisition_id: assignModalPo.requisition_id,
            new_officer_id: parseInt(assignOfficerId, 10),
            reassignment_reason: assignRemarks.trim() || "Reassigned by HOD / Procurement Head",
          }),
        });
        showToast(res.message, "success");
      } else {
        if (!assignOfficerId) {
          setAssignSubmitting(false);
          return showToast("Select a Procurement Officer.", "error");
        }
        const res = await apiFetch("/api/procurement/head/assign/", {
          method: "POST",
          body: JSON.stringify({
            requisition_id: assignModalPo.requisition_id,
            officer_id: parseInt(assignOfficerId, 10),
            priority: assignPriority,
            instructions: assignRemarks.trim(),
          }),
        });
        showToast(res.message, "success");
      }
      setAssignModalPo(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setAssignSubmitting(false);
    }
  }

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "var(--accent-light)", color: "var(--accent)" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <line x1="3" y1="9" x2="21" y2="9" />
            </svg>
          </div>
          <div>
            <div className="stat-val">{poStats.count}</div>
            <div className="stat-desc">Total Purchase Orders</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800, fontSize: 20 }}>
            &#8377;
          </div>
          <div>
            <div className="stat-val">{formatCurrency(poStats.totalSpend)}</div>
            <div className="stat-desc">Total PO Spend</div>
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
            <div className="stat-val">{ready.length + poStats.draftCount}</div>
            <div className="stat-desc">Pending / Draft Orders</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dbeafe", color: "#1d4ed8" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div>
            <div className="stat-val">{poStats.issuedCount}</div>
            <div className="stat-desc">Issued &amp; Fulfilled Orders</div>
          </div>
        </div>
      </div>

      <div className="purchase-subnav-container" style={{ marginBottom: 18 }}>
        <div className="purchase-subnav-buttons">
          {canCreate && (
            <button
              type="button"
              className={`btn-purchase-sub ${activeSection === "po-form" ? "active" : ""}`}
              id="btnPoSecForm"
              onClick={() => setActiveSection("po-form")}
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="12" y1="18" x2="12" y2="12" />
                <line x1="9" y1="15" x2="15" y2="15" />
              </svg>
              <span>Purchase Order</span>
            </button>
          )}
          <button
            type="button"
            className={`btn-purchase-sub ${activeSection === "po-list" ? "active" : ""}`}
            id="btnPoSecList"
            onClick={() => setActiveSection("po-list")}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="8" y1="6" x2="21" y2="6" />
              <line x1="8" y1="12" x2="21" y2="12" />
              <line x1="8" y1="18" x2="21" y2="18" />
              <line x1="3" y1="6" x2="3.01" y2="6" />
              <line x1="3" y1="12" x2="3.01" y2="12" />
              <line x1="3" y1="18" x2="3.01" y2="18" />
            </svg>
            <span>List of Purchase Orders ({pos.length})</span>
          </button>
          <button
            type="button"
            className={`btn-purchase-sub ${activeSection === "ordered-products" ? "active" : ""}`}
            id="btnPoSecProducts"
            onClick={() => setActiveSection("ordered-products")}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="21 8 21 21 3 21 3 8" />
              <rect x="1" y="3" width="22" height="5" />
            </svg>
            <span>Ordered Product List</span>
          </button>
          <button
            type="button"
            className={`btn-purchase-sub ${activeSection === "hod-approved" ? "active" : ""}`}
            id="btnPoSecHodApproved"
            onClick={() => setActiveSection("hod-approved")}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 11l3 3L22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
            <span>HOD Approved PRs ({ready.length})</span>
          </button>
        </div>
      </div>

      {activeSection === "po-form" && canCreate && (
        <form onSubmit={submitDirectOrder}>
          <section className="form-card" style={{ marginBottom: 18 }}>
            <div className="form-card-header">
              <div className="form-card-title">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="12" y1="18" x2="12" y2="12" />
                  <line x1="9" y1="15" x2="15" y2="15" />
                </svg>
                <span>Purchase Order Form</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowOrderForm((v) => !v)}
              >
                {showOrderForm ? "Collapse Details" : "+ Expand Details"}
              </button>
            </div>

            {showOrderForm && (
              <div className="form-grid-po">
                <div className="form-group">
                  <label className="form-label">Supplier *</label>
                  <select
                    className="input-control"
                    value={vendorSelect}
                    onChange={(e) => setVendorSelect(e.target.value)}
                  >
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.vendor_code})
                      </option>
                    ))}
                    <option value="__custom__">+ Enter Custom Supplier...</option>
                  </select>
                </div>

                {(vendorSelect === "__custom__" || !vendors.length) && (
                  <div className="form-group">
                    <label className="form-label">Custom Supplier Name *</label>
                    <input
                      type="text"
                      className="input-control"
                      placeholder="e.g. Dell Technologies"
                      value={customVendorName}
                      onChange={(e) => setCustomVendorName(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Department</label>
                  <select
                    className="input-control"
                    value={orderDept}
                    onChange={(e) => setOrderDept(e.target.value)}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="fProcPoNumber">
                    PO Number
                  </label>
                  <input
                    id="fProcPoNumber"
                    type="text"
                    className="input-control"
                    placeholder="Generated automatically"
                    value={directPoNum}
                    readOnly
                    style={{ background: "#f8fafc", fontWeight: 700, color: "var(--accent)", cursor: "default" }}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Order Date</label>
                  <input
                    type="date"
                    className="input-control"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Delivery Due Date</label>
                  <input
                    type="date"
                    className="input-control"
                    value={deliveryDueDate}
                    onChange={(e) => setDeliveryDueDate(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Payment Terms</label>
                  <input
                    type="text"
                    className="input-control"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Order Notes / Remarks</label>
                  <input
                    type="text"
                    className="input-control"
                    placeholder="Delivery instructions or specifications"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                  />
                </div>
              </div>
            )}
          </section>

          <section className="form-card" style={{ marginBottom: 18 }}>
            <div className="form-card-header">
              <div className="form-card-title">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="21 8 21 21 3 21 3 8" />
                  <rect x="1" y="3" width="22" height="5" />
                </svg>
                <span>Product Line Items</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addItemRow}>
                + Add Product Item
              </button>
            </div>

                <div className="table-responsive">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Product / Item Name *</th>
                        <th>Category</th>
                        <th style={{ width: 90 }}>Qty *</th>
                        <th style={{ width: 130 }}>Unit Price (&#8377;) *</th>
                        <th style={{ width: 90 }}>Disc %</th>
                        <th style={{ width: 130 }}>Line Total</th>
                        <th style={{ width: 60 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {lineItems.map((it, idx) => {
                        const q = parseInt(it.quantity, 10) || 0;
                        const p = parseFloat(it.unit_price) || 0;
                        const dp = parseFloat(it.discount_percent) || 0;
                        const lt = Math.max(0, q * p * (1 - dp / 100));
                        return (
                          <tr key={idx}>
                            <td>
                              <input
                                type="text"
                                className="input-control"
                                placeholder="e.g. ThinkPad X1 Carbon"
                                value={it.item_name}
                                onChange={(e) => updateItem(idx, "item_name", e.target.value)}
                                required
                              />
                            </td>
                            <td>
                              <select
                                className="input-control"
                                value={it.category}
                                onChange={(e) => updateItem(idx, "category", e.target.value)}
                              >
                                {PRODUCT_CATEGORIES.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <input
                                type="number"
                                min="1"
                                className="input-control"
                                value={it.quantity}
                                onChange={(e) => updateItem(idx, "quantity", e.target.value)}
                                required
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className="input-control"
                                placeholder="0.00"
                                value={it.unit_price}
                                onChange={(e) => updateItem(idx, "unit_price", e.target.value)}
                                required
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="0.5"
                                className="input-control"
                                value={it.discount_percent}
                                onChange={(e) => updateItem(idx, "discount_percent", e.target.value)}
                              />
                            </td>
                            <td className="amount-text">
                              <strong>{formatCurrency(lt)}</strong>
                            </td>
                            <td>
                              {lineItems.length > 1 && (
                                <button
                                  type="button"
                                  className="btn-icon btn-icon-delete"
                                  title="Remove item"
                                  onClick={() => removeItemRow(idx)}
                                >
                                  &times;
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              <div className="form-grid-po" style={{ marginTop: 14 }}>
                <div className="form-group">
                  <label className="form-label">GST / Tax Rate (%)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    className="input-control"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Order Discount</label>
                  <div style={{ display: "flex", gap: 6 }}>
                    <select
                      className="input-control"
                      style={{ width: 95 }}
                      value={discountType}
                      onChange={(e) => setDiscountType(e.target.value)}
                    >
                      <option value="fixed">&#8377; Fixed</option>
                      <option value="percent">% Pct</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="input-control"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Freight / Additional Charges (&#8377;)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input-control"
                    value={additionalCharges}
                    onChange={(e) => setAdditionalCharges(e.target.value)}
                  />
                </div>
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
                <div style={{ display: "flex", flexWrap: "wrap", gap: 18, fontSize: 13 }}>
                  <span>Subtotal: <strong>{formatCurrency(totals.subtotal)}</strong></span>
                  <span>GST ({totals.tRate}%): <strong>{formatCurrency(totals.taxAmount)}</strong></span>
                  {totals.discountAmount > 0 && (
                    <span style={{ color: "#15803d" }}>
                      Discount: <strong>-{formatCurrency(totals.discountAmount)}</strong>
                    </span>
                  )}
                  <span style={{ fontSize: 15, color: "#1d4ed8" }}>
                    Total Net Amount: <strong>{formatCurrency(totals.netAmount)}</strong>
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                    Sent to HOD for review &amp; Procurement Team assignment
                  </span>
                  <button type="submit" className="btn btn-primary" disabled={placingOrder}>
                    {placingOrder ? "Submitting Order..." : "Submit Purchase Order"}
                  </button>
                </div>
              </div>
          </section>
        </form>
      )}

      {activeSection === "po-list" && (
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
            List of Purchase Orders ({filteredPos.length})
          </h3>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              type="text"
              className="input-control"
              style={{ width: 220 }}
              placeholder="Search PO #, PR #, Supplier..."
              value={poSearch}
              onChange={(e) => setPoSearch(e.target.value)}
            />
            <select
              className="input-control"
              style={{ width: 190 }}
              value={poStatusFilter}
              onChange={(e) => setPoStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="Pending HOD Approval">Pending HOD Approval</option>
              <option value="Approved">Approved</option>
              <option value="Draft">Draft</option>
              <option value="Issued">Issued</option>
              <option value="Partially Fulfilled">Partially Fulfilled</option>
              <option value="Fulfilled">Fulfilled</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>PO #</th>
                <th>Order / PR #</th>
                <th>Supplier</th>
                <th>Total (INR)</th>
                <th>HOD Approval</th>
                <th>Procurement Team</th>
                <th>PO Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPos.length ? (
                filteredPos.map((p) => {
                  const isHodPending = p.hod_approval_status === "Pending";
                  const canShowReviewAssign =
                    (isHodPending && canHodReview) ||
                    (!isHodPending && p.hod_approval_status === "Approved" && canAssignTeam);
                  const canDoIssue =
                    canIssuePo &&
                    p.final_hod_approval_status === "Approved" &&
                    (p.status === "Draft" || p.status === "Approved");
                  return (
                    <tr key={p.id}>
                      <td>
                        <span className="id-badge">{p.po_number}</span>
                      </td>
                      <td>
                        <div>
                          <strong>{p.pr_title}</strong>
                        </div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          {p.pr_number} &middot; {p.department}
                        </div>
                      </td>
                      <td>
                        <strong>{p.vendor_name}</strong>
                      </td>
                      <td className="amount-text">
                        <strong>{p.total_amount_formatted}</strong>
                      </td>
                      <td>
                        <StatusBadge status={p.hod_approval_status || "Pending"} />
                      </td>
                      <td>
                        {p.assigned_officer ? (
                          <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
                            {p.assigned_officer}
                          </span>
                        ) : (
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Unassigned</span>
                        )}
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
                          {canShowReviewAssign && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openAssignModal(p)}
                            >
                              {isHodPending
                                ? "HOD Approve & Assign"
                                : p.assigned_officer
                                ? "Reassign Team"
                                : "Assign Team"}
                            </button>
                          )}
                          {canDoIssue && (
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
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                    No Purchase Orders created yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {activeSection === "ordered-products" && (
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
            Ordered Product List
          </h3>
          <input
            type="text"
            className="input-control"
            style={{ width: 250 }}
            placeholder="Filter ordered products (item, category, PO #, supplier)..."
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
          />
        </div>
        {(() => {
          const pTerm = productSearch.trim().toLowerCase();
          const orderedItems = [];
          pos.forEach((p) => {
            (p.items || []).forEach((it, idx) => {
              const row = {
                key: `${p.id}-${it.id || idx}`,
                po: p,
                item_name: it.item_name || "-",
                category: it.category || "-",
                quantity: it.quantity ?? 0,
                unit_measure: it.unit_measure || "Unit",
                unit_price_formatted: it.unit_price_formatted || formatCurrency(it.unit_price || 0),
                line_total_formatted: it.line_total_formatted || formatCurrency(it.line_total || 0),
                specifications: it.specifications || "-",
              };
              if (
                !pTerm ||
                row.item_name.toLowerCase().includes(pTerm) ||
                row.category.toLowerCase().includes(pTerm) ||
                (p.po_number || "").toLowerCase().includes(pTerm) ||
                (p.vendor_name || "").toLowerCase().includes(pTerm)
              ) {
                orderedItems.push(row);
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
                    <th>Qty</th>
                    <th>Unit Price</th>
                    <th>Line Total</th>
                    <th>Specs</th>
                    <th>PO #</th>
                    <th>Supplier</th>
                    <th>Status</th>
                    <th>PO PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {orderedItems.length ? (
                    orderedItems.map((row) => (
                      <tr key={row.key}>
                        <td>
                          <strong>{row.item_name}</strong>
                        </td>
                        <td>{row.category}</td>
                        <td>
                          <strong>{row.quantity}</strong> {row.unit_measure}
                        </td>
                        <td className="amount-text">{row.unit_price_formatted}</td>
                        <td className="amount-text">
                          <strong>{row.line_total_formatted}</strong>
                        </td>
                        <td style={{ fontSize: 11.5, color: "var(--text-muted)", maxWidth: 180 }}>
                          {row.specifications}
                        </td>
                        <td>
                          <span className="id-badge">{row.po.po_number}</span>
                        </td>
                        <td>{row.po.vendor_name}</td>
                        <td>
                          <StatusBadge status={row.po.status} />
                        </td>
                        <td>
                          <a
                            className="btn btn-secondary btn-sm"
                            href={`${API_BASE}/api/procurement/purchase-orders/${row.po.id}/pdf/`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            PO PDF
                          </a>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={10} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                        No ordered products found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>
      )}

      {activeSection === "hod-approved" && (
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
                <th>Approved Supplier</th>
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
                      {canIssuePo ? (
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
      )}

      <ProcModal
        open={Boolean(assignModalPo)}
        badge="HOD REVIEW & PROCUREMENT TEAM ASSIGNMENT"
        title={assignModalPo ? `Review & Assign — ${assignModalPo.po_number}` : ""}
        subtitle={
          assignModalPo
            ? `${assignModalPo.pr_title} | Supplier: ${assignModalPo.vendor_name} | Total: ${assignModalPo.total_amount_formatted}`
            : ""
        }
        wide={false}
        onClose={() => setAssignModalPo(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAssignModalPo(null)}>
              Cancel
            </button>
            {assignModalPo?.hod_approval_status === "Pending" && (
              <button
                type="button"
                className="btn btn-danger"
                disabled={assignSubmitting}
                onClick={() => submitHodPoDecision("reject")}
              >
                Reject Order
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={assignSubmitting}
              onClick={() => submitHodPoDecision("approve")}
            >
              {assignModalPo?.hod_approval_status === "Pending"
                ? assignOfficerId
                  ? "Approve & Assign Team"
                  : "Approve Order"
                : assignModalPo?.assigned_officer_id
                ? "Reassign Procurement Team"
                : "Assign Procurement Team"}
            </button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <label className="form-label">Assign Procurement Team (Officer)</label>
            <select
              className="input-control"
              value={assignOfficerId}
              onChange={(e) => setAssignOfficerId(e.target.value)}
            >
              <option value="">-- Select Procurement Officer --</option>
              {officers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} (@{o.username}) — {o.department}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Priority</label>
            <select
              className="input-control"
              value={assignPriority}
              onChange={(e) => setAssignPriority(e.target.value)}
            >
              <option>Standard</option>
              <option>Urgent</option>
              <option>Critical</option>
            </select>
          </div>
          <div>
            <label className="form-label">HOD Remarks / Assignment Instructions</label>
            <textarea
              className="input-control"
              rows={2}
              placeholder="Approval remarks or instructions for the Procurement Team..."
              value={assignRemarks}
              onChange={(e) => setAssignRemarks(e.target.value)}
            />
          </div>
        </div>
      </ProcModal>

      <ProcModal
        open={Boolean(poModalReq)}
        badge="MODULE 10: GENERATE PURCHASE ORDER"
        title={poModalReq ? `Create Purchase Order — ${poModalReq.requisition_id}` : ""}
        subtitle={
          poModalReq
            ? `Approved Supplier: ${poModalReq.selected_vendor ? poModalReq.selected_vendor.name : "-"} | Approved By: ${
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
