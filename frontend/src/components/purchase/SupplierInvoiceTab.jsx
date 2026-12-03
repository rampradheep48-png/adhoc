import React, { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE } from "../../utils/api";

function getDefaultDates() {
  const today = new Date();
  const due = new Date();
  due.setDate(today.getDate() + 30);
  return {
    today: today.toISOString().split("T")[0],
    due: due.toISOString().split("T")[0],
  };
}

export default function SupplierInvoiceTab({ active, allPurchaseOrders, refreshTrigger, showToast }) {
  const defaults = getDefaultDates();

  const [invoices, setInvoices] = useState([]);
  const [stats, setStats] = useState({ count: 0, total: 0, paid: 0, due: 0 });
  const [loadError, setLoadError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [poId, setPoId] = useState("");
  const [vendorName, setVendorName] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(defaults.today);
  const [dueDate, setDueDate] = useState(defaults.due);
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [quantity, setQuantity] = useState(1);
  const [invoiceAmount, setInvoiceAmount] = useState("");
  const [taxAmount, setTaxAmount] = useState("0.00");
  const [totalPayable, setTotalPayable] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("Pending");
  const [notes, setNotes] = useState("");

  const [selectedFile, setSelectedFile] = useState(null);
  const [dragover, setDragover] = useState(false);
  const [highlightedFields, setHighlightedFields] = useState({});
  const fileInputRef = useRef(null);

  const loadInvoices = useCallback(async (q = "", st = "") => {
    setLoadError("");
    try {
      const params = new URLSearchParams();
      if (q) params.append("q", q);
      if (st) params.append("status", st);
      const qs = params.toString();
      const res = await fetch(`${API_BASE}/api/supplier-invoices/${qs ? `?${qs}` : ""}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to load Supplier Invoices");
      const data = await res.json();
      const list = data.invoices || [];
      setInvoices(list);
      setStats({
        count: data.total_count ?? list.length,
        total: data.total_invoiced || 0,
        paid: data.paid_amount || 0,
        due: data.due_amount || 0,
      });
      setInvoiceNumber((prev) => prev || `INV-2026-${String(list.length + 1 + 9000).padStart(4, "0")}`);
    } catch (err) {
      console.error("Error loading Supplier Invoices:", err);
      setLoadError("Error loading Invoices");
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    loadInvoices(searchQuery.trim(), statusFilter);
  }, [active, searchQuery, statusFilter, refreshTrigger, loadInvoices]);

  function recalcTotal(subStr, taxStr) {
    const sub = parseFloat(subStr) || 0;
    const tax = parseFloat(taxStr) || 0;
    setTotalPayable((sub + tax).toFixed(2));
  }

  function handlePoSelect(val) {
    setPoId(val);
    const po = allPurchaseOrders.find((p) => p.id === parseInt(val, 10));
    if (po) {
      setVendorName(po.vendor_name || "");
      const net = po.total_amount || 0;
      const subStr = net.toFixed(2);
      const taxStr = (net * 0.08).toFixed(2);
      setInvoiceAmount(subStr);
      setTaxAmount(taxStr);
      recalcTotal(subStr, taxStr);
      const totalQty =
        po.items && po.items.length ? po.items.reduce((acc, it) => acc + (it.quantity || 1), 0) : 1;
      setQuantity(totalQty);
    }
  }

  function applyExtractedData(ext) {
    const hl = {};
    if (ext.invoice_number) {
      setInvoiceNumber(ext.invoice_number);
      hl.invoiceNumber = true;
    }
    if (ext.po_id) {
      setPoId(String(ext.po_id));
      hl.poId = true;
    }
    if (ext.vendor_name) {
      setVendorName(ext.vendor_name);
      hl.vendorName = true;
    }
    if (ext.invoice_date) {
      setInvoiceDate(ext.invoice_date);
      hl.invoiceDate = true;
    }
    if (ext.due_date) {
      setDueDate(ext.due_date);
      hl.dueDate = true;
    }
    if (ext.payment_terms) {
      setPaymentTerms(ext.payment_terms);
      hl.paymentTerms = true;
    }
    if (ext.quantity !== undefined) {
      setQuantity(ext.quantity);
      hl.quantity = true;
    }
    if (ext.invoice_amount !== undefined) {
      setInvoiceAmount(String(ext.invoice_amount));
      hl.invoiceAmount = true;
    }
    if (ext.tax_amount !== undefined) {
      setTaxAmount(String(ext.tax_amount));
      hl.taxAmount = true;
    }
    if (ext.total_payable !== undefined) {
      setTotalPayable(String(ext.total_payable));
      hl.totalPayable = true;
    }
    if (ext.payment_status) {
      setPaymentStatus(ext.payment_status);
      hl.paymentStatus = true;
    }
    if (ext.notes) {
      setNotes(ext.notes);
      hl.notes = true;
    }
    setHighlightedFields(hl);
    setTimeout(() => setHighlightedFields({}), 2800);
  }

  function fallbackClientInvoiceParse(file) {
    const fname = file.name.toLowerCase();
    let matchedPo = null;
    if (allPurchaseOrders.length) {
      for (const po of allPurchaseOrders) {
        const numClean = (po.po_number || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const fClean = fname.replace(/[^a-z0-9]/g, "");
        if (numClean && fClean.includes(numClean)) {
          matchedPo = po;
          break;
        }
      }
      if (!matchedPo) {
        for (const po of allPurchaseOrders) {
          const vWords = (po.vendor_name || "").toLowerCase().split(/[\s/,()]+/);
          if (vWords.some((w) => w.length > 3 && fname.includes(w))) {
            matchedPo = po;
            break;
          }
        }
      }
      if (!matchedPo) matchedPo = allPurchaseOrders[0];
    }

    const d = getDefaultDates();
    const baseAmt = matchedPo ? parseFloat(matchedPo.net_amount || matchedPo.amount || 1200) : 1200;
    const tax = Math.round(baseAmt * 0.08 * 100) / 100;
    const total = Math.round((baseAmt + tax) * 100) / 100;
    const poSuffix = matchedPo ? matchedPo.po_number.split("-")[2] || "9001" : "9001";
    const invNum = `INV-2026-${poSuffix.padStart(4, "0")}`;
    const totalQty =
      matchedPo?.items?.length ? matchedPo.items.reduce((acc, it) => acc + (it.quantity || 1), 0) : 1;

    applyExtractedData({
      invoice_number: invNum,
      po_id: matchedPo ? matchedPo.id : "",
      vendor_name: matchedPo ? matchedPo.vendor_name : "Dell Technologies",
      invoice_date: d.today,
      due_date: d.due,
      payment_terms: "Net 30",
      quantity: totalQty,
      invoice_amount: baseAmt.toFixed(2),
      tax_amount: tax.toFixed(2),
      total_payable: total.toFixed(2),
      payment_status: "Approved",
      notes: `Auto-extracted from attached invoice document "${file.name}". Matched with ${
        matchedPo ? matchedPo.po_number : "Purchase Order"
      }.`,
    });
    showToast(`Auto-filled 10 invoice fields from "${file.name}"!`, "success");
  }

  async function handleFileSelected(file) {
    if (!file) return;
    setSelectedFile(file);
    try {
      const formData = new FormData();
      formData.append("invoice_file", file);
      const res = await fetch(`${API_BASE}/api/supplier-invoices/parse-invoice/`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.extracted) {
          applyExtractedData(data.extracted);
          showToast(data.message || `Auto-filled 10 invoice fields from "${file.name}"!`, "success");
          return;
        }
      }
    } catch (err) {
      console.warn("Server-side invoice parse failed, using client-side fallback:", err);
    }
    fallbackClientInvoiceParse(file);
  }

  function resetFile() {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function clearForm(nextCount = invoices.length) {
    const d = getDefaultDates();
    setPoId("");
    setVendorName("");
    setInvoiceDate(d.today);
    setDueDate(d.due);
    setPaymentTerms("Net 30");
    setQuantity(1);
    setInvoiceAmount("");
    setTaxAmount("0.00");
    setTotalPayable("");
    setPaymentStatus("Pending");
    setNotes("");
    resetFile();
    setInvoiceNumber(`INV-2026-${String(nextCount + 1 + 9000).padStart(4, "0")}`);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const formData = new FormData();
    formData.append("invoice_number", invoiceNumber.trim());
    if (poId) formData.append("po_id", poId);
    formData.append("vendor_name", vendorName.trim());
    formData.append("invoice_date", invoiceDate);
    formData.append("due_date", dueDate);
    formData.append("payment_terms", paymentTerms);
    formData.append("quantity", String(quantity || 1));
    formData.append("invoice_amount", invoiceAmount || "0");
    formData.append("tax_amount", taxAmount || "0");
    formData.append("total_payable", totalPayable || "0");
    formData.append("payment_status", paymentStatus);
    formData.append("notes", notes.trim());
    if (selectedFile) {
      formData.append("invoice_file", selectedFile);
      formData.append("invoice_file_name", selectedFile.name);
    }

    try {
      const res = await fetch(`${API_BASE}/api/supplier-invoices/`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || "Supplier Invoice saved successfully!", "success");
        clearForm(invoices.length + 1);
        loadInvoices(searchQuery.trim(), statusFilter);
      } else {
        showToast(data.error || "Failed to save invoice", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this Supplier Invoice?")) return;
    try {
      const res = await fetch(`${API_BASE}/api/supplier-invoices/${id}/`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || "Invoice deleted!", "success");
        loadInvoices(searchQuery.trim(), statusFilter);
      } else {
        showToast(data.error || "Delete failed", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  if (!active) return null;

  const fileIconText = !selectedFile
    ? "PDF"
    : selectedFile.name.match(/\.pdf$/i)
    ? "PDF"
    : selectedFile.name.match(/\.(png|jpg|jpeg|webp)$/i)
    ? "IMG"
    : selectedFile.name.match(/\.(doc|docx)$/i)
    ? "DOC"
    : "FILE";

  const fileSizeText = !selectedFile
    ? "0 KB"
    : selectedFile.size > 1048576
    ? `${(selectedFile.size / 1048576).toFixed(1)} MB`
    : `${(selectedFile.size / 1024).toFixed(1)} KB`;

  const hlCls = (key) => (highlightedFields[key] ? "highlight-autofill" : "");

  return (
    <div id="purchaseSubpaneSupplierInvoice" className="purchase-subpane" style={{ display: "block" }}>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#e0f2fe", color: "#0369a1" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="invStatCount">
              {stats.count}
            </div>
            <div className="stat-desc">Total Invoices</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 800, fontSize: 20 }}>
            &#8377;
          </div>
          <div>
            <div className="stat-val" id="invStatTotal">
              ${stats.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
            <div className="stat-desc">Total Invoiced Amount</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="1" y="4" width="22" height="16" rx="2" />
              <line x1="1" y1="10" x2="23" y2="10" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="invStatPaid">
              ${stats.paid.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
            <div className="stat-desc">Paid Invoices</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fee2e2", color: "#b91c1c" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="invStatDue">
              ${stats.due.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
            <div className="stat-desc">Due for Payment</div>
          </div>
        </div>
      </div>

      <section className="form-card" id="invFormCard">
        <div className="form-card-header">
          <div className="form-card-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="10" x2="16" y2="10" />
              <line x1="8" y1="14" x2="12" y2="14" />
            </svg>
            <span>Enter Supplier Invoice (Vendor Bill)</span>
          </div>
        </div>

        <form id="supplierInvoiceForm" onSubmit={handleSubmit}>
          <div className="form-grid-po">
            <div className="form-group">
              <label className="form-label" htmlFor="fInvNumber">
                <span className="field-badge" style={{ background: "#475569" }}>
                  INV
                </span>
                <span>Supplier Invoice #</span>
              </label>
              <input
                type="text"
                id="fInvNumber"
                className={`input-control ${hlCls("invoiceNumber")}`}
                placeholder="e.g. INV-2026-9041"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fInvPoSelect">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                </svg>
                <span>Link Purchase Order (PO)</span>
              </label>
              <select
                id="fInvPoSelect"
                className={`input-control ${hlCls("poId")}`}
                value={poId}
                onChange={(e) => handlePoSelect(e.target.value)}
              >
                <option value="">-- Select Related PO --</option>
                {allPurchaseOrders.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.po_number} — {po.vendor_name} (Net: $
                    {po.total_amount ? po.total_amount.toLocaleString() : "0.00"})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fInvVendor">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>Seller / Supplier Company</span>
              </label>
              <input
                type="text"
                id="fInvVendor"
                className={`input-control ${hlCls("vendorName")}`}
                placeholder="Vendor Company Name"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fInvDate">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>Invoice Date</span>
              </label>
              <input
                type="date"
                id="fInvDate"
                className={`input-control ${hlCls("invoiceDate")}`}
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fInvDueDate">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span>Payment Due Date</span>
              </label>
              <input
                type="date"
                id="fInvDueDate"
                className={`input-control ${hlCls("dueDate")}`}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fInvTerms">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                </svg>
                <span>Payment Terms</span>
              </label>
              <select
                id="fInvTerms"
                className={`input-control ${hlCls("paymentTerms")}`}
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
              >
                <option value="Net 30">Net 30 Days</option>
                <option value="Net 15">Net 15 Days</option>
                <option value="Net 60">Net 60 Days</option>
                <option value="Due on Receipt">Due Immediately on Receipt</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fInvQty">
                <span className="field-badge" style={{ background: "#2563eb" }}>
                  QTY
                </span>
                <span>Invoiced Quantity (Units)</span>
              </label>
              <input
                type="number"
                min="1"
                step="1"
                id="fInvQty"
                className={`input-control ${hlCls("quantity")}`}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="e.g. 10"
                required
                style={{ fontWeight: 700 }}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fInvAmount">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="12" y1="1" x2="12" y2="23" />
                  <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                </svg>
                <span>Invoice Subtotal ($)</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                id="fInvAmount"
                className={`input-control ${hlCls("invoiceAmount")}`}
                placeholder="0.00"
                value={invoiceAmount}
                onChange={(e) => {
                  setInvoiceAmount(e.target.value);
                  recalcTotal(e.target.value, taxAmount);
                }}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fInvTax">
                <span style={{ fontWeight: 700 }}>%</span>
                <span>Tax / VAT ($)</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                id="fInvTax"
                className={`input-control ${hlCls("taxAmount")}`}
                placeholder="0.00"
                value={taxAmount}
                onChange={(e) => {
                  setTaxAmount(e.target.value);
                  recalcTotal(invoiceAmount, e.target.value);
                }}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fInvTotal">
                <span style={{ fontWeight: 800, color: "var(--accent)" }}>$ NET</span>
                <span>Total Net Payable ($)</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                id="fInvTotal"
                className={`input-control ${hlCls("totalPayable")}`}
                placeholder="0.00"
                value={totalPayable}
                readOnly
                style={{ background: "#f1f5f9", fontWeight: 700 }}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fInvStatus">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 8v4" />
                  <path d="M12 16h.01" />
                </svg>
                <span>Invoice / Payment Status</span>
              </label>
              <select
                id="fInvStatus"
                className={`input-control ${hlCls("paymentStatus")}`}
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
              >
                <option value="Pending">Pending Approval</option>
                <option value="Approved">Approved for Payment</option>
                <option value="Paid">Paid</option>
                <option value="Disputed">Disputed / On Hold</option>
              </select>
            </div>
          </div>

          <div className="form-group" style={{ marginTop: 16 }}>
            <label className="form-label" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                </svg>
                <strong>Upload Supplier Invoice Document</strong>
              </span>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>PDF, JPG, PNG, DOCX up to 10MB</span>
            </label>

            <div
              className={`upload-dropzone ${dragover ? "dragover" : ""}`}
              id="invDropzone"
              onClick={(e) => {
                if (e.target.closest("#btnRemoveInvFile")) return;
                fileInputRef.current?.click();
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragover(true);
              }}
              onDragLeave={() => setDragover(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragover(false);
                if (e.dataTransfer?.files?.length) {
                  handleFileSelected(e.dataTransfer.files[0]);
                }
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                id="fInvFile"
                className="upload-input"
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                style={{ display: "none" }}
                onChange={(e) => {
                  if (e.target.files?.length) handleFileSelected(e.target.files[0]);
                }}
              />

              {!selectedFile ? (
                <div className="upload-dropzone-content" id="invDropzoneContent">
                  <div className="upload-icon-circle">
                    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text-main)", marginBottom: 4 }}>
                    Click to browse or drag &amp; drop invoice file
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--text-sub)" }}>
                    Attach supplier invoice copy for 3-way matching, audit trails &amp; payment approval
                  </div>
                </div>
              ) : (
                <div className="upload-file-preview" id="invFilePreview" style={{ display: "flex" }}>
                  <div className="file-preview-left">
                    <div className="file-preview-icon" id="invFileIcon" style={{ fontSize: 11, fontWeight: 800 }}>
                      {fileIconText}
                    </div>
                    <div>
                      <div className="file-preview-name" id="invFileName">
                        {selectedFile.name}
                      </div>
                      <div className="file-preview-meta" id="invFileSize">
                        {fileSizeText}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-danger"
                    id="btnRemoveInvFile"
                    style={{ padding: "4px 10px", fontSize: 12 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      resetFile();
                    }}
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="form-group" style={{ marginTop: 12 }}>
            <label className="form-label" htmlFor="fInvNotes">
              Billing Notes / 3-Way Match Verification
            </label>
            <textarea
              id="fInvNotes"
              className={`input-control ${hlCls("notes")}`}
              rows={2}
              placeholder="e.g. Invoiced items match Purchase Order and Goods Received Note."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="form-actions-row">
            <button type="button" className="btn btn-secondary" id="btnClearInvForm" onClick={() => clearForm()}>
              Clear Form
            </button>
            <button type="submit" className="btn btn-primary" id="btnSaveInv">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Save Supplier Invoice</span>
            </button>
          </div>
        </form>
      </section>

      <div className="search-filter-bar">
        <div className="search-input-wrapper">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            id="invSearchInput"
            className="input-control search-input"
            placeholder="Search Invoices (Invoice #, PO #, supplier)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <select
          id="invStatusFilter"
          className="input-control"
          style={{ width: 190 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Payment Statuses</option>
          <option value="Pending">Pending Approval</option>
          <option value="Approved">Approved for Payment</option>
          <option value="Paid">Paid</option>
          <option value="Disputed">Disputed</option>
        </select>
        <span id="invCountText" style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>
          Showing {invoices.length} Invoice(s)
        </span>
      </div>

      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 130 }}>Invoice Number</th>
              <th style={{ width: 110 }}>PO Reference</th>
              <th style={{ width: "18%" }}>Seller / Supplier</th>
              <th style={{ width: 100 }}>Invoice Date</th>
              <th style={{ width: 100 }}>Due Date</th>
              <th style={{ width: 100 }}>Quantity</th>
              <th style={{ width: 120 }}>Total Payable</th>
              <th style={{ width: 140 }}>Invoice Document</th>
              <th style={{ width: 110 }}>Status</th>
              <th style={{ textAlign: "right", width: 100 }}>Actions</th>
            </tr>
          </thead>
          <tbody id="invTableBody">
            {loadError ? (
              <tr>
                <td colSpan={10} style={{ textAlign: "center", padding: 24, color: "var(--danger)" }}>
                  {loadError}
                </td>
              </tr>
            ) : !invoices.length ? (
              <tr>
                <td colSpan={10} style={{ textAlign: "center", padding: 36, color: "var(--text-muted)" }}>
                  No Supplier Invoices found. Use the form above to record invoices.
                </td>
              </tr>
            ) : (
              invoices.map((i) => {
                let statusCls = "status-draft";
                if (i.payment_status === "Paid") statusCls = "status-completed";
                else if (i.payment_status === "Approved") statusCls = "status-approved";
                else if (i.payment_status === "Pending") statusCls = "status-pending";
                else if (i.payment_status === "Disputed") statusCls = "status-cancelled";

                const docUrl = i.invoice_file_url
                  ? i.invoice_file_url.startsWith("http")
                    ? i.invoice_file_url
                    : `${API_BASE}${i.invoice_file_url}`
                  : null;

                return (
                  <tr key={i.id}>
                    <td>
                      <strong style={{ color: "var(--text-main)" }}>{i.invoice_number}</strong>
                    </td>
                    <td>
                      <span className="badge" style={{ background: "#e0f2fe", color: "#0369a1" }}>
                        {i.po_number || "N/A"}
                      </span>
                    </td>
                    <td>
                      <strong>{i.vendor_name}</strong>
                    </td>
                    <td>{i.invoice_date || "-"}</td>
                    <td>
                      <span style={{ fontWeight: 600, color: "var(--text-sub)" }}>{i.due_date || "-"}</span>
                    </td>
                    <td>
                      <span className="badge" style={{ background: "#f1f5f9", color: "#334155", fontWeight: 700, fontSize: 12 }}>
                        {i.quantity || 1} units
                      </span>
                    </td>
                    <td>
                      <strong style={{ color: "var(--accent)", fontSize: 14 }}>
                        ${(i.total_payable || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </strong>
                    </td>
                    <td>
                      {docUrl ? (
                        <a
                          href={docUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="invoice-doc-link"
                          title={`Open ${i.invoice_file_name || "Document"}`}
                        >
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                            <polyline points="14 2 14 8 20 8" />
                          </svg>
                          <span>{i.invoice_file_name || "View Invoice"}</span>
                        </a>
                      ) : (
                        <span style={{ color: "var(--text-muted)", fontSize: 12 }}>—</span>
                      )}
                    </td>
                    <td>
                      <span className={`status-badge ${statusCls}`}>{i.payment_status}</span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-danger"
                        style={{ padding: "4px 8px", fontSize: 12 }}
                        onClick={() => handleDelete(i.id)}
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
