import React, { useEffect, useState } from "react";
import { API_BASE, apiFetch } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

export default function ProcInvoicesTab({ role, reloadNonce, onReloadAll, showToast }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const canEnter = ["ADMIN", "ACCOUNTANT"].includes(role);

  // Enter Invoice Modal
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [poMap, setPoMap] = useState({});
  const [selGrnId, setSelGrnId] = useState("");
  const [suppName, setSuppName] = useState("");
  const [invNum, setInvNum] = useState("");
  const [invDate, setInvDate] = useState("");
  const [invDue, setInvDue] = useState("");
  const [invQty, setInvQty] = useState(1);
  const [invBasic, setInvBasic] = useState("");
  const [invDisc, setInvDisc] = useState("0");
  const [invGst, setInvGst] = useState("");
  const [invAddl, setInvAddl] = useState("0");
  const [invTotal, setInvTotal] = useState("");
  const [invFile, setInvFile] = useState(null);

  // Investigate Modal
  const [investigateId, setInvestigateId] = useState(null);
  const [invNotes, setInvNotes] = useState("");
  const [invResolve, setInvResolve] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/invoices/")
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

  const grns = (data && data.confirmed_grns) || [];
  const invoices = (data && data.invoices) || [];

  function applyGrnPrefill(grnId, map) {
    const g = grns.find((x) => String(x.id) === String(grnId));
    if (!g) return;
    const po = map[g.po_id];
    setSuppName(g.vendor_name || "");
    setInvQty(g.accepted_quantity || 1);
    if (po) {
      setInvBasic(po.subtotal_amount);
      setInvDisc(po.discount_amount);
      setInvGst(po.tax_amount);
      setInvAddl(po.additional_charges);
      setInvTotal(po.total_amount);
    }
  }

  async function openEnterInvoice() {
    try {
      const poRes = await apiFetch("/api/procurement/purchase-orders/");
      const map = {};
      (poRes.purchase_orders || []).forEach((p) => {
        map[p.id] = p;
      });
      setPoMap(map);
      const today = new Date().toISOString().split("T")[0];
      const due = new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];
      const firstId = grns[0] ? String(grns[0].id) : "";
      setSelGrnId(firstId);
      setInvNum(`INV-SUP-${Date.now().toString().slice(-5)}`);
      setInvDate(today);
      setInvDue(due);
      setInvFile(null);
      if (firstId) applyGrnPrefill(firstId, map);
      setInvModalOpen(true);
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function submitInvoice() {
    const g = grns.find((x) => String(x.id) === String(selGrnId));
    const fd = new FormData();
    fd.append("grn_id", selGrnId);
    fd.append("po_id", g ? String(g.po_id) : "");
    fd.append("invoice_number", invNum.trim());
    fd.append("supplier_name", suppName.trim());
    fd.append("invoice_date", invDate);
    fd.append("due_date", invDue);
    fd.append("invoiced_quantity", String(invQty || "1"));
    fd.append("basic_amount", String(invBasic || "0"));
    fd.append("discount_amount", String(invDisc || "0"));
    fd.append("gst_amount", String(invGst || "0"));
    fd.append("additional_charges", String(invAddl || "0"));
    fd.append("total_invoice_amount", String(invTotal || "0"));
    if (invFile) fd.append("invoice_file", invFile);

    try {
      const res = await apiFetch("/api/procurement/invoices/", { method: "POST", body: fd });
      showToast(
        res.message,
        res.invoice && res.invoice.match_status === "Matched / Verified" ? "success" : "error"
      );
      setInvModalOpen(false);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function submitInvestigate() {
    if (!invNotes.trim()) return showToast("Investigation notes are mandatory.", "error");
    try {
      const res = await apiFetch(`/api/procurement/invoices/${investigateId}/investigate/`, {
        method: "POST",
        body: JSON.stringify({
          investigation_notes: invNotes.trim(),
          action: invResolve ? "Resolve" : "Note",
          confirm_verified: invResolve,
        }),
      });
      showToast(res.message, "success");
      setInvestigateId(null);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <>
      <div className="proc-section-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 10,
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Confirmed GRNs Ready for Supplier Invoice &amp; 3-Way Match
            </h3>
            <span style={{ fontSize: 12, color: "var(--text-sub)" }}>
              Verifies PO vs Confirmed GRN vs Supplier Invoice across Vendor, Item, Qty, Unit Price, GST &amp; Total.
            </span>
          </div>
          {canEnter && grns.length > 0 && (
            <button type="button" className="btn btn-primary" onClick={openEnterInvoice}>
              + Enter Supplier Invoice
            </button>
          )}
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>PO / GRN</th>
                <th>Supplier</th>
                <th>Qty</th>
                <th>Invoice Total (INR)</th>
                <th>3-Way Checks</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {invoices.length ? (
                invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <span className="id-badge">{inv.invoice_number}</span>
                    </td>
                    <td>
                      {inv.po_number}
                      <br />
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        GRN: {inv.grn_number}
                      </span>
                    </td>
                    <td>
                      <strong>{inv.supplier_name}</strong>
                    </td>
                    <td>{inv.invoiced_quantity}</td>
                    <td className="amount-text">
                      <strong>{inv.total_invoice_amount_formatted}</strong>
                    </td>
                    <td style={{ fontSize: 11 }}>
                      V:{inv.vendor_matches ? "OK" : "ERR"} | Q:{inv.quantity_matches ? "OK" : "ERR"} | P:
                      {inv.unit_price_matches ? "OK" : "ERR"} | T:{inv.tax_matches ? "OK" : "ERR"} | Tot:
                      {inv.total_matches ? "OK" : "ERR"}
                    </td>
                    <td>
                      <StatusBadge status={inv.match_status} />
                      {inv.mismatch_reasons && (
                        <div style={{ fontSize: 11, color: "#b91c1c", maxWidth: 240, marginTop: 2 }}>
                          {inv.mismatch_reasons}
                        </div>
                      )}
                    </td>
                    <td className="actions-cell" style={{ whiteSpace: "nowrap" }}>
                      <div className="actions-wrapper">
                        {inv.invoice_file_url && (
                          <a
                            className="btn btn-secondary btn-sm"
                            href={`${API_BASE}/api/procurement/invoices/${inv.id}/file/`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            PDF
                          </a>
                        )}
                        {inv.match_status === "Exception / On Hold" && canEnter && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              setInvestigateId(inv.id);
                              setInvNotes("");
                              setInvResolve(false);
                            }}
                          >
                            Investigate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>
                    No Supplier Invoices entered yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Enter Invoice Modal */}
      <ProcModal
        open={invModalOpen}
        badge="MODULE 12: SUPPLIER INVOICE ENTRY & 3-WAY MATCH"
        title="Enter Supplier Invoice"
        subtitle="System performs automated 3-way match against PO & confirmed GRN."
        onClose={() => setInvModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setInvModalOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={submitInvoice}>
              Save &amp; Run 3-Way Match
            </button>
          </>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
          <div>
            <label className="form-label">Select Confirmed GRN / PO *</label>
            <select
              className="input-control"
              value={selGrnId}
              onChange={(e) => {
                setSelGrnId(e.target.value);
                applyGrnPrefill(e.target.value, poMap);
              }}
            >
              {grns.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.grn_number} — {g.po_number} ({g.vendor_name}, Acc Qty: {g.accepted_quantity})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Supplier Name *</label>
            <input className="input-control" value={suppName} onChange={(e) => setSuppName(e.target.value)} />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
          <div>
            <label className="form-label">Invoice Number *</label>
            <input className="input-control" value={invNum} onChange={(e) => setInvNum(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Invoice Date</label>
            <input type="date" className="input-control" value={invDate} onChange={(e) => setInvDate(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Due Date</label>
            <input type="date" className="input-control" value={invDue} onChange={(e) => setInvDue(e.target.value)} />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
          <div>
            <label className="form-label">Invoiced Qty</label>
            <input type="number" className="input-control" value={invQty} onChange={(e) => setInvQty(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Basic Amount (&#8377;)</label>
            <input type="number" step="0.01" className="input-control" value={invBasic} onChange={(e) => setInvBasic(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Discount (&#8377;)</label>
            <input type="number" step="0.01" className="input-control" value={invDisc} onChange={(e) => setInvDisc(e.target.value)} />
          </div>
          <div>
            <label className="form-label">GST Amount (&#8377;)</label>
            <input type="number" step="0.01" className="input-control" value={invGst} onChange={(e) => setInvGst(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Addl. Charges (&#8377;)</label>
            <input type="number" step="0.01" className="input-control" value={invAddl} onChange={(e) => setInvAddl(e.target.value)} />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <label className="form-label">Total Invoice Amount (&#8377;) *</label>
            <input
              type="number"
              step="0.01"
              className="input-control"
              style={{ fontWeight: 800 }}
              value={invTotal}
              onChange={(e) => setInvTotal(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label">Attach Supplier Invoice PDF</label>
            <input
              type="file"
              className="input-control"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => setInvFile(e.target.files?.[0] || null)}
            />
          </div>
        </div>
      </ProcModal>

      {/* Investigate Modal */}
      <ProcModal
        open={Boolean(investigateId)}
        badge="3-WAY MATCH EXCEPTION INVESTIGATION"
        title={`Investigate Invoice Exception #${investigateId}`}
        wide={false}
        onClose={() => setInvestigateId(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setInvestigateId(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={submitInvestigate}>
              Save Investigation
            </button>
          </>
        }
      >
        <div>
          <label className="form-label">Mandatory Investigation / Resolution Notes *</label>
          <textarea
            className="input-control"
            rows={3}
            required
            value={invNotes}
            onChange={(e) => setInvNotes(e.target.value)}
          />
        </div>
        <label style={{ marginTop: 8, display: "block", fontSize: 13 }}>
          <input
            type="checkbox"
            checked={invResolve}
            onChange={(e) => setInvResolve(e.target.checked)}
          />{" "}
          Mark resolved &amp; close Procurement Process
        </label>
      </ProcModal>
    </>
  );
}
