with open("frontend/app.js", "r", encoding="utf-8") as f:
    code = f.read()

# 1. Update PO change handler to show auto-filled notice and populate accepted & rejected
old_po_change = """    if (po) {
      fGrnVendor.value = po.vendor_name || "";
      // Pre-fill received items table based on PO line items
      grnItemsTableBody.innerHTML = "";
      if (po.items && po.items.length) {
        po.items.forEach((it) => {
          addGrnItemRow(it.product_name, it.quantity, it.quantity, "Passed QC");
        });
      } else {
        addGrnItemRow("Standard Product Delivery", 1, 1, "Passed QC");
      }
    }"""

new_po_change = """    if (po) {
      fGrnVendor.value = po.vendor_name || "";
      const notice = document.getElementById("grnAutoFilledNotice");
      if (notice) notice.style.display = "inline-flex";
      // Pre-fill received items table based on PO line items
      grnItemsTableBody.innerHTML = "";
      if (po.items && po.items.length) {
        po.items.forEach((it) => {
          addGrnItemRow(it.product_name, it.quantity, it.quantity, it.quantity, 0, "Passed QC");
        });
      } else {
        addGrnItemRow("Standard Product Delivery", 1, 1, 1, 0, "Passed QC");
      }
    } else {
      const notice = document.getElementById("grnAutoFilledNotice");
      if (notice) notice.style.display = "none";
    }"""

if old_po_change in code:
    code = code.replace(old_po_change, new_po_change, 1)
    print("Updated PO change handler in app.js")
else:
    print("Warning: old_po_change not found in app.js")

# 2. Update updateGrnTotalQtyBadge
old_badge_func = """function updateGrnTotalQtyBadge() {
  const badge = document.getElementById("grnTotalQtyBadge");
  if (!badge || !grnItemsTableBody) return;
  const rows = grnItemsTableBody.querySelectorAll("tr");
  let totalOrd = 0;
  let totalRecv = 0;

  rows.forEach((r) => {
    totalOrd += parseInt(r.querySelector(".grn-item-ord")?.value || 0, 10);
    totalRecv += parseInt(r.querySelector(".grn-item-recv")?.value || 0, 10);
  });

  badge.textContent = `Total Received: ${totalRecv} units (${totalOrd} Ordered)`;
}"""

new_badge_func = """function updateGrnTotalQtyBadge() {
  const badge = document.getElementById("grnTotalQtyBadge");
  if (!badge || !grnItemsTableBody) return;
  const rows = grnItemsTableBody.querySelectorAll("tr");
  let totalOrd = 0;
  let totalRecv = 0;
  let totalAcc = 0;
  let totalRej = 0;

  rows.forEach((r) => {
    totalOrd += parseInt(r.querySelector(".grn-item-ord")?.value || 0, 10);
    totalRecv += parseInt(r.querySelector(".grn-item-recv")?.value || 0, 10);
    totalAcc += parseInt(r.querySelector(".grn-item-acc")?.value || 0, 10);
    totalRej += parseInt(r.querySelector(".grn-item-rej")?.value || 0, 10);
  });

  badge.textContent = `Total Received: ${totalRecv} units | Accepted: ${totalAcc} | Rejected: ${totalRej}`;
}"""

if old_badge_func in code:
    code = code.replace(old_badge_func, new_badge_func, 1)
    print("Updated updateGrnTotalQtyBadge in app.js")
else:
    print("Warning: old_badge_func not found in app.js")

# 3. Update addGrnItemRow and bindExistingGrnRows
old_bind_and_add = """function bindExistingGrnRows() {
  if (!grnItemsTableBody) return;
  const rows = grnItemsTableBody.querySelectorAll("tr");
  rows.forEach((tr) => {
    const delBtn = tr.querySelector(".grn-del-btn");
    if (delBtn && !delBtn.dataset.bound) {
      delBtn.dataset.bound = "1";
      delBtn.addEventListener("click", () => {
        if (grnItemsTableBody.querySelectorAll("tr").length > 1) {
          tr.remove();
        } else {
          const nameInp = tr.querySelector(".grn-item-name");
          if (nameInp) nameInp.value = "";
          const ordInp = tr.querySelector(".grn-item-ord");
          if (ordInp) ordInp.value = "1";
          const recvInp = tr.querySelector(".grn-item-recv");
          if (recvInp) recvInp.value = "1";
        }
        updateGrnTotalQtyBadge();
      });
    }
    tr.querySelectorAll(".grn-item-ord, .grn-item-recv").forEach((inp) => {
      if (!inp.dataset.bound) {
        inp.dataset.bound = "1";
        inp.addEventListener("input", updateGrnTotalQtyBadge);
      }
    });
  });
  updateGrnTotalQtyBadge();
}

function addGrnItemRow(prodName = "", ordered = 1, received = 1, cond = "Good / Passed QC") {
  if (!grnItemsTableBody) return;
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td>
      <input type="text" class="input-control grn-item-name" style="padding:6px 10px;font-size:13px" value="${escapeHtml(prodName)}" placeholder="Product name or description" required>
    </td>
    <td>
      <input type="number" min="1" class="input-control grn-item-ord" style="padding:6px 10px;font-size:13px;font-weight:700" value="${ordered}">
    </td>
    <td>
      <input type="number" min="0" class="input-control grn-item-recv" style="padding:6px 10px;font-size:13px;font-weight:700" value="${received}">
    </td>
    <td>
      <input type="text" class="input-control grn-item-cond" style="padding:6px 10px;font-size:13px" value="${escapeHtml(cond)}" placeholder="Condition / Notes">
    </td>
    <td style="text-align:center">
      <button type="button" class="btn btn-secondary btn-danger grn-del-btn" style="padding:4px 8px;font-size:12px" title="Remove">&times;</button>
    </td>
  `;
  tr.querySelector(".grn-del-btn").addEventListener("click", () => {
    if (grnItemsTableBody.querySelectorAll("tr").length > 1) {
      tr.remove();
    } else {
      tr.querySelector(".grn-item-name").value = "";
      tr.querySelector(".grn-item-ord").value = "1";
      tr.querySelector(".grn-item-recv").value = "1";
      tr.querySelector(".grn-item-cond").value = "Good / Passed QC";
    }
    updateGrnTotalQtyBadge();
  });
  tr.querySelectorAll(".grn-item-ord, .grn-item-recv").forEach((inp) => {
    inp.addEventListener("input", updateGrnTotalQtyBadge);
  });
  grnItemsTableBody.appendChild(tr);
  updateGrnTotalQtyBadge();
}

if (btnGrnAddItem) {
  btnGrnAddItem.addEventListener("click", (e) => {
    e.preventDefault();
    addGrnItemRow("", 1, 1, "Good / Passed QC");"""

new_bind_and_add = """function bindExistingGrnRows() {
  if (!grnItemsTableBody) return;
  const rows = grnItemsTableBody.querySelectorAll("tr");
  rows.forEach((tr) => {
    const delBtn = tr.querySelector(".grn-del-btn");
    if (delBtn && !delBtn.dataset.bound) {
      delBtn.dataset.bound = "1";
      delBtn.addEventListener("click", () => {
        if (grnItemsTableBody.querySelectorAll("tr").length > 1) {
          tr.remove();
        } else {
          const nameInp = tr.querySelector(".grn-item-name");
          if (nameInp) nameInp.value = "";
          const ordInp = tr.querySelector(".grn-item-ord");
          if (ordInp) ordInp.value = "1";
          const recvInp = tr.querySelector(".grn-item-recv");
          if (recvInp) recvInp.value = "1";
          const accInp = tr.querySelector(".grn-item-acc");
          if (accInp) accInp.value = "1";
          const rejInp = tr.querySelector(".grn-item-rej");
          if (rejInp) rejInp.value = "0";
        }
        updateGrnTotalQtyBadge();
      });
    }

    const recvInp = tr.querySelector(".grn-item-recv");
    const accInp = tr.querySelector(".grn-item-acc");
    const rejInp = tr.querySelector(".grn-item-rej");

    if (recvInp && !recvInp.dataset.bound) {
      recvInp.dataset.bound = "1";
      recvInp.addEventListener("input", () => {
        const recvVal = parseInt(recvInp.value || 0, 10);
        if (accInp) accInp.value = recvVal;
        if (rejInp) rejInp.value = 0;
        updateGrnTotalQtyBadge();
      });
    }

    if (accInp && !accInp.dataset.bound) {
      accInp.dataset.bound = "1";
      accInp.addEventListener("input", () => {
        const recvVal = parseInt(recvInp?.value || 0, 10);
        const accVal = parseInt(accInp.value || 0, 10);
        if (rejInp) rejInp.value = Math.max(0, recvVal - accVal);
        updateGrnTotalQtyBadge();
      });
    }

    if (rejInp && !rejInp.dataset.bound) {
      rejInp.dataset.bound = "1";
      rejInp.addEventListener("input", updateGrnTotalQtyBadge);
    }
  });
  updateGrnTotalQtyBadge();
}

function addGrnItemRow(prodName = "", ordered = 1, received = 1, accepted = null, rejected = 0, cond = "Good / Passed QC") {
  if (!grnItemsTableBody) return;
  const accVal = (accepted !== null) ? accepted : received;
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td>
      <input type="text" class="input-control grn-item-name" style="padding:6px 10px;font-size:13px" value="${escapeHtml(prodName)}" placeholder="Product name or description" required>
    </td>
    <td>
      <input type="number" min="1" class="input-control grn-item-ord" style="padding:6px 10px;font-size:13px;font-weight:700" value="${ordered}">
    </td>
    <td>
      <input type="number" min="0" class="input-control grn-item-recv" style="padding:6px 10px;font-size:13px;font-weight:700" value="${received}">
    </td>
    <td>
      <input type="number" min="0" class="input-control grn-item-acc" style="padding:6px 10px;font-size:13px;font-weight:700" value="${accVal}">
    </td>
    <td>
      <input type="number" min="0" class="input-control grn-item-rej" style="padding:6px 10px;font-size:13px;font-weight:700" value="${rejected}">
    </td>
    <td>
      <input type="text" class="input-control grn-item-cond" style="padding:6px 10px;font-size:13px" value="${escapeHtml(cond)}" placeholder="Condition / Notes">
    </td>
    <td style="text-align:center">
      <button type="button" class="btn btn-secondary btn-danger grn-del-btn" style="padding:4px 8px;font-size:12px" title="Remove">&times;</button>
    </td>
  `;

  const recvInp = tr.querySelector(".grn-item-recv");
  const accInp = tr.querySelector(".grn-item-acc");
  const rejInp = tr.querySelector(".grn-item-rej");

  recvInp.addEventListener("input", () => {
    const recvVal = parseInt(recvInp.value || 0, 10);
    accInp.value = recvVal;
    rejInp.value = 0;
    updateGrnTotalQtyBadge();
  });

  accInp.addEventListener("input", () => {
    const recvVal = parseInt(recvInp.value || 0, 10);
    const aVal = parseInt(accInp.value || 0, 10);
    rejInp.value = Math.max(0, recvVal - aVal);
    updateGrnTotalQtyBadge();
  });

  rejInp.addEventListener("input", updateGrnTotalQtyBadge);

  tr.querySelector(".grn-del-btn").addEventListener("click", () => {
    if (grnItemsTableBody.querySelectorAll("tr").length > 1) {
      tr.remove();
    } else {
      tr.querySelector(".grn-item-name").value = "";
      tr.querySelector(".grn-item-ord").value = "1";
      tr.querySelector(".grn-item-recv").value = "1";
      tr.querySelector(".grn-item-acc").value = "1";
      tr.querySelector(".grn-item-rej").value = "0";
      tr.querySelector(".grn-item-cond").value = "Good / Passed QC";
    }
    updateGrnTotalQtyBadge();
  });

  grnItemsTableBody.appendChild(tr);
  updateGrnTotalQtyBadge();
}

if (btnGrnAddItem) {
  btnGrnAddItem.addEventListener("click", (e) => {
    e.preventDefault();
    addGrnItemRow("", 1, 1, 1, 0, "Good / Passed QC");"""

if old_bind_and_add in code:
    code = code.replace(old_bind_and_add, new_bind_and_add, 1)
    print("Updated bindExistingGrnRows and addGrnItemRow in app.js")
else:
    print("Warning: old_bind_and_add not found in app.js")

# 4. Update GRN submit to collect accepted and rejected quantities
old_grn_collect = """        const ordVal = parseInt(row.querySelector(".grn-item-ord")?.value || "1", 10);
        const recvVal = parseInt(row.querySelector(".grn-item-recv")?.value || "1", 10);
        items.push({
          product_name: name,
          ordered_quantity: ordVal,
          received_quantity: recvVal,
          accepted_quantity: recvVal,
          rejected_quantity: 0,
          condition: row.querySelector(".grn-item-cond")?.value.trim() || "Passed QC",
        });"""

new_grn_collect = """        const ordVal = parseInt(row.querySelector(".grn-item-ord")?.value || "1", 10);
        const recvVal = parseInt(row.querySelector(".grn-item-recv")?.value || "1", 10);
        const accVal = parseInt(row.querySelector(".grn-item-acc")?.value || String(recvVal), 10);
        const rejVal = parseInt(row.querySelector(".grn-item-rej")?.value || "0", 10);
        items.push({
          product_name: name,
          ordered_quantity: ordVal,
          received_quantity: recvVal,
          accepted_quantity: accVal,
          rejected_quantity: rejVal,
          condition: row.querySelector(".grn-item-cond")?.value.trim() || "Passed QC",
        });"""

if old_grn_collect in code:
    code = code.replace(old_grn_collect, new_grn_collect, 1)
    print("Updated GRN submission items collection in app.js")
else:
    print("Warning: old_grn_collect not found in app.js")

# 5. Reset notice on form clear/reset
old_reset = """      if (res.ok && data.success) {
        showToast(data.message || "Goods Receipt created successfully!");
        goodsReceiptForm.reset();
        grnItemsTableBody.innerHTML = "";"""

new_reset = """      if (res.ok && data.success) {
        showToast(data.message || "Goods Receipt created successfully!");
        goodsReceiptForm.reset();
        const notice = document.getElementById("grnAutoFilledNotice");
        if (notice) notice.style.display = "none";
        grnItemsTableBody.innerHTML = "";"""

if old_reset in code:
    code = code.replace(old_reset, new_reset, 1)
    print("Updated reset handler in app.js")
else:
    print("Warning: old_reset not found in app.js")

with open("frontend/app.js", "w", encoding="utf-8") as f:
    f.write(code)

print("Saved updated frontend/app.js")
