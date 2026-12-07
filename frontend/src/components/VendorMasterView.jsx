import React, { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE } from "../utils/api";
import StatusBadge from "./procurement/StatusBadge";

const DEFAULT_CATEGORIES = [
  "Hardware & Compute",
  "IT Infrastructure & Cloud",
  "Networking & Security",
  "Software & Licensing",
  "Office Supplies & Furniture",
  "Facilities & Services",
];

const VETTING_OPTIONS = ["Vetted", "Pending", "Failed", "Suspended"];

export default function VendorMasterView({ active, refreshTrigger, showToast }) {
  const [vendors, setVendors] = useState([]);
  const [totalAll, setTotalAll] = useState(0);
  const [vettedCount, setVettedCount] = useState(0);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [vendorCode, setVendorCode] = useState("");
  const [nextVendorCode, setNextVendorCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Hardware & Compute");
  const [contactPerson, setContactPerson] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [taxId, setTaxId] = useState("");
  const [vettingStatus, setVettingStatus] = useState("Vetted");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);

  const formCardRef = useRef(null);
  const nameInputRef = useRef(null);

  const computeNextVendorCode = useCallback((list) => {
    const nums = list
      .map((v) => /^VEN-2026-(\d+)$/i.exec(v.vendor_code || ""))
      .filter(Boolean)
      .map((match) => parseInt(match[1], 10))
      .filter((n) => !Number.isNaN(n));
    const max = nums.length ? Math.max(...nums) : 0;
    return `VEN-2026-${String(max + 1).padStart(3, "0")}`;
  }, []);

  const loadVendors = useCallback(
    async (
      q = searchQuery,
      cat = categoryFilter,
      status = statusFilter,
      forceSuggestedCode = false
    ) => {
      setLoading(true);
      setLoadError("");
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (cat) params.set("category", cat);
        if (status) params.set("status", status);
        const qs = params.toString();
        const url = `${API_BASE}/api/vendor-master/${qs ? `?${qs}` : ""}`;
        const res = await fetch(url, { credentials: "include" });
        const data = await res.json();
        if (res.ok && data.success) {
          const list = data.vendors || [];
          setVendors(list);
          setTotalAll(data.total_all ?? list.length);
          setVettedCount(
            data.vetted_count ?? list.filter((v) => v.vetting_status === "Vetted").length
          );
          const mergedCats = Array.from(
            new Set([...DEFAULT_CATEGORIES, ...(data.categories || [])])
          ).sort();
          setCategories(mergedCats);
          const suggestedCode = data.next_vendor_code || computeNextVendorCode(list);
          setNextVendorCode(suggestedCode);
          setVendorCode((prev) => (editingId && !forceSuggestedCode ? prev : suggestedCode));
        } else {
          setLoadError(`Failed to load: ${data.error || "Error"}`);
        }
      } catch (err) {
        console.error("Vendor load error:", err);
        setLoadError("API connection error.");
      } finally {
        setLoading(false);
      }
    },
    [categoryFilter, computeNextVendorCode, editingId, searchQuery, statusFilter]
  );

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      loadVendors(searchQuery, categoryFilter, statusFilter);
    }, 200);
    return () => clearTimeout(timer);
  }, [active, searchQuery, categoryFilter, statusFilter, refreshTrigger, loadVendors]);

  function resetForm(listOverride) {
    setEditingId(null);
    setName("");
    setCategory("Hardware & Compute");
    setContactPerson("");
    setEmail("");
    setPhone("");
    setTaxId("");
    setVettingStatus("Vetted");
    setAddress("");
    setVendorCode(nextVendorCode || computeNextVendorCode(listOverride || vendors));
  }

  function startEdit(v) {
    setEditingId(v.id);
    setVendorCode(v.vendor_code || "");
    setName(v.name || "");
    setCategory(v.category || "Hardware & Compute");
    setContactPerson(v.contact_person || "");
    setEmail(v.email || "");
    setPhone(v.phone || "");
    setTaxId(v.tax_id || "");
    setVettingStatus(v.vetting_status || "Vetted");
    setAddress(v.address || "");
    formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => nameInputRef.current?.focus(), 50);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const isEdit = Boolean(editingId);
    const payload = {
      vendor_code: isEdit ? vendorCode.trim() : "",
      name: name.trim(),
      category: category.trim() || "Hardware & Compute",
      contact_person: contactPerson.trim(),
      email: email.trim(),
      phone: phone.trim(),
      tax_id: taxId.trim(),
      vetting_status: vettingStatus,
      address: address.trim(),
    };
    const url = isEdit
      ? `${API_BASE}/api/vendor-master/${editingId}/`
      : `${API_BASE}/api/vendor-master/`;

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
        showToast(data.message || (isEdit ? "Vendor updated!" : "Vendor added!"), "success");
        const serverNext = data.next_vendor_code || "";
        if (serverNext) setNextVendorCode(serverNext);
        setEditingId(null);
        setName("");
        setCategory("Hardware & Compute");
        setContactPerson("");
        setEmail("");
        setPhone("");
        setTaxId("");
        setVettingStatus("Vetted");
        setAddress("");
        setVendorCode(serverNext);
        await loadVendors(searchQuery, categoryFilter, statusFilter, true);
      } else {
        const err = data.errors
          ? Object.values(data.errors).join(" | ")
          : data.error || "Save failed.";
        showToast(err, "error");
      }
    } catch (err) {
      console.error("Save vendor error:", err);
      showToast("API communication error.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(v) {
    if (!window.confirm(`Are you sure you want to delete vendor ${v.vendor_code} (${v.name})?`)) {
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/vendor-master/${v.id}/`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Deleted ${v.vendor_code}.`, "success");
        if (editingId === v.id) resetForm();
        loadVendors(searchQuery, categoryFilter, statusFilter, true);
      } else {
        showToast(data.error || "Could not delete vendor.", "error");
      }
    } catch (err) {
      console.error("Delete vendor error:", err);
      showToast("Delete API failed.", "error");
    }
  }

  if (!active) return null;

  return (
    <main className="main-content screen-view active" id="viewVendorMaster">
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "var(--accent-light)", color: "var(--accent)" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 21h18" />
              <path d="M5 21V7l8-4v18" />
              <path d="M19 21V11l-6-4" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="vendorStatTotal">
              {totalAll}
            </div>
            <div className="stat-desc">Total Vendors</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="vendorStatVetted">
              {vettedCount}
            </div>
            <div className="stat-desc">Vetted Vendors</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#f3e8ff", color: "#7e22ce" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="vendorStatCats">
              {categories.length}
            </div>
            <div className="stat-desc">Vendor Categories</div>
          </div>
        </div>
      </div>

      <section className="form-card" id="vendorFormCard" ref={formCardRef}>
        <div className="form-card-header">
          <div className="form-card-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 21h18" />
              <path d="M5 21V7l8-4v18" />
              <path d="M19 21V11l-6-4" />
            </svg>
            <span id="vendorFormTitle">{editingId ? `Edit Vendor #${vendorCode}` : "Vendor Master"}</span>
          </div>
          {editingId && (
            <div id="vendorEditingBadge">
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  background: "#fef3c7",
                  color: "#b45309",
                  padding: "4px 10px",
                  borderRadius: 20,
                }}
              >
                Editing #{vendorCode}
              </span>
            </div>
          )}
        </div>

        <form id="vendorMasterForm" onSubmit={handleSubmit}>
          <div className="form-grid-po">
            <div className="form-group">
              <label className="form-label" htmlFor="fVendorCode">
                <span>Vendor Code</span>
              </label>
              <input
                type="text"
                id="fVendorCode"
                className="input-control"
                placeholder="Generated automatically"
                value={vendorCode}
                onChange={(e) => setVendorCode(e.target.value)}
                readOnly={!editingId}
                required={Boolean(editingId)}
                style={
                  !editingId
                    ? { background: "#f8fafc", fontWeight: 700, color: "var(--accent)", cursor: "default" }
                    : undefined
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fVendorName">
                <span>Vendor Name *</span>
              </label>
              <input
                ref={nameInputRef}
                type="text"
                id="fVendorName"
                className="input-control"
                placeholder="e.g. Dell Enterprise Solutions"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fVendorCategory">
                <span>Category</span>
              </label>
              <input
                type="text"
                id="fVendorCategory"
                list="vendorCategoryOptions"
                className="input-control"
                placeholder="Hardware & Compute"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
              <datalist id="vendorCategoryOptions">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fVendorEmail">
                <span>Official Email *</span>
              </label>
              <input
                type="email"
                id="fVendorEmail"
                className="input-control"
                placeholder="sales@vendor.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fVendorContact">
                <span>Contact Person</span>
              </label>
              <input
                type="text"
                id="fVendorContact"
                className="input-control"
                placeholder="e.g. Rajesh Kumar"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fVendorPhone">
                <span>Phone Number</span>
              </label>
              <input
                type="text"
                id="fVendorPhone"
                className="input-control"
                placeholder="+91-98..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fVendorTaxId">
                <span>GSTIN / Tax ID</span>
              </label>
              <input
                type="text"
                id="fVendorTaxId"
                className="input-control"
                placeholder="e.g. 29AAACB1234F1Z5"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fVendorStatus">
                <span>Vetting Status</span>
              </label>
              <select
                id="fVendorStatus"
                className="input-control select-control"
                value={vettingStatus}
                onChange={(e) => setVettingStatus(e.target.value)}
              >
                {VETTING_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ gridColumn: "span 2" }}>
              <label className="form-label" htmlFor="fVendorAddress">
                <span>Registered Address</span>
              </label>
              <input
                type="text"
                id="fVendorAddress"
                className="input-control"
                placeholder="Registered office / dispatch address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-secondary" id="clearVendorBtn" onClick={() => resetForm()}>
              Clear Form
            </button>
            <button type="submit" className="btn btn-primary" id="saveVendorBtn" disabled={saving}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>{editingId ? "Update Vendor" : "Save Vendor Record"}</span>
            </button>
          </div>
        </form>
      </section>

      <div className="controls-bar">
        <div className="search-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            id="vendorSearchInput"
            placeholder="Search vendors..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <select
          id="vendorCategoryFilter"
          className="select-control"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          id="vendorStatusFilter"
          className="select-control"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          {VETTING_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <span id="vendorCountText" style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>
          Showing {vendors.length} of {totalAll} records
        </span>
      </div>

      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 135 }}>Vendor Code</th>
              <th>Vendor Name</th>
              <th>Category</th>
              <th>Email &amp; Phone</th>
              <th>GSTIN / Tax ID</th>
              <th>Vetting</th>
              <th>Rating</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody id="vendorTableBody">
            {loading && !vendors.length ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 32, color: "var(--text-muted)" }}>
                  Loading vendors...
                </td>
              </tr>
            ) : loadError ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 32, color: "var(--danger)" }}>
                  {loadError}
                </td>
              </tr>
            ) : !vendors.length ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 40, color: "var(--text-muted)" }}>
                  <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text-main)", marginBottom: 4 }}>
                    No Vendors Found
                  </div>
                  <div style={{ fontSize: 13 }}>Use the form above to add a vendor.</div>
                </td>
              </tr>
            ) : (
              vendors.map((v) => (
                <tr key={v.id}>
                  <td>
                    <span className="id-badge">{v.vendor_code}</span>
                  </td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: "50%",
                          background: "linear-gradient(135deg,#0ea5e9,#6366f1)",
                          color: "#fff",
                          fontWeight: 700,
                          fontSize: 12,
                          display: "grid",
                          placeItems: "center",
                          flexShrink: 0,
                        }}
                      >
                        {(v.name || "V")[0].toUpperCase()}
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, color: "var(--text-main)" }}>{v.name}</div>
                        {v.contact_person && (
                          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{v.contact_person}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="id-badge" style={{ background: "var(--accent-light)", color: "var(--accent)" }}>
                      {v.category}
                    </span>
                  </td>
                  <td>
                    <div>
                      <a href={`mailto:${v.email}`} style={{ color: "var(--text-sub)", textDecoration: "none" }}>
                        {v.email}
                      </a>
                    </div>
                    {v.phone && (
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{v.phone}</div>
                    )}
                  </td>
                  <td>{v.tax_id || "—"}</td>
                  <td>
                    <StatusBadge status={v.vetting_status} />
                  </td>
                  <td>{Number(v.rating || 4.5).toFixed(1)} / 5.0</td>
                  <td style={{ textAlign: "right" }}>
                    <div className="actions-cell">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: "4px 8px", fontSize: 12 }}
                        title="Edit Vendor"
                        onClick={() => startEdit(v)}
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
                        title="Delete"
                        onClick={() => handleDelete(v)}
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
              ))
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
