import React from "react";
import { getStatusBadgeClass } from "../../utils/api";

export default function StatusBadge({ status }) {
  return <span className={`proc-badge ${getStatusBadgeClass(status)}`}>{status}</span>;
}
