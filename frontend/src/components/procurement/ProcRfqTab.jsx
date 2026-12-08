import React, { useEffect, useState } from "react";
import { API_BASE, apiFetch, formatINR } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

export default function ProcRfqTab({ role, reloadNonce, onReloadAll, onOpenViewPrModal, showToast }) {
  const [myPrs, setMyPrs] = useState([]);
  const [rfqs, setRfqs] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [error, setError] = useState("");

  // Create RFQ Modal state
  const [rfqModalReq, setRfqModalReq] = useState(null);
  const [rfqSolType, setRfqSolType] = useState("RFQ");
  const [rfqTitle, setRfqTitle] = useState("");
  const [rfqDeadline, setRfqDeadline] = useState("");
  const [rfqDelDate, setRfqDelDate] = useState("");
  const [rfqPayTerms, setRfqPayTerms] = useState("Net 30 Days");
  const [rfqWarranty, setRfqWarranty] = useState("24 Months OEM On-site Warranty");
  const [rfqLoc, setRfqLoc] = useState("Bengaluru Central Hub");
  const [rfqSpecs, setRfqSpecs] = useState("");
  const [rfqVendorIds, setRfqVendorIds] = useState([]);

  // Upload Quote Modal state
  const [quoteModalRfq, setQuoteModalRfq] = useState(null);
  const [qVendorId, setQVendorId] = useState("");
  const [qNum, setQNum] = useState("");
  const [qDate, setQDate] = useState("");
  const [qQty, setQQty] = useState(1);
  const [qUnitPrice, setQUnitPrice] = useState(10000);
  const [qDisc, setQDisc] = useState(0);
  const [qGstPct, setQGstPct] = useState(18);
  const [qFreight, setQFreight] = useState(1500);
  const [qInstall, setQInstall] = useState(0);
  const [qOther, setQOther] = useState(0);
  const [qLead, setQLead] = useState(10);
  const [qWarranty, setQWarranty] = useState(24);
  const [qPayTerms, setQPayTerms] = useState("Net 30 Days");
  const [qValid, setQValid] = useState("");
  const [qBrand, setQBrand] = useState("");
  const [qSpecs, setQSpecs] = useState("");
  const [qFile, setQFile] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setError("");
    Promise.all([
      apiFetch("/api/procurement/officer/my-assignments/"),
      apiFetch("/api/procurement/rfqs/"),
      apiFetch("/api/procurement/vendors/"),
    ])
      .then(([assignRes, rfqRes, vendRes]) => {
        if (!cancelled) {
          setMyPrs(assignRes.assigned_requisitions || []);
          setRfqs(rfqRes.rfqs || []);
          setVendors(vendRes.vendors || []);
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

  async function openCreateRfq(prId) {
    try {
      const res = await apiFetch(`/api/procurement/requisitions/${prId}/`);
      const r = res.requisition;
      const dl = new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0];
      setRfqSolType("RFQ");
      setRfqTitle(`RFQ for ${r.title}`);
      setRfqDeadline(dl);
      setRfqDelDate(r.required_delivery_date || dl);
      setRfqPayTerms("Net 30 Days");
      setRfqWarranty("24 Months OEM On-site Warranty");
      setRfqLoc("Bengaluru Central Hub");
      setRfqSpecs(r.specification_notes || r.business_justification || "");
      setRfqVendorIds(vendors.map((v) => v.id));
      setRfqModalReq(r);
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function submitCreateRfq() {
    if (!rfqModalReq) return;
    if (!rfqVendorIds.length) return showToast("Select at least one vendor.", "error");
    try {
      const created = await apiFetch("/api/procurement/rfqs/", {
        method: "POST",
        body: JSON.stringify({
          requisition_id: rfqModalReq.id,
          solicitation_type: rfqSolType,
          title: rfqTitle.trim(),
          submission_deadline: rfqDeadline,
          required_delivery_date: rfqDelDate,
          payment_terms_requested: rfqPayTerms.trim(),
          warranty_requirements: rfqWarranty.trim(),
          delivery_location: rfqLoc.trim(),
          specifications: rfqSpecs.trim(),
          vendor_ids: rfqVendorIds,
        }),
      });
      showToast(created.message, "success");
      setRfqModalReq(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function dispatchRfqNow(rfqId) {
    try {
      const res = await apiFetch(`/api/procurement/rfqs/${rfqId}/dispatch/`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      showToast(res.message, "success");
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function allowLateRfqSubmission(rfqId) {
    const reason = window.prompt(
      "Enter mandatory authorization reason for allowing late quotation submission:"
    );
    if (!reason || !reason.trim()) return;
    try {
      const res = await apiFetch(`/api/procurement/rfqs/${rfqId}/allow-late/`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      showToast(res.message, "success");
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function openUploadQuote(rfqId) {
    try {
      const rfqRes = await apiFetch(`/api/procurement/rfqs/${rfqId}/`);
      const rfq = rfqRes.rfq;
      const totalReqQty = (rfq.line_items || []).reduce((s, i) => s + (i.quantity || 0), 0) || 1;
      const vendOpts = rfq.invited_vendors?.length
        ? rfq.invited_vendors.map((v) => ({ id: v.vendor_id, name: v.vendor_name }))
        : vendors;
      const today = new Date().toISOString().split("T")[0];
      const validTill = new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];

      setQVendorId(vendOpts[0] ? String(vendOpts[0].id) : "");
      setQNum(`QT-${rfq.rfq_number}-${(rfq.quotations_count || 0) + 1}`);
      setQDate(today);
      setQQty(totalReqQty);
      setQUnitPrice(10000);
      setQDisc(0);
      setQGstPct(18);
      setQFreight(1500);
      setQInstall(0);
      setQOther(0);
      setQLead(10);
      setQWarranty(24);
      setQPayTerms("Net 30 Days");
      setQValid(validTill);
      setQBrand("");
      setQSpecs("");
      setQFile(null);
      setQuoteModalRfq({ ...rfq, vendOpts });
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  const quotePreviewLanded = (() => {
    const qty = parseFloat(qQty || "1");
    const up = parseFloat(qUnitPrice || "0");
    const disc = parseFloat(qDisc || "0");
    const gstPct = parseFloat(qGstPct || "18");
    const fr = parseFloat(qFreight || "0");
    const inst = parseFloat(qInstall || "0");
    const oth = parseFloat(qOther || "0");
    const taxable = Math.max(0, qty * up - disc);
    return taxable + taxable * (gstPct / 100) + fr + inst + oth;
  })();

  async function submitUploadQuote() {
    if (!quoteModalRfq) return;
    const qty = parseInt(qQty || "1", 10);
    const up = parseFloat(qUnitPrice || "0");
    const gross = qty * up;
    const disc = parseFloat(qDisc || "0");
    const gstPct = parseFloat(qGstPct || "18");
    const gstAmt = Math.max(0, gross - disc) * (gstPct / 100);

    const fd = new FormData();
    fd.append("vendor_id", qVendorId);
    fd.append("quote_number", qNum.trim());
    fd.append("quotation_date", qDate);
    fd.append("quoted_quantity", String(qty));
    fd.append("unit_price", String(up));
    fd.append("gross_amount", String(gross));
    fd.append("discount_amount", String(disc));
    fd.append("gst_percentage", String(gstPct));
    fd.append("gst_amount", gstAmt.toFixed(2));
    fd.append("delivery_charges", String(qFreight || "0"));
    fd.append("installation_charges", String(qInstall || "0"));
    fd.append("other_charges", String(qOther || "0"));
    fd.append("delivery_lead_time_days", String(qLead || "14"));
    fd.append("warranty_months", String(qWarranty || "24"));
    fd.append("payment_terms", qPayTerms.trim());
    fd.append("valid_until", qValid);
    fd.append("brand_model", qBrand.trim());
    fd.append("offered_specifications", qSpecs.trim());
    if (qFile) fd.append("quotation_file", qFile);

    try {
      const res = await apiFetch(`/api/procurement/rfqs/${quoteModalRfq.id}/quotations/`, {
        method: "POST",
        body: fd,
      });
      showToast(res.message, "success");
      setQuoteModalRfq(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <>
      <section className="form-card" style={{ marginBottom: 18 }}>
        <div className="form-card-header" style={{ flexWrap: "wrap", gap: 10 }}>
          <div className="form-card-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
            <span>
              {quoteModalRfq
                ? `Record Supplier Quotation — ${quoteModalRfq.rfq_number}`
                : rfqModalReq
                ? `Create Request For Quotation — ${rfqModalReq.requisition_id}`
                : "Create RFQ or Record Supplier Quotation"}
            </span>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <select
              className="input-control"
              style={{ minWidth: 210, fontSize: 13 }}
              value={rfqModalReq ? String(rfqModalReq.id) : ""}
              onChange={(e) => {
                const val = e.target.value;
                setQuoteModalRfq(null);
                if (val) openCreateRfq(Number(val));
                else setRfqModalReq(null);
              }}
            >
              <option value="">+ Create RFQ for Assigned PR...</option>
              {myPrs
                .filter((a) => a.can_start_rfq)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.pr_number} — {a.title}
                  </option>
                ))}
            </select>
            <select
              className="input-control"
              style={{ minWidth: 210, fontSize: 13 }}
              value={quoteModalRfq ? String(quoteModalRfq.id) : ""}
              onChange={(e) => {
                const val = e.target.value;
                setRfqModalReq(null);
                if (val) openUploadQuote(Number(val));
                else setQuoteModalRfq(null);
              }}
            >
              <option value="">+ Record Quote for RFQ...</option>
              {rfqs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.rfq_number} — {r.pr_number}
                </option>
              ))}
            </select>
            {(rfqModalReq || quoteModalRfq) && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setRfqModalReq(null);
                  setQuoteModalRfq(null);
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {rfqModalReq ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr 1fr 1fr", gap: 10 }}>
              <div>
                <label className="form-label">Solicitation Method *</label>
                <select
                  className="input-control"
                  value={rfqSolType}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRfqSolType(val);
                    setRfqTitle(`${val} for ${rfqModalReq.title}`);
                  }}
                >
                  <option value="RFQ">RFQ (Quotation)</option>
                  <option value="RFP">RFP (Proposal)</option>
                  <option value="RFB">RFB (Sealed Bid)</option>
                  <option value="DIRECT">Direct Approved Vendor</option>
                </select>
              </div>
              <div>
                <label className="form-label">Solicitation Title *</label>
                <input className="input-control" value={rfqTitle} onChange={(e) => setRfqTitle(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Submission Deadline *</label>
                <input
                  type="date"
                  className="input-control"
                  value={rfqDeadline}
                  onChange={(e) => setRfqDeadline(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Required Delivery Date</label>
                <input
                  type="date"
                  className="input-control"
                  value={rfqDelDate}
                  onChange={(e) => setRfqDelDate(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
              <div>
                <label className="form-label">Payment Terms</label>
                <input className="input-control" value={rfqPayTerms} onChange={(e) => setRfqPayTerms(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Warranty Terms</label>
                <input className="input-control" value={rfqWarranty} onChange={(e) => setRfqWarranty(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Delivery Location</label>
                <input className="input-control" value={rfqLoc} onChange={(e) => setRfqLoc(e.target.value)} />
              </div>
            </div>

            <div>
              <label className="form-label">Technical Specifications &amp; Commercial Requirements</label>
              <textarea className="input-control" rows={2} value={rfqSpecs} onChange={(e) => setRfqSpecs(e.target.value)} />
            </div>

            <div>
              <label className="form-label">Select Suppliers to Invite *</label>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 8,
                  maxHeight: 150,
                  overflowY: "auto",
                  border: "1px solid var(--border-color)",
                  padding: 10,
                  borderRadius: 8,
                  background: "#f8fafc",
                }}
              >
                {vendors.map((v) => {
                  const checked = rfqVendorIds.includes(v.id);
                  return (
                    <label
                      key={v.id}
                      style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setRfqVendorIds((prev) =>
                            e.target.checked ? [...prev, v.id] : prev.filter((id) => id !== v.id)
                          );
                        }}
                      />
                      <strong>{v.name}</strong> ({v.category})
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="form-actions-row">
              <button type="button" className="btn btn-secondary" onClick={() => setRfqModalReq(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={submitCreateRfq}>
                Generate RFQ
              </button>
            </div>
          </div>
        ) : quoteModalRfq ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
              <div>
                <label className="form-label">Supplier *</label>
                <select className="input-control" value={qVendorId} onChange={(e) => setQVendorId(e.target.value)}>
                  {quoteModalRfq.vendOpts.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Quotation Ref # *</label>
                <input className="input-control" value={qNum} onChange={(e) => setQNum(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Quotation Date</label>
                <input type="date" className="input-control" value={qDate} onChange={(e) => setQDate(e.target.value)} />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
              <div>
                <label className="form-label">Quoted Qty</label>
                <input type="number" min="1" className="input-control" value={qQty} onChange={(e) => setQQty(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Unit Price (&#8377;)</label>
                <input type="number" step="0.01" className="input-control" value={qUnitPrice} onChange={(e) => setQUnitPrice(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Discount (&#8377;)</label>
                <input type="number" step="0.01" className="input-control" value={qDisc} onChange={(e) => setQDisc(e.target.value)} />
              </div>
              <div>
                <label className="form-label">GST (%)</label>
                <input type="number" step="0.01" className="input-control" value={qGstPct} onChange={(e) => setQGstPct(e.target.value)} />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
              <div>
                <label className="form-label">Freight Charges (&#8377;)</label>
                <input type="number" step="0.01" className="input-control" value={qFreight} onChange={(e) => setQFreight(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Installation (&#8377;)</label>
                <input type="number" step="0.01" className="input-control" value={qInstall} onChange={(e) => setQInstall(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Other Charges/Taxes (&#8377;)</label>
                <input type="number" step="0.01" className="input-control" value={qOther} onChange={(e) => setQOther(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Est. Landed Cost</label>
                <div style={{ padding: "8px 10px", background: "#eff6ff", borderRadius: 6, fontWeight: 800, color: "#1e3a8a" }}>
                  {formatINR(quotePreviewLanded)}
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
              <div>
                <label className="form-label">Delivery Lead Days</label>
                <input type="number" className="input-control" value={qLead} onChange={(e) => setQLead(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Warranty (Months)</label>
                <input type="number" className="input-control" value={qWarranty} onChange={(e) => setQWarranty(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Payment Terms</label>
                <input className="input-control" value={qPayTerms} onChange={(e) => setQPayTerms(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Valid Until</label>
                <input type="date" className="input-control" value={qValid} onChange={(e) => setQValid(e.target.value)} />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label className="form-label">Offered Brand / Model</label>
                <input
                  className="input-control"
                  placeholder="e.g. Dell PowerEdge / Cisco Catalyst"
                  value={qBrand}
                  onChange={(e) => setQBrand(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Upload Quotation PDF</label>
                <input
                  type="file"
                  className="input-control"
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                  onChange={(e) => setQFile(e.target.files?.[0] || null)}
                />
              </div>
            </div>

            <div>
              <label className="form-label">Offered Technical Specifications</label>
              <textarea
                className="input-control"
                rows={2}
                placeholder="Describe offered product specs and compliance..."
                value={qSpecs}
                onChange={(e) => setQSpecs(e.target.value)}
              />
            </div>

            <div className="form-actions-row">
              <button type="button" className="btn btn-secondary" onClick={() => setQuoteModalRfq(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={submitUploadQuote}>
                Upload &amp; Forward for Technical Eval
              </button>
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "6px 0" }}>
            Choose an assigned PR or active RFQ from the dropdowns above (or click &ldquo;Create RFQ&rdquo; / &ldquo;+ Upload Quotation&rdquo; in the lists below) to prepare RFQs and record supplier quotations inline.
          </div>
        )}
      </section>

      <div className="proc-section-card">
        <h3 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 700 }}>
          Requested Products Under Sourcing
        </h3>
        {(() => {
          const sourcingProducts = [];
          myPrs.forEach((a) => {
            (a.items || []).forEach((it, idx) => {
              sourcingProducts.push({ key: `${a.id}-${it.id || idx}`, a, it });
            });
          });
          return (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product / Item</th>
                    <th>Category</th>
                    <th>Qty</th>
                    <th>Est. Unit Price</th>
                    <th>Est. Total</th>
                    <th>PR #</th>
                    <th>RFQ Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sourcingProducts.length ? (
                    sourcingProducts.map(({ key, a, it }) => (
                      <tr key={key}>
                        <td>
                          <strong>{it.item_name}</strong>
                        </td>
                        <td>{it.category || "-"}</td>
                        <td>
                          {it.quantity} {it.unit_measure || "Unit"}
                        </td>
                        <td className="amount-text">{it.estimated_unit_price_formatted}</td>
                        <td className="amount-text">
                          <strong>{it.estimated_total_formatted}</strong>
                        </td>
                        <td>
                          <span className="id-badge">{a.pr_number}</span>
                        </td>
                        <td>
                          {a.rfq_number || "Not Started"} ({a.rfq_status})
                        </td>
                        <td>
                          {a.can_start_rfq && ["ADMIN", "PROCUREMENT_OFFICER"].includes(role) ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openCreateRfq(a.id)}
                            >
                              Create RFQ
                            </button>
                          ) : a.rfq_id ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openUploadQuote(a.rfq_id)}
                            >
                              Record Quote
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => onOpenViewPrModal(a.id)}
                            >
                              View PR
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                        No requested products assigned for sourcing yet.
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
          Supplier Quotations Received
        </h3>
        {(() => {
          const allQuotes = [];
          rfqs.forEach((r) => {
            (r.quotations || []).forEach((q) => {
              allQuotes.push({ key: `${r.id}-${q.id}`, r, q });
            });
          });
          return (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Quote #</th>
                    <th>Supplier</th>
                    <th>RFQ # / PR #</th>
                    <th>Offered Brand / Model</th>
                    <th>Qty &times; Unit Price</th>
                    <th>Total Landed Cost</th>
                    <th>Tech Status</th>
                    <th>Commercial Status</th>
                  </tr>
                </thead>
                <tbody>
                  {allQuotes.length ? (
                    allQuotes.map(({ key, r, q }) => (
                      <tr key={key}>
                        <td>
                          <span className="id-badge">{q.quote_number}</span>
                        </td>
                        <td>
                          <strong>{q.vendor_name}</strong>
                        </td>
                        <td>
                          {r.rfq_number} / {r.pr_number}
                        </td>
                        <td>{q.brand_model || "-"}</td>
                        <td>
                          {q.quoted_quantity} &times; {q.unit_price_formatted}
                        </td>
                        <td className="amount-text">
                          <strong>{q.total_landed_cost_formatted}</strong>
                        </td>
                        <td>
                          <StatusBadge status={q.technical_status} />
                        </td>
                        <td>
                          <StatusBadge status={q.commercial_status} />
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} style={{ textAlign: "center", padding: 20, color: "var(--text-muted)" }}>
                        No supplier quotations uploaded yet.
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
          {role === "PROCUREMENT_OFFICER"
            ? "My Assigned PRs (Strict Officer Scope)"
            : "Officer Assigned Requisitions"}
        </h3>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>PR #</th>
                <th>Title</th>
                <th>Dept</th>
                <th>Est. Budget</th>
                <th>Officer</th>
                <th>PR Status</th>
                <th>RFQ Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {myPrs.length ? (
                myPrs.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <span className="id-badge">{a.pr_number}</span>
                    </td>
                    <td>
                      <strong>{a.title}</strong>
                    </td>
                    <td>{a.department}</td>
                    <td className="amount-text">{a.estimated_budget_formatted}</td>
                    <td>{a.assigned_officer_name}</td>
                    <td>
                      <StatusBadge status={a.pr_status} />
                    </td>
                    <td>
                      {a.rfq_number || "Not Created"} ({a.rfq_status}, {a.quotes_count || 0} quotes)
                    </td>
                    <td>
                      {a.can_start_rfq && ["ADMIN", "PROCUREMENT_OFFICER"].includes(role) ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openCreateRfq(a.id)}
                        >
                          Create RFQ
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onOpenViewPrModal(a.id)}
                        >
                          View PR
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>
                    No PRs assigned yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="proc-section-card">
        <h3 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 700 }}>
          Active Requests For Quotation (RFQs) &amp; Supplier Responses
        </h3>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>RFQ #</th>
                <th>PR # &amp; Title</th>
                <th>Deadline</th>
                <th>Invited Suppliers</th>
                <th>Quotes Received</th>
                <th>RFQ Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rfqs.length ? (
                rfqs.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="id-badge">{r.rfq_number}</span>
                    </td>
                    <td>
                      <strong>{r.pr_number}</strong> — {r.pr_title}
                    </td>
                    <td>
                      {r.submission_deadline}
                      <br />
                      {r.is_past_deadline &&
                        (r.allow_late_submission ? (
                          <span className="proc-badge proc-badge-amber">Late Override Active</span>
                        ) : (
                          <span className="proc-badge proc-badge-red">Deadline Passed</span>
                        ))}
                    </td>
                    <td>{r.invited_vendors_count || 0} vendor(s)</td>
                    <td>
                      <strong>{r.quotations_count || 0}</strong> quote(s)
                    </td>
                    <td>
                      <StatusBadge status={r.rfq_status} />
                    </td>
                    <td className="actions-cell" style={{ whiteSpace: "nowrap" }}>
                      <div className="actions-wrapper">
                        <a
                          className="btn btn-secondary btn-sm"
                          href={`${API_BASE}/api/procurement/rfqs/${r.id}/pdf/`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          RFQ PDF
                        </a>
                        {r.rfq_status === "Draft" && ["ADMIN", "PROCUREMENT_OFFICER"].includes(role) && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => dispatchRfqNow(r.id)}
                          >
                            Send RFQ
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openUploadQuote(r.id)}
                        >
                          + Upload Quotation
                        </button>
                        {r.is_past_deadline &&
                          !r.allow_late_submission &&
                          ["ADMIN", "PROCUREMENT_HEAD"].includes(role) && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => allowLateRfqSubmission(r.id)}
                            >
                              Permit Late Quote
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>
                    No RFQs generated yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
