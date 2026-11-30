import re

with open("frontend/index.html", "r", encoding="utf-8") as f:
    html = f.read()

# 1. Update GRN Received Items & Quality Check table (Images 1, 2, 3)
old_grn_header = """                  <div style="display:flex;align-items:center;gap:12px">
                    <h4 style="font-size:14px;font-weight:700;color:var(--text-main);margin:0">Received Items &amp; Quality Check</h4>
                    <span id="grnTotalQtyBadge" class="badge" style="background:#e0f2fe;color:#0369a1;font-weight:700;font-size:12px">
                      Total Received: 0 units
                    </span>
                  </div>"""

new_grn_header = """                  <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
                    <h4 style="font-size:14px;font-weight:700;color:var(--text-main);margin:0">Received Items &amp; Quality Check</h4>
                    <span id="grnTotalQtyBadge" class="badge" style="background:#e0f2fe;color:#0369a1;font-weight:700;font-size:12px">
                      Total Received: 0 units
                    </span>
                    <span id="grnAutoFilledNotice" class="badge" style="background:#f0fdf4;color:#166534;font-size:11.5px;font-weight:600;display:none">
                      • Auto-Filled &amp; Calculated from PO
                    </span>
                  </div>"""

old_grn_table = """                  <table class="data-table" style="font-size:13px">
                    <thead>
                      <tr>
                        <th>Product / Description</th>
                        <th style="width:120px">Ordered Qty</th>
                        <th style="width:120px">Received Qty</th>
                        <th style="width:200px">Condition / QC Notes</th>
                        <th style="width:50px"></th>
                      </tr>
                    </thead>
                    <tbody id="grnItemsTableBody">
                      <tr>
                        <td>
                          <input type="text" class="input-control grn-item-name" style="padding:6px 10px;font-size:13px" placeholder="Product name or description" required>
                        </td>
                        <td>
                          <input type="number" min="1" class="input-control grn-item-ord" style="padding:6px 10px;font-size:13px;font-weight:700" value="1">
                        </td>
                        <td>
                          <input type="number" min="0" class="input-control grn-item-recv" style="padding:6px 10px;font-size:13px;font-weight:700" value="1">
                        </td>
                        <td>
                          <input type="text" class="input-control grn-item-cond" style="padding:6px 10px;font-size:13px" value="Good / Passed QC" placeholder="Condition / Notes">
                        </td>
                        <td style="text-align:center">
                          <button type="button" class="btn btn-secondary btn-danger grn-del-btn" style="padding:4px 8px;font-size:12px" title="Remove">&times;</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>"""

new_grn_table = """                  <table class="data-table" style="font-size:13px">
                    <thead>
                      <tr>
                        <th>Product / Description</th>
                        <th style="width:100px">Ordered Qty</th>
                        <th style="width:100px">Received Qty</th>
                        <th style="width:100px">Accepted Qty</th>
                        <th style="width:100px">Rejected Qty</th>
                        <th style="width:180px">Condition / QC Notes</th>
                        <th style="width:45px"></th>
                      </tr>
                    </thead>
                    <tbody id="grnItemsTableBody">
                      <tr>
                        <td>
                          <input type="text" class="input-control grn-item-name" style="padding:6px 10px;font-size:13px" placeholder="Product name or description" required>
                        </td>
                        <td>
                          <input type="number" min="1" class="input-control grn-item-ord" style="padding:6px 10px;font-size:13px;font-weight:700" value="1">
                        </td>
                        <td>
                          <input type="number" min="0" class="input-control grn-item-recv" style="padding:6px 10px;font-size:13px;font-weight:700" value="1">
                        </td>
                        <td>
                          <input type="number" min="0" class="input-control grn-item-acc" style="padding:6px 10px;font-size:13px;font-weight:700" value="1">
                        </td>
                        <td>
                          <input type="number" min="0" class="input-control grn-item-rej" style="padding:6px 10px;font-size:13px;font-weight:700" value="0">
                        </td>
                        <td>
                          <input type="text" class="input-control grn-item-cond" style="padding:6px 10px;font-size:13px" value="Good / Passed QC" placeholder="Condition / Notes">
                        </td>
                        <td style="text-align:center">
                          <button type="button" class="btn btn-secondary btn-danger grn-del-btn" style="padding:4px 8px;font-size:12px" title="Remove">&times;</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>"""

if old_grn_header in html:
    html = html.replace(old_grn_header, new_grn_header, 1)
    print("Updated GRN header successfully.")
else:
    print("Warning: old_grn_header not found.")

if old_grn_table in html:
    html = html.replace(old_grn_table, new_grn_table, 1)
    print("Updated GRN table successfully.")
else:
    print("Warning: old_grn_table not found.")

# 2. Add "Interactive Flowchart" button to navigation tabs (Image 5)
old_tabs_anchor = """            <button type="button" class="proc-tab-btn active" id="procTabBtnDashboard" data-proctab="dashboard">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
              <span>Dashboard &amp; KPIs</span>
            </button>"""

new_tabs_anchor = """            <button type="button" class="proc-tab-btn active" id="procTabBtnDashboard" data-proctab="dashboard">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
              <span>Dashboard &amp; KPIs</span>
            </button>
            <button type="button" class="proc-tab-btn" id="procTabBtnFlowchart" data-proctab="flowchart">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
              <span>Interactive Flowchart</span>
            </button>"""

if old_tabs_anchor in html:
    html = html.replace(old_tabs_anchor, new_tabs_anchor, 1)
    print("Added Interactive Flowchart tab button.")
else:
    print("Warning: old_tabs_anchor not found.")

# 3. Add Flowchart Tab Pane (BPM 13-Step Flowchart Screen)
flowchart_pane_html = """
        <!-- TAB PANE: INTERACTIVE BPM FLOWCHART (13 STEPS - SCREEN 0) -->
        <div class="proc-tab-pane" id="procPaneFlowchart">
          <!-- Flowchart Header -->
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap;gap:12px;">
            <div>
              <h3 style="font-size:18px;font-weight:800;color:var(--text-main);display:flex;align-items:center;gap:8px;">
                <span>13-Step Business Process Flowchart</span>
                <span class="badge" style="background:#eff6ff;color:#2563eb;font-size:11.5px">Standard BPMN Lifecycle</span>
              </h3>
              <p style="font-size:12.5px;color:var(--text-muted);margin-top:2px">
                Full enterprise procurement lifecycle mapping responsibilities, key business questions, required documentation, and stage transitions.
              </p>
            </div>
            <div style="display:flex;gap:10px">
              <button type="button" class="btn btn-primary" id="btnFlowchartRaiseReq">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                <span>Start Step 1: Raise Requisition</span>
              </button>
            </div>
          </div>

          <!-- Flowchart Timeline Container -->
          <div style="max-width:880px;margin:0 auto;display:flex;flex-direction:column;gap:14px;padding:10px 0;">
            <!-- Start Node -->
            <div style="text-align:center;">
              <span style="display:inline-block;padding:7px 22px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:999px;font-size:13px;font-weight:700;color:#334155;">
                Start: need identified
              </span>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 1 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #10b981;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#166534;display:block">Requester</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">1. Raise purchase requisition</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> What, how many, why, by when, and estimated cost?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Requisition form, business justification, product specification</p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('btnPrRaiseNew').click();">Raise PR</button>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 2 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #f59e0b;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#fef3c7;border:1px solid #fde68a;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#92400e;display:block">Finance</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">2. Check budget (decision)</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Is there approved budget in this cost centre?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Budget report, cost-centre code &bull; <em>No: return to step 1 for revision</em></p>
              </div>
              <span class="badge" style="background:#fef3c7;color:#92400e;font-size:11px">Decision Gate</span>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 3 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #f59e0b;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#ffedd5;border:1px solid #fed7aa;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#9a3412;display:block">Dept head</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">3. Approve request (decision)</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Is it needed, and is the cost within my approval limit?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Signed requisition (approval record) &bull; <em>No: end as rejected and notify requester</em></p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('procTabBtnHod').click();">HOD Queue</button>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 4 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #3b82f6;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#1e40af;display:block">Procurement</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">4. Request vendor quotes</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Price, delivery time, warranty and payment terms?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Request for quotation (RFQ), approved vendor list</p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('procTabBtnRfq').click();">Open RFQ</button>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 5 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #3b82f6;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#1e40af;display:block">Procurement</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">5. Compare quotes, pick vendor</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Which offer is best on price, quality, delivery, support?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Quote comparison sheet, vendor selection note</p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('procTabBtnRfq').click();">Compare Bids</button>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 6 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #f59e0b;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#1e40af;display:block">Procurement</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">6. Vet the vendor (decision)</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Is the vendor registered, financially sound and secure?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Vendor form, tax registration, security questionnaire &bull; <em>No: return to step 4</em></p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('procTabBtnVendors').click();">Vendors</button>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 7 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #8b5cf6;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#f5f3ff;border:1px solid #ddd6fe;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#6d28d9;display:block">Legal</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">7. Review and sign contract</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Are liability, data protection and exit terms safe?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Contract or service agreement, NDA</p>
              </div>
              <span class="badge" style="background:#f5f3ff;color:#6d28d9;font-size:11px">Legal Review</span>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 8 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #3b82f6;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#1e40af;display:block">Procurement</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">8. Issue purchase order (PO)</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Are price, quantity, delivery date and terms confirmed?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Purchase order signed by an authorised person</p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('navPurchaseOrders').click();">Purchase Orders</button>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 9 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #10b981;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#166534;display:block">Requester</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">9. Receive and check delivery (decision)</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Right item, right quantity, working, on time?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Delivery note, goods receipt note (GRN), acceptance sign-off &bull; <em>No: dispute with vendor, return or replace</em></p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('navGoodsReceipt').click();">Goods Receipt</button>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 10 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #f59e0b;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#fef3c7;border:1px solid #fde68a;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#92400e;display:block">Finance (AP)</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">10. Match vendor invoice (decision)</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Do invoice, PO and GRN agree on item, quantity, price?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Vendor invoice, PO, GRN (3-way match) &bull; <em>No: query the invoice and wait for a corrected one</em></p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('navSupplierInvoices').click();">Supplier Invoices</button>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 11 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #f59e0b;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#fef3c7;border:1px solid #fde68a;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#92400e;display:block">Finance</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">11. Approve and pay invoice</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Is payment approved and due under the agreed terms?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Payment voucher, bank payment proof</p>
              </div>
              <span class="badge" style="background:#fef3c7;color:#92400e;font-size:11px">Payment Gate</span>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 12 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #6366f1;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#4338ca;display:block">Finance / IT</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">12. Record in books and registers</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Is it an asset or an expense? Which licence or asset ID?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Ledger entry, asset register, licence record</p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('procTabBtnRegisters').click();">Books &amp; Registers</button>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- Step 13 -->
            <div class="table-card" style="padding:16px 20px;border-left:4px solid #3b82f6;display:flex;align-items:flex-start;gap:16px;background:#ffffff;">
              <div style="min-width:110px;text-align:center;padding:6px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;">
                <span style="font-size:12px;font-weight:700;color:#1e40af;display:block">Procurement</span>
              </div>
              <div style="flex:1;">
                <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#0f172a;">13. Review vendor performance</h4>
                <p style="margin:0 0 4px;font-size:12.5px;color:#475569;"><strong>Asks:</strong> Was it on time, correct and well supported?</p>
                <p style="margin:0;font-size:12px;color:#64748b;"><strong>Docs:</strong> Vendor scorecard</p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('procTabBtnVendors').click();">Scorecards</button>
            </div>
            <div style="text-align:center;color:#94a3b8;font-size:16px;">↓</div>

            <!-- End Node -->
            <div style="text-align:center;margin-top:4px;">
              <span style="display:inline-block;padding:7px 22px;background:#f0fdf4;border:1px solid #86efac;border-radius:999px;font-size:13px;font-weight:700;color:#166534;">
                End: purchase complete
              </span>
            </div>
          </div>
        </div>
"""

# Insert Flowchart Tab Pane right before `<!-- TAB PANE 2: PURCHASE REQUISITIONS`
if '<!-- TAB PANE 2: PURCHASE REQUISITIONS' in html:
    html = html.replace('<!-- TAB PANE 2: PURCHASE REQUISITIONS', flowchart_pane_html + '\n        <!-- TAB PANE 2: PURCHASE REQUISITIONS', 1)
    print("Inserted Flowchart tab pane successfully.")
else:
    print("Warning: TAB PANE 2 not found.")

# 4. Replace duplicate modals with the 6 new workflow modals!
new_modals_html = """
  <!-- =========================================================================
       PROCUREMENT WORKFLOW & DECISION MODALS
       ========================================================================= -->

  <!-- MODAL: HOD REVIEW & DECISION (SCREEN 2) -->
  <div class="modal-overlay" id="procHodReviewModal" style="display:none">
    <div class="modal-card proc-modal-wide">
      <div class="modal-header">
        <div>
          <span class="legend-chip chip-depthead" style="margin-bottom:6px">STEP 3: DEPARTMENT HEAD APPROVAL</span>
          <h3 id="hodReviewModalTitle" style="margin:0;font-size:18px;font-weight:700">Requisition Review &amp; Approval</h3>
          <p style="font-size:12px;color:var(--text-muted);margin-top:2px">Asks: Is it needed for the department, and is the cost within approval limit?</p>
        </div>
        <button type="button" class="btn-icon" id="btnCloseHodReviewModal" title="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <div class="modal-body" style="display:flex;flex-direction:column;gap:18px;max-height:75vh;overflow-y:auto">
        <!-- 10-Point Inspection Dossier -->
        <div id="hodReviewDossierContent" style="display:flex;flex-direction:column;gap:14px">
          <!-- Dynamically populated 10-point checklist & PR details -->
        </div>

        <!-- HOD Decision & Remarks Box -->
        <div style="background:#f8fafc;border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:16px">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:700;color:var(--text-main)">Department Head Decision Sign-Off</h4>
          <div class="form-group" style="margin-bottom:12px">
            <label class="form-label" for="fHodDecisionRemarks">Decision Comments &amp; Justification Remarks * (Mandatory for rejection or clarification)</label>
            <textarea id="fHodDecisionRemarks" class="input-control" rows="3" placeholder="Provide operational feedback, justification or rejection reason..."></textarea>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <input type="checkbox" id="chkHodWithinLimit" checked style="width:16px;height:16px;cursor:pointer">
            <label for="chkHodWithinLimit" style="font-size:13px;color:var(--text-main);cursor:pointer;font-weight:500">
              I verify that this purchase is necessary for departmental operations and is within my sanctioned approval authority limit.
            </label>
          </div>
        </div>
      </div>

      <div class="modal-footer" style="justify-content:space-between">
        <button type="button" class="btn btn-secondary" id="btnCancelHodReviewModal">Cancel</button>
        <div style="display:flex;gap:10px">
          <button type="button" class="btn btn-secondary" id="btnHodClarifyAction" style="background:#fef3c7;color:#92400e;border-color:#fde68a">
            <span>Request Clarification</span>
          </button>
          <button type="button" class="btn btn-secondary btn-danger" id="btnHodRejectAction">
            <span>Reject Requisition</span>
          </button>
          <button type="button" class="btn btn-primary" id="btnHodApproveAction" style="background:#16a34a;border-color:#16a34a">
            <span>Approve &amp; Forward to Procurement</span>
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- MODAL: ASSIGN PROCUREMENT OFFICER (SCREEN 3) -->
  <div class="modal-overlay" id="procAssignOfficerModal" style="display:none">
    <div class="modal-card" style="max-width:600px">
      <div class="modal-header">
        <div>
          <span class="legend-chip chip-procurement" style="margin-bottom:6px">PROCUREMENT HEAD</span>
          <h3 style="margin:0;font-size:18px;font-weight:700">Assign Procurement Officer</h3>
          <p id="assignModalSubtitle" style="font-size:12px;color:var(--text-muted);margin-top:2px">Allocate requisition to a buyer for supplier quote solicitation.</p>
        </div>
        <button type="button" class="btn-icon" id="btnCloseAssignModal" title="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <form id="procAssignOfficerForm">
        <div class="modal-body" style="display:flex;flex-direction:column;gap:14px">
          <div id="assignPrSummaryBox" style="background:#f8fafc;padding:12px;border-radius:6px;font-size:13px;border:1px solid #e2e8f0">
            <!-- PR info summary -->
          </div>

          <div class="form-group">
            <label class="form-label" for="fAssignOfficerSelect">Select Procurement Officer *</label>
            <select id="fAssignOfficerSelect" class="input-control" required>
              <option value="">-- Choose Officer --</option>
            </select>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
            <div class="form-group">
              <label class="form-label" for="fAssignPriority">Assignment Priority</label>
              <select id="fAssignPriority" class="input-control">
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="fAssignTargetDate">Target Sourcing Deadline</label>
              <input type="date" id="fAssignTargetDate" class="input-control">
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="fAssignInstructions">Special Sourcing Instructions</label>
            <textarea id="fAssignInstructions" class="input-control" rows="3" placeholder="e.g. Solicit at least 3 bids from OEM registered suppliers; ensure 3-year onsite warranty..."></textarea>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" id="btnCancelAssignModal">Cancel</button>
          <button type="submit" class="btn btn-primary" id="btnSubmitAssignModal">Confirm Assignment</button>
        </div>
      </form>
    </div>
  </div>

  <!-- MODAL: REASSIGN PROCUREMENT OFFICER (SCREEN 3) -->
  <div class="modal-overlay" id="procReassignOfficerModal" style="display:none">
    <div class="modal-card" style="max-width:550px">
      <div class="modal-header">
        <div>
          <span class="legend-chip chip-procurement" style="margin-bottom:6px">PROCUREMENT HEAD</span>
          <h3 style="margin:0;font-size:18px;font-weight:700">Reassign Procurement Officer</h3>
          <p id="reassignModalSubtitle" style="font-size:12px;color:var(--text-muted);margin-top:2px">Transfer procurement responsibility to another officer.</p>
        </div>
        <button type="button" class="btn-icon" id="btnCloseReassignModal" title="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <form id="procReassignOfficerForm">
        <div class="modal-body" style="display:flex;flex-direction:column;gap:14px">
          <div id="reassignPrSummaryBox" style="background:#f8fafc;padding:12px;border-radius:6px;font-size:13px;border:1px solid #e2e8f0">
            <!-- Current officer & PR info -->
          </div>

          <div class="form-group">
            <label class="form-label" for="fReassignOfficerSelect">New Procurement Officer *</label>
            <select id="fReassignOfficerSelect" class="input-control" required>
              <option value="">-- Choose New Officer --</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label" for="fReassignReason">Reassignment Justification / Reason *</label>
            <textarea id="fReassignReason" class="input-control" rows="3" placeholder="Explain reason for reassignment (workload rebalancing, leave, urgent deadline)..." required></textarea>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" id="btnCancelReassignModal">Cancel</button>
          <button type="submit" class="btn btn-primary" id="btnSubmitReassignModal">Confirm Reassignment</button>
        </div>
      </form>
    </div>
  </div>

  <!-- MODAL: RFQ CREATION & DISPATCH (SCREEN 5) -->
  <div class="modal-overlay" id="procRfqModal" style="display:none">
    <div class="modal-card proc-modal-wide">
      <div class="modal-header">
        <div>
          <span class="legend-chip chip-procurement" style="margin-bottom:6px">STEP 4: REQUEST VENDOR QUOTES</span>
          <h3 id="rfqModalTitle" style="margin:0;font-size:18px;font-weight:700">Request for Quotation (RFQ) Package</h3>
          <p style="font-size:12px;color:var(--text-muted);margin-top:2px">Solicit technical and commercial quotations from approved suppliers.</p>
        </div>
        <button type="button" class="btn-icon" id="btnCloseRfqModal" title="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <form id="procRfqForm">
        <div class="modal-body" style="display:flex;flex-direction:column;gap:18px;max-height:75vh;overflow-y:auto">
          <!-- Section A: RFQ Header -->
          <div style="background:#f8fafc;padding:14px;border:1px solid #e2e8f0;border-radius:6px">
            <h4 style="margin:0 0 10px;font-size:14px;font-weight:700;color:var(--text-main)">Section A: RFQ Metadata &amp; Linked Requisition</h4>
            <div style="display:grid;grid-template-columns:1fr 1fr 2fr;gap:12px">
              <div class="form-group">
                <label class="form-label" for="fRfqNumber">RFQ Number</label>
                <input type="text" id="fRfqNumber" class="input-control" readonly style="font-weight:700;background:#f1f5f9">
              </div>
              <div class="form-group">
                <label class="form-label" for="fRfqLinkedPr">Linked PR Number</label>
                <input type="text" id="fRfqLinkedPr" class="input-control" readonly style="font-weight:700;background:#f1f5f9">
              </div>
              <div class="form-group">
                <label class="form-label" for="fRfqTitle">RFQ Package Title *</label>
                <input type="text" id="fRfqTitle" class="input-control" required placeholder="e.g. Enterprise Workstation RFQ 2026">
              </div>
            </div>
          </div>

          <!-- Section B: Deadlines & Delivery -->
          <div style="background:#f8fafc;padding:14px;border:1px solid #e2e8f0;border-radius:6px">
            <h4 style="margin:0 0 10px;font-size:14px;font-weight:700;color:var(--text-main)">Section B: Sourcing Deadlines &amp; Delivery Location</h4>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">
              <div class="form-group">
                <label class="form-label" for="fRfqDeadline">Quotation Submission Deadline *</label>
                <input type="datetime-local" id="fRfqDeadline" class="input-control" required>
              </div>
              <div class="form-group">
                <label class="form-label" for="fRfqDeliveryDate">Required Delivery Date *</label>
                <input type="date" id="fRfqDeliveryDate" class="input-control" required>
              </div>
              <div class="form-group">
                <label class="form-label" for="fRfqDeliveryLocation">Delivery Destination *</label>
                <input type="text" id="fRfqDeliveryLocation" class="input-control" value="Central Receiving Dock / IT Datacenter" required>
              </div>
            </div>
          </div>

          <!-- Section C: Commercial & Technical Terms -->
          <div style="background:#f8fafc;padding:14px;border:1px solid #e2e8f0;border-radius:6px">
            <h4 style="margin:0 0 10px;font-size:14px;font-weight:700;color:var(--text-main)">Section C: Commercial Terms, Warranty &amp; Technical Requirements</h4>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:12px">
              <div class="form-group">
                <label class="form-label" for="fRfqPaymentTerms">Payment Terms Requested</label>
                <input type="text" id="fRfqPaymentTerms" class="input-control" value="Net 30 Days after 3-Way Match">
              </div>
              <div class="form-group">
                <label class="form-label" for="fRfqWarranty">Warranty Requirements</label>
                <input type="text" id="fRfqWarranty" class="input-control" value="3 Years Comprehensive Onsite OEM">
              </div>
              <div class="form-group">
                <label class="form-label" for="fRfqDeliveryTerms">Delivery Terms (Incoterms)</label>
                <input type="text" id="fRfqDeliveryTerms" class="input-control" value="DDP (Delivered Duty Paid)">
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
              <div class="form-group">
                <label class="form-label" for="fRfqTechReq">Technical Specifications / Evaluation Criteria</label>
                <textarea id="fRfqTechReq" class="input-control" rows="2" placeholder="List mandatory hardware, certification, or service level specs..."></textarea>
              </div>
              <div class="form-group">
                <label class="form-label" for="fRfqInstructions">Special Bidding Instructions to Suppliers</label>
                <textarea id="fRfqInstructions" class="input-control" rows="2" placeholder="e.g. Include breakdown of base price, GST, freight, and standard lead times..."></textarea>
              </div>
            </div>
          </div>

          <!-- Section D: Vendor Invitation Selection -->
          <div style="background:#f8fafc;padding:14px;border:1px solid #e2e8f0;border-radius:6px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <div>
                <h4 style="margin:0;font-size:14px;font-weight:700;color:var(--text-main)">Section D: Invite Approved Suppliers to Bid</h4>
                <p style="margin:2px 0 0;font-size:12px;color:var(--text-muted)">Select at least 2 vetted vendors to receive this RFQ package.</p>
              </div>
              <span id="rfqSelectedVendorsCount" class="badge" style="background:#eff6ff;color:#2563eb">0 selected</span>
            </div>
            <div id="rfqVendorsChecklistContainer" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;max-height:180px;overflow-y:auto;padding:8px;background:#ffffff;border:1px solid #e2e8f0;border-radius:4px">
              <!-- Dynamically populated vendor checkboxes -->
            </div>
          </div>
        </div>

        <div class="modal-footer" style="justify-content:space-between">
          <button type="button" class="btn btn-secondary" id="btnCancelRfqModal">Cancel</button>
          <div style="display:flex;gap:10px">
            <button type="button" class="btn btn-secondary" id="btnDownloadRfqPdf" style="display:none">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>Download RFQ PDF</span>
            </button>
            <button type="submit" class="btn btn-secondary" id="btnSaveRfqDraft">Save Draft</button>
            <button type="button" class="btn btn-primary" id="btnDispatchRfqAction">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
              <span>Dispatch RFQ to Vendors</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  </div>

  <!-- MODAL: RECORD VENDOR QUOTATION (SCREEN 5) -->
  <div class="modal-overlay" id="procRecordQuotationModal" style="display:none">
    <div class="modal-card" style="max-width:700px">
      <div class="modal-header">
        <div>
          <span class="legend-chip chip-procurement" style="margin-bottom:6px">STEP 4: LOG SUPPLIER BID</span>
          <h3 id="recordQuoteModalTitle" style="margin:0;font-size:18px;font-weight:700">Record Vendor Quotation</h3>
          <p id="recordQuoteModalSub" style="font-size:12px;color:var(--text-muted);margin-top:2px">Enter official commercial quote details received from invited supplier.</p>
        </div>
        <button type="button" class="btn-icon" id="btnCloseRecordQuoteModal" title="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <form id="procRecordQuotationForm">
        <div class="modal-body" style="display:flex;flex-direction:column;gap:14px;max-height:75vh;overflow-y:auto">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="form-group">
              <label class="form-label" for="fQuoteVendorSelect">Select Vendor *</label>
              <select id="fQuoteVendorSelect" class="input-control" required>
                <option value="">-- Choose Vendor --</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="fQuoteRefNumber">Vendor Quotation Reference # *</label>
              <input type="text" id="fQuoteRefNumber" class="input-control" placeholder="e.g. Q-TATA-2026-088" required>
            </div>
          </div>

          <!-- Commercial Breakdown with Indian GST -->
          <div style="background:#f8fafc;padding:14px;border:1px solid #e2e8f0;border-radius:6px">
            <h4 style="margin:0 0 10px;font-size:13.5px;font-weight:700;color:var(--text-main)">Commercial Price Breakdown (INR ₹)</h4>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:12px">
              <div class="form-group">
                <label class="form-label" for="fQuoteBaseAmount">Base Price Excl. Tax (₹) *</label>
                <input type="number" step="0.01" min="0" id="fQuoteBaseAmount" class="input-control" required placeholder="0.00" style="font-weight:700">
              </div>
              <div class="form-group">
                <label class="form-label" for="fQuoteGstPercent">GST Rate %</label>
                <select id="fQuoteGstPercent" class="input-control">
                  <option value="18" selected>18% Standard GST</option>
                  <option value="12">12% GST</option>
                  <option value="5">5% Concessional GST</option>
                  <option value="28">28% GST</option>
                  <option value="0">0% Exempt</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label" for="fQuoteGstAmount">Calculated GST Amount (₹)</label>
                <input type="number" step="0.01" id="fQuoteGstAmount" class="input-control" readonly style="background:#f1f5f9;font-weight:700">
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">
              <div class="form-group">
                <label class="form-label" for="fQuoteDiscountAmount">Discount Given (₹)</label>
                <input type="number" step="0.01" min="0" id="fQuoteDiscountAmount" class="input-control" value="0.00">
              </div>
              <div class="form-group">
                <label class="form-label" for="fQuoteDeliveryCharges">Freight / Delivery (₹)</label>
                <input type="number" step="0.01" min="0" id="fQuoteDeliveryCharges" class="input-control" value="0.00">
              </div>
              <div class="form-group">
                <label class="form-label" for="fQuoteTotalAmount">Net Total Payable (₹) *</label>
                <input type="number" step="0.01" id="fQuoteTotalAmount" class="input-control" readonly style="font-weight:800;color:#16a34a;font-size:15px;background:#f0fdf4">
              </div>
            </div>
          </div>

          <!-- Operational Terms -->
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="form-group">
              <label class="form-label" for="fQuoteLeadTime">Delivery Lead Time (Days)</label>
              <input type="number" min="1" id="fQuoteLeadTime" class="input-control" placeholder="e.g. 14">
            </div>
            <div class="form-group">
              <label class="form-label" for="fQuoteValidUntil">Quote Valid Until</label>
              <input type="date" id="fQuoteValidUntil" class="input-control">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="form-group">
              <label class="form-label" for="fQuotePaymentTerms">Payment Terms Offered</label>
              <input type="text" id="fQuotePaymentTerms" class="input-control" value="Net 30 Days">
            </div>
            <div class="form-group">
              <label class="form-label" for="fQuoteWarranty">Warranty Period Offered</label>
              <input type="text" id="fQuoteWarranty" class="input-control" value="3 Years Comprehensive OEM">
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="fQuoteTechNotes">Technical Compliance &amp; Bid Remarks</label>
            <textarea id="fQuoteTechNotes" class="input-control" rows="2" placeholder="Note any exceptions, delivery conditions, or OEM authorizations..."></textarea>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" id="btnCancelRecordQuoteModal">Cancel</button>
          <button type="submit" class="btn btn-primary" id="btnSubmitRecordQuoteModal">Save Quotation</button>
        </div>
      </form>
    </div>
  </div>

  <!-- MODAL: QUOTATION COMPARISON & VENDOR SELECTION MATRIX (SCREEN 5 - STEP 5) -->
  <div class="modal-overlay" id="procCompareQuotesModal" style="display:none">
    <div class="modal-card proc-modal-wide">
      <div class="modal-header">
        <div>
          <span class="legend-chip chip-procurement" style="margin-bottom:6px">STEP 5: COMPARE QUOTES &amp; SELECT VENDOR</span>
          <h3 id="compareQuotesModalTitle" style="margin:0;font-size:18px;font-weight:700">Commercial &amp; Technical Quotation Comparison</h3>
          <p style="font-size:12px;color:var(--text-muted);margin-top:2px">Asks: Which offer is best on price, quality, delivery, and support?</p>
        </div>
        <button type="button" class="btn-icon" id="btnCloseCompareQuotesModal" title="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <div class="modal-body" style="display:flex;flex-direction:column;gap:18px;max-height:75vh;overflow-y:auto">
        <!-- RFQ Scope Header -->
        <div id="compareRfqScopeBanner" style="padding:12px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:13px">
          <!-- Populated dynamically -->
        </div>

        <!-- Side-by-Side Comparison Table -->
        <div class="table-card" style="box-shadow:none;border:1px solid #e2e8f0">
          <div style="padding:12px 16px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center">
            <h4 style="margin:0;font-size:14px;font-weight:700;color:var(--text-main)">Side-by-Side Vendor Quotation Matrix</h4>
            <span class="badge" style="background:#f0fdf4;color:#166534;font-size:11.5px">L1 Highlighted in Green</span>
          </div>
          <div style="overflow-x:auto">
            <table class="data-table" id="compareQuotesTable" style="font-size:12.5px;min-width:760px">
              <thead>
                <tr>
                  <th style="width:50px">Select</th>
                  <th>Vendor Name &amp; Code</th>
                  <th>Base Price</th>
                  <th>GST Rate</th>
                  <th>GST Amount</th>
                  <th>Net Total (INR ₹)</th>
                  <th>Lead Time</th>
                  <th>Warranty</th>
                  <th>Payment Terms</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody id="compareQuotesTableBody">
                <tr><td colspan="10" style="text-align:center;padding:24px;color:var(--text-muted)">No quotations loaded yet.</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Recommendation and Submission Panel -->
        <div style="background:#f8fafc;padding:16px;border:1px solid #e2e8f0;border-radius:6px">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:700;color:var(--text-main)">Vendor Selection Justification Note</h4>
          <div class="form-group" style="margin-bottom:12px">
            <label class="form-label" for="fCompareJustification">Sourcing Rationale &amp; Selection Summary *</label>
            <textarea id="fCompareJustification" class="input-control" rows="3" placeholder="Explain basis of selection (e.g. Lowest compliant commercial offer (L1) with verified OEM warranty and shortest delivery lead time)..."></textarea>
          </div>
        </div>
      </div>

      <div class="modal-footer" style="justify-content:space-between">
        <button type="button" class="btn btn-secondary" id="btnCancelCompareQuotesModal">Close</button>
        <button type="button" class="btn btn-primary" id="btnSubmitVendorSelection" style="background:#16a34a;border-color:#16a34a">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
          <span>Select Vendor &amp; Advance to Step 6 (Vendor Vetting)</span>
        </button>
      </div>
    </div>
  </div>
"""

# In html, replace the duplicate block before poDetailsModal:
# The duplicate block starts with `<!-- =========================================================================\n       PROCUREMENT MODALS (13-STEP WORKFLOW)`
# and ends right before `<!-- PURCHASE ORDER DETAILS MODAL -->`
dup_start_marker = "  <!-- =========================================================================\n       PROCUREMENT MODALS (13-STEP WORKFLOW)\n       ========================================================================= -->\n\n  <!-- 1. RAISE PURCHASE REQUISITION MODAL (STEP 1) -->"
dup_end_marker = "  <!-- PURCHASE ORDER DETAILS MODAL -->"

if dup_start_marker in html and dup_end_marker in html:
    pos_start = html.find(dup_start_marker)
    pos_end = html.find(dup_end_marker)
    if pos_start < pos_end:
        html = html[:pos_start] + new_modals_html.strip() + "\n\n" + html[pos_end:]
        print("Replaced duplicate modals with the 6 new workflow modals.")
    else:
        print("Error: pos_start >= pos_end")
else:
    print("Warning: Duplicate markers not found as expected.")

with open("frontend/index.html", "w", encoding="utf-8") as f:
    f.write(html)

print("Saved updated frontend/index.html.")
