import React, { useEffect, useState } from "react";
import { apiFetch } from "../../utils/api";
import ProcModal from "./ProcModal";
import StatusBadge from "./StatusBadge";

export default function ProcVendorsTab({ reloadNonce, onReloadAll, showToast }) {
  const [vendors, setVendors] = useState([]);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [vName, setVName] = useState("");
  const [vCat, setVCat] = useState("Hardware & Compute");
  const [vEmail, setVEmail] = useState("sales@vendor.in");
  const [vTax, setVTax] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vAddr, setVAddr] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/vendors/")
      .then((res) => {
        if (!cancelled) setVendors(res.vendors || []);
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

  async function saveVendor() {
    try {
      const out = await apiFetch("/api/procurement/vendors/", {
        method: "POST",
        body: JSON.stringify({
          name: vName.trim(),
          category: vCat.trim(),
          email: vEmail.trim(),
          tax_id: vTax.trim(),
          phone: vPhone.trim(),
          address: vAddr.trim(),
        }),
      });
      showToast(out.message, "success");
      setVName("");
      setVTax("");
      setVPhone("");
      setVAddr("");
      setModalOpen(false);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <>
      <section className="form-card" style={{ marginBottom: 18 }}>
        <div className="form-card-header">
          <div className="form-card-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span>Register Supplier</span>
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveVendor();
          }}
        >
          <div className="form-grid-po">
            <div className="form-group">
              <label className="form-label">Supplier Name *</label>
              <input
                className="input-control"
                placeholder="e.g. Dell Enterprise Solutions"
                value={vName}
                onChange={(e) => setVName(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <input
                className="input-control"
                placeholder="Hardware & Compute"
                value={vCat}
                onChange={(e) => setVCat(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Official Email</label>
              <input
                className="input-control"
                placeholder="sales@supplier.in"
                value={vEmail}
                onChange={(e) => setVEmail(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">GSTIN / Tax ID</label>
              <input
                className="input-control"
                placeholder="e.g. 29AAACB1234F1Z5"
                value={vTax}
                onChange={(e) => setVTax(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone</label>
              <input
                className="input-control"
                placeholder="+91-98..."
                value={vPhone}
                onChange={(e) => setVPhone(e.target.value)}
              />
            </div>
            <div className="form-group" style={{ gridColumn: "span 2" }}>
              <label className="form-label">Address</label>
              <input
                className="input-control"
                placeholder="Registered office / dispatch address"
                value={vAddr}
                onChange={(e) => setVAddr(e.target.value)}
              />
            </div>
          </div>
          <div className="form-actions-row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setVName("");
                setVCat("Hardware & Compute");
                setVEmail("sales@supplier.in");
                setVTax("");
                setVPhone("");
                setVAddr("");
              }}
            >
              Clear Form
            </button>
            <button type="submit" className="btn btn-primary">
              Register Supplier
            </button>
          </div>
        </form>
      </section>

      <div className="proc-section-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Approved Suppliers ({vendors.length})
          </h3>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Supplier Name</th>
              <th>Category</th>
              <th>Email</th>
              <th>Tax / GSTIN</th>
              <th>Vetting</th>
              <th>Bank Check (Info)</th>
              <th>Rating</th>
            </tr>
          </thead>
          <tbody>
            {vendors.map((v) => (
              <tr key={v.id}>
                <td>{v.vendor_code}</td>
                <td>
                  <strong>{v.name}</strong>
                </td>
                <td>{v.category}</td>
                <td>{v.email}</td>
                <td>{v.tax_id}</td>
                <td>
                  <StatusBadge status={v.vetting_status} />
                </td>
                <td>
                  <button
                    type="button"
                    className={`badge ${v.bank_details_verified ? "badge-green" : "badge-amber"}`}
                    style={{ cursor: "pointer", border: "none" }}
                    title="Click to toggle informational banking verification"
                    onClick={async () => {
                      try {
                        const res = await apiFetch(`/api/procurement/vendors/${v.id}/bank-details/`, {
                          method: "POST",
                          body: JSON.stringify({ bank_details_verified: !v.bank_details_verified }),
                        });
                        showToast(res.message, "success");
                        onReloadAll();
                      } catch (e) {
                        showToast(e.message, "error");
                      }
                    }}
                  >
                    {v.bank_details_verified ? "Verified" : "Callback Pending"}
                  </button>
                </td>
                <td>{v.rating} / 5.0</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
