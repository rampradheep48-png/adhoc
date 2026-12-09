"""
Enterprise 14-Stage End-to-End Procurement Workflow Engine
Handles BPM transitions, notifications, GRN Stock Updates, 3-Way Invoice Matching,
and backward-compatible step execution helpers.
All currency formatted strictly in Indian Rupees (INR).
"""

import datetime
from decimal import Decimal
from django.db import IntegrityError, transaction
from django.contrib.auth.models import User
from django.utils import timezone

from .models import (
    PurchaseRequisition,
    RequisitionItem,
    BudgetVerification,
    DepartmentApproval,
    RFQ,
    RFQVendor,
    VendorQuotation,
    QuotationComparison,
    VendorVerification,
    VendorContract,
    ProcurementPO,
    ProcurementPOItem,
    ProcurementGRN,
    ProcurementGRNItem,
    StockItem,
    StockTransaction,
    ProcurementInvoice,
    ProcurementNotification,
    InvoiceMatching,
    PaymentApproval,
    AccountingEntry,
    AssetRegister,
    LicenceRegister,
    VendorPerformance,
    ProcurementVendor,
    ComparativeStatement,
    VendorPayment,
    ProcurementAuditLog,
    WorkflowHistory,
    UserProfile,
)


WORKFLOW_STEPS_META = [
    {"step": 1, "code": "PR", "name": "Purchase Requisition", "role": "Requester", "desc": "Draft & submit requisition items, specs, justification"},
    {"step": 2, "code": "HOD_PR", "name": "HOD PR Approval", "role": "HOD", "desc": "Department Head approves, rejects or requests clarification"},
    {"step": 3, "code": "TEAM", "name": "Procurement Team Queue", "role": "Procurement Head", "desc": "HOD-approved PR enters Procurement Team dashboard"},
    {"step": 4, "code": "ASSIGN", "name": "Officer Assignment", "role": "Procurement Head", "desc": "Procurement Head assigns or reassigns a Procurement Officer"},
    {"step": 5, "code": "RFQ", "name": "Request For Quotation (RFQ)", "role": "Procurement Officer", "desc": "Generate RFQ, invite vendors, collect quotations before deadline"},
    {"step": 6, "code": "TECH_EVAL", "name": "Technical Evaluation", "role": "Requester", "desc": "Requester evaluates 7 technical criteria on each vendor quote"},
    {"step": 7, "code": "COMM_EVAL", "name": "Commercial Evaluation", "role": "Accountant", "desc": "Accountant verifies commercial terms & calculates INR landed cost"},
    {"step": 8, "code": "CS", "name": "Comparative Statement (CS)", "role": "Procurement Officer", "desc": "Compare vendors, highlight L1, recommend vendor with justification"},
    {"step": 9, "code": "PROC_APPROVAL", "name": "Procurement Approval", "role": "Procurement Head", "desc": "Procurement Head reviews CS, evaluations & recommends forward"},
    {"step": 10, "code": "FINAL_HOD", "name": "Final HOD Vendor Approval", "role": "HOD", "desc": "Final HOD sign-off on selected vendor before PO unlock"},
    {"step": 11, "code": "PO", "name": "Purchase Order Creation", "role": "Procurement Officer", "desc": "Create & issue PO to approved vendor and generate PO PDF"},
    {"step": 12, "code": "GRN", "name": "Goods Receipt & Stock Update", "role": "Store / GR User", "desc": "Inspect deliveries, record accepted/damaged qty & update stock"},
    {"step": 13, "code": "INVOICE", "name": "Supplier Invoice & 3-Way Match", "role": "Accountant", "desc": "Enter supplier invoice PDF & execute PO vs GRN vs Invoice match"},
    {"step": 14, "code": "COMPLETE", "name": "Process Complete", "role": "All Roles", "desc": "3-Way match verified and procurement lifecycle completed"},
]


STATUS_TO_STEP = {
    "Draft": 1,
    "Clarification Required": 1,
    "Pending HOD Approval": 2,
    "HOD Rejected": 2,
    "HOD Approved": 3,
    "Officer Assigned": 4,
    "RFQ Sent": 5,
    "Quotations Received": 5,
    "Technical Evaluation Pending": 6,
    "Technical Clarification": 6,
    "Commercial Evaluation Pending": 7,
    "Commercial Clarification": 7,
    "Comparative Statement Pending": 8,
    "Procurement Approval Pending": 9,
    "Procurement Rejected": 9,
    "Final HOD Approval Pending": 10,
    "Final HOD Clarification": 10,
    "Final HOD Rejected": 10,
    "Ready for PO": 11,
    "PO Issued": 12,
    "Partially Received": 12,
    "Delivery Disputed": 12,
    "Goods Received": 13,
    "Invoice Exception": 13,
    "Process Complete": 14,
    # Legacy mappings
    "Pending Budget Check": 2,
    "Revision Required": 1,
    "Pending Dept Approval": 2,
    "Dept Rejected": 2,
    "RFQ In Progress": 5,
    "Vendor Selected": 8,
    "Vendor Vetting Failed": 8,
    "Vendor Vetted": 9,
    "Contract Signed": 10,
    "Delivery Pending": 12,
    "Delivery Accepted": 13,
    "Invoice Query Raised": 13,
    "3-Way Match Verified": 14,
    "Payment Approved": 14,
    "Paid": 14,
    "Recorded in Books": 14,
    "Completed": 14,
}


def format_inr(val) -> str:
    """Formats numeric values strictly in Indian Rupees using Indian numbering system (e.g. ₹1,25,000.00)."""
    try:
        d = Decimal(str(val or 0)).quantize(Decimal("0.01"))
    except Exception:
        d = Decimal("0.00")
    sign = "-" if d < 0 else ""
    d = abs(d)
    whole_str, dec_str = f"{d:.2f}".split(".")
    if len(whole_str) > 3:
        last3 = whole_str[-3:]
        rest = whole_str[:-3]
        parts = []
        while len(rest) > 2:
            parts.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            parts.insert(0, rest)
        formatted_whole = ",".join(parts) + "," + last3
    else:
        formatted_whole = whole_str
    return f"{sign}₹{formatted_whole}.{dec_str}"


def next_sequential_code(model_cls, field_name: str, prefix: str, width: int = 4) -> str:
    """Return the next unused sequential code starting with `prefix`."""
    existing = list(
        model_cls.objects.filter(**{f"{field_name}__startswith": prefix}).values_list(field_name, flat=True)
    )
    max_num = 0
    plen = len(prefix)
    existing_set = set()
    for val in existing:
        sval = str(val)
        existing_set.add(sval)
        tail = sval[plen:]
        if tail.isdigit():
            max_num = max(max_num, int(tail))
    candidate = max_num + 1
    while f"{prefix}{candidate:0{width}d}" in existing_set:
        candidate += 1
    return f"{prefix}{candidate:0{width}d}"


def get_step_meta(step_number: int) -> dict:
    for m in WORKFLOW_STEPS_META:
        if m["step"] == step_number:
            return m
    return WORKFLOW_STEPS_META[0]


def log_audit(req, step_num: int, action: str, actor_name: str, actor_role: str, details: str):
    meta = get_step_meta(step_num)
    return ProcurementAuditLog.objects.create(
        requisition=req,
        step_number=step_num,
        step_name=meta["name"],
        action=action,
        actor_name=actor_name or "System",
        actor_role=actor_role or "System",
        details=details or "",
    )


def record_workflow_transition(req, from_step: int, to_step: int, from_status: str, to_status: str, decision: str, comments: str, actor: str):
    return WorkflowHistory.objects.create(
        requisition=req,
        from_step=from_step,
        to_step=to_step,
        from_status=from_status or "",
        to_status=to_status or "",
        decision=decision or "Transition",
        comments=comments or "",
        actor=actor or "System",
    )


def create_notification(recipient, req, title: str, message: str, event_type: str = "WORKFLOW", target_screen: str = "dashboard"):
    if not recipient:
        return None
    if isinstance(recipient, (list, tuple, set)):
        objs = [
            ProcurementNotification(
                recipient=r,
                requisition=req,
                title=title[:180],
                message=message,
                event_type=event_type[:60],
                target_screen=target_screen[:60],
            )
            for r in recipient
            if r and getattr(r, "is_active", True)
        ]
        if not objs:
            return []
        return ProcurementNotification.objects.bulk_create(objs)
    if not getattr(recipient, "is_active", True):
        return None
    return ProcurementNotification.objects.create(
        recipient=recipient,
        requisition=req,
        title=title[:180],
        message=message,
        event_type=event_type[:60],
        target_screen=target_screen[:60],
    )


def notify_roles(roles, req, title: str, message: str, event_type: str = "WORKFLOW", target_screen: str = "dashboard", department: str = None):
    if isinstance(roles, str):
        roles = [roles]
    roles_upper = {r.upper() for r in roles}
    recipients = User.objects.filter(is_active=True).select_related("profile")
    sent_ids = set()
    target_users = []
    for u in recipients:
        u_role = "ADMIN" if (u.is_superuser or u.username.lower() == "admin") else (u.profile.role.upper() if hasattr(u, "profile") and u.profile else "")
        if u_role in roles_upper and u.id not in sent_ids:
            if department and u_role == "HOD":
                u_dept = (u.profile.department or "").strip().lower() if hasattr(u, "profile") and u.profile else ""
                if u_dept and u_dept != department.strip().lower():
                    continue
            target_users.append(u)
            sent_ids.add(u.id)
    if target_users:
        create_notification(target_users, req, title, message, event_type, target_screen)


@transaction.atomic
def confirm_grn_and_update_stock(grn_id: int, actor_user) -> ProcurementGRN:
    """
    Confirms a Goods Receipt and updates item-wise StockItem & StockTransaction atomically.
    Prevents duplicate stock updates on the same GRN.
    Only accepted quantities increment stock (rejected & damaged excluded).
    """
    grn = ProcurementGRN.objects.select_for_update(of=("self",)).select_related("procurement_po", "requisition").get(pk=grn_id)
    if grn.stock_updated:
        raise ValueError(f"Stock has already been updated for GRN {grn.grn_number}. Duplicate stock update blocked.")

    po = grn.procurement_po
    req = grn.requisition
    actor_name = (actor_user.get_full_name() or actor_user.username) if actor_user else grn.received_by

    po_items_by_id = {pi.id: pi for pi in po.po_items.all()}
    grn_items = list(grn.grn_items.all())

    if grn_items:
        for gi in grn_items:
            acc = int(gi.accepted_quantity or 0)
            if acc <= 0:
                continue
            unit_cost = po_items_by_id[gi.po_item_id].unit_price if (gi.po_item_id and gi.po_item_id in po_items_by_id) else Decimal("0.00")
            if unit_cost == 0 and po.subtotal_amount and grn.ordered_quantity:
                unit_cost = (po.subtotal_amount / Decimal(str(grn.ordered_quantity))).quantize(Decimal("0.01"))

            code_slug = "STK-" + "".join(ch for ch in gi.item_name.upper() if ch.isalnum())[:12]
            stock_item = StockItem.objects.select_for_update().filter(item_name=gi.item_name).first()
            if not stock_item:
                if StockItem.objects.filter(item_code=code_slug).exists():
                    code_slug = next_sequential_code(StockItem, "item_code", f"{code_slug}-", width=3)
                stock_item = StockItem.objects.create(
                    item_code=code_slug,
                    item_name=gi.item_name,
                    category=gi.category or "Hardware",
                    unit_measure=gi.unit_measure or "Units",
                    available_quantity=0,
                    last_unit_cost=unit_cost,
                    warehouse_location=grn.warehouse_location or "Central Store Warehouse A",
                )
            stock_item.available_quantity += acc
            if unit_cost > 0:
                stock_item.last_unit_cost = unit_cost
            stock_item.warehouse_location = grn.warehouse_location or stock_item.warehouse_location
            stock_item.save()

            txn_prefix = f"TXN-{timezone.now().strftime('%Y%m%d')}-"
            for _ in range(10):
                txn_num = next_sequential_code(StockTransaction, "transaction_number", txn_prefix, width=5)
                try:
                    with transaction.atomic():
                        StockTransaction.objects.create(
                            transaction_number=txn_num,
                            stock_item=stock_item,
                            procurement_grn=grn,
                            procurement_po=po,
                            requisition=req,
                            transaction_type="IN_GR",
                            quantity_change=acc,
                            balance_after=stock_item.available_quantity,
                            batch_number=gi.batch_number or grn.batch_number,
                            performed_by=actor_user,
                            remarks=f"Accepted against GRN {grn.grn_number} / PO {po.po_number}",
                        )
                    break
                except IntegrityError:
                    continue
    elif int(grn.accepted_quantity or 0) > 0:
        acc = int(grn.accepted_quantity)
        item_name = req.title
        stock_item = StockItem.objects.select_for_update().filter(item_name=item_name).first()
        if not stock_item:
            code_slug = f"STK-{req.id:04d}"
            if StockItem.objects.filter(item_code=code_slug).exists():
                code_slug = next_sequential_code(StockItem, "item_code", f"{code_slug}-", width=3)
            stock_item = StockItem.objects.create(
                item_code=code_slug,
                item_name=item_name,
                category="Hardware",
                unit_measure="Units",
                available_quantity=0,
                last_unit_cost=(po.subtotal_amount / Decimal(str(max(1, grn.ordered_quantity)))).quantize(Decimal("0.01")),
                warehouse_location=grn.warehouse_location or "Central Store Warehouse A",
            )
        stock_item.available_quantity += acc
        stock_item.save()
        txn_prefix = f"TXN-{timezone.now().strftime('%Y%m%d')}-"
        for _ in range(10):
            txn_num = next_sequential_code(StockTransaction, "transaction_number", txn_prefix, width=5)
            try:
                with transaction.atomic():
                    StockTransaction.objects.create(
                        transaction_number=txn_num,
                        stock_item=stock_item,
                        procurement_grn=grn,
                        procurement_po=po,
                        requisition=req,
                        transaction_type="IN_GR",
                        quantity_change=acc,
                        balance_after=stock_item.available_quantity,
                        batch_number=grn.batch_number,
                        performed_by=actor_user,
                        remarks=f"Accepted against GRN {grn.grn_number} / PO {po.po_number}",
                    )
                break
            except IntegrityError:
                continue

    # Check partial vs full PO fulfillment across all confirmed GRNs
    total_po_ordered = sum(pi.quantity for pi in po_items_by_id.values()) or grn.ordered_quantity or 1
    prior_accepted = sum(g.accepted_quantity for g in po.grns.filter(stock_updated=True))
    total_accepted_now = prior_accepted + int(grn.accepted_quantity or 0)
    is_partial = total_accepted_now < total_po_ordered

    grn.stock_updated = True
    grn.is_accepted = True
    grn.confirmed_by = actor_user
    grn.confirmed_at = timezone.now()
    grn.inspection_status = "Partially Accepted" if is_partial else "Confirmed"
    grn.decision = "Partial" if is_partial else "Accepted"
    grn.save()

    po.status = "Partially Fulfilled" if is_partial else "Fulfilled"
    po.shipment_status = "Partially Delivered" if is_partial else "Delivered"
    if not is_partial and not po.fulfilled_at:
        po.fulfilled_at = timezone.now()
    po.save()

    old_step = req.current_step
    old_status = req.status
    req.status = "Partially Received" if is_partial else "Goods Received"
    req.current_step = 12 if is_partial else 13
    req.save()

    log_audit(req, 12, "Goods Receipt Confirmed & Stock Updated", actor_name, "Store / GR User", f"GRN {grn.grn_number}: Accepted {grn.accepted_quantity}/{total_po_ordered} units. Stock updated automatically.")
    record_workflow_transition(req, old_step, req.current_step, old_status, req.status, grn.decision, f"Stock updated via {grn.grn_number}", actor_name)

    notify_roles(["ACCOUNTANT", "ADMIN", "PROCUREMENT_HEAD"], req, f"Goods Received: {grn.grn_number}", f"GRN {grn.grn_number} confirmed for PO {po.po_number}. Inventory stock updated. Ready for Supplier Invoice 3-Way Match.", "GRN_CONFIRMED", "invoices")
    if req.requester_user:
        create_notification(req.requester_user, req, f"Goods Received for {req.requisition_id}", f"Store confirmed {grn.accepted_quantity} accepted units on {grn.grn_number}.", "GRN_CONFIRMED", "requisitions")

    return grn


@transaction.atomic
def perform_three_way_match(invoice_id: int, actor_user) -> ProcurementInvoice:
    """
    Automated Three-Way Match comparing PO vs GRN vs Supplier Invoice:
    - Vendor identity matches PO vendor
    - Item description coverage
    - Accepted GRN Quantity >= Invoiced Quantity and Invoiced Quantity <= PO Ordered Quantity
    - Unit Price / Basic Amount consistency (within Rs 2 tolerance)
    - Tax (GST) & Total Invoice Amount match PO (within Rs 2 tolerance)
    """
    inv = ProcurementInvoice.objects.select_for_update(of=("self",)).select_related("procurement_po", "procurement_grn", "requisition", "vendor").get(pk=invoice_id)
    po = inv.procurement_po
    grn = inv.procurement_grn
    req = inv.requisition
    actor_name = (actor_user.get_full_name() or actor_user.username) if actor_user else "Accountant"

    mismatches = []
    # 1. Vendor Match
    vendor_ok = bool(po.vendor and (inv.vendor_id == po.vendor_id or inv.supplier_name.strip().lower() == po.vendor.name.strip().lower()))
    if not vendor_ok:
        mismatches.append(f"Vendor mismatch: PO vendor '{po.vendor.name if po.vendor else ''}' vs Invoice '{inv.supplier_name}'.")

    # 2. Quantity Match (PO ordered vs Confirmed GRN accepted vs Invoiced quantity)
    total_po_qty = sum(pi.quantity for pi in po.po_items.all()) or (grn.ordered_quantity if grn else inv.invoiced_quantity) or 1
    all_confirmed_grn_qty = sum(g.accepted_quantity for g in po.grns.filter(stock_updated=True))
    grn_single_qty = grn.accepted_quantity if (grn and grn.stock_updated) else all_confirmed_grn_qty
    confirmed_grn_qty = all_confirmed_grn_qty if inv.invoiced_quantity == all_confirmed_grn_qty else grn_single_qty
    qty_ok = bool(confirmed_grn_qty > 0 and inv.invoiced_quantity == confirmed_grn_qty and inv.invoiced_quantity <= total_po_qty)
    if not qty_ok:
        mismatches.append(f"Quantity mismatch: Invoiced Qty={inv.invoiced_quantity}, Confirmed GRN Accepted Qty={confirmed_grn_qty}, PO Qty={total_po_qty}.")

    # 3. Item Match
    inv_items = list(inv.items.all())
    po_item_names = {pi.item_name.strip().lower() for pi in po.po_items.all()}
    item_ok = True
    if inv_items and po_item_names:
        for it in inv_items:
            if it.item_name.strip().lower() not in po_item_names:
                item_ok = False
                mismatches.append(f"Item mismatch: '{it.item_name}' is not in PO {po.po_number}.")

    # 4. Unit Price / Subtotal & Discount Match
    tolerance = Decimal("2.00")
    net_po_basic = (po.subtotal_amount - po.discount_amount)
    net_inv_basic = (inv.basic_amount - inv.discount_amount)
    price_ok = abs(net_po_basic - net_inv_basic) <= tolerance
    if not price_ok:
        mismatches.append(f"Basic Price/Subtotal mismatch: PO Net Basic {format_inr(net_po_basic)} vs Invoice Net Basic {format_inr(net_inv_basic)}.")

    # 5. GST Match
    tax_ok = abs(po.tax_amount - inv.gst_amount) <= tolerance
    if not tax_ok:
        mismatches.append(f"GST mismatch: PO GST {format_inr(po.tax_amount)} vs Invoice GST {format_inr(inv.gst_amount)}.")

    # 6. Grand Total Match
    total_ok = abs(po.total_amount - inv.total_invoice_amount) <= tolerance
    if not total_ok:
        mismatches.append(f"Total Amount mismatch: PO Total {format_inr(po.total_amount)} vs Invoice Total {format_inr(inv.total_invoice_amount)}.")

    all_matched = vendor_ok and qty_ok and item_ok and price_ok and tax_ok and total_ok

    inv.vendor_matches = vendor_ok
    inv.item_matches = item_ok
    inv.quantity_matches = qty_ok
    inv.unit_price_matches = price_ok
    inv.tax_matches = tax_ok
    inv.total_matches = total_ok
    inv.mismatch_reasons = "\n".join(mismatches)
    inv.match_status = "Matched / Verified" if all_matched else "Exception / On Hold"
    if all_matched:
        inv.verified_by = actor_user
        inv.verified_at = timezone.now()
    inv.save()

    if grn:
        im, _ = InvoiceMatching.objects.update_or_create(
            requisition=req,
            defaults={
                "procurement_po": po,
                "procurement_grn": grn,
                "vendor_invoice_number": inv.invoice_number,
                "invoice_date": inv.invoice_date,
                "invoice_subtotal": inv.basic_amount,
                "invoice_tax": inv.gst_amount,
                "invoice_total": inv.total_invoice_amount,
                "item_description_matches": item_ok,
                "quantity_matches": qty_ok,
                "unit_price_matches": price_ok,
                "tax_matches": tax_ok,
                "vendor_details_match": vendor_ok,
                "decision": "Verified" if all_matched else "Mismatch",
                "is_matched": all_matched,
                "discrepancy_details": inv.mismatch_reasons,
                "matched_by": actor_user,
            },
        )
        if all_matched:
            v_num = next_sequential_code(PaymentApproval, "payment_voucher_number", "PV-2026-", width=4)
            PaymentApproval.objects.update_or_create(
                requisition=req,
                defaults={
                    "invoice_matching": im,
                    "payment_voucher_number": v_num,
                    "payable_amount": inv.total_invoice_amount,
                    "payment_due_date": inv.due_date,
                    "payment_terms_verified": True,
                    "status": "Approved",
                    "approved_by": actor_user,
                    "paid_date": None,
                    "finance_notes": f"3-Way Match Verified for {inv.invoice_number} (PO {po.po_number}). Ready for Accounting payment.",
                },
            )

    old_step = req.current_step
    old_status = req.status
    if all_matched:
        req.status = "Process Complete"
        req.current_step = 14
        req.assignment_status = "Completed"
        req.save()
        req.assignments.filter(assignment_status="Active").update(assignment_status="Completed", completed_at=timezone.now())
        log_audit(req, 13, "Three-Way Match Verified -> Process Complete", actor_name, "Accountant", f"Invoice {inv.invoice_number} passed 3-way match against PO {po.po_number} & GRN.")
        record_workflow_transition(req, old_step, 14, old_status, "Process Complete", "Verified", f"Invoice {inv.invoice_number} matched", actor_name)
        notify_roles(["ADMIN", "PROCUREMENT_HEAD", "HOD"], req, f"Procurement Complete: {req.requisition_id}", f"Invoice {inv.invoice_number} passed 3-way matching. Procurement lifecycle completed.", "PROCESS_COMPLETE", "requisitions")
        if req.requester_user:
            create_notification(req.requester_user, req, f"Procurement Complete: {req.requisition_id}", f"Requisition {req.requisition_id} is now Process Complete.", "PROCESS_COMPLETE", "requisitions")
    else:
        req.status = "Invoice Exception"
        req.current_step = 13
        req.save()
        log_audit(req, 13, "Three-Way Match Exception / On Hold", actor_name, "Accountant", f"Invoice {inv.invoice_number} held: {inv.mismatch_reasons}")
        record_workflow_transition(req, old_step, 13, old_status, "Invoice Exception", "Mismatch", inv.mismatch_reasons, actor_name)
        notify_roles(["PROCUREMENT_HEAD", "ADMIN"], req, f"Invoice Exception: {inv.invoice_number}", f"3-way match exception on {req.requisition_id}: {inv.mismatch_reasons[:180]}", "INVOICE_EXCEPTION", "invoices")

    return inv


# -----------------------------------------------------------------------------
# BACKWARD-COMPATIBLE STEP EXECUTORS (for legacy API callers)
# -----------------------------------------------------------------------------
def execute_step_1_create_requisition(data: dict, user) -> PurchaseRequisition:
    explicit_id = data.get("requisition_id")
    items_list = data.get("items") or []
    total_cost = max(Decimal("0.00"), Decimal(str(data.get("estimated_total_cost") or 0)))
    if items_list and total_cost == 0:
        for it in items_list:
            q = max(1, int(it.get("quantity", 1) or 1))
            up = max(Decimal("0.00"), Decimal(str(it.get("estimated_unit_price", 0) or 0)))
            total_cost += q * up

    req = None
    last_err = None
    for _ in range(12):
        req_id = explicit_id or next_sequential_code(PurchaseRequisition, "requisition_id", "PR-2026-", width=4)
        try:
            with transaction.atomic():
                req = PurchaseRequisition.objects.create(
                    requisition_id=req_id,
                    title=data.get("title", "Procurement Requisition"),
                    requester_name=data.get("requester_name") or (user.get_full_name() or user.username if user else "Requester"),
                    requester_user=user if (user and getattr(user, "is_authenticated", False)) else None,
                    department=data.get("department", "Engineering"),
                    cost_centre=data.get("cost_centre", "CC-ENG-101"),
                    requisition_date=data.get("requisition_date") or datetime.date.today(),
                    reason_for_purchase=data.get("reason_for_purchase", data.get("business_justification", "")),
                    business_justification=data.get("business_justification", ""),
                    required_delivery_date=data.get("required_delivery_date") or (datetime.date.today() + datetime.timedelta(days=21)),
                    estimated_total_cost=total_cost,
                    specification_notes=data.get("specification_notes", ""),
                    urgency=data.get("urgency", "Standard"),
                    is_emergency=bool(data.get("is_emergency", False)),
                    status="Draft" if data.get("save_as_draft") else "Pending HOD Approval",
                    current_step=1 if data.get("save_as_draft") else 2,
                )
                for it in items_list:
                    q = max(1, int(it.get("quantity", 1) or 1))
                    up = max(Decimal("0.00"), Decimal(str(it.get("estimated_unit_price", 0) or 0)))
                    RequisitionItem.objects.create(
                        requisition=req,
                        item_name=it.get("item_name", req.title),
                        category=it.get("category", "Hardware"),
                        quantity=q,
                        unit_measure=it.get("unit_measure", "Units"),
                        estimated_unit_price=up,
                        estimated_total=q * up,
                        specifications=it.get("specifications", ""),
                    )
            break
        except IntegrityError as exc:
            last_err = exc
            if explicit_id:
                raise
    if req is None:
        raise last_err or RuntimeError("Failed to generate unique Purchase Requisition ID")
    return req


def execute_step_2_check_budget(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_3_dept_approval(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_4_request_quotes(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_5_compare_and_pick(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_6_vet_vendor(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_7_sign_contract(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_8_issue_po(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_9_receive_delivery(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_10_match_invoice(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_11_approve_and_pay(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_12_record_in_books(req: PurchaseRequisition, data: dict, user):
    return req


def execute_step_13_vendor_scorecard(req: PurchaseRequisition, data: dict, user):
    return req


NINE_STEP_FLOW_META = [
    {"step": 1, "tab_id": "step1", "title": "Need Identification & Purchase Requisition (PR)", "owner": "Requesting Department"},
    {"step": 2, "tab_id": "step2", "title": "Requisition Review & Approval", "owner": "Department Head / Procurement Head"},
    {"step": 3, "tab_id": "step3", "title": "Supplier Selection", "owner": "Procurement Officer"},
    {"step": 4, "tab_id": "step4", "title": "Purchase Order (PO) Creation", "owner": "Procurement Department"},
    {"step": 5, "tab_id": "step5", "title": "Order Fulfillment", "owner": "Supplier & Receiving Dept"},
    {"step": 6, "tab_id": "step6", "title": "Goods Receipt & Inspection", "owner": "Receiving / Warehouse"},
    {"step": 7, "tab_id": "step7", "title": "Invoice Receipt & Three-Way Match", "owner": "Accounts Payable"},
    {"step": 8, "tab_id": "step8", "title": "Payment Processing", "owner": "Accounts Payable / Finance"},
    {"step": 9, "tab_id": "step9", "title": "Record Keeping & Audit", "owner": "Procurement & Finance"},
]


def build_nine_step_status(req: PurchaseRequisition) -> dict:
    """Builds the standardized 9-step lifecycle & 5-part execution report for a requisition."""
    po = getattr(req, "procurement_po", None)
    rfqs = list(req.rfqs.all().order_by("-id"))
    cs = getattr(req, "comparative_statement", None)
    grns = list(req.procurement_grns.all().order_by("-id"))
    invs = list(req.procurement_invoices.all().order_by("-id"))
    payments = list(po.proc_payments.all().order_by("-id")) if po else []
    pa = getattr(req, "payment_approval", None)

    has_verified_inv = any(i.match_status in ("Matched / Verified", "Resolved") for i in invs)
    has_exc_inv = any(i.match_status == "Exception / On Hold" for i in invs)
    po_paid = bool(po and po.status == "Completed")
    po_issued = bool(po and po.status in ("Issued", "Partially Fulfilled", "Fulfilled", "Completed"))

    # Determine current 1..9 step + state
    step_num = 1
    step_state = "In Progress"
    next_action = "Submit Purchase Requisition for Department Head review."
    next_role = "Requester"
    next_tab = "step1"

    if req.status in ("Draft", "Revision Required", "Pending Budget Check"):
        step_num = 1
        step_state = "In Progress"
        next_action = "Finalize PR details (cost center, delivery date, justification) and submit for approval."
        next_role = "Requester"
        next_tab = "step1"
    elif req.status in ("Pending HOD Approval", "Pending Dept Approval", "HOD Rejected", "Dept Rejected", "Clarification Required"):
        step_num = 2
        if "Rejected" in req.status or "Clarification" in req.status:
            step_state = "Blocked"
            next_action = "Revise requisition based on reviewer comments and resubmit."
            next_role = "Requester"
            next_tab = "step1"
        else:
            step_state = "In Progress"
            next_action = "Review budget/justification and approve PR & assign Procurement Officer."
            next_role = "Department Head (HOD)"
            next_tab = "step2"
    elif req.status == "HOD Approved" or (req.hod_approval_status == "Approved" and req.assignment_status == "Unassigned"):
        step_num = 2
        step_state = "In Progress"
        next_action = "Assign a Procurement Officer to lead supplier selection."
        next_role = "Procurement Head"
        next_tab = "step2"
    elif not po_issued and req.status in (
        "Officer Assigned", "RFQ In Progress", "RFQ Sent", "Quotations Received",
        "Technical Evaluation Pending", "Technical Clarification",
        "Commercial Evaluation Pending", "Commercial Clarification",
        "Comparative Statement Pending", "Procurement Approval Pending", "Procurement Rejected",
        "Final HOD Approval Pending", "Final HOD Clarification", "Final HOD Rejected",
        "Vendor Selected", "Vendor Vetting Failed", "Vendor Vetted",
    ):
        step_num = 3
        if any(k in req.status for k in ("Rejected", "Clarification", "Failed")):
            step_state = "Blocked"
        else:
            step_state = "In Progress"
        if req.status == "Officer Assigned":
            next_action = "Create and dispatch RFQ/RFP/RFB or select approved supplier."
            next_role = "Procurement Officer"
            next_tab = "step3"
        elif req.status in ("RFQ In Progress", "RFQ Sent"):
            next_action = "Dispatch solicitation, record supplier quotes & proceed to Technical Evaluation."
            next_role = "Procurement Officer"
            next_tab = "step3"
        elif "Technical" in req.status:
            next_action = "Evaluate vendor technical specifications & compliance."
            next_role = "Requester / Technical Evaluator"
            next_tab = "step3"
        elif "Commercial" in req.status:
            next_action = "Verify pricing, taxes, freight & commercial terms."
            next_role = "Accounts Payable / Accountant"
            next_tab = "step3"
        elif req.status == "Comparative Statement Pending":
            next_action = "Prepare Comparative Statement and recommend supplier."
            next_role = "Procurement Officer"
            next_tab = "step3"
        else:
            next_action = "Approve Comparative Statement & grant Final Vendor Approval."
            next_role = "Procurement Head / HOD"
            next_tab = "step2"
    elif req.status in ("Ready for PO", "Contract Signed") or (po_issued and not po.supplier_confirmed and not grns and po.shipment_status == "Awaiting Shipment"):
        step_num = 4
        step_state = "In Progress"
        if not po_issued:
            next_action = "Create formal Purchase Order and issue to selected supplier."
        else:
            next_action = f"Record written supplier acknowledgment for PO {po.po_number}."
        next_role = "Procurement Officer"
        next_tab = "step4"
    elif req.status == "Delivery Pending" or (po_issued and not grns and po.shipment_status != "Delivered"):
        step_num = 5
        step_state = "In Progress"
        next_action = f"Track supplier dispatch / fulfillment for PO {po.po_number} and record arrival in GRN."
        next_role = "Receiving / Warehouse"
        next_tab = "step5"
    elif req.status in ("Partially Received", "Delivery Disputed", "Delivery Accepted") or (grns and not invs and req.status != "Goods Received"):
        step_num = 6
        step_state = "Blocked" if req.status == "Delivery Disputed" else "In Progress"
        next_action = "Inspect goods receipt, confirm GRN stock update or resolve delivery hold."
        next_role = "Receiving / Store User"
        next_tab = "step6"
    elif req.status in ("Goods Received", "Invoice Exception", "Invoice Query Raised") or (invs and not has_verified_inv):
        step_num = 7
        step_state = "Blocked" if (has_exc_inv or req.status in ("Invoice Exception", "Invoice Query Raised")) else "In Progress"
        if has_exc_inv:
            next_action = "Resolve 3-Way Match exception (credit note / invoice correction) and re-match."
        else:
            next_action = "Enter Supplier Invoice and verify 3-Way Match (PO vs GRN vs Invoice)."
        next_role = "Accounts Payable"
        next_tab = "step7"
    elif (has_verified_inv or req.status in ("3-Way Match Verified", "Payment Approved")) and not po_paid and req.status not in ("Completed", "Paid", "Recorded in Books"):
        step_num = 8
        step_state = "In Progress"
        next_action = f"Verify banking & payment terms and record payment for PO {po.po_number if po else ''} to close order."
        next_role = "Accounts Payable / Finance"
        next_tab = "step8"
    else:
        step_num = 9
        step_state = "Completed"
        next_action = "Procurement lifecycle complete; retain audit file per 7-year compliance policy."
        next_role = "Procurement & Finance"
        next_tab = "step9"

    nine_steps = []
    for meta in NINE_STEP_FLOW_META:
        s = meta["step"]
        if step_num == 9 and step_state == "Completed":
            st = "Completed"
        elif s < step_num:
            st = "Completed"
        elif s == step_num:
            st = step_state
        else:
            st = "Pending"
        nine_steps.append({**meta, "status": st})

    # Part 2: Documents Created or Updated
    documents = [
        {"type": "Purchase Requisition (PR)", "id": req.requisition_id, "date": str(req.requisition_date or req.created_at.date()), "status": req.status}
    ]
    for r in rfqs:
        documents.append({"type": f"Solicitation ({r.solicitation_type})", "id": r.rfq_number, "date": str(r.created_at.date()), "status": r.rfq_status})
    if cs:
        documents.append({"type": "Comparative Statement", "id": cs.cs_number, "date": str(cs.prepared_at.date()), "status": f"Head: {cs.procurement_head_status} / HOD: {cs.final_hod_status}"})
    if po:
        documents.append({"type": "Purchase Order (PO)", "id": po.po_number, "date": str(po.issue_date), "status": f"{po.status}{' (Ack)' if po.supplier_confirmed else ''}"})
    for g in grns:
        documents.append({"type": "Goods Receipt Note (GRN)", "id": g.grn_number, "date": str(g.delivered_date), "status": f"{g.inspection_status} (Acc: {g.accepted_quantity})"})
    for iv in invs:
        documents.append({"type": "Supplier Invoice", "id": iv.invoice_number, "date": str(iv.invoice_date), "status": iv.match_status})
    if pa:
        documents.append({"type": "Payment Voucher", "id": pa.payment_voucher_number, "date": str(pa.approved_at.date()) if pa.approved_at else "", "status": pa.status})
    for p in payments:
        documents.append({"type": "Payment Remittance", "id": p.payment_number, "date": str(p.payment_date), "status": f"Paid {format_inr(p.amount_paid)}"})

    # Part 3: Approvals Obtained
    approvals = []
    if req.hod_decision_date:
        approvals.append({
            "stage": "Department Head PR Approval",
            "approver": (req.hod_user.get_full_name() or req.hod_user.username) if req.hod_user else "Department Head",
            "timestamp": req.hod_decision_date.strftime("%Y-%m-%d %H:%M"),
            "decision": req.hod_approval_status,
            "comments": req.hod_remarks,
        })
    if cs and cs.procurement_head_decided_at:
        approvals.append({
            "stage": "Procurement Head CS Approval",
            "approver": (cs.procurement_head_user.get_full_name() or cs.procurement_head_user.username) if cs.procurement_head_user else "Procurement Head",
            "timestamp": cs.procurement_head_decided_at.strftime("%Y-%m-%d %H:%M"),
            "decision": cs.procurement_head_status,
            "comments": cs.procurement_head_remarks,
        })
    if cs and cs.final_hod_decided_at:
        approvals.append({
            "stage": "Final HOD Vendor Approval",
            "approver": (cs.final_hod_user.get_full_name() or cs.final_hod_user.username) if cs.final_hod_user else "Final HOD",
            "timestamp": cs.final_hod_decided_at.strftime("%Y-%m-%d %H:%M"),
            "decision": cs.final_hod_status,
            "comments": cs.final_hod_remarks,
        })
    if po and po.supplier_confirmed_at:
        approvals.append({
            "stage": "Supplier PO Acknowledgment",
            "approver": po.vendor.name if po.vendor else "Supplier",
            "timestamp": po.supplier_confirmed_at.strftime("%Y-%m-%d %H:%M"),
            "decision": "Confirmed",
            "comments": po.supplier_confirmation_ref or po.supplier_confirmation_notes,
        })

    # Part 4: Exceptions / Blockers + Informational Compliance Flags
    exceptions = []
    est_val = float(req.estimated_total_cost or 0)
    if est_val > 100000:
        exceptions.append({
            "severity": "Info",
            "title": f"Spending Threshold Escalation ({format_inr(est_val)} > ₹1,00,000)",
            "owner": "Procurement Head / HOD",
            "due_date": str(req.required_delivery_date),
        })
    if req.is_emergency:
        exceptions.append({
            "severity": "Info",
            "title": "Emergency Purchase — Requires post-facto audit review",
            "owner": "Department Head / Finance",
            "due_date": str(req.required_delivery_date),
        })
    vendor_to_check = (po.vendor if po else None) or req.selected_vendor
    if vendor_to_check:
        if not vendor_to_check.is_approved:
            exceptions.append({
                "severity": "Warning",
                "title": f"Vendor {vendor_to_check.name} pending Approved Vendor onboarding",
                "owner": "Procurement Officer",
                "due_date": str(req.required_delivery_date),
            })
        if not vendor_to_check.bank_details_verified:
            exceptions.append({
                "severity": "Warning",
                "title": f"Supplier banking details unverified for {vendor_to_check.name} (verify via callback)",
                "owner": "Accounts Payable / Finance",
                "due_date": str(req.required_delivery_date),
            })
    for iv in invs:
        if iv.match_status == "Exception / On Hold":
            exceptions.append({
                "severity": "Blocker",
                "title": f"3-Way Match Mismatch on {iv.invoice_number}: {(iv.mismatch_reasons or 'Amount/Qty discrepancy')[:140]}",
                "owner": "Accounts Payable & Procurement Officer",
                "due_date": str(iv.due_date),
            })
    for g in grns:
        if (g.damaged_quantity or 0) > 0 or (g.rejected_quantity or 0) > 0:
            exceptions.append({
                "severity": "Warning",
                "title": f"GRN {g.grn_number}: {g.damaged_quantity} damaged / {g.rejected_quantity} rejected units",
                "owner": "Receiving / Procurement Officer",
                "due_date": str(g.delivered_date),
            })

    current_meta = NINE_STEP_FLOW_META[step_num - 1]
    return {
        "requisition_id": req.requisition_id,
        "pr_pk": req.id,
        "title": req.title,
        "current_step_number": step_num,
        "current_step_title": current_meta["title"],
        "current_step_status": step_state,
        "current_step_display": f"Step {step_num}: {current_meta['title']} — {step_state}",
        "nine_steps": nine_steps,
        "documents": documents,
        "approvals": approvals,
        "exceptions": exceptions,
        "next_action": {
            "action": next_action,
            "responsible_role": next_role,
            "tab_id": next_tab,
        },
        "retention_policy": "7-Year Audit File Retention Active",
    }


def compute_procurement_kpis() -> dict:
    """Computes the 6 core Procurement Lifecycle KPIs directly from database records."""
    pos = list(ProcurementPO.objects.exclude(status="Cancelled").select_related("requisition").prefetch_related("grns"))
    invs = list(ProcurementInvoice.objects.all())

    # 1. PR-to-PO Cycle Time (days)
    cycle_days = []
    for p in pos:
        if p.requisition and p.requisition.created_at:
            end_dt = (p.issued_at.date() if p.issued_at else p.issue_date)
            diff = (end_dt - p.requisition.created_at.date()).days
            cycle_days.append(max(0, diff))
    pr_to_po_cycle_days = round(sum(cycle_days) / len(cycle_days), 1) if cycle_days else 0.0

    # 2. On-Time Delivery Rate (%)
    grn_map = {p.id: list(p.grns.all()) for p in pos}
    pos_with_grn = [p for p in pos if grn_map.get(p.id)]
    if pos_with_grn:
        on_time = sum(1 for p in pos_with_grn if all((g.delivered_date <= p.delivery_due_date) for g in grn_map[p.id] if g.delivered_date and p.delivery_due_date))
        on_time_delivery_rate = round((on_time / len(pos_with_grn)) * 100, 1)
    else:
        on_time_delivery_rate = 100.0

    # 3. Invoice Matching Accuracy (%)
    if invs:
        clean_matched = sum(1 for i in invs if i.match_status in ("Matched / Verified", "Resolved") and not (i.mismatch_reasons or "").strip())
        invoice_matching_accuracy = round((clean_matched / len(invs)) * 100, 1)
    else:
        invoice_matching_accuracy = 100.0

    # 4. Exception Resolution Time (days)
    res_days = []
    for i in invs:
        if i.match_status in ("Matched / Verified", "Resolved") and i.verified_at and i.created_at and (i.investigation_notes or "").startswith("Corrected"):
            res_days.append(max(0.0, (i.verified_at - i.created_at).total_seconds() / 86400.0))
    exception_resolution_days = round(sum(res_days) / len(res_days), 1) if res_days else 0.0

    # 5. PO Compliance Rate (% of POs linked to HOD-approved PRs)
    if pos:
        compliant = sum(1 for p in pos if p.requisition and p.requisition.hod_approval_status == "Approved")
        po_compliance_rate = round((compliant / len(pos)) * 100, 1)
    else:
        po_compliance_rate = 100.0

    # 6. Supplier Lead Time (avg days from PO issue_date to first GRN delivered_date)
    lead_days = []
    for p in pos_with_grn:
        grn_dates = [g.delivered_date for g in grn_map[p.id] if g.delivered_date]
        if grn_dates and p.issue_date:
            lead_days.append(max(0, (min(grn_dates) - p.issue_date).days))
    avg_supplier_lead_time_days = round(sum(lead_days) / len(lead_days), 1) if lead_days else 0.0

    return {
        "pr_to_po_cycle_days": pr_to_po_cycle_days,
        "on_time_delivery_rate": on_time_delivery_rate,
        "invoice_matching_accuracy": invoice_matching_accuracy,
        "exception_resolution_days": exception_resolution_days,
        "po_compliance_rate": po_compliance_rate,
        "avg_supplier_lead_time_days": avg_supplier_lead_time_days,
    }
