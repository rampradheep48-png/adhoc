import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE } from "../utils/api";

const EMPLOYEE_TABS = [
  { id: "dashboard", label: "Dashboard & Reports" },
  { id: "master", label: "Employee Master" },
];

const DEPARTMENTS = [
  "Engineering",
  "Human Resources",
  "Finance",
  "Marketing",
  "Sales",
  "Operations",
  "Product",
  "Procurement",
];

export default function EmployeesView({ active, refreshTrigger, showToast }) {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [employees, setEmployees] = useState([]);
  const [allEmployees, setAllEmployees] = useState([]);
  const [totalAll, setTotalAll] = useState(0);
  const [deptCount, setDeptCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [empId, setEmpId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("Engineering");
  const [designation, setDesignation] = useState("");
  const [saving, setSaving] = useState(false);

  const formCardRef = useRef(null);
  const nameInputRef = useRef(null);

  const computeNextEmpId = useCallback((list) => {
    if (!list.length) return "EMP-1001";
    const nums = list
      .map((e) => parseInt((e.emp_id || "").replace(/\D/g, ""), 10))
      .filter((n) => !Number.isNaN(n));
    const max = nums.length ? Math.max(...nums) : 1000;
    return `EMP-${max + 1}`;
  }, []);

  const loadEmployees = useCallback(
    async (q = searchQuery, dept = deptFilter) => {
      setLoading(true);
      setLoadError("");
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (dept) params.set("dept", dept);
        const qs = params.toString();
        const url = `${API_BASE}/api/employees/${qs ? `?${qs}` : ""}`;
        const res = await fetch(url, { credentials: "include" });
        const data = await res.json();
        if (res.ok && data.success) {
          const list = data.employees || [];
          setEmployees(list);
          if (!q.trim() && !dept) {
            setAllEmployees(list);
          }
          setTotalAll(data.total_all ?? list.length);
          const uniqueDepts = new Set(list.map((e) => e.department));
          setDeptCount((data.departments || Array.from(uniqueDepts)).length);
          setEmpId((prev) => (prev || editingId ? prev : computeNextEmpId(list)));
        } else {
          setLoadError(`Failed to load: ${data.error || "Error"}`);
        }
      } catch (err) {
        console.error("Employee load error:", err);
        setLoadError("API connection error.");
      } finally {
        setLoading(false);
      }
    },
    [computeNextEmpId, deptFilter, editingId, searchQuery]
  );

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      loadEmployees(searchQuery, deptFilter);
    }, 200);
    return () => clearTimeout(timer);
  }, [active, searchQuery, deptFilter, refreshTrigger, loadEmployees]);

  useEffect(() => {
    if (!active) return;
    fetch(`${API_BASE}/api/employees/`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success && Array.isArray(data.employees)) {
          setAllEmployees(data.employees);
        }
      })
      .catch(() => {});
  }, [active, refreshTrigger]);

  const reportStats = useMemo(() => {
    const source = allEmployees.length ? allEmployees : employees;
    const deptMap = {};
    const desigMap = {};
    source.forEach((emp) => {
      const dept = emp.department || "Unassigned";
      deptMap[dept] = (deptMap[dept] || 0) + 1;
      const desig = emp.designation || "General";
      if (!desigMap[desig]) {
        desigMap[desig] = { designation: desig, departments: new Set(), count: 0 };
      }
      desigMap[desig].count += 1;
      desigMap[desig].departments.add(dept);
    });
    const totalCount = totalAll || source.length;
    const deptBreakdown = Object.entries(deptMap)
      .map(([dept, count]) => ({
        department: dept,
        count,
        share: totalCount ? Math.round((count / totalCount) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);
    const desigBreakdown = Object.values(desigMap)
      .map((d) => ({
        designation: d.designation,
        departments: Array.from(d.departments).join(", "),
        count: d.count,
      }))
      .sort((a, b) => b.count - a.count);
    return {
      source,
      deptBreakdown,
      desigBreakdown,
      uniqueDesignations: desigBreakdown.length,
      topDept: deptBreakdown[0] || { department: "-", count: 0, share: 0 },
    };
  }, [allEmployees, employees, totalAll]);

  function resetForm(listOverride) {
    setEditingId(null);
    setName("");
    setEmail("");
    setDepartment("Engineering");
    setDesignation("");
    setEmpId(computeNextEmpId(listOverride || employees));
  }

  function startEdit(emp) {
    setActiveTab("master");
    setEditingId(emp.id);
    setEmpId(emp.emp_id || "");
    setName(emp.name || "");
    setEmail(emp.email || "");
    setDepartment(emp.department || "Engineering");
    setDesignation(emp.designation || "");
    setTimeout(() => {
      formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      nameInputRef.current?.focus();
    }, 50);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const payload = {
      emp_id: empId.trim(),
      name: name.trim(),
      email: email.trim(),
      department,
      designation: designation.trim(),
    };
    const isEdit = Boolean(editingId);
    const url = isEdit
      ? `${API_BASE}/api/employees/${editingId}/`
      : `${API_BASE}/api/employees/`;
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
        showToast(data.message || (isEdit ? "Employee updated!" : "Employee added!"), "success");
        setEditingId(null);
        setName("");
        setEmail("");
        setDepartment("Engineering");
        setDesignation("");
        setEmpId("");
        await loadEmployees(searchQuery, deptFilter);
      } else {
        const err = data.errors
          ? Object.values(data.errors).join(" | ")
          : data.error || "Save failed.";
        showToast(err, "error");
      }
    } catch (err) {
      console.error("Save employee error:", err);
      showToast("API communication error.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(emp) {
    if (!window.confirm(`Are you sure you want to delete employee ${emp.emp_id} (${emp.name})?`)) {
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/employees/${emp.id}/`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Deleted ${emp.emp_id}.`, "success");
        if (editingId === emp.id) resetForm();
        loadEmployees(searchQuery, deptFilter);
      } else {
        showToast(data.error || "Could not delete.", "error");
      }
    } catch (err) {
      console.error("Delete employee error:", err);
      showToast("Delete API failed.", "error");
    }
  }

  if (!active) return null;

  return (
    <main className="main-content screen-view active" id="viewEmployees">
      <div className="proc-tabs-header">
        <div className="proc-nav-tabs" id="empNavTabsList">
          {EMPLOYEE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`proc-tab-btn ${activeTab === t.id ? "active" : ""}`}
              onClick={() => setActiveTab(t.id)}
            >
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {activeTab === "dashboard" ? (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon" style={{ background: "var(--accent-light)", color: "var(--accent)", fontWeight: 800 }}>
                EMP
              </div>
              <div>
                <div className="stat-val">{totalAll}</div>
                <div className="stat-desc">Total Employees</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: "#f3e8ff", color: "#7e22ce", fontWeight: 800 }}>
                DEP
              </div>
              <div>
                <div className="stat-val">{deptCount}</div>
                <div className="stat-desc">Active Departments</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 800 }}>
                ROL
              </div>
              <div>
                <div className="stat-val">{reportStats.uniqueDesignations}</div>
                <div className="stat-desc">Unique Designations</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: "#fef3c7", color: "#b45309", fontWeight: 800 }}>
                TOP
              </div>
              <div>
                <div className="stat-val">{reportStats.topDept.count}</div>
                <div className="stat-desc">Largest Dept: {reportStats.topDept.department}</div>
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div className="proc-section-card" style={{ marginBottom: 0 }}>
              <h4 style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 700 }}>
                Department Headcount Report
              </h4>
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Department</th>
                      <th>Employees</th>
                      <th>Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportStats.deptBreakdown.length ? (
                      reportStats.deptBreakdown.map((d) => (
                        <tr key={d.department}>
                          <td>
                            <strong>{d.department}</strong>
                          </td>
                          <td>{d.count}</td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <div
                                style={{
                                  width: 72,
                                  height: 6,
                                  borderRadius: 99,
                                  background: "#e2e8f0",
                                  overflow: "hidden",
                                }}
                              >
                                <div
                                  style={{
                                    width: `${d.share}%`,
                                    height: "100%",
                                    background: "var(--accent)",
                                  }}
                                />
                              </div>
                              <span style={{ fontSize: 12, fontWeight: 600 }}>{d.share}%</span>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={3} style={{ textAlign: "center", color: "var(--text-muted)" }}>
                          No department data available.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="proc-section-card" style={{ marginBottom: 0 }}>
              <h4 style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 700 }}>
                Designation Summary Report
              </h4>
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Designation</th>
                      <th>Department(s)</th>
                      <th>Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportStats.desigBreakdown.length ? (
                      reportStats.desigBreakdown.map((d) => (
                        <tr key={d.designation}>
                          <td>
                            <strong>{d.designation}</strong>
                          </td>
                          <td>{d.departments}</td>
                          <td>{d.count}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={3} style={{ textAlign: "center", color: "var(--text-muted)" }}>
                          No designations recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="proc-section-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                Employee Directory Report ({reportStats.source.length})
              </h4>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setActiveTab("master")}
              >
                + Add / Manage Employees
              </button>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee ID</th>
                    <th>Full Name</th>
                    <th>Email Address</th>
                    <th>Department</th>
                    <th>Designation</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {reportStats.source.length ? (
                    reportStats.source.map((emp) => (
                      <tr key={emp.id}>
                        <td>
                          <span className="id-badge">{emp.emp_id}</span>
                        </td>
                        <td>
                          <strong>{emp.name}</strong>
                        </td>
                        <td>{emp.email}</td>
                        <td>
                          <span className="id-badge" style={{ background: "var(--accent-light)", color: "var(--accent)" }}>
                            {emp.department}
                          </span>
                        </td>
                        <td>{emp.designation}</td>
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => startEdit(emp)}
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>
                        No employees recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "var(--accent-light)", color: "var(--accent)" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="empStatTotal">
              {totalAll}
            </div>
            <div className="stat-desc">Total Employees</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#f3e8ff", color: "#7e22ce" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <line x1="9" y1="3" x2="9" y2="21" />
            </svg>
          </div>
          <div>
            <div className="stat-val" id="empStatDepts">
              {deptCount}
            </div>
            <div className="stat-desc">Active Departments</div>
          </div>
        </div>
      </div>

      <section className="form-card" id="empFormCard" ref={formCardRef}>
        <div className="form-card-header">
          <div className="form-card-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            <span id="empFormTitle">{editingId ? `Edit Employee #${empId}` : "Employee Master"}</span>
          </div>
          {editingId && (
            <div id="empEditingBadge">
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  background: "#fef3c7",
                  color: "#b45309",
                  padding: "4px 10px",
                  borderRadius: 20,
                }}
                id="empEditingText"
              >
                Editing #{empId}
              </span>
            </div>
          )}
        </div>

        <form id="employeeForm" onSubmit={handleSubmit}>
          <div className="form-grid-5">
            <div className="form-group">
              <label className="form-label" htmlFor="fEmpId">
                <span>Employee ID</span>
              </label>
              <input
                type="text"
                id="fEmpId"
                className="input-control"
                placeholder="e.g. EMP-1006"
                value={empId}
                onChange={(e) => setEmpId(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fEmpName">
                <span>Full Name</span>
              </label>
              <input
                ref={nameInputRef}
                type="text"
                id="fEmpName"
                className="input-control"
                placeholder="e.g. Sarah Connor"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fEmpEmail">
                <span>Email Address</span>
              </label>
              <input
                type="email"
                id="fEmpEmail"
                className="input-control"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fEmpDept">
                <span>Department</span>
              </label>
              <select
                id="fEmpDept"
                className="input-control select-control"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                required
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="fEmpDesig">
                <span>Designation</span>
              </label>
              <input
                type="text"
                id="fEmpDesig"
                className="input-control"
                placeholder="e.g. Senior Software Architect"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-secondary" id="clearEmpBtn" onClick={() => resetForm()}>
              Clear Form
            </button>
            <button type="submit" className="btn btn-primary" id="saveEmpBtn" disabled={saving}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span id="saveEmpBtnText">{editingId ? "Update Employee" : "Save Employee Record"}</span>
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
            id="empSearchInput"
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <select
          id="empDeptFilter"
          className="select-control"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
        >
          <option value="">All Departments</option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <span id="empCountText" style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>
          Showing {employees.length} of {totalAll} records
        </span>
      </div>

      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 130 }}>Employee ID</th>
              <th>Full Name</th>
              <th>Email Address</th>
              <th>Department</th>
              <th>Designation</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody id="empTableBody">
            {loading && !employees.length ? (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "var(--text-muted)" }}>
                  Loading employees...
                </td>
              </tr>
            ) : loadError ? (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "var(--danger)" }}>
                  {loadError}
                </td>
              </tr>
            ) : !employees.length ? (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", padding: 40, color: "var(--text-muted)" }}>
                  <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text-main)", marginBottom: 4 }}>
                    No Employees Found
                  </div>
                  <div style={{ fontSize: 13 }}>Use the form above to add an employee.</div>
                </td>
              </tr>
            ) : (
              employees.map((emp) => (
                <tr key={emp.id}>
                  <td>
                    <span className="id-badge">{emp.emp_id}</span>
                  </td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: "50%",
                          background: "linear-gradient(135deg,#3b82f6,#8b5cf6)",
                          color: "#fff",
                          fontWeight: 700,
                          fontSize: 12,
                          display: "grid",
                          placeItems: "center",
                        }}
                      >
                        {(emp.name || "E")[0].toUpperCase()}
                      </div>
                      <span style={{ fontWeight: 600, color: "var(--text-main)" }}>{emp.name}</span>
                    </div>
                  </td>
                  <td>
                    <a href={`mailto:${emp.email}`} style={{ color: "var(--text-sub)", textDecoration: "none" }}>
                      {emp.email}
                    </a>
                  </td>
                  <td>
                    <span className="id-badge" style={{ background: "var(--accent-light)", color: "var(--accent)" }}>
                      {emp.department}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontWeight: 500 }}>{emp.designation}</span>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <div className="actions-cell">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: "4px 8px", fontSize: 12 }}
                        title="Edit Employee"
                        onClick={() => startEdit(emp)}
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
                        onClick={() => handleDelete(emp)}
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
        </>
      )}
    </main>
  );
}
