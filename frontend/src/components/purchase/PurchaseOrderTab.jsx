import React, { useMemo, useRef, useState } from "react";
import { API_BASE, formatCurrency } from "../../utils/api";
import PoDetailsModal from "./PoDetailsModal";

const DEFAULT_LINE_ITEM = {
  product_name: "",
  product_type: "Laptops & Mobile Workstations",
  quantity: 1,
  unit_price: 0,
  discount_percent: 0,
};

const PRODUCT_CATEGORIES = [
  "Laptops & Mobile Workstations",
  "Desktop Computers & All-in-Ones",
  "Servers & Datacenter Compute",
  "Cloud Infrastructure & Virtual Machines",
  "Cloud Databases & Managed Storage",
  "Enterprise Software Licenses & SaaS",
  "AI, Machine Learning & Developer Tools",
  "Networking Switches, Routers & Firewalls",
  "Cybersecurity & Endpoint Protection",
  "Computer Monitors & Display Solutions",
  "Office Furniture & Ergonomic Desks/Chairs",
  "Video Conferencing & Meeting Room Systems",
  "Peripherals, Keyboards, Mice & Docks",
  "Storage Systems, NAS & Backup Appliances",
  "IT Maintenance, Support SLAs & Consulting",
  "Printing, Consumables & Office Supplies",
  "Power Backup, UPS & Server Racks",
  "Telephony, VoIP & Headsets",
];

const VENDOR_OPTIONS = [
  { value: "dell", label: "Dell Technologies" },
  { value: "apple", label: "Apple Inc." },
  { value: "aws", label: "Amazon Web Services (AWS)" },
  { value: "microsoft", label: "Microsoft / GitHub" },
  { value: "cisco", label: "Cisco Systems" },
  { value: "herman_miller", label: "Herman Miller / MillerKnoll" },
  { value: "lenovo", label: "Lenovo Enterprise" },
  { value: "logitech", label: "Logitech Commercial" },
  { value: "google", label: "Google Cloud Platform (GCP)" },
  { value: "hp", label: "HP Inc. / HPE" },
  { value: "__custom__", label: "+ Enter Custom Company..." },
];

export default function PurchaseOrderTab({
  purchaseOrders,
  totalAll,
  totalSpend,
  loading,
  loadError,
  vendorCatalog,
  searchQuery,
  statusFilter,
  onSearchChange,
  onStatusFilterChange,
  onReload,
  showToast,
}) {
  const todayStr = new Date().toISOString().split("T")[0];

  const [editingId, setEditingId] = useState(null);
  const [poNumber, setPoNumber] = useState("");
  const [vendorSelect, setVendorSelect] = useState("");
  const [customVendor, setCustomVendor] = useState("");
  const [orderDate, setOrderDate] = useState(todayStr);
  const [status, setStatus] = useState("Pending");
  const [companyDetails, setCompanyDetails] = useState("");
  const [companyQueries, setCompanyQueries] = useState("");
  const [lineItems, setLineItems] = useState([{ ...DEFAULT_LINE_ITEM }]);
  const [taxRate, setTaxRate] = useState(8);
  const [discountType, setDiscountType] = useState("fixed");
  const [discountValue, setDiscountValue] = useState(0);
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalPo, setModalPo] = useState(null);

  const formCardRef = useRef(null);
  const customVendorRef = useRef(null);

  const suggestedPoNum = useMemo(() => {
    if (!purchaseOrders.length) return "PO-2026-001";
    const nums = purchaseOrders
      .map((p) => parseInt((p.po_number || "").replace(/\D/g, ""), 10))
      .filter((n) => !Number.isNaN(n));
    const max = nums.length ? Math.max(...nums) : 2026000;
    const nextSeq = (max % 1000) + 1;
    return `PO-2026-${String(nextSeq).padStart(3, "0")}`;
  }, [purchaseOrders]);

  const effectivePoNumber = editingId ? poNumber : poNumber || suggestedPoNum;

  const selectedVendorObj = useMemo(() => {
    if (!vendorSelect || vendorSelect === "__custom__") return null;
    return vendorCatalog.find((v) => v.id === vendorSelect) || null;
  }, [vendorSelect, vendorCatalog]);

  const totals = useMemo(() => {
    let amountBeforeTax = 0;
    lineItems.forEach((item) => {
      const qty = parseInt(item.quantity, 10) || 0;
      const price = parseFloat(item.unit_price) || 0;
      const disc = parseFloat(item.discount_percent) || 0;
      const gross = qty * price;
      amountBeforeTax += Math.max(0, gross - gross * (disc / 100));
    });
    const tRate = parseFloat(taxRate) || 0;
    const taxAmount = amountBeforeTax * (tRate / 100);
    const amountAfterTax = amountBeforeTax + taxAmount;
    const dVal = parseFloat(discountValue) || 0;
    let discountAmount = discountType === "percent" ? amountAfterTax * (dVal / 100) : dVal;
    discountAmount = Math.min(discountAmount, amountAfterTax);
    const netAmount = Math.max(0, amountAfterTax - discountAmount);
    return { amountBeforeTax, tRate, taxAmount, amountAfterTax, dVal, discountAmount, netAmount };
  }, [lineItems, taxRate, discountType, discountValue]);

  const pendingCount = purchaseOrders.filter((p) => p.status === "Pending").length;
  const approvedCount = purchaseOrders.filter((p) => p.status === "Approved").length;

  const [productSearch, setProductSearch] = useState("");

  const hasVendorInfo =
    (vendorSelect && vendorSelect !== "__custom__") || customVendor.trim().length > 0;
  const hasValidItemInfo = lineItems.some(
    (it) => (it.product_name || "").trim().length > 0 && (parseFloat(it.unit_price) || 0) > 0
  );

  const computedPoStatus = useMemo(() => {
    if (status === "Cancelled") return "Cancelled";
    if (editingId && (status === "Completed" || status === "Approved")) {
      return hasVendorInfo && hasValidItemInfo ? status : "Draft";
    }
    if (hasVendorInfo && orderDate && hasValidItemInfo && totals.netAmount > 0) {
      return "Pending";
    }
    return "Draft";
  }, [status, editingId, hasVendorInfo, orderDate, hasValidItemInfo, totals.netAmount]);

  const statusMeta = {
    Draft: { label: "Draft", hint: "Enter vendor & priced item to activate", cls: "badge-draft" },
    Pending: { label: "Pending Approval", hint: "Auto-set from order details", cls: "badge-pending" },
    Approved: { label: "Approved", hint: "Auto-updated from Goods Received / Invoice", cls: "badge-approved" },
    Completed: { label: "Completed", hint: "Auto-updated from full Payment / Settlement", cls: "badge-completed" },
    Cancelled: { label: "Cancelled", hint: "Order cancelled", cls: "badge-cancelled" },
  }[computedPoStatus] || { label: computedPoStatus, hint: "Auto-updated", cls: "badge-pending" };

  function handleVendorSelectChange(vId) {
    setVendorSelect(vId);
    if (!vId) {
      setCustomVendor("");
      return;
    }
    if (vId === "__custom__") {
      setCustomVendor("");
      setTimeout(() => customVendorRef.current?.focus(), 30);
      return;
    }
    const vendor = vendorCatalog.find((v) => v.id === vId);
    if (vendor) {
      setCustomVendor(vendor.name);
      setCompanyDetails(vendor.company_details || "");
      setLineItems((prev) => {
        if (prev.length === 1 && !prev[0].product_name && vendor.products?.length) {
          const firstP = vendor.products[0];
          return [
            {
              ...prev[0],
              product_name: firstP.name,
              product_type: firstP.category,
              unit_price: firstP.price,
            },
          ];
        }
        return prev;
      });
      showToast(`Selected ${vendor.name}. Company details and product list loaded.`, "info");
    }
  }

  function updateLineItem(idx, field, value) {
    setLineItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (field === "quantity") return { ...item, quantity: parseInt(value, 10) || 0 };
        if (field === "unit_price" || field === "discount_percent") {
          return { ...item, [field]: parseFloat(value) || 0 };
        }
        return { ...item, [field]: value };
      })
    );
  }

  function pickCatalogProduct(rowIdx, productIndex) {
    if (!selectedVendorObj?.products) return;
    const idx = parseInt(productIndex, 10);
    if (Number.isNaN(idx) || !selectedVendorObj.products[idx]) return;
    const p = selectedVendorObj.products[idx];
    setLineItems((prev) =>
      prev.map((item, i) =>
        i === rowIdx
          ? { ...item, product_name: p.name, product_type: p.category, unit_price: p.price }
          : item
      )
    );
  }

  function addLineItem() {
    setLineItems((prev) => [
      ...prev,
      { product_name: "", product_type: "Hardware", quantity: 1, unit_price: 0, discount_percent: 0 },
    ]);
  }

  function removeLineItem(idx) {
    if (lineItems.length <= 1) {
      showToast("At least one product item is required.", "info");
      return;
    }
    setLineItems((prev) => prev.filter((_, i) => i !== idx));
  }

  function resetForm() {
    setEditingId(null);
    setPoNumber("");
    setVendorSelect("");
    setCustomVendor("");
    setOrderDate(new Date().toISOString().split("T")[0]);
    setStatus("Pending");
    setCompanyDetails("");
    setCompanyQueries("");
    setTaxRate(8);
    setDiscountType("fixed");
    setDiscountValue(0);
    setDescription("");
    setLineItems([{ ...DEFAULT_LINE_ITEM }]);
  }

  function startEditPo(po) {
    setEditingId(po.id);
    setPoNumber(po.po_number || "");
    setCompanyDetails(po.company_details || "");
    setCompanyQueries(po.company_queries || "");
    setOrderDate(po.order_date || todayStr);
    setStatus(po.status || "Pending");
    setDescription(po.description || "");

    const vNameLower = (po.vendor_name || "").toLowerCase();
    const matched = vendorCatalog.find(
      (v) =>
        v.name.toLowerCase() === vNameLower ||
        vNameLower.includes(v.id) ||
        vNameLower.includes(v.name.toLowerCase().split(" ")[0])
    );
    if (matched) {
      setVendorSelect(matched.id);
      setCustomVendor(matched.name);
    } else {
      setVendorSelect("__custom__");
      setCustomVendor(po.vendor_name || "");
    }

    setTaxRate(po.tax_rate !== undefined ? po.tax_rate : 8);
    setDiscountType(po.discount_type || "fixed");
    setDiscountValue(po.discount_value || 0);

    if (po.items && po.items.length) {
      setLineItems(
        po.items.map((it) => ({
          product_name: it.product_name,
          product_type: it.product_type || "Laptops & Mobile Workstations",
          quantity: it.quantity,
          unit_price: it.unit_price,
          discount_percent: it.discount_percent || 0,
        }))
      );
    } else {
      setLineItems([
        {
          product_name: po.description || "Order Item",
          product_type: "Laptops & Mobile Workstations",
          quantity: 1,
          unit_price: po.total_amount || 0,
          discount_percent: 0,
        },
      ]);
    }
    formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const validItems = lineItems.filter((i) => (i.product_name || "").trim().length > 0);
    if (!validItems.length) {
      showToast("Please enter at least one product name in the Product Details section.", "error");
      return;
    }

    let vendorName = "";
    if (vendorSelect && vendorSelect !== "__custom__") {
      const v = vendorCatalog.find((item) => item.id === vendorSelect);
      vendorName = v ? v.name : customVendor.trim();
    } else {
      vendorName = customVendor.trim();
    }

    if (!vendorName) {
      showToast("Please choose or enter a Supplier.", "error");
      return;
    }

    const payload = {
      po_number: effectivePoNumber.trim(),
      vendor_name: vendorName,
      company_details: companyDetails.trim(),
      company_queries: companyQueries.trim(),
      order_date: orderDate,
      status: computedPoStatus,
      tax_rate: parseFloat(taxRate) || 0,
      discount_type: discountType,
      discount_value: parseFloat(discountValue) || 0,
      description: description.trim(),
      items: validItems,
    };

    const isEdit = Boolean(editingId);
    const url = isEdit
      ? `${API_BASE}/api/purchase-orders/${editingId}/`
      : `${API_BASE}/api/purchase-orders/`;

    setSaving(true);
    try {
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || (isEdit ? "Purchase Order updated!" : "Purchase Order created!"), "success");
        resetForm();
        onReload();
      } else {
        const err = data.errors
          ? Object.values(data.errors).join(" | ")
          : data.error || "Failed to save PO.";
        showToast(err, "error");
      }
    } catch (err) {
      console.error("Save PO error:", err);
      showToast("API communication error.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePo(po) {
    if (!window.confirm(`Are you sure you want to delete Purchase Order ${po.po_number} (${po.vendor_name})?`)) {
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/purchase-orders/${po.id}/`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Deleted PO ${po.po_number}.`, "success");
        if (editingId === po.id) resetForm();
        onReload();
      } else {
        showToast(data.error || "Could not delete PO.", "error");
      }
    } catch (err) {
      console.error("Delete PO error:", err);
      showToast("Delete API failed.", "error");
    }
  }

  return (
    <div id="purchaseSubpaneOrder" className="purchase-subpane active">
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "var(--accent-light)", color: "var(--accent)" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <line x1="3" y1="9" x2="21" y2="9" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="poStatCount">
              {totalAll}
            </div>
            <div className="stat-desc">Total Purchase Orders</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800, fontSize: 20 }}>
            &#8377;
          </div>
          <div>
            <div className="stat-val" id="poStatSpend">
              {formatCurrency(totalSpend)}
            </div>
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
            <div className="stat-val" id="poStatPending">
              {pendingCount}
            </div>
            <div className="stat-desc">Pending Approvals</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dbeafe", color: "#1d4ed8" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="poStatApproved">
              {approvedCount}
            </div>
            <div className="stat-desc">Approved Orders</div>
          </div>
        </div>
      </div>

      <section className="form-card" id="poFormCard" ref={formCardRef}>
        <div className="form-card-header">
          <div className="form-card-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
            <span id="poFormTitle">
              {editingId ? `Edit Purchase Order #${poNumber}` : "Create New Purchase Order"}
            </span>
          </div>
          {editingId && (
            <div id="poEditingBadge">
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  background: "#fef3c7",
                  color: "#b45309",
                  padding: "4px 10px",
                  borderRadius: 20,
                }}
                id="poEditingText"
              >
                Editing #{poNumber}
              </span>
            </div>
          )}
        </div>

        <form id="purchaseOrderForm" onSubmit={handleSubmit}>
          <div className="po-section-header">
            <div className="po-section-badge">1</div>
            <div>
              <h4 className="po-section-title">Supplier &amp; Company Details</h4>
              <p className="po-section-subtitle">
                Supplier information, registered company details, date of purchase, and inquiries
              </p>
            </div>
          </div>

          <div className="form-grid-po">
            <div className="form-group">
              <label className="form-label" htmlFor="fPoNum">
                <span className="field-badge">PO</span>
                <span>PO Number</span>
              </label>
              <input
                type="text"
                id="fPoNum"
                className="input-control"
                placeholder="e.g. PO-2026-006"
                value={effectivePoNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fPoVendorSelect">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>Supplier</span>
              </label>
              <select
                id="fPoVendorSelect"
                className="input-control select-control"
                value={vendorSelect}
                onChange={(e) => handleVendorSelectChange(e.target.value)}
                required
              >
                <option value="">-- Choose Company (Auto-fills Products &amp; Details) --</option>
                {VENDOR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {vendorSelect === "__custom__" && (
                <input
                  ref={customVendorRef}
                  type="text"
                  id="fPoVendor"
                  className="input-control"
                  placeholder="Enter custom company name"
                  style={{ marginTop: 8 }}
                  value={customVendor}
                  onChange={(e) => setCustomVendor(e.target.value)}
                />
              )}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fPoDate">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>Date of Purchase</span>
              </label>
              <input
                type="date"
                id="fPoDate"
                className="input-control"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fPoStatus">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 14 14" />
                </svg>
                <span>PO Status (Auto)</span>
              </label>
              <div
                id="fPoStatus"
                className="input-control"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  background: "#f8fafc",
                  cursor: "default",
                }}
              >
                <span className={`status-badge ${statusMeta.cls}`}>{statusMeta.label}</span>
                <span style={{ fontSize: 11.5, color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {statusMeta.hint}
                </span>
              </div>
              {editingId && (
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: 12, color: "var(--text-sub)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={status === "Cancelled"}
                    onChange={(e) => setStatus(e.target.checked ? "Cancelled" : "Pending")}
                  />
                  <span>Mark Order as Cancelled</span>
                </label>
              )}
            </div>
          </div>

          <div className="form-grid-2" style={{ marginTop: 14, marginBottom: 20 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="fPoCompanyDetails">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                  <polyline points="9 22 9 12 15 12 15 22" />
                </svg>
                <span>Supplier Company Details</span>
              </label>
              <textarea
                id="fPoCompanyDetails"
                className="input-control textarea-control"
                rows={2}
                placeholder="e.g. Registered Address, Contact Person, Corporate Email, Phone, Tax/GST ID..."
                value={companyDetails}
                onChange={(e) => setCompanyDetails(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fPoCompanyQueries">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <span>Queries about Company / Procurement Inquiries</span>
              </label>
              <textarea
                id="fPoCompanyQueries"
                className="input-control textarea-control"
                rows={2}
                placeholder="Enter any queries, notes, or procurement inquiries regarding the company (optional)..."
                value={companyQueries}
                onChange={(e) => setCompanyQueries(e.target.value)}
              />
            </div>
          </div>

          <div className="po-section-header" style={{ marginTop: 24 }}>
            <div className="po-section-badge">2</div>
            <div style={{ flex: 1 }}>
              <h4 className="po-section-title">Product Details &amp; Ordered Items</h4>
              <p className="po-section-subtitle">
                Products dynamically adapt based on selected company, or choose from expanded product categories
              </p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" id="addPoItemBtn" onClick={addLineItem}>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Add Product</span>
            </button>
          </div>

          <datalist id="poProductCategoryGlobalSuggestions">
            {PRODUCT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>

          <div className="po-items-table-wrap">
            <table className="po-items-table" id="poItemsTable">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>#</th>
                  <th style={{ width: "30%" }}>Product Name / Description</th>
                  <th style={{ width: "24%" }}>Type of Product (Category)</th>
                  <th style={{ width: "10%" }}>Quantity</th>
                  <th style={{ width: "14%" }}>Price ($)</th>
                  <th style={{ width: "10%" }}>Disc (%)</th>
                  <th style={{ width: "12%" }}>Total ($)</th>
                  <th style={{ width: 50, textAlign: "center" }}>Del</th>
                </tr>
              </thead>
              <tbody id="poItemsTableBody">
                {lineItems.map((item, idx) => {
                  const qty = parseInt(item.quantity, 10) || 1;
                  const price = parseFloat(item.unit_price) || 0;
                  const disc = parseFloat(item.discount_percent) || 0;
                  const gross = qty * price;
                  const lineTotal = Math.max(0, gross - gross * (disc / 100));
                  return (
                    <tr className="po-item-row" key={idx}>
                      <td style={{ fontWeight: 700, color: "var(--text-muted)", textAlign: "center" }}>
                        {idx + 1}
                      </td>
                      <td>
                        <input
                          type="text"
                          className="po-item-input item-name"
                          placeholder="e.g. Dell Latitude 5540 Laptop"
                          value={item.product_name}
                          onChange={(e) => updateLineItem(idx, "product_name", e.target.value)}
                          required
                        />
                        {selectedVendorObj?.products?.length > 0 && (
                          <select
                            className="po-item-quick-select"
                            value=""
                            onChange={(e) => pickCatalogProduct(idx, e.target.value)}
                          >
                            <option value="">-- Pick from {selectedVendorObj.name} Catalog --</option>
                            {selectedVendorObj.products.map((p, pIdx) => (
                              <option key={pIdx} value={pIdx}>
                                {p.name} ({formatCurrency(p.price)})
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td>
                        <input
                          type="text"
                          list="poProductCategoryGlobalSuggestions"
                          className="po-item-input item-type"
                          placeholder="e.g. Laptops & Mobile Workstations"
                          value={item.product_type || ""}
                          onChange={(e) => updateLineItem(idx, "product_type", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          className="po-item-input item-qty"
                          value={item.quantity}
                          style={{ textAlign: "center" }}
                          onChange={(e) => updateLineItem(idx, "quantity", e.target.value)}
                          required
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="po-item-input item-price"
                          value={item.unit_price}
                          style={{ textAlign: "right" }}
                          onChange={(e) => updateLineItem(idx, "unit_price", e.target.value)}
                          required
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          className="po-item-input item-disc"
                          value={item.discount_percent}
                          style={{ textAlign: "center" }}
                          placeholder="0%"
                          onChange={(e) => updateLineItem(idx, "discount_percent", e.target.value)}
                        />
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <span className="po-item-line-total">{formatCurrency(lineTotal)}</span>
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button
                          type="button"
                          className="btn-del-item"
                          title="Remove product"
                          disabled={lineItems.length <= 1}
                          style={lineItems.length <= 1 ? { opacity: 0.35, cursor: "not-allowed" } : undefined}
                          onClick={() => removeLineItem(idx)}
                        >
                          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="po-summary-bar">
            <div className="po-discount-container">
              <div className="po-discount-header" style={{ marginBottom: 8 }}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                </svg>
                <label htmlFor="fPoTaxRate" style={{ fontWeight: 700, color: "var(--text)", fontSize: 13 }}>
                  Applicable Tax / VAT Rate
                </label>
                <span
                  className={`discount-badge ${totals.tRate > 0 ? "active" : ""}`}
                  id="taxBadge"
                  style={
                    totals.tRate > 0
                      ? { background: "rgba(37,99,235,0.12)", color: "var(--accent)" }
                      : { background: "#f1f5f9", color: "#64748b" }
                  }
                >
                  {totals.tRate > 0 ? `${totals.tRate}% Tax Applied` : "0% (Tax-Free)"}
                </span>
              </div>

              <div className="po-discount-inputs" style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    id="fPoTaxRate"
                    className="input-control"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    style={{ width: 85, fontWeight: 700, textAlign: "center", padding: "6px 10px", fontSize: 13 }}
                    placeholder="8.00"
                  />
                  <span style={{ fontWeight: 700, color: "var(--text-muted)", fontSize: 13 }}>%</span>
                </div>
                <div className="preset-chips">
                  {[
                    { val: 0, label: "0% (Tax-Free)" },
                    { val: 5, label: "5%" },
                    { val: 8, label: "8%" },
                    { val: 10, label: "10%" },
                    { val: 18, label: "18%" },
                  ].map((chip) => (
                    <span
                      key={chip.val}
                      className={`preset-chip tax-preset-chip ${totals.tRate === chip.val ? "active" : ""}`}
                      onClick={() => setTaxRate(chip.val)}
                    >
                      {chip.label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="po-discount-header">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="20 12 20 22 4 22 4 12" />
                  <rect x="2" y="7" width="20" height="5" />
                  <line x1="12" y1="22" x2="12" y2="7" />
                </svg>
                <label htmlFor="fPoDiscountVal" style={{ fontWeight: 700, color: "var(--text)", fontSize: 13 }}>
                  Purchase Order Discount Bar
                </label>
                <span className={`discount-badge ${totals.dVal > 0 ? "active" : ""}`} id="discountBadge">
                  {totals.dVal > 0
                    ? discountType === "percent"
                      ? `${totals.dVal}% OFF APPLIED`
                      : `-${formatCurrency(totals.dVal)} OFF`
                    : "No Discount"}
                </span>
              </div>

              <div className="po-discount-inputs">
                <div className="discount-type-group">
                  <button
                    type="button"
                    className={`discount-type-btn ${discountType === "fixed" ? "active" : ""}`}
                    id="btnDiscFixed"
                    onClick={() => setDiscountType("fixed")}
                  >
                    $ Off (Fixed)
                  </button>
                  <button
                    type="button"
                    className={`discount-type-btn ${discountType === "percent" ? "active" : ""}`}
                    id="btnDiscPercent"
                    onClick={() => setDiscountType("percent")}
                  >
                    % Off (Percent)
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  id="fPoDiscountVal"
                  className="input-control discount-input"
                  placeholder={discountType === "percent" ? "0.00 %" : "0.00 $"}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                />
                <div className="preset-chips">
                  {[
                    { val: 5, type: "percent", label: "5%" },
                    { val: 10, type: "percent", label: "10%" },
                    { val: 15, type: "percent", label: "15%" },
                    { val: 0, type: "fixed", label: "Clear" },
                  ].map((c) => (
                    <span
                      key={c.label}
                      className="preset-chip"
                      onClick={() => {
                        setDiscountType(c.type);
                        setDiscountValue(c.val);
                      }}
                    >
                      {c.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="po-calc-summary" style={{ minWidth: 320 }}>
              <div className="calc-row">
                <span className="calc-label">1. Amount Before Tax:</span>
                <span className="calc-val" id="calcGrossSubtotal" style={{ fontWeight: 700 }}>
                  {formatCurrency(totals.amountBeforeTax)}
                </span>
              </div>
              <div className="calc-row calc-tax-row" style={{ marginTop: 2 }}>
                <span className="calc-label">
                  2. Tax / VAT (<span id="calcTaxRateDisplay">{totals.tRate}%</span>):
                </span>
                <span className="calc-val" id="calcTaxAmount" style={{ color: "var(--accent)", fontWeight: 700 }}>
                  +{formatCurrency(totals.taxAmount)}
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
                <span className="calc-val" id="calcAmountAfterTax" style={{ fontWeight: 800, color: "var(--text-main)" }}>
                  {formatCurrency(totals.amountAfterTax)}
                </span>
              </div>
              <div className="calc-row calc-discount-row">
                <span className="calc-label">
                  4. Discount Applied (
                  <span id="calcDiscountLabelDisplay">
                    {discountType === "percent" ? `${totals.dVal}%` : formatCurrency(totals.dVal)}
                  </span>
                  ):
                </span>
                <span className="calc-val text-success" id="calcDiscountAmount" style={{ fontWeight: 700 }}>
                  -{formatCurrency(totals.discountAmount)}
                </span>
              </div>
              <div className="calc-divider" />
              <div className="calc-row calc-net-row">
                <div>
                  <span className="calc-net-label">5. Net Amount</span>
                  <span className="calc-net-subtext">Whole Purchase Product Total</span>
                </div>
                <span className="calc-net-val" id="calcNetAmount">
                  {formatCurrency(totals.netAmount)}
                </span>
              </div>
            </div>
          </div>

          <div className="form-group" style={{ marginTop: 16, marginBottom: 20 }}>
            <label className="form-label" htmlFor="fPoDesc">
              General Remarks / Notes
            </label>
            <input
              type="text"
              id="fPoDesc"
              className="input-control"
              placeholder="e.g. Approved by procurement department for Q4 IT refresh"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-secondary" id="clearPoBtn" onClick={resetForm}>
              Clear Form
            </button>
            <button type="submit" className="btn btn-primary" id="savePoBtn" disabled={saving}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span id="savePoBtnText">{editingId ? "Update Purchase Order" : "Save Purchase Order"}</span>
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
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            <span>Ordered Product List</span>
          </div>
          <input
            type="text"
            className="input-control"
            style={{ width: 260 }}
            placeholder="Filter ordered products (product, type, PO #, supplier)..."
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
          />
        </div>
        {(() => {
          const pTerm = productSearch.trim().toLowerCase();
          const orderedProducts = [];
          purchaseOrders.forEach((po) => {
            (po.items || []).forEach((it, idx) => {
              const row = {
                key: `${po.id}-${it.id || idx}`,
                po,
                product_name: it.product_name || "-",
                product_type: it.product_type || "-",
                quantity: it.quantity ?? 0,
                unit_price: it.unit_price ?? 0,
                discount_percent: it.discount_percent ?? 0,
                line_total: it.line_total ?? 0,
              };
              if (
                !pTerm ||
                row.product_name.toLowerCase().includes(pTerm) ||
                row.product_type.toLowerCase().includes(pTerm) ||
                (po.po_number || "").toLowerCase().includes(pTerm) ||
                (po.vendor_name || "").toLowerCase().includes(pTerm)
              ) {
                orderedProducts.push(row);
              }
            });
          });
          return (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product Name</th>
                    <th>Type / Category</th>
                    <th>Qty</th>
                    <th>Unit Price</th>
                    <th>Discount</th>
                    <th>Line Total</th>
                    <th>PO #</th>
                    <th>Supplier</th>
                    <th>Order Date</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {orderedProducts.length ? (
                    orderedProducts.map((row) => (
                      <tr key={row.key}>
                        <td>
                          <strong>{row.product_name}</strong>
                        </td>
                        <td>{row.product_type}</td>
                        <td>
                          <strong>{row.quantity}</strong>
                        </td>
                        <td className="amount-text">{formatCurrency(row.unit_price)}</td>
                        <td>{row.discount_percent ? `${row.discount_percent}%` : "-"}</td>
                        <td className="amount-text">
                          <strong>{formatCurrency(row.line_total)}</strong>
                        </td>
                        <td>
                          <span className="id-badge">{row.po.po_number}</span>
                        </td>
                        <td>{row.po.vendor_name}</td>
                        <td>{row.po.order_date}</td>
                        <td>
                          <span className={`badge-status ${row.po.status}`}>{row.po.status}</span>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ padding: "4px 8px", fontSize: 12 }}
                            onClick={() => setModalPo(row.po)}
                          >
                            View PO
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={11} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                        No ordered products match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          );
        })()}
      </section>

      <div className="controls-bar">
        <div className="search-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            id="poSearchInput"
            placeholder="Search POs (PO number, vendor name, description)..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        <select
          id="poStatusFilter"
          className="select-control"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Pending">Pending Approval</option>
          <option value="Approved">Approved</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </select>

        <span id="poCountText" style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>
          Showing {purchaseOrders.length} of {totalAll} POs
        </span>
      </div>

      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 130 }}>PO Number</th>
              <th style={{ width: "22%" }}>Supplier</th>
              <th style={{ width: 110 }}>Purchase Date</th>
              <th>Products Ordered</th>
              <th style={{ width: 110 }}>Discount</th>
              <th style={{ width: 130 }}>Net Amount</th>
              <th style={{ width: 120 }}>Status</th>
              <th style={{ textAlign: "right", width: 150 }}>Actions</th>
            </tr>
          </thead>
          <tbody id="poTableBody">
            {loading && !purchaseOrders.length ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 36, color: "var(--text-muted)" }}>
                  Loading purchase orders...
                </td>
              </tr>
            ) : loadError ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 36, color: "var(--danger)" }}>
                  {loadError}
                </td>
              </tr>
            ) : !purchaseOrders.length ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 40, color: "var(--text-muted)" }}>
                  <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text-main)", marginBottom: 4 }}>
                    No Purchase Orders Found
                  </div>
                  <div style={{ fontSize: 13 }}>
                    Use the form above to create a new purchase order with product details.
                  </div>
                </td>
              </tr>
            ) : (
              purchaseOrders.map((po) => {
                const itemsCount = (po.items && po.items.length) || po.items_count || 0;
                const itemsPreview =
                  po.items && po.items.length
                    ? po.items.map((i) => `${i.quantity}x ${i.product_name}`).join(", ")
                    : po.description || "No items";

                return (
                  <tr key={po.id}>
                    <td>
                      <span className="id-badge">{po.po_number}</span>
                    </td>
                    <td>
                      <strong style={{ color: "var(--text-main)", display: "block" }}>{po.vendor_name}</strong>
                      {po.company_details && (
                        <span
                          style={{
                            fontSize: 11.5,
                            color: "var(--text-muted)",
                            display: "block",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            maxWidth: 200,
                          }}
                          title={po.company_details}
                        >
                          {po.company_details.split("\n")[0]}
                        </span>
                      )}
                    </td>
                    <td>
                      <span style={{ color: "var(--text-sub)", fontSize: 13 }}>{po.order_date}</span>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span
                          className="badge"
                          style={{
                            background: "rgba(37,99,235,0.1)",
                            color: "var(--accent)",
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "2px 6px",
                          }}
                        >
                          {itemsCount} item{itemsCount === 1 ? "" : "s"}
                        </span>
                        <span
                          style={{
                            fontSize: 12,
                            color: "var(--text-sub)",
                            maxWidth: 180,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                          title={itemsPreview}
                        >
                          {itemsPreview}
                        </span>
                      </div>
                    </td>
                    <td>
                      {po.discount_amount && po.discount_amount > 0 ? (
                        <span className="text-success" style={{ fontSize: 12.5, fontWeight: 700 }}>
                          -{formatCurrency(po.discount_amount)}
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-muted)", fontSize: 12 }}>—</span>
                      )}
                    </td>
                    <td>
                      <span className="amount-text" style={{ fontWeight: 800, color: "var(--accent)" }}>
                        {formatCurrency(po.total_amount)}
                      </span>
                    </td>
                    <td>
                      <span className={`badge-status ${po.status}`}>{po.status}</span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div className="actions-cell">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: "4px 8px", fontSize: 12 }}
                          title="View Full PO Details & Products"
                          onClick={() => setModalPo(po)}
                        >
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: "4px 8px", fontSize: 12 }}
                          title="Edit Purchase Order"
                          onClick={() => startEditPo(po)}
                        >
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                          </svg>
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ padding: "4px 8px", fontSize: 12 }}
                          title="Delete PO"
                          onClick={() => handleDeletePo(po)}
                        >
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                          </svg>
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PoDetailsModal po={modalPo} onClose={() => setModalPo(null)} onEdit={startEditPo} />
    </div>
  );
}
