import React from "react";
import StatusBadge from "./StatusBadge";

export default function CsMatrixTable({ quotes = [], recommendedVendorId = null, lowestVendorId = null }) {
  return (
    <div className="table-responsive">
      <table className="data-table cs-matrix-table">
        <thead>
          <tr>
            <th>Vendor Name</th>
            <th>Basic Price</th>
            <th>Discount</th>
            <th>GST</th>
            <th>Freight</th>
            <th>Addl. Charges</th>
            <th>Total Landed Cost</th>
            <th>Delivery</th>
            <th>Warranty</th>
            <th>Payment Terms</th>
            <th>Tech Status</th>
            <th>Comm Status</th>
          </tr>
        </thead>
        <tbody>
          {quotes.map((q) => {
            const isL1 = lowestVendorId ? q.vendor_id === lowestVendorId : false;
            const isRec = recommendedVendorId ? q.vendor_id === recommendedVendorId : false;
            const cls = isRec ? "cs-row-recommended" : isL1 ? "cs-row-l1" : "";
            return (
              <tr key={q.id} className={cls}>
                <td>
                  <strong>{q.vendor_name}</strong>
                  {isL1 && (
                    <span className="proc-badge proc-badge-green" style={{ marginLeft: 4 }}>
                      L1 Lowest
                    </span>
                  )}
                  {isRec && (
                    <span className="proc-badge proc-badge-blue" style={{ marginLeft: 4 }}>
                      Recommended
                    </span>
                  )}
                </td>
                <td className="amount-text">{q.gross_amount_formatted}</td>
                <td className="amount-text">{q.discount_amount_formatted}</td>
                <td className="amount-text">{q.gst_amount_formatted}</td>
                <td className="amount-text">{q.delivery_charges_formatted}</td>
                <td className="amount-text">{q.additional_charges_formatted}</td>
                <td className="amount-text">
                  <strong>{q.total_landed_cost_formatted}</strong>
                </td>
                <td>{q.delivery_lead_time_days} days</td>
                <td>{q.warranty_months} mos</td>
                <td>{q.payment_terms}</td>
                <td>
                  <StatusBadge status={q.technical_status} />
                </td>
                <td>
                  <StatusBadge status={q.commercial_status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
