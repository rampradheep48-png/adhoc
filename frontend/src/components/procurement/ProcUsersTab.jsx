import React, { useEffect, useState } from "react";
import { apiFetch } from "../../utils/api";
import ProcModal from "./ProcModal";

export default function ProcUsersTab({ reloadNonce, onReloadAll, showToast }) {
  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);
  const [roleSelections, setRoleSelections] = useState({});
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [uName, setUName] = useState("");
  const [uPass, setUPass] = useState("pass1234");
  const [uFirst, setUFirst] = useState("");
  const [uLast, setULast] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uRole, setURole] = useState("");
  const [uDept, setUDept] = useState("Engineering");

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiFetch("/api/procurement/users/")
      .then((res) => {
        if (cancelled) return;
        const rList = res.roles || [];
        const uList = res.users || [];
        setRoles(rList);
        setUsers(uList);
        const map = {};
        uList.forEach((u) => {
          map[u.id] = u.role;
        });
        setRoleSelections(map);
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

  async function updateUserRole(uid) {
    try {
      const out = await apiFetch(`/api/procurement/users/${uid}/`, {
        method: "POST",
        body: JSON.stringify({ role: roleSelections[uid] }),
      });
      showToast(out.message, "success");
      onReloadAll();
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function createUser() {
    try {
      const out = await apiFetch("/api/procurement/users/", {
        method: "POST",
        body: JSON.stringify({
          username: uName.trim(),
          password: uPass,
          first_name: uFirst.trim(),
          last_name: uLast.trim(),
          email: uEmail.trim(),
          role: uRole || roles[0] || "REQUESTER",
          department: uDept.trim(),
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
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Admin User &amp; Role Management</h3>
            <span style={{ fontSize: 12, color: "var(--text-sub)" }}>
              Manage RBAC roles across Admin, Admin Lite, Requester, HOD, Procurement Head, Officer, Accountant &amp; Store.
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setUName("");
              setUPass("pass1234");
              setUFirst("");
              setULast("");
              setUEmail("");
              setURole(roles[0] || "REQUESTER");
              setUDept("Engineering");
              setModalOpen(true);
            }}
          >
            + Create User
          </button>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Username</th>
              <th>Full Name</th>
              <th>Email</th>
              <th>Department</th>
              <th>Role</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <strong>@{u.username}</strong>
                </td>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{u.department}</td>
                <td>
                  <select
                    className="input-control"
                    style={{ fontSize: 12 }}
                    value={roleSelections[u.id] || u.role}
                    onChange={(e) =>
                      setRoleSelections((prev) => ({ ...prev, [u.id]: e.target.value }))
                    }
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  {u.is_active ? (
                    <span className="proc-badge proc-badge-green">Active</span>
                  ) : (
                    <span className="proc-badge proc-badge-red">Inactive</span>
                  )}
                </td>
                <td>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => updateUserRole(u.id)}
                  >
                    Update Role
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ProcModal
        open={modalOpen}
        badge="ADMIN USER CREATION"
        title="Create User Account"
        wide={false}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={createUser}>
              Create User
            </button>
          </>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <label className="form-label">Username *</label>
            <input className="input-control" value={uName} onChange={(e) => setUName(e.target.value)} required />
          </div>
          <div>
            <label className="form-label">Password *</label>
            <input type="password" className="input-control" value={uPass} onChange={(e) => setUPass(e.target.value)} />
          </div>
          <div>
            <label className="form-label">First Name</label>
            <input className="input-control" value={uFirst} onChange={(e) => setUFirst(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Last Name</label>
            <input className="input-control" value={uLast} onChange={(e) => setULast(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Email</label>
            <input className="input-control" value={uEmail} onChange={(e) => setUEmail(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Role</label>
            <select className="input-control" value={uRole} onChange={(e) => setURole(e.target.value)}>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Department</label>
            <input className="input-control" value={uDept} onChange={(e) => setUDept(e.target.value)} />
          </div>
        </div>
      </ProcModal>
    </>
  );
}
