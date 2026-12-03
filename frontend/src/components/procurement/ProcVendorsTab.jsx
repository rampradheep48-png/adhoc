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
      setModalOpen(false);
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <>
      <div className="proc-section-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Approved Suppliers &amp; Vendors ({vendors.length})
          </h3>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setVName("");
              setVCat("Hardware & Compute");
              setVEmail("sales@vendor.in");
              setVTax("");
              setVPhone("");
              setVAddr("");
              setModalOpen(true);
            }}
          >
            + Register Vendor
          </button>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Vendor Name</th>
              <th>Category</th>
              <th>Email</th>
              <th>Tax / GSTIN</th>
              <th>Vetting</th>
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
                <td>{v.rating} / 5.0</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ProcModal
        open={modalOpen}
        badge="VENDOR MASTER"
        title="Register Procurement Vendor"
        wide={false}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={saveVendor}>
              Register Vendor
            </button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div>
            <label className="form-label">Vendor Name *</label>
            <input className="input-control" value={vName} onChange={(e) => setVName(e.target.value)} required />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <label className="form-label">Category</label>
              <input className="input-control" value={vCat} onChange={(e) => setVCat(e.target.value)} />
            </div>
            <div>
              <label className="form-label">Official Email</label>
              <input className="input-control" value={vEmail} onChange={(e) => setVEmail(e.target.value)} />
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <label className="form-label">GSTIN / Tax ID</label>
              <input className="input-control" value={vTax} onChange={(e) => setVTax(e.target.value)} />
            </div>
            <div>
              <label className="form-label">Phone</label>
              <input className="input-control" value={vPhone} onChange={(e) => setVPhone(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="form-label">Address</label>
            <input className="input-control" value={vAddr} onChange={(e) => setVAddr(e.target.value)} />
          </div>
        </div>
      </ProcModal>
    </>
  );
}
