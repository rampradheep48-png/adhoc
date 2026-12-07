import React, { useState } from "react";
import { API_BASE } from "../utils/api";

export default function LoginScreen({ visible, onLoginSuccess, showToast }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!visible) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/login/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username: username.trim(), password }),
      });
      let data = {};
      try {
        data = await res.json();
      } catch (parseErr) {
        // non-JSON response (e.g. 500/502 from server)
      }
      if (res.ok && data.success) {
        showToast(`Welcome back, ${data.user.name}!`, "success");
        onLoginSuccess(data.user);
      } else if (!res.ok && res.status >= 500) {
        showToast(data.error || `Backend server error (${res.status}).`, "error");
      } else {
        showToast(data.error || "Login failed. Check credentials.", "error");
      }
    } catch (err) {
      console.error("Login error:", err);
      showToast(
        API_BASE
          ? `Cannot connect to backend server (${API_BASE}).`
          : "Network error reaching backend API.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div id="loginScreen" className="login-overlay" style={{ display: "flex" }}>
      <div className="login-card">
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div className="brand-badge" style={{ width: 48, height: 48, fontSize: 26, margin: "0 auto 16px" }}>
            A
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-main)", marginBottom: 6 }}>
            Adhoc Enterprise
          </h2>
          <p style={{ fontSize: 14, color: "var(--text-sub)" }}>
            Sign in to access Employee &amp; Purchase Order systems
          </p>
        </div>

        <form id="loginForm" onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="loginUser">
              Username or Email
            </label>
            <input
              type="text"
              id="loginUser"
              className="input-control"
              placeholder="Admin lite"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
            />
            <p style={{ fontSize: 12, color: "var(--text-sub)", marginTop: 6 }}>
              Use the Admin Lite account username.
            </p>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="loginPass">
              Password
            </label>
            <input
              type="password"
              id="loginPass"
              className="input-control"
              placeholder="Enter the password assigned to this account"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            id="loginSubmitBtn"
            disabled={submitting}
            style={{ padding: 12, marginTop: 6, justifyContent: "center" }}
          >
            {submitting ? "Authenticating..." : <span>Sign In &rarr; Access Workspace</span>}
          </button>
        </form>
      </div>
    </div>
  );
}
