export function getApiBase() {
  if (typeof window === "undefined") return "";
  if (window.APP_API_BASE) return window.APP_API_BASE;
  const host = window.location.hostname || "127.0.0.1";
  if (window.location.port === "8000") return "";
  if (host !== "localhost" && host !== "127.0.0.1") return "";
  return `http://${host}:8000`;
}

export const API_BASE = getApiBase();

export async function apiFetch(path, opts = {}) {
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const isForm = opts.body instanceof FormData;
  const headers = isForm
    ? opts.headers || {}
    : { "Content-Type": "application/json", ...(opts.headers || {}) };
  const res = await fetch(url, { credentials: "include", ...opts, headers });
  let data = {};
  try {
    data = await res.json();
  } catch (e) {
    // ignore non-JSON responses
  }
  if (!res.ok || data.success === false) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function formatCurrency(val) {
  const num = parseFloat(val) || 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export const formatINR = formatCurrency;

export function truncate(str, max = 30) {
  if (!str) return "—";
  return str.length > max ? `${str.substring(0, max)}...` : str;
}

export const ROLE_LABELS = {
  ADMIN: "Administrator (Full Access)",
  ADMIN_LITE: "Admin Lite (Purchase Only)",
  REQUESTER: "Requester (PR & Technical Eval)",
  HOD: "Head of Department (HOD)",
  PROCUREMENT_HEAD: "Procurement Head",
  PROCUREMENT_OFFICER: "Procurement Officer",
  ACCOUNTANT: "Accountant (Commercial & 3-Way Match)",
  STORE_USER: "Store / Goods Receipt User",
  FINANCE: "Finance Officer",
  LEGAL: "Legal Officer",
};

export function getRoleCode(user) {
  if (!user) return "ANONYMOUS";
  return (user.role_code || user.role || "ADMIN_LITE").toUpperCase();
}

export function getStatusBadgeClass(status) {
  const s = String(status || "");
  if (/Rejected|Disputed|Exception|Failed|Hold|Cancelled/i.test(s)) return "proc-badge-red";
  if (/Complete|Approved|Issued|Fulfilled|Verified|Matched|Accepted|Active/i.test(s)) return "proc-badge-green";
  if (/Pending|Clarification|Assigned|Sent|Partial|Revised|Draft/i.test(s)) return "proc-badge-amber";
  if (/Ready for PO|Comparative|Evaluation|RFQ/i.test(s)) return "proc-badge-blue";
  return "proc-badge-slate";
}
