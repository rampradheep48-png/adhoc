"""
Complete End-to-End Procurement Management System REST APIs
Enforces strict Django session authentication and Role-Based Access Control (RBAC).
Admin Lite is strictly blocked with 403 Forbidden from all procurement endpoints.
"""

import json
import datetime
import functools
from decimal import Decimal, InvalidOperation
from django.shortcuts import get_object_or_404
from django.http import JsonResponse, HttpResponse, HttpResponseNotAllowed, FileResponse
from django.views.decorators.csrf import csrf_exempt
from django.db import IntegrityError, transaction
from django.db.models import Prefetch, Q, Sum, Count
from django.contrib.auth.models import User
from django.utils import timezone

from .models import (
    ProcurementVendor,
    VendorDocument,
    PurchaseRequisition,
    RequisitionItem,
    BudgetVerification,
    DepartmentApproval,
    RFQ,
    RFQVendor,
    VendorQuotation,
    VendorQuotationItem,
    QuotationCorrectionHistory,
    TechnicalEvaluation,
    CommercialEvaluation,
    ComparativeStatement,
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
    ProcurementInvoiceItem,
    ProcurementNotification,
    InvoiceMatching,
    PaymentApproval,
    AccountingEntry,
    AssetRegister,
    LicenceRegister,
    VendorPerformance,
    ProcurementAuditLog,
    WorkflowHistory,
    ProcurementAssignment,
    UserProfile,
)
from .procurement_engine import (
    WORKFLOW_STEPS_META,
    NINE_STEP_FLOW_META,
    STATUS_TO_STEP,
    format_inr,
    next_sequential_code,
    get_step_meta,
    log_audit,
    record_workflow_transition,
    create_notification,
    notify_roles,
    confirm_grn_and_update_stock,
    perform_three_way_match,
    build_nine_step_status,
    compute_procurement_kpis,
    execute_step_1_create_requisition,
    execute_step_2_check_budget,
    execute_step_3_dept_approval,
    execute_step_4_request_quotes,
    execute_step_5_compare_and_pick,
    execute_step_6_vet_vendor,
    execute_step_7_sign_contract,
    execute_step_8_issue_po,
    execute_step_9_receive_delivery,
    execute_step_10_match_invoice,
    execute_step_11_approve_and_pay,
    execute_step_12_record_in_books,
    execute_step_13_vendor_scorecard,
)
from .procurement_pdf import (
    generate_pr_pdf,
    generate_rfq_pdf,
    generate_cs_pdf,
    generate_procurement_po_pdf,
)


# -----------------------------------------------------------------------------
# ROLE RESOLUTION & STRICT BACKEND PERMISSION GUARDS
# -----------------------------------------------------------------------------
def get_user_role(user):
    if not user or not user.is_authenticated:
        return "ANONYMOUS"
    if user.is_superuser or user.username.lower() in ["admin", "superadmin"]:
        return "ADMIN"
    if hasattr(user, "profile") and user.profile and user.profile.role:
        return user.profile.role.upper()
    if user.is_staff:
        return "ADMIN"
    return "ADMIN_LITE"


def procurement_access_required(view_func):
    """Permits ADMIN and authorized Procurement roles; blocks anonymous (401) and Admin Lite (403)."""
    @functools.wraps(view_func)
    def _wrapped(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse({
                "success": False,
                "error": "Authentication required. Please log in.",
                "code": "UNAUTHENTICATED",
            }, status=401)
        role = get_user_role(request.user)
        if role in ("ADMIN_LITE", "ANONYMOUS"):
            return JsonResponse({
                "success": False,
                "error": "Access denied. Admin Lite accounts are restricted to the Purchase module.",
                "code": "FORBIDDEN",
            }, status=403)
        return view_func(request, *args, **kwargs)
    return _wrapped


def role_required(*allowed_roles):
    """Enforces ADMIN or one of allowed_roles on the Django backend."""
    def decorator(view_func):
        @functools.wraps(view_func)
        def _wrapped(request, *args, **kwargs):
            if not request.user.is_authenticated:
                return JsonResponse({
                    "success": False,
                    "error": "Authentication required. Please log in.",
                    "code": "UNAUTHENTICATED",
                }, status=401)
            role = get_user_role(request.user)
            if role == "ADMIN":
                return view_func(request, *args, **kwargs)
            allowed_upper = {r.upper() for r in allowed_roles}
            # Allow FINANCE as an alias for ACCOUNTANT if seeded/legacy
            if "ACCOUNTANT" in allowed_upper:
                allowed_upper.add("FINANCE")
            if role in allowed_upper:
                return view_func(request, *args, **kwargs)
            return JsonResponse({
                "success": False,
                "error": f"Access denied. Required role: {', '.join(allowed_roles)}. Current role: {role}.",
                "code": "FORBIDDEN",
            }, status=403)
        return _wrapped
    return decorator


admin_required = procurement_access_required


def _parse_json_body(request):
    ctype = request.content_type or ""
    if "multipart/form-data" in ctype or "application/x-www-form-urlencoded" in ctype:
        return request.POST
    if not request.body:
        return request.POST or {}
    try:
        parsed = json.loads(request.body.decode("utf-8"))
        return parsed if isinstance(parsed, dict) else {}
    except (ValueError, UnicodeDecodeError):
        return request.POST or {}


def _get_req_by_pk_or_code(pk_or_code):
    if str(pk_or_code).isdigit():
        return get_object_or_404(PurchaseRequisition, pk=int(pk_or_code))
    return get_object_or_404(PurchaseRequisition, requisition_id=pk_or_code)


def _check_officer_isolation(request, req):
    """Ensures a Procurement Officer can ONLY access requisitions assigned to them."""
    role = get_user_role(request.user)
    if (role == "PROCUREMENT_OFFICER" and req.assigned_officer_id != request.user.id):
        return JsonResponse({
            "success": False,
            "error": f"Access denied. Requisition {req.requisition_id} is not assigned to your officer account.",
            "code": "FORBIDDEN",
        }, status=403)
    if role == "REQUESTER":
        full_name = (request.user.get_full_name() or "").strip().lower()
        req_name = (req.requester_name or "").strip().lower()
        if req.requester_user_id and req.requester_user_id != request.user.id and (not full_name or full_name != req_name):
            return JsonResponse({
                "success": False,
                "error": f"Access denied. Requisition {req.requisition_id} belongs to another requester.",
                "code": "FORBIDDEN",
            }, status=403)
    return None


# -----------------------------------------------------------------------------
# SERIALIZERS
# -----------------------------------------------------------------------------
def serialize_vendor(v: ProcurementVendor) -> dict:
    if not v:
        return None
    return {
        "id": v.id,
        "name": v.name,
        "vendor_name": v.name,
        "vendor_code": v.vendor_code,
        "contact_person": v.contact_person,
        "email": v.email,
        "official_email": v.email,
        "phone": v.phone,
        "address": v.address,
        "business_address": v.address,
        "tax_id": v.tax_id,
        "category": v.category,
        "primary_category": v.category,
        "vetting_status": v.vetting_status,
        "is_approved": v.is_approved,
        "rating": float(v.rating or 4.5),
        "bank_account_last4": v.bank_account_last4 or "",
        "bank_details_verified": bool(v.bank_details_verified),
    }


def serialize_quotation(q: VendorQuotation) -> dict:
    if not q:
        return None
    file_url = ""
    if q.quotation_file:
        try:
            file_url = q.quotation_file.url
        except Exception:
            file_url = f"/api/procurement/quotations/{q.id}/file/"
    tech_eval = getattr(q, "technical_evaluation", None)
    comm_eval = getattr(q, "commercial_evaluation", None)
    addl_charges = float((q.installation_charges or 0) + (q.other_charges or 0) + (q.other_taxes or 0))
    landed = float(q.total_landed_cost or q.total_quote_price or 0)

    return {
        "id": q.id,
        "rfq_id": q.rfq_id,
        "rfq_number": q.rfq.rfq_number if q.rfq else "",
        "requisition_id": q.rfq.requisition_id if q.rfq else None,
        "pr_number": q.rfq.requisition.requisition_id if q.rfq and q.rfq.requisition else "",
        "quote_number": q.quote_number,
        "quotation_date": str(q.quotation_date or q.submitted_date),
        "vendor_id": q.vendor_id,
        "vendor_name": q.vendor.name if q.vendor else "",
        "vendor_code": q.vendor.vendor_code if q.vendor else "",
        "vendor_rating": float(q.vendor.rating or 4.5) if q.vendor else 4.5,
        "offered_specifications": q.offered_specifications or "",
        "brand_model": q.brand_model or "",
        "certifications": q.certifications or "",
        "quoted_quantity": q.quoted_quantity or 1,
        "unit_price": float(q.unit_price or 0),
        "unit_price_formatted": format_inr(q.unit_price),
        "gross_amount": float(q.gross_amount or q.unit_price or 0),
        "gross_amount_formatted": format_inr(q.gross_amount or q.unit_price),
        "discount_amount": float(q.discount_amount or 0),
        "discount_amount_formatted": format_inr(q.discount_amount),
        "gst_percentage": float(q.gst_percentage or 18),
        "gst_amount": float(q.gst_amount or 0),
        "gst_amount_formatted": format_inr(q.gst_amount),
        "other_taxes": float(q.other_taxes or 0),
        "delivery_charges": float(q.delivery_charges or 0),
        "delivery_charges_formatted": format_inr(q.delivery_charges),
        "installation_charges": float(q.installation_charges or 0),
        "other_charges": float(q.other_charges or 0),
        "additional_charges": addl_charges,
        "additional_charges_formatted": format_inr(addl_charges),
        "total_quote_price": float(q.total_quote_price or landed),
        "total_quote_price_formatted": format_inr(q.total_quote_price or landed),
        "total_landed_cost": landed,
        "total_landed_cost_formatted": format_inr(landed),
        "delivery_lead_time_days": q.delivery_lead_time_days,
        "warranty_months": q.warranty_months,
        "payment_terms": q.payment_terms,
        "quality_compliance_rating": q.quality_compliance_rating,
        "support_sla": q.support_sla,
        "quote_doc_name": q.quote_doc_name or q.attached_pdf_name or "",
        "quotation_file_url": file_url,
        "valid_until": str(q.valid_until) if q.valid_until else None,
        "technical_status": q.technical_status,
        "commercial_status": q.commercial_status,
        "is_selected": q.is_selected,
        "selection_justification": q.selection_justification,
        "submitted_date": str(q.submitted_date),
        "technical_evaluation": {
            "id": tech_eval.id,
            "spec_compliance": tech_eval.spec_compliance,
            "quality_rating": tech_eval.quality_rating,
            "brand_model_verified": tech_eval.brand_model_verified,
            "performance_rating": tech_eval.performance_rating,
            "warranty_compliance": tech_eval.warranty_compliance,
            "certifications_verified": tech_eval.certifications_verified,
            "other_requirements_met": tech_eval.other_requirements_met,
            "decision": tech_eval.decision,
            "remarks": tech_eval.remarks,
            "is_reevaluation": tech_eval.is_reevaluation,
            "evaluated_by": (tech_eval.evaluated_by.get_full_name() or tech_eval.evaluated_by.username) if tech_eval.evaluated_by else "",
            "evaluated_at": tech_eval.evaluated_at.strftime("%Y-%m-%d %H:%M") if tech_eval.evaluated_at else "",
        } if tech_eval else None,
        "commercial_evaluation": {
            "id": comm_eval.id,
            "basic_price": float(comm_eval.basic_price),
            "quantity": comm_eval.quantity,
            "gross_amount": float(comm_eval.gross_amount),
            "discount_amount": float(comm_eval.discount_amount),
            "gst_amount": float(comm_eval.gst_amount),
            "other_taxes": float(comm_eval.other_taxes),
            "freight_charges": float(comm_eval.freight_charges),
            "installation_charges": float(comm_eval.installation_charges),
            "other_charges": float(comm_eval.other_charges),
            "final_landed_cost": float(comm_eval.final_landed_cost),
            "final_landed_cost_formatted": format_inr(comm_eval.final_landed_cost),
            "calculations_verified": comm_eval.calculations_verified,
            "payment_terms_acceptable": comm_eval.payment_terms_acceptable,
            "delivery_period_acceptable": comm_eval.delivery_period_acceptable,
            "warranty_terms_acceptable": comm_eval.warranty_terms_acceptable,
            "decision": comm_eval.decision,
            "remarks": comm_eval.remarks,
            "evaluated_by": (comm_eval.evaluated_by.get_full_name() or comm_eval.evaluated_by.username) if comm_eval.evaluated_by else "",
            "evaluated_at": comm_eval.evaluated_at.strftime("%Y-%m-%d %H:%M") if comm_eval.evaluated_at else "",
        } if comm_eval else None,
        "correction_history": [
            {
                "id": ch.id,
                "field_changed": ch.field_changed,
                "old_value": ch.old_value,
                "new_value": ch.new_value,
                "reason": ch.reason,
                "corrected_by": (ch.corrected_by.get_full_name() or ch.corrected_by.username) if ch.corrected_by else "Accountant",
                "corrected_at": ch.corrected_at.strftime("%Y-%m-%d %H:%M"),
            }
            for ch in list(q.correction_history.all())[:10]
        ],
    }


def serialize_rfq(rfq: RFQ) -> dict:
    if not rfq:
        return None
    invited = []
    for iv in rfq.invited_vendors.all():
        invited.append({
            "id": iv.id,
            "vendor_id": iv.vendor.id,
            "vendor_name": iv.vendor.name,
            "vendor_code": iv.vendor.vendor_code,
            "contact_person": iv.vendor.contact_person,
            "contact_email": iv.vendor.email,
            "contact_phone": iv.vendor.phone,
            "category": iv.vendor.category,
            "gstin": iv.vendor.tax_id,
            "invitation_status": iv.invitation_status,
            "dispatched_at": iv.dispatched_at.strftime("%Y-%m-%d %H:%M") if iv.dispatched_at else None,
            "response_status": iv.response_status,
        })
    quotes = [serialize_quotation(q) for q in rfq.quotations.all()]
    req = rfq.requisition
    items = [
        {
            "id": itm.id,
            "item_name": itm.item_name,
            "category": itm.category,
            "quantity": itm.quantity,
            "unit_measure": itm.unit_measure,
            "estimated_unit_price": float(itm.estimated_unit_price),
            "estimated_unit_price_formatted": format_inr(itm.estimated_unit_price),
            "estimated_total": float(itm.estimated_total),
            "estimated_total_formatted": format_inr(itm.estimated_total),
            "specifications": itm.specifications,
        }
        for itm in req.items.all()
    ]
    today = timezone.now().date()
    dl = rfq.submission_deadline
    if isinstance(dl, str):
        try:
            dl = datetime.date.fromisoformat(dl.split("T")[0])
        except Exception:
            dl = None
    is_past_deadline = bool(dl and today > dl)

    return {
        "id": rfq.id,
        "rfq_number": rfq.rfq_number,
        "solicitation_type": rfq.solicitation_type or "RFQ",
        "title": rfq.title,
        "requisition_id": req.id,
        "pr_number": req.requisition_id,
        "linked_pr_number": req.requisition_id,
        "pr_title": req.title,
        "pr_status": req.status,
        "requester_name": req.requester_name,
        "department": req.department,
        "cost_centre": req.cost_centre,
        "estimated_total_cost": float(req.estimated_total_cost),
        "estimated_total_cost_formatted": format_inr(req.estimated_total_cost),
        "specifications": rfq.specifications,
        "delivery_requirements": rfq.delivery_requirements,
        "delivery_location": rfq.delivery_location,
        "warranty_requirements": rfq.warranty_requirements,
        "delivery_terms": rfq.delivery_terms,
        "payment_terms_requested": rfq.payment_terms_requested,
        "submission_deadline": str(rfq.submission_deadline),
        "required_delivery_date": str(rfq.required_delivery_date or req.required_delivery_date),
        "is_past_deadline": is_past_deadline,
        "allow_late_submission": rfq.allow_late_submission,
        "late_submission_reason": rfq.late_submission_reason,
        "technical_requirements": rfq.technical_requirements,
        "additional_instructions": rfq.additional_instructions,
        "status": rfq.status,
        "rfq_status": rfq.rfq_status,
        "dispatched_at": rfq.dispatched_at.strftime("%Y-%m-%d %H:%M") if rfq.dispatched_at else None,
        "created_by": (rfq.created_by.get_full_name() or rfq.created_by.username) if rfq.created_by else None,
        "created_at": rfq.created_at.strftime("%Y-%m-%d %H:%M") if rfq.created_at else "",
        "invited_vendors": invited,
        "invited_count": len(invited),
        "invited_vendors_count": len(invited),
        "quotations": quotes,
        "quotations_count": len(quotes),
        "line_items": items,
    }


def serialize_cs(cs: ComparativeStatement) -> dict:
    if not cs:
        return None
    req = cs.requisition
    rfq = cs.rfq
    quotes = [serialize_quotation(q) for q in rfq.quotations.all()]
    return {
        "id": cs.id,
        "cs_number": cs.cs_number,
        "requisition_id": req.id,
        "pr_number": req.requisition_id,
        "pr_title": req.title,
        "department": req.department,
        "cost_centre": req.cost_centre,
        "requester_name": req.requester_name,
        "estimated_total_cost": float(req.estimated_total_cost),
        "estimated_total_cost_formatted": format_inr(req.estimated_total_cost),
        "rfq_id": rfq.id,
        "rfq_number": rfq.rfq_number,
        "recommended_vendor_id": cs.recommended_vendor_id,
        "recommended_vendor_name": cs.recommended_vendor.name if cs.recommended_vendor else None,
        "recommended_quotation_id": cs.recommended_quotation_id,
        "lowest_landed_vendor_id": cs.lowest_landed_vendor_id,
        "lowest_landed_vendor_name": cs.lowest_landed_vendor.name if cs.lowest_landed_vendor else None,
        "lowest_landed_cost": float(cs.lowest_landed_cost),
        "lowest_landed_cost_formatted": format_inr(cs.lowest_landed_cost),
        "recommended_landed_cost": float(cs.recommended_landed_cost),
        "recommended_landed_cost_formatted": format_inr(cs.recommended_landed_cost),
        "selection_justification": cs.selection_justification,
        "comparison_notes": cs.comparison_notes,
        "items": [
            {
                "id": it.id,
                "item_name": it.item_name,
                "category": it.category,
                "quantity": it.quantity,
                "unit_measure": it.unit_measure,
                "estimated_unit_price_formatted": format_inr(it.estimated_unit_price),
                "estimated_total_formatted": format_inr(it.estimated_total),
                "specifications": it.specifications,
            }
            for it in req.items.all()
        ],
        "prepared_by": (cs.prepared_by.get_full_name() or cs.prepared_by.username) if cs.prepared_by else None,
        "prepared_at": cs.prepared_at.strftime("%Y-%m-%d %H:%M") if cs.prepared_at else "",
        "procurement_head_status": cs.procurement_head_status,
        "procurement_head_user": (cs.procurement_head_user.get_full_name() or cs.procurement_head_user.username) if cs.procurement_head_user else None,
        "procurement_head_remarks": cs.procurement_head_remarks,
        "procurement_head_decided_at": cs.procurement_head_decided_at.strftime("%Y-%m-%d %H:%M") if cs.procurement_head_decided_at else None,
        "final_hod_status": cs.final_hod_status,
        "final_hod_user": (cs.final_hod_user.get_full_name() or cs.final_hod_user.username) if cs.final_hod_user else None,
        "final_hod_remarks": cs.final_hod_remarks,
        "final_hod_decided_at": cs.final_hod_decided_at.strftime("%Y-%m-%d %H:%M") if cs.final_hod_decided_at else None,
        "pr_status": req.status,
        "quotations": quotes,
    }


def serialize_proc_po(po: ProcurementPO) -> dict:
    if not po:
        return None
    req = po.requisition
    items = [
        {
            "id": it.id,
            "item_name": it.item_name,
            "category": it.category,
            "specifications": it.specifications,
            "quantity": it.quantity,
            "unit_measure": it.unit_measure,
            "unit_price": float(it.unit_price),
            "unit_price_formatted": format_inr(it.unit_price),
            "discount_amount": float(it.discount_amount),
            "gst_rate": float(it.gst_rate),
            "gst_amount": float(it.gst_amount),
            "line_total": float(it.line_total),
            "line_total_formatted": format_inr(it.line_total),
        }
        for it in po.po_items.all()
    ]
    if not items and req:
        items = [
            {
                "id": it.id,
                "item_name": it.item_name,
                "category": it.category,
                "specifications": it.specifications,
                "quantity": it.quantity,
                "unit_measure": it.unit_measure,
                "unit_price": float(it.estimated_unit_price),
                "unit_price_formatted": format_inr(it.estimated_unit_price),
                "discount_amount": 0.0,
                "gst_rate": float(po.tax_rate),
                "gst_amount": 0.0,
                "line_total": float(it.estimated_total),
                "line_total_formatted": format_inr(it.estimated_total),
            }
            for it in req.items.all()
        ]
    ordered_qty = sum(i["quantity"] for i in items) or 1
    received_accepted_qty = sum(g.accepted_quantity for g in po.grns.all() if g.stock_updated)
    paid_amt = sum((p.amount_paid for p in po.proc_payments.all()), Decimal("0.00"))
    balance_due = max(Decimal("0.00"), (po.total_amount or Decimal("0.00")) - paid_amt)
    if paid_amt >= (po.total_amount or Decimal("0.00")) and (po.total_amount or Decimal("0.00")) > 0:
        pay_status = "Paid"
    elif paid_amt > 0:
        pay_status = "Partially Paid"
    else:
        pay_status = "Unpaid"

    return {
        "id": po.id,
        "po_number": po.po_number,
        "requisition_id": req.id,
        "pr_number": req.requisition_id,
        "pr_title": req.title,
        "department": req.department,
        "cost_centre": req.cost_centre,
        "vendor": serialize_vendor(po.vendor),
        "vendor_name": po.vendor.name if po.vendor else "",
        "issue_date": str(po.issue_date),
        "delivery_due_date": str(po.delivery_due_date),
        "delivery_schedule": po.delivery_schedule,
        "payment_terms": po.payment_terms,
        "warranty_terms": po.warranty_terms,
        "subtotal_amount": float(po.subtotal_amount),
        "subtotal_amount_formatted": format_inr(po.subtotal_amount),
        "discount_amount": float(po.discount_amount),
        "discount_amount_formatted": format_inr(po.discount_amount),
        "tax_rate": float(po.tax_rate),
        "tax_amount": float(po.tax_amount),
        "tax_amount_formatted": format_inr(po.tax_amount),
        "additional_charges": float(po.additional_charges),
        "total_amount": float(po.total_amount),
        "total_amount_formatted": format_inr(po.total_amount),
        "authorized_by": po.authorized_by,
        "created_by_name": (po.created_by.get_full_name() or po.created_by.username) if po.created_by else req.requester_name,
        "hod_approval_status": req.hod_approval_status,
        "hod_approved_by": (req.hod_user.get_full_name() or req.hod_user.username) if req.hod_user else None,
        "hod_remarks": req.hod_remarks,
        "assigned_officer": (req.assigned_officer.get_full_name() or req.assigned_officer.username) if req.assigned_officer else None,
        "assigned_officer_id": req.assigned_officer_id,
        "assignment_status": req.assignment_status,
        "final_hod_approved_by": (req.final_hod_user.get_full_name() or req.final_hod_user.username) if req.final_hod_user else None,
        "final_hod_approval_status": req.final_hod_approval_status,
        "status": po.status,
        "shipping_address": po.shipping_address,
        "billing_address": po.billing_address,
        "terms_and_conditions": po.terms_and_conditions,
        "notes": po.notes,
        "items": items,
        "ordered_qty": ordered_qty,
        "received_accepted_qty": received_accepted_qty,
        "remaining_qty": max(0, ordered_qty - received_accepted_qty),
        "supplier_confirmed": bool(po.supplier_confirmed),
        "supplier_confirmed_at": po.supplier_confirmed_at.strftime("%Y-%m-%d %H:%M") if po.supplier_confirmed_at else None,
        "supplier_confirmation_ref": po.supplier_confirmation_ref or "",
        "supplier_confirmation_notes": po.supplier_confirmation_notes or "",
        "amendment_notes": po.amendment_notes or "",
        "shipment_status": po.shipment_status or "Awaiting Shipment",
        "dispatch_tracking": po.dispatch_tracking or "",
        "fulfilled_at": po.fulfilled_at.strftime("%Y-%m-%d %H:%M") if po.fulfilled_at else None,
        "paid_amount": float(paid_amt),
        "paid_amount_formatted": format_inr(paid_amt),
        "balance_due": float(balance_due),
        "balance_due_formatted": format_inr(balance_due),
        "payment_status": pay_status,
        "issued_at": po.issued_at.strftime("%Y-%m-%d %H:%M") if po.issued_at else None,
    }


def serialize_proc_grn(g: ProcurementGRN) -> dict:
    if not g:
        return None
    items = [
        {
            "id": gi.id,
            "po_item_id": gi.po_item_id,
            "item_name": gi.item_name,
            "category": gi.category,
            "unit_measure": gi.unit_measure,
            "ordered_quantity": gi.ordered_quantity,
            "previously_received_quantity": gi.previously_received_quantity,
            "received_quantity": gi.received_quantity,
            "accepted_quantity": gi.accepted_quantity,
            "rejected_quantity": gi.rejected_quantity,
            "damaged_quantity": gi.damaged_quantity,
            "batch_number": gi.batch_number,
            "remarks": gi.remarks,
        }
        for gi in g.grn_items.all()
    ]
    return {
        "id": g.id,
        "grn_number": g.grn_number,
        "po_id": g.procurement_po_id,
        "po_number": g.procurement_po.po_number if g.procurement_po else "",
        "requisition_id": g.requisition_id,
        "pr_number": g.requisition.requisition_id if g.requisition else "",
        "vendor_name": g.procurement_po.vendor.name if (g.procurement_po and g.procurement_po.vendor) else "",
        "delivery_note_ref": g.delivery_note_ref,
        "delivered_date": str(g.delivered_date),
        "ordered_quantity": g.ordered_quantity,
        "received_quantity": g.received_quantity,
        "accepted_quantity": g.accepted_quantity,
        "rejected_quantity": g.rejected_quantity,
        "damaged_quantity": g.damaged_quantity,
        "batch_number": g.batch_number,
        "warehouse_location": g.warehouse_location,
        "inspection_status": g.inspection_status,
        "decision": g.decision,
        "is_accepted": g.is_accepted,
        "stock_updated": g.stock_updated,
        "dispute_reason": g.dispute_reason,
        "remarks": g.remarks,
        "received_by": g.received_by,
        "confirmed_at": g.confirmed_at.strftime("%Y-%m-%d %H:%M") if g.confirmed_at else None,
        "items": items,
    }


def serialize_proc_invoice(inv: ProcurementInvoice) -> dict:
    if not inv:
        return None
    file_url = ""
    if inv.invoice_file:
        try:
            file_url = inv.invoice_file.url
        except Exception:
            file_url = f"/api/procurement/invoices/{inv.id}/file/"
    return {
        "id": inv.id,
        "invoice_number": inv.invoice_number,
        "requisition_id": inv.requisition_id,
        "pr_number": inv.requisition.requisition_id if inv.requisition else "",
        "po_id": inv.procurement_po_id,
        "po_number": inv.procurement_po.po_number if inv.procurement_po else "",
        "grn_id": inv.procurement_grn_id,
        "grn_number": inv.procurement_grn.grn_number if inv.procurement_grn else "N/A",
        "vendor_id": inv.vendor_id,
        "supplier_name": inv.supplier_name,
        "invoice_date": str(inv.invoice_date),
        "due_date": str(inv.due_date),
        "payment_terms": inv.payment_terms,
        "invoice_file_name": inv.invoice_file_name,
        "invoice_file_url": file_url,
        "invoiced_quantity": inv.invoiced_quantity,
        "basic_amount": float(inv.basic_amount),
        "basic_amount_formatted": format_inr(inv.basic_amount),
        "discount_amount": float(inv.discount_amount),
        "gst_amount": float(inv.gst_amount),
        "additional_charges": float(inv.additional_charges),
        "total_invoice_amount": float(inv.total_invoice_amount),
        "total_invoice_amount_formatted": format_inr(inv.total_invoice_amount),
        "match_status": inv.match_status,
        "vendor_matches": inv.vendor_matches,
        "item_matches": inv.item_matches,
        "quantity_matches": inv.quantity_matches,
        "unit_price_matches": inv.unit_price_matches,
        "tax_matches": inv.tax_matches,
        "total_matches": inv.total_matches,
        "mismatch_reasons": inv.mismatch_reasons,
        "investigation_notes": inv.investigation_notes,
        "verified_by": (inv.verified_by.get_full_name() or inv.verified_by.username) if inv.verified_by else None,
        "verified_at": inv.verified_at.strftime("%Y-%m-%d %H:%M") if inv.verified_at else None,
        "created_at": inv.created_at.strftime("%Y-%m-%d %H:%M") if inv.created_at else "",
        "items": [
            {
                "id": it.id,
                "item_name": it.item_name,
                "quantity": it.quantity,
                "unit_price": float(it.unit_price),
                "tax_amount": float(it.tax_amount),
                "line_total": float(it.line_total),
            }
            for it in inv.items.all()
        ],
    }


def serialize_requisition_summary(req: PurchaseRequisition) -> dict:
    step_num = STATUS_TO_STEP.get(req.status, req.current_step or 1)
    items_serialized = [
        {
            "id": it.id,
            "item_name": it.item_name,
            "product_name": it.item_name,
            "category": it.category,
            "quantity": it.quantity,
            "unit_measure": it.unit_measure,
            "estimated_unit_price": float(it.estimated_unit_price),
            "estimated_unit_price_formatted": format_inr(it.estimated_unit_price),
            "estimated_total": float(it.estimated_total),
            "estimated_subtotal": float(it.estimated_total),
            "estimated_total_formatted": format_inr(it.estimated_total),
            "specifications": it.specifications,
        }
        for it in req.items.all()
    ]
    return {
        "id": req.id,
        "requisition_id": req.requisition_id,
        "title": req.title,
        "requester_name": req.requester_name,
        "requester_user_id": req.requester_user_id,
        "department": req.department,
        "cost_centre": req.cost_centre,
        "requisition_date": str(req.requisition_date or (req.created_at.date() if req.created_at else "")),
        "required_delivery_date": str(req.required_delivery_date),
        "estimated_total_cost": float(req.estimated_total_cost),
        "estimated_total_cost_formatted": format_inr(req.estimated_total_cost),
        "urgency": req.urgency,
        "urgency_priority": req.urgency,
        "is_emergency": bool(req.is_emergency),
        "spending_threshold_note": "Escalated (> ₹1,00,000)" if float(req.estimated_total_cost or 0) > 100000 else "Within Dept HOD Limit",
        "current_step": step_num,
        "current_step_meta": get_step_meta(step_num),
        "status": req.status,
        "items_count": len(items_serialized),
        "items": items_serialized,
        "selected_vendor": serialize_vendor(req.selected_vendor) if req.selected_vendor else None,
        "assigned_officer": (req.assigned_officer.get_full_name() or req.assigned_officer.username) if req.assigned_officer else None,
        "assigned_officer_id": req.assigned_officer_id,
        "assignment_status": req.assignment_status,
        "hod_approval_status": req.hod_approval_status,
        "hod_remarks": req.hod_remarks,
        "hod_decision_date": req.hod_decision_date.strftime("%Y-%m-%d %H:%M") if req.hod_decision_date else None,
        "hod_user": (req.hod_user.get_full_name() or req.hod_user.username) if req.hod_user else None,
        "procurement_approval_status": req.procurement_approval_status,
        "procurement_head_remarks": req.procurement_head_remarks,
        "final_hod_approval_status": req.final_hod_approval_status,
        "final_hod_remarks": req.final_hod_remarks,
        "final_hod_decision_date": req.final_hod_decision_date.strftime("%Y-%m-%d %H:%M") if req.final_hod_decision_date else None,
        "final_hod_user": (req.final_hod_user.get_full_name() or req.final_hod_user.username) if req.final_hod_user else None,
        "po_id": req.procurement_po.id if getattr(req, "procurement_po", None) else None,
        "po_number": req.procurement_po.po_number if getattr(req, "procurement_po", None) else None,
        "po_status": req.procurement_po.status if getattr(req, "procurement_po", None) else None,
        "created_at": req.created_at.strftime("%Y-%m-%d %H:%M") if req.created_at else "",
        "updated_at": req.updated_at.strftime("%Y-%m-%d %H:%M") if req.updated_at else "",
    }


def serialize_requisition_queue_card(req: PurchaseRequisition) -> dict:
    """Lightweight detail serializer for queue list views (avoids loading full GRNs/invoices/audit logs)."""
    data = serialize_requisition_summary(req)
    data["reason_for_purchase"] = req.reason_for_purchase
    data["business_justification"] = req.business_justification
    data["justification"] = req.business_justification
    data["specification_notes"] = req.specification_notes
    data["specifications"] = req.specification_notes
    return data


def serialize_requisition_detail(req: PurchaseRequisition) -> dict:
    data = serialize_requisition_summary(req)
    data["reason_for_purchase"] = req.reason_for_purchase
    data["business_justification"] = req.business_justification
    data["justification"] = req.business_justification
    data["specification_notes"] = req.specification_notes
    data["specifications"] = req.specification_notes

    if hasattr(req, "dept_approval"):
        da = req.dept_approval
        data["dept_approval"] = {
            "id": da.id,
            "department_head": da.department_head,
            "decision": da.decision,
            "is_approved": da.is_approved,
            "comments": da.comments,
            "signed_record_ref": da.signed_record_ref,
            "approved_at": da.approved_at.strftime("%Y-%m-%d %H:%M") if da.approved_at else "",
        }
    else:
        data["dept_approval"] = None

    rfq = req.rfqs.order_by("-id").first()
    data["rfq"] = serialize_rfq(rfq) if rfq else None

    cs = getattr(req, "comparative_statement", None)
    data["comparative_statement"] = serialize_cs(cs) if cs else None

    po = getattr(req, "procurement_po", None)
    data["procurement_po"] = serialize_proc_po(po) if po else None

    data["procurement_grns"] = [serialize_proc_grn(g) for g in req.procurement_grns.all().order_by("-id")]
    data["procurement_invoices"] = [serialize_proc_invoice(inv) for inv in req.procurement_invoices.all().order_by("-id")]
    data["nine_step_summary"] = build_nine_step_status(req)

    data["audit_logs"] = [
        {
            "id": lg.id,
            "step_number": lg.step_number,
            "step_name": lg.step_name,
            "action": lg.action,
            "actor_name": lg.actor_name,
            "actor_role": lg.actor_role,
            "timestamp": lg.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
            "details": lg.details,
        }
        for lg in req.audit_logs.all().order_by("-timestamp")[:30]
    ]
    data["workflow_history"] = [
        {
            "id": h.id,
            "from_step": h.from_step,
            "to_step": h.to_step,
            "from_status": h.from_status,
            "to_status": h.to_status,
            "decision": h.decision,
            "comments": h.comments,
            "actor": h.actor,
            "timestamp": h.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
        }
        for h in req.workflow_history.all().order_by("-timestamp")
    ]
    return data


# -----------------------------------------------------------------------------
# ROLE-BASED DASHBOARD & REPORTS API
# -----------------------------------------------------------------------------
@csrf_exempt
@procurement_access_required
def api_procurement_dashboard(request):
    """
    GET /api/procurement/dashboard/
    Returns comprehensive KPIs + Role-specific KPIs, distribution, and audit trail.
    """
    role = get_user_role(request.user)
    all_reqs = PurchaseRequisition.objects.all()
    if role == "PROCUREMENT_OFFICER":
        scoped_reqs = all_reqs.filter(assigned_officer=request.user)
    elif role == "REQUESTER":
        scoped_reqs = all_reqs.filter(Q(requester_user=request.user) | Q(requester_name__iexact=request.user.get_full_name()))
    else:
        scoped_reqs = all_reqs

    total_reqs = scoped_reqs.count()
    completed_reqs = scoped_reqs.filter(status__in=["Process Complete", "Completed"]).count()
    pending_hod_pr = all_reqs.filter(status__in=["Pending HOD Approval", "Pending Dept Approval"]).count()
    hod_approved_unassigned = all_reqs.filter(hod_approval_status="Approved", assignment_status__in=["Unassigned", "Reassigned"]).count()
    active_rfqs = RFQ.objects.filter(status="Open").count()
    pending_tech = all_reqs.filter(status__in=["Technical Evaluation Pending", "Technical Clarification"]).count()
    pending_comm = all_reqs.filter(status__in=["Commercial Evaluation Pending", "Commercial Clarification"]).count()
    pending_cs = all_reqs.filter(status="Comparative Statement Pending").count()
    pending_proc_appr = all_reqs.filter(status="Procurement Approval Pending").count()
    pending_final_hod = all_reqs.filter(status="Final HOD Approval Pending").count()
    active_pos = ProcurementPO.objects.exclude(status="Cancelled").count()
    grns_count = ProcurementGRN.objects.filter(stock_updated=True).count()
    pending_invoices = ProcurementInvoice.objects.filter(match_status__in=["Pending", "Exception / On Hold"]).count()
    invoice_exceptions = ProcurementInvoice.objects.filter(match_status="Exception / On Hold").count()

    spend_agg = ProcurementPO.objects.exclude(status="Cancelled").aggregate(Sum("total_amount"))
    total_po_spend = float(spend_agg["total_amount__sum"] or 0.0)
    est_agg = scoped_reqs.aggregate(Sum("estimated_total_cost"))
    total_est_spend = float(est_agg["estimated_total_cost__sum"] or 0.0)
    total_value = total_po_spend if total_po_spend > 0 else total_est_spend

    dept_distribution = list(scoped_reqs.values("department").annotate(count=Count("id")).order_by("-count"))
    status_distribution = list(scoped_reqs.values("status").annotate(count=Count("id")).order_by("-count"))

    recent_logs = [
        {
            "id": lg.id,
            "req_id": lg.requisition.requisition_id if lg.requisition else "GLOBAL",
            "req_title": lg.requisition.title if lg.requisition else "",
            "step_number": lg.step_number,
            "step_name": lg.step_name,
            "action": lg.action,
            "actor_name": lg.actor_name,
            "actor_role": lg.actor_role,
            "timestamp": lg.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
            "details": lg.details,
        }
        for lg in ProcurementAuditLog.objects.select_related("requisition").order_by("-timestamp")[:12]
    ]

    unread_notif_count = ProcurementNotification.objects.filter(recipient=request.user, is_read=False).count()

    return JsonResponse({
        "success": True,
        "role": role,
        "unread_notifications": unread_notif_count,
        "kpis": {
            "total_requisitions": total_reqs,
            "completed_requisitions": completed_reqs,
            "pending_approvals": pending_hod_pr + pending_proc_appr + pending_final_hod,
            "pending_hod_pr": pending_hod_pr,
            "hod_approved_prs": all_reqs.filter(hod_approval_status="Approved").count(),
            "unassigned_prs": hod_approved_unassigned,
            "officer_assignments": ProcurementAssignment.objects.filter(assignment_status="Active").count(),
            "active_rfqs": active_rfqs,
            "pending_evaluations": pending_tech + pending_comm,
            "pending_tech_eval": pending_tech,
            "pending_comm_eval": pending_comm,
            "comparative_statements": ComparativeStatement.objects.count(),
            "pending_cs": pending_cs,
            "pending_procurement_approval": pending_proc_appr,
            "pending_final_hod": pending_final_hod,
            "approved_vendors": ProcurementVendor.objects.filter(is_approved=True).count(),
            "active_pos": active_pos,
            "goods_received": grns_count,
            "pending_invoices": pending_invoices,
            "invoice_exceptions": invoice_exceptions,
            "total_invoices": ProcurementInvoice.objects.count(),
            "stock_items_count": StockItem.objects.count(),
            "total_procurement_spend": total_value,
            "total_procurement_spend_formatted": format_inr(total_value),
            # Role-specific metrics
            "my_assigned_prs": all_reqs.filter(assigned_officer=request.user).count(),
            "my_rfqs_to_prepare": all_reqs.filter(assigned_officer=request.user, status="Officer Assigned").count(),
            "my_pending_quotes": RFQ.objects.filter(requisition__assigned_officer=request.user, status="Open").count(),
            "my_draft_prs": scoped_reqs.filter(status="Draft").count(),
        },
        "dept_distribution": dept_distribution,
        "status_distribution": status_distribution,
        "recent_audit_logs": recent_logs,
        "workflow_kpis": compute_procurement_kpis(),
    })


# -----------------------------------------------------------------------------
# BPM FLOWCHART DATA (LIVE DB STATUS + 8 DECISION BRANCHES)
# -----------------------------------------------------------------------------
@csrf_exempt
@procurement_access_required
def api_procurement_flowchart_data(request):
    req_id = request.GET.get("req_id")
    req_obj = None
    if req_id:
        req_obj = PurchaseRequisition.objects.filter(
            Q(id=req_id) if str(req_id).isdigit() else Q(requisition_id=req_id)
        ).first()
    if not req_obj:
        req_obj = PurchaseRequisition.objects.order_by("-id").first()

    current_step_num = STATUS_TO_STEP.get(req_obj.status, req_obj.current_step) if req_obj else None
    req_status = req_obj.status if req_obj else None
    is_error_state = bool(req_status and any(k in req_status for k in ("Rejected", "Disputed", "Exception", "Clarification", "Revision", "Failed", "Mismatch")))

    steps_with_state = []
    for sm in WORKFLOW_STEPS_META:
        s_copy = dict(sm)
        if req_obj:
            if req_status in ("Process Complete", "Completed"):
                s_copy["state"] = "completed"
            elif s_copy["step"] < current_step_num:
                s_copy["state"] = "completed"
            elif s_copy["step"] == current_step_num:
                s_copy["state"] = "rejected_or_disputed" if is_error_state else "in_progress"
            else:
                s_copy["state"] = "pending"
        else:
            s_copy["state"] = "neutral"
        steps_with_state.append(s_copy)

    decision_branches = [
        {"id": "B1", "from_step": 1, "condition": "PR Rejected / Draft Saved", "action": "Return to Requester for revision", "active": req_status in ("Draft", "Clarification Required")},
        {"id": "B2", "from_step": 2, "condition": "HOD Rejected / Clarification", "action": "Return to Requester & notify", "active": req_status in ("HOD Rejected", "Dept Rejected", "Clarification Required")},
        {"id": "B3", "from_step": 6, "condition": "Quotations Not Technically Accepted", "action": "Request Clarification or Reject quote", "active": req_status == "Technical Clarification"},
        {"id": "B4", "from_step": 7, "condition": "Commercial Evaluation Rejected", "action": "Return for clarification or exclude vendor", "active": req_status == "Commercial Clarification"},
        {"id": "B5", "from_step": 9, "condition": "Procurement Approval Rejected", "action": "Return to Procurement Officer for CS review", "active": req_status in ("Procurement Rejected", "Procurement Clarification")},
        {"id": "B6", "from_step": 10, "condition": "Final HOD Vendor Approval Rejected", "action": "Return for vendor reconsideration", "active": req_status in ("Final HOD Rejected", "Final HOD Clarification")},
        {"id": "B7", "from_step": 12, "condition": "GR Mismatch / Damaged Goods", "action": "Inspection hold / vendor dispute (stock unaffected)", "active": req_status == "Delivery Disputed"},
        {"id": "B8", "from_step": 13, "condition": "3-Way Invoice Mismatch", "action": "Mark Exception / On Hold for investigation", "active": req_status == "Invoice Exception"},
    ]

    return JsonResponse({
        "success": True,
        "steps": steps_with_state,
        "decision_branches": decision_branches,
        "requisition": serialize_requisition_summary(req_obj) if req_obj else None,
    })


# -----------------------------------------------------------------------------
def _quote_prefetch():
    return Prefetch(
        "quotations",
        queryset=VendorQuotation.objects.select_related(
            "vendor",
            "rfq",
            "rfq__requisition",
            "technical_evaluation",
            "technical_evaluation__evaluated_by",
            "commercial_evaluation",
            "commercial_evaluation__evaluated_by",
        ).prefetch_related("correction_history", "correction_history__corrected_by"),
    )


def _rfq_quote_prefetch():
    return Prefetch(
        "rfq__quotations",
        queryset=VendorQuotation.objects.select_related(
            "vendor",
            "rfq",
            "rfq__requisition",
            "technical_evaluation",
            "technical_evaluation__evaluated_by",
            "commercial_evaluation",
            "commercial_evaluation__evaluated_by",
        ).prefetch_related("correction_history", "correction_history__corrected_by"),
    )


# MODULE 1: PURCHASE REQUISITIONS (CRUD, DRAFT, SUBMIT, PDF, PAGINATION)
# -----------------------------------------------------------------------------
@csrf_exempt
@procurement_access_required
def api_procurement_requisitions(request):
    role = get_user_role(request.user)
    if request.method == "GET":
        q = request.GET.get("q", "").strip()
        dept = request.GET.get("dept", "").strip()
        status = request.GET.get("status", "").strip()
        priority = request.GET.get("priority", "").strip()
        try:
            page = max(1, int(request.GET.get("page", 1) or 1))
            page_size = min(100, max(5, int(request.GET.get("page_size", 20) or 20)))
        except (ValueError, TypeError):
            page, page_size = 1, 20

        qs = PurchaseRequisition.objects.select_related(
            "selected_vendor", "assigned_officer", "requester_user", "hod_user", "final_hod_user", "procurement_po"
        ).prefetch_related("items").all().order_by("-id")

        # Role scoping
        if role == "PROCUREMENT_OFFICER":
            qs = qs.filter(assigned_officer=request.user)
        elif role == "REQUESTER":
            qs = qs.filter(Q(requester_user=request.user) | Q(requester_name__iexact=request.user.get_full_name()))

        if q:
            qs = qs.filter(
                Q(requisition_id__icontains=q)
                | Q(title__icontains=q)
                | Q(requester_name__icontains=q)
                | Q(cost_centre__icontains=q)
            )
        if dept:
            qs = qs.filter(department=dept)
        if status:
            qs = qs.filter(status=status)
        if priority:
            qs = qs.filter(urgency=priority)

        total_count = qs.count()
        total_pages = max(1, (total_count + page_size - 1) // page_size)
        start = (page - 1) * page_size
        page_qs = qs[start:start + page_size]

        return JsonResponse({
            "success": True,
            "count": total_count,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "requisitions": [serialize_requisition_summary(r) for r in page_qs],
        })

    elif request.method == "POST":
        if role not in ("ADMIN", "REQUESTER"):
            return JsonResponse({"success": False, "error": "Only Requesters or Admins can create Purchase Requisitions."}, status=403)
        try:
            body = _parse_json_body(request)
        except Exception as e:
            return JsonResponse({"success": False, "error": f"Invalid JSON payload: {str(e)}"}, status=400)

        title = (body.get("title") or "").strip()
        if not title:
            return JsonResponse({"success": False, "error": "Requisition Title is required."}, status=400)

        req = execute_step_1_create_requisition(body, request.user)
        msg = f"PR {req.requisition_id} saved as Draft." if req.status == "Draft" else f"PR {req.requisition_id} submitted for HOD approval."
        return JsonResponse({
            "success": True,
            "message": msg,
            "requisition": serialize_requisition_detail(req),
        }, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@procurement_access_required
def api_procurement_requisition_detail(request, pk):
    req = _get_req_by_pk_or_code(pk)
    err = _check_officer_isolation(request, req)
    if err:
        return err

    if request.method == "GET":
        return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})

    elif request.method in ("PUT", "PATCH"):
        role = get_user_role(request.user)
        if role not in ("ADMIN", "REQUESTER"):
            return JsonResponse({"success": False, "error": "Only Requesters or Admins can edit requisitions."}, status=403)
        if role == "REQUESTER" and req.requester_user_id and req.requester_user_id != request.user.id:
            return JsonResponse({"success": False, "error": "You can only edit your own requisitions."}, status=403)
        if req.status not in ("Draft", "Clarification Required", "Revision Required", "HOD Rejected", "Dept Rejected"):
            return JsonResponse({"success": False, "error": f"Cannot edit PR in status '{req.status}'."}, status=400)

        body = _parse_json_body(request)
        with transaction.atomic():
            for field in ("title", "department", "cost_centre", "business_justification", "reason_for_purchase", "specification_notes"):
                if field in body:
                    setattr(req, field, body[field])
            if "urgency" in body:
                req.urgency = body["urgency"]
            if "is_emergency" in body:
                req.is_emergency = bool(body["is_emergency"])
            if "required_delivery_date" in body and body["required_delivery_date"]:
                req.required_delivery_date = body["required_delivery_date"]
            if "items" in body and isinstance(body["items"], list) and body["items"]:
                req.items.all().delete()
                total = Decimal("0.00")
                for it in body["items"]:
                    qty = max(1, int(it.get("quantity", 1)))
                    up = Decimal(str(it.get("estimated_unit_price", 0)))
                    lt = qty * up
                    total += lt
                    RequisitionItem.objects.create(
                        requisition=req,
                        item_name=it.get("item_name") or it.get("product_name") or "Item",
                        category=it.get("category", "Hardware"),
                        quantity=qty,
                        unit_measure=it.get("unit_measure", "Units"),
                        estimated_unit_price=up,
                        estimated_total=lt,
                        specifications=it.get("specifications", ""),
                    )
                req.estimated_total_cost = total
            elif "estimated_total_cost" in body:
                req.estimated_total_cost = Decimal(str(body["estimated_total_cost"]))
            req.save()
        return JsonResponse({"success": True, "message": f"PR {req.requisition_id} updated.", "requisition": serialize_requisition_detail(req)})

    return HttpResponseNotAllowed(["GET", "PUT", "PATCH"])


@csrf_exempt
@role_required("REQUESTER", "ADMIN")
def api_pr_submit(request, pk):
    """POST /api/procurement/requisitions/<id>/submit/ - Submits Draft or Clarification PR to HOD."""
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    req = _get_req_by_pk_or_code(pk)
    if req.status not in ("Draft", "Clarification Required", "Revision Required", "HOD Rejected", "Dept Rejected"):
        return JsonResponse({"success": False, "error": f"PR {req.requisition_id} is already submitted ({req.status})."}, status=400)

    old_status = req.status
    req.status = "Pending HOD Approval"
    req.hod_approval_status = "Pending"
    req.current_step = 2
    req.save()

    actor_name = request.user.get_full_name() or request.user.username
    log_audit(req, 1, "PR Submitted for HOD Approval", actor_name, "Requester", f"Submitted {req.requisition_id} ({format_inr(req.estimated_total_cost)}).")
    record_workflow_transition(req, 1, 2, old_status, "Pending HOD Approval", "Submitted", "Submitted to HOD.", actor_name)
    notify_roles(
        ["HOD"],
        req,
        f"PR Awaiting HOD Approval: {req.requisition_id}",
        f"{actor_name} submitted {req.requisition_id} ({req.title}) for {format_inr(req.estimated_total_cost)}.",
        "PR_SUBMITTED",
        "hod",
        department=req.department,
    )
    return JsonResponse({"success": True, "message": f"PR {req.requisition_id} submitted for HOD Approval.", "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@procurement_access_required
def api_pr_pdf(request, pk):
    req = _get_req_by_pk_or_code(pk)
    err = _check_officer_isolation(request, req)
    if err:
        return err
    pdf_bytes = generate_pr_pdf(req)
    resp = HttpResponse(pdf_bytes, content_type="application/pdf")
    resp["Content-Disposition"] = f'inline; filename="{req.requisition_id}.pdf"'
    return resp


# -----------------------------------------------------------------------------
# MODULE 2: HOD APPROVAL (STAGE 2 - PR APPROVAL)
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("HOD", "ADMIN")
def api_hod_pending(request):
    role = get_user_role(request.user)
    qs = PurchaseRequisition.objects.filter(
        status__in=["Pending HOD Approval", "Pending Dept Approval"],
        hod_approval_status="Pending",
    ).select_related("selected_vendor", "requester_user", "assigned_officer", "procurement_po").prefetch_related("items").order_by("-id")

    dept_filter = (request.GET.get("dept") or "").strip()
    if dept_filter:
        qs = qs.filter(Q(department__iexact=dept_filter) | Q(department="") | Q(procurement_po__isnull=False))

    all_hod = PurchaseRequisition.objects.all()
    if dept_filter:
        all_hod = all_hod.filter(Q(department__iexact=dept_filter) | Q(department="") | Q(procurement_po__isnull=False))

    total_val = qs.aggregate(total=Sum("estimated_total_cost"))["total"] or Decimal("0.00")
    approved_qs = all_hod.filter(hod_approval_status="Approved").select_related("selected_vendor", "requester_user", "assigned_officer", "procurement_po").prefetch_related("items").order_by("-hod_decision_date", "-id")
    rejected_qs = all_hod.filter(hod_approval_status="Rejected").select_related("selected_vendor", "requester_user", "assigned_officer", "procurement_po").prefetch_related("items").order_by("-hod_decision_date", "-id")

    officer_profiles = UserProfile.objects.filter(role="PROCUREMENT_OFFICER", user__is_active=True).select_related("user")
    officers = [
        {
            "id": p.user.id,
            "username": p.user.username,
            "name": p.user.get_full_name() or p.user.username,
            "email": p.user.email,
            "department": p.department,
            "designation": p.designation,
            "active_tasks_count": PurchaseRequisition.objects.filter(assigned_officer=p.user, assignment_status="Assigned").count(),
        }
        for p in officer_profiles
    ]

    return JsonResponse({
        "success": True,
        "stats": {
            "awaiting_count": qs.count(),
            "total_value_under_review": float(total_val),
            "total_value_under_review_formatted": format_inr(total_val),
            "approved_count": approved_qs.count(),
            "rejected_count": rejected_qs.count(),
        },
        "pending_requisitions": [serialize_requisition_summary(r) for r in qs],
        "rejected_requisitions": [serialize_requisition_summary(r) for r in rejected_qs[:30]],
        "officers": officers,
    })


@csrf_exempt
@role_required("HOD", "ADMIN")
def api_hod_approved(request):
    qs = PurchaseRequisition.objects.filter(hod_approval_status="Approved").select_related("selected_vendor", "requester_user", "assigned_officer", "procurement_po").prefetch_related("items").order_by("-hod_decision_date", "-id")
    dept_filter = (request.GET.get("dept") or "").strip()
    if dept_filter:
        qs = qs.filter(Q(department__iexact=dept_filter) | Q(department="") | Q(procurement_po__isnull=False))
    items = [serialize_requisition_summary(r) for r in qs[:50]]
    return JsonResponse({"success": True, "count": len(items), "approved_requisitions": items})


@csrf_exempt
@role_required("HOD", "ADMIN")
def api_hod_approve(request, pk):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    req = _get_req_by_pk_or_code(pk)
    if req.status not in ("Pending HOD Approval", "Pending Dept Approval"):
        return JsonResponse({"success": False, "error": f"PR {req.requisition_id} is not awaiting HOD PR approval (status: {req.status})."}, status=400)

    body = _parse_json_body(request)
    comments = (body.get("comments") or body.get("remarks") or "Approved by Department Head.").strip()
    officer_id = body.get("officer_id")
    priority = (body.get("priority") or req.urgency or "Standard").strip()
    instructions = (body.get("instructions") or comments or "").strip()
    exp_date = body.get("expected_completion_date") or body.get("target_date") or None
    direct_po = bool(body.get("direct_po", False))
    approver_name = request.user.get_full_name() or request.user.username

    assigned_officer = None
    if officer_id:
        assigned_officer = get_object_or_404(User, pk=officer_id)
        if get_user_role(assigned_officer) not in ("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ADMIN"):
            return JsonResponse({"success": False, "error": "Selected user does not belong to the Procurement Team."}, status=400)

    linked_po = getattr(req, "procurement_po", None)

    with transaction.atomic():
        old_status = req.status
        req.hod_approval_status = "Approved"
        req.hod_remarks = comments
        req.hod_decision_date = timezone.now()
        req.hod_user = request.user
        req.urgency = priority

        if linked_po:
            if direct_po:
                req.final_hod_approval_status = "Approved"
                req.final_hod_user = request.user
                req.final_hod_decision_date = timezone.now()
                req.final_hod_remarks = comments
                linked_po.approved_by = request.user
                linked_po.status = "Approved"
            else:
                # Keep provisional PO as Draft until sourcing + Final HOD Vendor Approval completes
                req.final_hod_approval_status = "Pending"
                linked_po.approved_by = None
                linked_po.status = "Draft"
            linked_po.save(update_fields=["approved_by", "status"])

        if assigned_officer:
            req.assigned_officer = assigned_officer
            req.assignment_status = "Assigned"
            req.status = "Officer Assigned"
            req.current_step = 4
        else:
            req.status = "HOD Approved"
            req.current_step = 3
            req.assignment_status = "Unassigned"
        req.save()

        DepartmentApproval.objects.update_or_create(
            requisition=req,
            defaults={
                "department_head": approver_name,
                "approval_limit": Decimal("5000000.00"),
                "is_within_limit": True,
                "decision": "Approved",
                "is_approved": True,
                "comments": comments,
                "signed_record_ref": f"HOD-PR-{req.requisition_id}",
            },
        )
        record_workflow_transition(req, 2, req.current_step, old_status, req.status, "Approved", comments, approver_name)
        log_audit(req, 2, "HOD Approved PR", approver_name, "HOD", f"Approved and forwarded to Procurement Team. Remarks: {comments}")

        if assigned_officer:
            officer_name = assigned_officer.get_full_name() or assigned_officer.username
            ProcurementAssignment.objects.create(
                requisition=req,
                assigned_by=request.user,
                assigned_officer=assigned_officer,
                priority=priority,
                instructions=instructions,
                expected_completion_date=exp_date if exp_date else None,
                assignment_status="Active",
            )
            log_audit(req, 4, "HOD Assigned Procurement Team", approver_name, "HOD", f"Assigned to {officer_name}. Instructions: {instructions}")

    label_ref = f"Purchase Order {linked_po.po_number}" if linked_po else f"PR {req.requisition_id}"
    if assigned_officer:
        officer_name = assigned_officer.get_full_name() or assigned_officer.username
        create_notification(
            [assigned_officer],
            req,
            f"Assigned by HOD: {label_ref}",
            f"HOD {approver_name} approved {label_ref} ({req.title}) and assigned it to you.",
            "OFFICER_ASSIGNED",
            "po" if linked_po else "officer",
        )
        notify_roles(
            ["PROCUREMENT_HEAD"],
            req,
            f"HOD Approved & Assigned: {label_ref}",
            f"HOD {approver_name} approved {label_ref} and assigned {officer_name}.",
            "HOD_PR_APPROVED",
            "head",
        )
        msg = f"{label_ref} approved by HOD and assigned to {officer_name}."
    else:
        notify_roles(
            ["PROCUREMENT_HEAD"],
            req,
            f"HOD Approved & Ready for Team Assignment: {label_ref}",
            f"{label_ref} ({req.title}) approved by HOD {approver_name}. Assign a Procurement Officer.",
            "HOD_PR_APPROVED",
            "head",
        )
        msg = f"PR {req.requisition_id} approved and forwarded to Procurement Team." if not linked_po else f"{label_ref} approved and forwarded to Procurement Team."

    if req.requester_user:
        create_notification([req.requester_user], req, f"Approved by HOD: {label_ref}", f"Your {label_ref} has been approved by HOD.", "HOD_PR_APPROVED", "po" if linked_po else "requisitions")

    return JsonResponse({"success": True, "message": msg, "requisition": serialize_requisition_summary(req)})


@csrf_exempt
@role_required("HOD", "ADMIN")
def api_hod_reject(request, pk):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    req = _get_req_by_pk_or_code(pk)
    if req.status not in ("Pending HOD Approval", "Pending Dept Approval"):
        return JsonResponse({"success": False, "error": f"PR {req.requisition_id} is not awaiting HOD PR approval."}, status=400)

    body = _parse_json_body(request)
    reason = (body.get("reason") or body.get("remarks") or body.get("comments") or "").strip()
    if not reason:
        return JsonResponse({"success": False, "error": "Rejection reason is mandatory."}, status=400)

    approver_name = request.user.get_full_name() or request.user.username
    with transaction.atomic():
        old_status = req.status
        req.hod_approval_status = "Rejected"
        req.hod_remarks = reason
        req.hod_decision_date = timezone.now()
        req.hod_user = request.user
        req.status = "HOD Rejected"
        req.current_step = 2
        req.save()

        linked_po = getattr(req, "procurement_po", None)
        if linked_po:
            linked_po.status = "Cancelled"
            linked_po.save(update_fields=["status"])

        DepartmentApproval.objects.update_or_create(
            requisition=req,
            defaults={"department_head": approver_name, "decision": "Rejected", "is_approved": False, "comments": reason},
        )
        record_workflow_transition(req, 2, 2, old_status, "HOD Rejected", "Rejected", reason, approver_name)
        log_audit(req, 2, "HOD Rejected PR", approver_name, "HOD", f"Rejected PR. Reason: {reason}")

    if req.requester_user:
        create_notification([req.requester_user], req, f"PR Rejected by HOD: {req.requisition_id}", f"Your PR {req.requisition_id} was rejected by HOD: {reason}", "HOD_PR_REJECTED", "requisitions")

    return JsonResponse({"success": True, "message": f"PR {req.requisition_id} rejected.", "requisition": serialize_requisition_summary(req)})


@csrf_exempt
@role_required("HOD", "ADMIN")
def api_hod_clarify(request, pk):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    clarification = (body.get("clarification_notes") or body.get("remarks") or body.get("comments") or "").strip()
    if not clarification:
        return JsonResponse({"success": False, "error": "Clarification remarks are required."}, status=400)

    approver_name = request.user.get_full_name() or request.user.username
    with transaction.atomic():
        old_status = req.status
        req.hod_approval_status = "Clarification"
        req.hod_remarks = clarification
        req.status = "Clarification Required"
        req.current_step = 1
        req.save()
        record_workflow_transition(req, 2, 1, old_status, "Clarification Required", "Clarification Requested", clarification, approver_name)
        log_audit(req, 2, "HOD Requested Clarification", approver_name, "HOD", f"Returned to requester: {clarification}")

    if req.requester_user:
        create_notification([req.requester_user], req, f"Clarification Requested: {req.requisition_id}", f"HOD requested clarification on {req.requisition_id}: {clarification}", "HOD_CLARIFICATION", "requisitions")

    return JsonResponse({"success": True, "message": f"PR {req.requisition_id} returned to requester for clarification.", "requisition": serialize_requisition_summary(req)})


# -----------------------------------------------------------------------------
# MODULE 3: PROCUREMENT TEAM & OFFICER ASSIGNMENT
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("PROCUREMENT_HEAD", "HOD", "ADMIN")
def api_head_approved_prs(request):
    hod_approved = PurchaseRequisition.objects.filter(hod_approval_status="Approved").select_related("assigned_officer", "selected_vendor", "requester_user", "procurement_po").prefetch_related("items")
    unassigned_qs = hod_approved.filter(Q(assigned_officer__isnull=True) | Q(assignment_status__in=["Unassigned", "Reassigned"]))
    assigned_qs = hod_approved.filter(assigned_officer__isnull=False, assignment_status="Assigned")

    return JsonResponse({
        "success": True,
        "stats": {
            "hod_approved_total": hod_approved.count(),
            "unassigned_count": unassigned_qs.count(),
            "assigned_count": assigned_qs.count(),
            "active_rfqs": RFQ.objects.filter(status="Open").count(),
            "completed_rfqs": RFQ.objects.filter(status__in=["Closed", "Awarded"]).count(),
            "comparative_statements": ComparativeStatement.objects.count(),
            "pending_procurement_approval": PurchaseRequisition.objects.filter(status="Procurement Approval Pending").count(),
            "issued_pos": ProcurementPO.objects.count(),
        },
        "awaiting_assignment": [serialize_requisition_summary(r) for r in unassigned_qs.order_by("-id")],
        "assigned_requests": [serialize_requisition_summary(r) for r in assigned_qs.order_by("-id")],
    })


@csrf_exempt
@role_required("PROCUREMENT_HEAD", "ADMIN")
def api_head_assignments(request):
    assignments = ProcurementAssignment.objects.select_related("requisition", "assigned_officer", "assigned_by").all().order_by("-assigned_at")
    results = []
    for a in assignments:
        rfq = a.requisition.rfqs.last()
        results.append({
            "assignment_id": a.id,
            "pr_id": a.requisition.id,
            "pr_number": a.requisition.requisition_id,
            "pr_title": a.requisition.title,
            "requester_name": a.requisition.requester_name,
            "department": a.requisition.department,
            "estimated_amount": float(a.requisition.estimated_total_cost),
            "estimated_amount_formatted": format_inr(a.requisition.estimated_total_cost),
            "assigned_officer_id": a.assigned_officer_id,
            "assigned_officer_name": a.assigned_officer.get_full_name() or a.assigned_officer.username,
            "assigned_officer_email": a.assigned_officer.email,
            "assigned_by": (a.assigned_by.get_full_name() or a.assigned_by.username) if a.assigned_by else "Procurement Head",
            "assigned_date": a.assigned_at.strftime("%Y-%m-%d %H:%M"),
            "priority": a.priority,
            "instructions": a.instructions,
            "expected_completion_date": str(a.expected_completion_date) if a.expected_completion_date else None,
            "assignment_status": a.assignment_status,
            "reassignment_reason": a.reassignment_reason,
            "pr_status": a.requisition.status,
            "current_stage": f"Step {STATUS_TO_STEP.get(a.requisition.status, a.requisition.current_step)}: {a.requisition.status}",
            "rfq_id": rfq.id if rfq else None,
            "rfq_number": rfq.rfq_number if rfq else "Not Started",
            "rfq_status": rfq.rfq_status if rfq else "Not Started",
        })
    return JsonResponse({"success": True, "count": len(results), "assignments": results})


@csrf_exempt
@procurement_access_required
def api_officers_list(request):
    officer_profiles = UserProfile.objects.filter(role="PROCUREMENT_OFFICER", user__is_active=True).select_related("user")
    officers = [
        {
            "id": p.user.id,
            "username": p.user.username,
            "name": p.user.get_full_name() or p.user.username,
            "email": p.user.email,
            "department": p.department,
            "designation": p.designation,
            "active_tasks_count": PurchaseRequisition.objects.filter(assigned_officer=p.user, assignment_status="Assigned").count(),
        }
        for p in officer_profiles
    ]
    return JsonResponse({"success": True, "count": len(officers), "officers": officers})


@csrf_exempt
@role_required("PROCUREMENT_HEAD", "HOD", "ADMIN")
def api_assign_officer(request):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    body = _parse_json_body(request)
    req_id = body.get("requisition_id") or body.get("pr_id")
    officer_id = body.get("officer_id")
    if not req_id or not officer_id:
        return JsonResponse({"success": False, "error": "requisition_id and officer_id are required."}, status=400)

    req = _get_req_by_pk_or_code(req_id)
    if req.hod_approval_status != "Approved":
        return JsonResponse({"success": False, "error": "Cannot assign officer before HOD PR approval."}, status=400)

    officer = get_object_or_404(User, pk=officer_id)
    if get_user_role(officer) not in ("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ADMIN"):
        return JsonResponse({"success": False, "error": "Selected user does not have a Procurement Team role."}, status=400)

    priority = body.get("priority", req.urgency or "Standard")
    instructions = (body.get("instructions") or body.get("notes") or "").strip()
    exp_date = body.get("expected_completion_date") or body.get("target_date") or body.get("target_completion_date")

    with transaction.atomic():
        old_status = req.status
        req.assigned_officer = officer
        req.assignment_status = "Assigned"
        req.urgency = priority
        if req.status in ("HOD Approved", "RFQ In Progress", "Pending Dept Approval"):
            req.status = "Officer Assigned"
            req.current_step = 4
        req.save()

        assignment = ProcurementAssignment.objects.create(
            requisition=req,
            assigned_by=request.user,
            assigned_officer=officer,
            priority=priority,
            instructions=instructions,
            expected_completion_date=exp_date if exp_date else None,
            assignment_status="Active",
        )
        head_name = request.user.get_full_name() or request.user.username
        actor_role_label = "HOD" if get_user_role(request.user) == "HOD" else "Procurement Head"
        officer_name = officer.get_full_name() or officer.username
        log_audit(req, 4, "Assigned to Procurement Officer", head_name, actor_role_label, f"Assigned to {officer_name}. Instructions: {instructions}")
        record_workflow_transition(req, 3, 4, old_status, req.status, "Assigned", f"Assigned to {officer_name}", head_name)

    create_notification([officer], req, f"New PR Assigned: {req.requisition_id}", f"{actor_role_label} assigned {req.requisition_id} ({req.title}) to you. Instructions: {instructions or 'Proceed with procurement.'}", "OFFICER_ASSIGNED", "officer")
    return JsonResponse({"success": True, "message": f"PR {req.requisition_id} assigned to {officer_name}.", "assignment_id": assignment.id, "requisition": serialize_requisition_summary(req)})


@csrf_exempt
@role_required("PROCUREMENT_HEAD", "HOD", "ADMIN")
def api_reassign_officer(request):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    body = _parse_json_body(request)
    req_id = body.get("requisition_id") or body.get("pr_id")
    new_officer_id = body.get("new_officer_id")
    reason = (body.get("reassignment_reason") or body.get("reason") or "").strip()
    if not req_id or not new_officer_id or not reason:
        return JsonResponse({"success": False, "error": "requisition_id, new_officer_id, and reassignment_reason are required."}, status=400)

    req = _get_req_by_pk_or_code(req_id)
    new_officer = get_object_or_404(User, pk=new_officer_id)
    old_officer = req.assigned_officer

    with transaction.atomic():
        ProcurementAssignment.objects.filter(requisition=req, assignment_status="Active").update(assignment_status="Reassigned", reassignment_reason=reason)
        assignment = ProcurementAssignment.objects.create(
            requisition=req,
            assigned_by=request.user,
            assigned_officer=new_officer,
            priority=req.urgency,
            instructions=f"Reassigned from {old_officer.username if old_officer else 'previous officer'}. Reason: {reason}",
            assignment_status="Active",
        )
        req.assigned_officer = new_officer
        req.assignment_status = "Assigned"
        req.save()

        head_name = request.user.get_full_name() or request.user.username
        officer_name = new_officer.get_full_name() or new_officer.username
        log_audit(req, 4, "Reassigned Procurement Officer", head_name, "Procurement Head", f"Reassigned from {old_officer.username if old_officer else 'None'} to {officer_name}. Reason: {reason}")

    create_notification([new_officer], req, f"PR Reassigned to You: {req.requisition_id}", f"Reassigned {req.requisition_id} ({req.title}) to you. Reason: {reason}", "OFFICER_REASSIGNED", "officer")
    return JsonResponse({"success": True, "message": f"PR {req.requisition_id} reassigned to {officer_name}.", "assignment_id": assignment.id, "requisition": serialize_requisition_summary(req)})


# -----------------------------------------------------------------------------
# MODULE 4: OFFICER ASSIGNMENTS, RFQ MANAGEMENT & QUOTATION UPLOAD
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ADMIN")
def api_officer_my_assignments(request):
    role = get_user_role(request.user)
    qs = PurchaseRequisition.objects.filter(hod_approval_status="Approved", assigned_officer__isnull=False).select_related("selected_vendor", "assigned_officer").prefetch_related("items").order_by("-id")
    if role == "PROCUREMENT_OFFICER":
        qs = qs.filter(assigned_officer=request.user)

    items = []
    rfqs_to_prepare = 0
    rfqs_in_progress = 0
    quotes_received = 0
    pending_cs = 0
    for r in qs:
        rfq = r.rfqs.last()
        num_vendors = rfq.invited_vendors.count() if rfq else 0
        quotes_count = rfq.quotations.count() if rfq else 0
        if not rfq:
            rfqs_to_prepare += 1
        elif quotes_count > 0:
            quotes_received += 1
        else:
            rfqs_in_progress += 1
        if r.status == "Comparative Statement Pending":
            pending_cs += 1

        assignment = r.assignments.filter(assignment_status="Active").last()
        items.append({
            "id": r.id,
            "pr_number": r.requisition_id,
            "title": r.title,
            "department": r.department,
            "requester_name": r.requester_name,
            "estimated_budget": float(r.estimated_total_cost),
            "estimated_budget_formatted": format_inr(r.estimated_total_cost),
            "required_date": str(r.required_delivery_date),
            "assigned_date": assignment.assigned_at.strftime("%Y-%m-%d %H:%M") if assignment else "",
            "assigned_officer_name": r.assigned_officer.get_full_name() or r.assigned_officer.username,
            "priority": r.urgency,
            "pr_status": r.status,
            "rfq_id": rfq.id if rfq else None,
            "rfq_number": rfq.rfq_number if rfq else None,
            "rfq_status": rfq.rfq_status if rfq else "Not Started",
            "num_vendors": num_vendors,
            "quotes_count": quotes_count,
            "instructions": assignment.instructions if assignment else "",
            "can_start_rfq": rfq is None,
            "can_prepare_cs": r.status == "Comparative Statement Pending",
            "can_create_po": r.final_hod_approval_status == "Approved" and not hasattr(r, "procurement_po"),
            "items": [
                {
                    "id": it.id,
                    "item_name": it.item_name,
                    "category": it.category,
                    "quantity": it.quantity,
                    "unit_measure": it.unit_measure,
                    "estimated_unit_price_formatted": format_inr(it.estimated_unit_price),
                    "estimated_total_formatted": format_inr(it.estimated_total),
                    "specifications": it.specifications,
                }
                for it in r.items.all()
            ],
        })

    return JsonResponse({
        "success": True,
        "stats": {
            "total_assigned": len(items),
            "rfqs_not_started": rfqs_to_prepare,
            "rfqs_in_progress": rfqs_in_progress,
            "quotations_received": quotes_received,
            "pending_cs": pending_cs,
        },
        "assigned_requisitions": items,
    })


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ADMIN", "REQUESTER", "ACCOUNTANT", "HOD")
def api_rfqs_list_create(request):
    role = get_user_role(request.user)
    if request.method == "GET":
        req_id = request.GET.get("requisition_id")
        qs = RFQ.objects.all().select_related("requisition", "created_by").prefetch_related(
            "invited_vendors__vendor", _quote_prefetch(), "requisition__items"
        ).order_by("-id")
        if role == "PROCUREMENT_OFFICER":
            qs = qs.filter(requisition__assigned_officer=request.user)
        if req_id:
            qs = qs.filter(requisition_id=req_id)
        return JsonResponse({"success": True, "count": qs.count(), "rfqs": [serialize_rfq(r) for r in qs]})

    elif request.method == "POST":
        if role not in ("PROCUREMENT_OFFICER", "ADMIN"):
            return JsonResponse({"success": False, "error": "Only the assigned Procurement Officer or Admin can create RFQs."}, status=403)
        body = _parse_json_body(request)
        req_id = body.get("requisition_id") or body.get("pr_id")
        if not req_id:
            return JsonResponse({"success": False, "error": "requisition_id is required."}, status=400)

        req = _get_req_by_pk_or_code(req_id)
        err = _check_officer_isolation(request, req)
        if err:
            return err
        if req.hod_approval_status != "Approved":
            return JsonResponse({"success": False, "error": "RFQ cannot be created before HOD PR approval."}, status=400)

        explicit_rfq_num = body.get("rfq_number")
        deadline = body.get("submission_deadline") or (timezone.now().date() + datetime.timedelta(days=7))
        if isinstance(deadline, str):
            deadline = deadline.split("T")[0]
            try:
                deadline = datetime.date.fromisoformat(deadline)
            except Exception:
                deadline = timezone.now().date() + datetime.timedelta(days=7)
        req_del_date = body.get("required_delivery_date") or req.required_delivery_date
        if isinstance(req_del_date, str):
            req_del_date = req_del_date.split("T")[0]
            try:
                req_del_date = datetime.date.fromisoformat(req_del_date)
            except Exception:
                req_del_date = None

        sol_type = str(body.get("solicitation_type") or "RFQ").upper().strip()
        if sol_type not in ("RFQ", "RFP", "RFB", "DIRECT"):
            sol_type = "RFQ"
        prefix = f"{sol_type}-2026-"
        rfq = None
        for _ in range(10):
            rfq_num = explicit_rfq_num or next_sequential_code(RFQ, "rfq_number", prefix, width=4)
            try:
                with transaction.atomic():
                    rfq = RFQ.objects.create(
                        requisition=req,
                        rfq_number=rfq_num,
                        solicitation_type=sol_type,
                        title=body.get("title") or f"{sol_type} for {req.title}",
                        created_by=request.user,
                        specifications=body.get("specifications") or req.specification_notes or req.title,
                        delivery_requirements=body.get("delivery_requirements") or f"Deliver to {req.department} by {req_del_date}",
                        delivery_location=body.get("delivery_location", "Main Corporate Facility, Tech Park, Bengaluru"),
                        warranty_requirements=body.get("warranty_requirements", "24 Months Comprehensive On-site OEM Warranty"),
                        delivery_terms=body.get("delivery_terms", "DDP Destination with unloading & inspection"),
                        payment_terms_requested=body.get("payment_terms_requested", "Net 30 Days"),
                        submission_deadline=deadline,
                        required_delivery_date=req_del_date,
                        technical_requirements=body.get("technical_requirements", req.specification_notes or ""),
                        additional_instructions=body.get("additional_instructions", ""),
                        rfq_status="Draft",
                        status="Open",
                    )
                    vendor_ids = body.get("vendor_ids") or body.get("invited_vendors") or []
                    for vid in vendor_ids:
                        vend = ProcurementVendor.objects.filter(pk=vid).first()
                        if vend:
                            RFQVendor.objects.get_or_create(rfq=rfq, vendor=vend, defaults={"invitation_status": "Invited"})

                    req.status = "RFQ In Progress"
                    req.current_step = 5
                    req.save()

                    actor_name = request.user.get_full_name() or request.user.username
                    log_audit(req, 5, "RFQ Created", actor_name, "Procurement Officer", f"Created {rfq.rfq_number} for {len(vendor_ids)} vendor(s).")
                break
            except IntegrityError:
                if explicit_rfq_num:
                    return JsonResponse({"success": False, "error": f"RFQ number '{explicit_rfq_num}' already exists."}, status=400)
        if not rfq:
            return JsonResponse({"success": False, "error": "Could not allocate unique RFQ number."}, status=500)

        notify_roles(["PROCUREMENT_HEAD"], req, f"RFQ Created: {rfq.rfq_number}", f"{actor_name} created {rfq.rfq_number} for {req.requisition_id}.", "RFQ_CREATED", "rfq")
        return JsonResponse({"success": True, "message": f"RFQ {rfq.rfq_number} created.", "rfq": serialize_rfq(rfq)}, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@procurement_access_required
def api_rfq_detail(request, pk):
    rfq = get_object_or_404(RFQ, pk=pk)
    err = _check_officer_isolation(request, rfq.requisition)
    if err:
        return err
    if request.method == "GET":
        return JsonResponse({"success": True, "rfq": serialize_rfq(rfq)})
    elif request.method == "PUT":
        role = get_user_role(request.user)
        if role not in ("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ADMIN"):
            return JsonResponse({"success": False, "error": "Unauthorized to edit RFQ."}, status=403)
        body = _parse_json_body(request)
        for f in ("title", "specifications", "delivery_requirements", "delivery_location", "warranty_requirements", "delivery_terms", "payment_terms_requested", "technical_requirements", "additional_instructions"):
            if f in body:
                setattr(rfq, f, body[f])
        if body.get("submission_deadline"):
            dl = str(body["submission_deadline"])
            rfq.submission_deadline = dl.split("T")[0]
        if body.get("required_delivery_date"):
            rfq.required_delivery_date = body["required_delivery_date"]
        vids = body.get("vendor_ids") or body.get("invited_vendors")
        if isinstance(vids, list):
            for vid in vids:
                vend = ProcurementVendor.objects.filter(pk=vid).first()
                if vend:
                    RFQVendor.objects.get_or_create(rfq=rfq, vendor=vend, defaults={"invitation_status": "Invited"})
        rfq.save()
        return JsonResponse({"success": True, "message": "RFQ updated.", "rfq": serialize_rfq(rfq)})
    return HttpResponseNotAllowed(["GET", "PUT"])


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "ADMIN")
def api_rfq_dispatch(request, pk):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    rfq = get_object_or_404(RFQ, pk=pk)
    err = _check_officer_isolation(request, rfq.requisition)
    if err:
        return err

    rfq.rfq_status = "Sent"
    rfq.dispatched_at = timezone.now()
    rfq.save()
    rfq.invited_vendors.update(invitation_status="Sent", dispatched_at=timezone.now(), response_status="Awaiting Response")

    req = rfq.requisition
    req.status = "RFQ Sent"
    req.current_step = 5
    req.save()

    actor_name = request.user.get_full_name() or request.user.username
    log_audit(req, 5, "RFQ Dispatched to Vendors", actor_name, "Procurement Officer", f"Dispatched {rfq.rfq_number} to {rfq.invited_vendors.count()} vendors.")
    return JsonResponse({"success": True, "message": f"RFQ {rfq.rfq_number} sent to selected vendors.", "rfq": serialize_rfq(rfq)})


@csrf_exempt
@role_required("PROCUREMENT_HEAD", "ADMIN")
def api_rfq_allow_late_submission(request, pk):
    """Allows authorized Procurement Head / Admin to permit late quotation submission past deadline."""
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    rfq = get_object_or_404(RFQ, pk=pk)
    body = _parse_json_body(request)
    reason = (body.get("reason") or "Authorized deadline extension by Procurement Head").strip()
    new_deadline = body.get("new_deadline")

    rfq.allow_late_submission = True
    rfq.late_submission_approved_by = request.user
    rfq.late_submission_reason = reason
    if new_deadline:
        rfq.submission_deadline = new_deadline
    rfq.save()

    actor_name = request.user.get_full_name() or request.user.username
    log_audit(rfq.requisition, 5, "Late Quotation Submission Permitted", actor_name, "Procurement Head", f"Allowed late quotes for {rfq.rfq_number}. Reason: {reason}")
    return JsonResponse({"success": True, "message": f"Late quotation submission permitted for {rfq.rfq_number}.", "rfq": serialize_rfq(rfq)})


@csrf_exempt
@procurement_access_required
def api_rfq_pdf(request, pk):
    rfq = get_object_or_404(RFQ, pk=pk)
    err = _check_officer_isolation(request, rfq.requisition)
    if err:
        return err
    pdf_bytes = generate_rfq_pdf(rfq)
    resp = HttpResponse(pdf_bytes, content_type="application/pdf")
    resp["Content-Disposition"] = f'inline; filename="{rfq.rfq_number}.pdf"'
    return resp


@csrf_exempt
@procurement_access_required
def api_rfq_quotations(request, pk):
    rfq = get_object_or_404(RFQ, pk=pk)
    err = _check_officer_isolation(request, rfq.requisition)
    if err:
        return err

    if request.method == "GET":
        quotes = rfq.quotations.all().select_related("vendor")
        return JsonResponse({"success": True, "count": quotes.count(), "quotations": [serialize_quotation(q) for q in quotes]})

    elif request.method == "POST":
        role = get_user_role(request.user)
        if role not in ("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ADMIN"):
            return JsonResponse({"success": False, "error": "Only authorized Procurement users can upload vendor quotations."}, status=403)

        # Deadline enforcement!
        today = timezone.now().date()
        if rfq.submission_deadline and today > rfq.submission_deadline and not rfq.allow_late_submission:
            return JsonResponse({
                "success": False,
                "error": f"Quotation submission deadline ({rfq.submission_deadline}) has passed. An authorized Procurement Head or Admin must permit late submission before uploading.",
                "code": "DEADLINE_PASSED",
            }, status=400)

        body = _parse_json_body(request)
        vendor_id = body.get("vendor_id")
        if not vendor_id:
            return JsonResponse({"success": False, "error": "vendor_id is required."}, status=400)
        vendor = get_object_or_404(ProcurementVendor, pk=vendor_id)

        explicit_quote_num = (body.get("quote_number") or body.get("quote_reference_number") or "").strip()

        try:
            qty = int(body.get("quoted_quantity") or sum(it.quantity for it in rfq.requisition.items.all()) or 1)
            if qty <= 0:
                return JsonResponse({"success": False, "error": "Quoted quantity must be greater than zero."}, status=400)
            unit_price = Decimal(str(body.get("unit_price") or 0))
            gross_amt = Decimal(str(body.get("gross_amount") or body.get("base_amount") or (unit_price * Decimal(qty))))
            if unit_price == 0 and gross_amt > 0:
                unit_price = (gross_amt / Decimal(max(1, qty))).quantize(Decimal("0.01"))
            disc = Decimal(str(body.get("discount_amount") or 0))
            gst_pct = Decimal(str(body.get("gst_percentage") or 18))
            taxable = max(Decimal("0.00"), gross_amt - disc)
            gst_amt = Decimal(str(body.get("gst_amount") or (taxable * gst_pct / Decimal("100")).quantize(Decimal("0.01"))))
            other_taxes = Decimal(str(body.get("other_taxes") or 0))
            freight = Decimal(str(body.get("delivery_charges") or body.get("freight_charges") or 0))
            install = Decimal(str(body.get("installation_charges") or 0))
            other_ch = Decimal(str(body.get("other_charges") or 0))
            landed_cost = max(Decimal("0.00"), taxable + gst_amt + other_taxes + freight + install + other_ch)
            lead_days = int(body.get("delivery_lead_time_days") or 14)
            warranty_m = int(body.get("warranty_months") or 24)
            if min(unit_price, gross_amt, disc, gst_pct, gst_amt, other_taxes, freight, install, other_ch) < 0:
                return JsonResponse({"success": False, "error": "Monetary amounts cannot be negative."}, status=400)
        except (ValueError, TypeError, InvalidOperation):
            return JsonResponse({"success": False, "error": "Invalid numeric values for quantity, price, tax, or lead time."}, status=400)

        uploaded_file = request.FILES.get("quotation_file") if hasattr(request, "FILES") else None

        quote = None
        for attempt in range(10):
            if explicit_quote_num:
                quote_num = explicit_quote_num
            else:
                q_cnt = rfq.quotations.count() + 1 + attempt
                while rfq.quotations.filter(quote_number=f"QT-{vendor.vendor_code}-{q_cnt}").exists():
                    q_cnt += 1
                quote_num = f"QT-{vendor.vendor_code}-{q_cnt}"
            doc_name = (body.get("quote_doc_name") or (uploaded_file.name if uploaded_file else f"Quotation_{quote_num}.pdf")).strip()

            try:
                with transaction.atomic():
                    quote = VendorQuotation.objects.create(
                        rfq=rfq,
                        vendor=vendor,
                        quote_number=quote_num,
                        quotation_date=body.get("quotation_date") or datetime.date.today(),
                        quotation_file=uploaded_file,
                        offered_specifications=body.get("offered_specifications") or body.get("technical_compliance_notes") or "",
                        brand_model=body.get("brand_model", ""),
                        certifications=body.get("certifications", "ISO 9001 / OEM Certified"),
                        quoted_quantity=qty,
                        unit_price=unit_price,
                        gross_amount=gross_amt,
                        total_quote_price=landed_cost,
                        gst_percentage=gst_pct,
                        gst_amount=gst_amt,
                        other_taxes=other_taxes,
                        discount_amount=disc,
                        delivery_charges=freight,
                        installation_charges=install,
                        other_charges=other_ch,
                        total_landed_cost=landed_cost,
                        valid_until=body.get("valid_until") or (datetime.date.today() + datetime.timedelta(days=30)),
                        delivery_lead_time_days=lead_days,
                        warranty_months=warranty_m,
                        payment_terms=body.get("payment_terms") or body.get("payment_terms_offered") or "Net 30 Days",
                        quality_compliance_rating=body.get("quality_compliance_rating", "A (Compliant)"),
                        support_sla=body.get("support_sla", "24/7 Enterprise Support"),
                        quote_doc_name=doc_name,
                        attached_pdf_name=doc_name,
                        technical_status="Pending",
                        commercial_status="Pending",
                        submitted_by=request.user,
                    )

                    RFQVendor.objects.get_or_create(rfq=rfq, vendor=vendor)
                    RFQVendor.objects.filter(rfq=rfq, vendor=vendor).update(invitation_status="Quoted", response_status="Quotation Submitted")

                    invited_count = rfq.invited_vendors.count()
                    quotes_count = rfq.quotations.count()
                    rfq.rfq_status = "Responses Completed" if (invited_count > 0 and quotes_count >= invited_count) else "Partially Received"
                    rfq.save()

                    req = rfq.requisition
                    req.status = "Technical Evaluation Pending"
                    req.current_step = 6
                    req.save()

                    actor_name = request.user.get_full_name() or request.user.username
                    log_audit(req, 5, "Vendor Quotation Uploaded", actor_name, "Procurement Officer", f"Uploaded quote {quote.quote_number} from {vendor.name} ({format_inr(landed_cost)}). Forwarded to Requester for Technical Evaluation.")
                break
            except IntegrityError:
                if explicit_quote_num:
                    return JsonResponse({"success": False, "error": f"Quote number '{explicit_quote_num}' already exists on this RFQ."}, status=400)
        if not quote:
            return JsonResponse({"success": False, "error": "Could not allocate unique quotation number."}, status=500)

        # Notify Requester for Technical Evaluation
        if req.requester_user:
            create_notification([req.requester_user], req, f"Technical Evaluation Pending: {req.requisition_id}", f"Vendor quotation {quote.quote_number} from {vendor.name} uploaded for {req.requisition_id}. Please perform technical evaluation.", "TECH_EVAL_PENDING", "techeval")
        else:
            notify_roles(["REQUESTER"], req, f"Technical Evaluation Pending: {req.requisition_id}", f"Vendor quotation {quote.quote_number} uploaded for {req.requisition_id}.", "TECH_EVAL_PENDING", "techeval", department=req.department)

        return JsonResponse({"success": True, "message": f"Quotation {quote.quote_number} uploaded and forwarded for Technical Evaluation.", "quotation": serialize_quotation(quote)}, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@procurement_access_required
def api_quotation_file_download(request, pk):
    q = get_object_or_404(VendorQuotation, pk=pk)
    err = _check_officer_isolation(request, q.rfq.requisition)
    if err:
        return err
    if not q.quotation_file:
        return JsonResponse({"success": False, "error": "No PDF file attached to this quotation."}, status=404)
    fname = q.quote_doc_name or q.quotation_file.name.split("/")[-1]
    resp = FileResponse(q.quotation_file.open("rb"))
    resp["Content-Disposition"] = f'inline; filename="{fname}"'
    return resp


@csrf_exempt
@role_required("ACCOUNTANT", "PROCUREMENT_OFFICER", "ADMIN")
def api_quotation_correct(request, pk):
    """
    POST /api/procurement/quotations/<id>/correct/
    Records an authorized correction to a vendor quotation while maintaining full correction history.
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    q = get_object_or_404(VendorQuotation, pk=pk)
    err = _check_officer_isolation(request, q.rfq.requisition)
    if err:
        return err
    body = _parse_json_body(request)
    reason = (body.get("reason") or "").strip()
    if not reason:
        return JsonResponse({"success": False, "error": "Correction reason is mandatory to maintain audit history."}, status=400)

    track_fields = ["gross_amount", "discount_amount", "gst_percentage", "gst_amount", "other_taxes", "delivery_charges", "installation_charges", "other_charges", "payment_terms", "delivery_lead_time_days", "warranty_months"]
    changes = []
    with transaction.atomic():
        for f in track_fields:
            if f in body and body[f] is not None and str(body[f]) != "":
                old_val = str(getattr(q, f))
                new_val_raw = body[f]
                if f in ("gross_amount", "discount_amount", "gst_percentage", "gst_amount", "other_taxes", "delivery_charges", "installation_charges", "other_charges"):
                    new_typed = Decimal(str(new_val_raw))
                elif f in ("delivery_lead_time_days", "warranty_months"):
                    new_typed = int(new_val_raw)
                else:
                    new_typed = str(new_val_raw)
                if str(new_typed) != old_val:
                    QuotationCorrectionHistory.objects.create(
                        quotation=q,
                        corrected_by=request.user,
                        field_changed=f,
                        old_value=old_val,
                        new_value=str(new_typed),
                        reason=reason,
                    )
                    setattr(q, f, new_typed)
                    changes.append(f)

        taxable = max(Decimal("0.00"), (q.gross_amount or q.unit_price) - (q.discount_amount or 0))
        if "gst_amount" not in body:
            q.gst_amount = (taxable * (q.gst_percentage or Decimal("18")) / Decimal("100")).quantize(Decimal("0.01"))
        q.total_landed_cost = max(Decimal("0.00"), taxable + (q.gst_amount or 0) + (q.other_taxes or 0) + (q.delivery_charges or 0) + (q.installation_charges or 0) + (q.other_charges or 0))
        q.total_quote_price = q.total_landed_cost
        q.save()

        actor_name = request.user.get_full_name() or request.user.username
        log_audit(q.rfq.requisition, 7, "Quotation Correction Logged", actor_name, get_user_role(request.user), f"Corrected fields {changes} on {q.quote_number}. Reason: {reason}")

    return JsonResponse({"success": True, "message": "Quotation correction recorded with audit history.", "quotation": serialize_quotation(q)})


# -----------------------------------------------------------------------------
# MODULE 5: TECHNICAL EVALUATION (RESPONSIBLE: REQUESTER)
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("REQUESTER", "ADMIN", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER")
def api_technical_eval_queue(request):
    role = get_user_role(request.user)
    qs = PurchaseRequisition.objects.filter(
        rfqs__quotations__isnull=False
    ).distinct().select_related(
        "selected_vendor", "assigned_officer", "requester_user", "hod_user", "final_hod_user", "procurement_po"
    ).prefetch_related(
        "items",
        Prefetch("rfqs", queryset=RFQ.objects.select_related("requisition").prefetch_related(_quote_prefetch()).order_by("-id")),
    ).order_by("-id")

    if role == "REQUESTER":
        qs = qs.filter(Q(requester_user=request.user) | Q(requester_name__iexact=request.user.get_full_name()))
    elif role == "PROCUREMENT_OFFICER":
        qs = qs.filter(assigned_officer=request.user)

    items = []
    for r in qs:
        rfqs_list = list(r.rfqs.all())
        rfq = rfqs_list[0] if rfqs_list else None
        quotes = [serialize_quotation(q) for q in rfq.quotations.all()] if rfq else []
        items.append({
            "requisition": serialize_requisition_queue_card(r),
            "rfq_number": rfq.rfq_number if rfq else "",
            "quotations": quotes,
        })
    return JsonResponse({"success": True, "count": len(items), "items": items})


@csrf_exempt
@role_required("REQUESTER", "ADMIN")
def api_submit_technical_evaluation(request, pk):
    """
    POST /api/procurement/requisitions/<id>/technical-eval/
    Body: {
      "evaluations": [
        {
          "quotation_id": 1,
          "spec_compliance": "Compliant",
          "quality_rating": "High",
          "brand_model_verified": true,
          "performance_rating": "Meets SLA",
          "warranty_compliance": true,
          "certifications_verified": true,
          "other_requirements_met": true,
          "decision": "Technically Accepted" | "Technically Rejected" | "Clarification Required",
          "remarks": "Mandatory remarks...",
          "is_reevaluation": false
        }
      ],
      "finalize": true
    }
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    req = _get_req_by_pk_or_code(pk)
    role = get_user_role(request.user)
    if role == "REQUESTER" and req.requester_user_id and req.requester_user_id != request.user.id:
        creator_role = get_user_role(req.requester_user)
        if creator_role == "REQUESTER":
            return JsonResponse({"success": False, "error": "Only the original requester of this PR can perform Technical Evaluation."}, status=403)

    rfq = req.rfqs.order_by("-id").first()
    if not rfq or not rfq.quotations.exists():
        return JsonResponse({"success": False, "error": "No vendor quotations available for technical evaluation."}, status=400)

    body = _parse_json_body(request)
    evals = body.get("evaluations", [])
    if not evals:
        return JsonResponse({"success": False, "error": "At least one quotation evaluation is required."}, status=400)

    actor_name = request.user.get_full_name() or request.user.username
    with transaction.atomic():
        for ev in evals:
            qid = ev.get("quotation_id")
            q = get_object_or_404(VendorQuotation, pk=qid, rfq=rfq)
            decision = ev.get("decision", "Technically Accepted")
            remarks = (ev.get("remarks") or "").strip()
            if not remarks:
                return JsonResponse({"success": False, "error": f"Technical evaluation remarks are mandatory for {q.vendor.name}."}, status=400)
            if decision not in ("Technically Accepted", "Technically Rejected", "Clarification Required"):
                return JsonResponse({"success": False, "error": f"Invalid decision '{decision}'."}, status=400)

            is_reeval = bool(ev.get("is_reevaluation", False) or q.technical_status == "Technically Rejected")
            TechnicalEvaluation.objects.update_or_create(
                quotation=q,
                defaults={
                    "requisition": req,
                    "evaluated_by": request.user,
                    "spec_compliance": ev.get("spec_compliance", "Compliant"),
                    "quality_rating": ev.get("quality_rating", "High"),
                    "brand_model_verified": bool(ev.get("brand_model_verified", True)),
                    "performance_rating": ev.get("performance_rating", "Meets SLA"),
                    "warranty_compliance": bool(ev.get("warranty_compliance", True)),
                    "certifications_verified": bool(ev.get("certifications_verified", True)),
                    "other_requirements_met": bool(ev.get("other_requirements_met", True)),
                    "decision": decision,
                    "remarks": remarks,
                    "is_reevaluation": is_reeval,
                },
            )
            q.technical_status = decision
            if decision == "Technically Rejected":
                q.commercial_status = "Pending"
            q.save()

        accepted_count = rfq.quotations.filter(technical_status="Technically Accepted").count()
        clarify_count = rfq.quotations.filter(technical_status="Clarification Required").count()
        old_status = req.status

        if accepted_count > 0:
            req.status = "Commercial Evaluation Pending"
            req.current_step = 7
            req.save()
            record_workflow_transition(req, 6, 7, old_status, "Commercial Evaluation Pending", "Technically Accepted", f"{accepted_count} quote(s) passed technical evaluation.", actor_name)
            log_audit(req, 6, "Technical Evaluation Completed", actor_name, "Requester", f"{accepted_count} quote(s) Technically Accepted -> forwarded to Accountant.")
            notify_roles(["ACCOUNTANT", "FINANCE"], req, f"Commercial Evaluation Pending: {req.requisition_id}", f"{accepted_count} technically approved quotation(s) ready for commercial evaluation.", "COMM_EVAL_PENDING", "commeval")
        else:
            req.status = "Technical Clarification"
            req.current_step = 6
            req.save()
            record_workflow_transition(req, 6, 6, old_status, "Technical Clarification", "Clarification/Rejected", "No quotations technically accepted.", actor_name)
            log_audit(req, 6, "Technical Evaluation Returned", actor_name, "Requester", "No quotes technically accepted; clarification/re-bid needed.")
            if req.assigned_officer:
                create_notification([req.assigned_officer], req, f"Technical Clarification Needed: {req.requisition_id}", f"Requester flagged technical issues/clarifications on quotations for {req.requisition_id}.", "TECH_CLARIFICATION", "rfq")

    return JsonResponse({
        "success": True,
        "message": f"Technical evaluation saved ({accepted_count} Technically Accepted).",
        "requisition": serialize_requisition_detail(req),
    })


# -----------------------------------------------------------------------------
# MODULE 6: COMMERCIAL EVALUATION (RESPONSIBLE: ACCOUNTANT)
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("ACCOUNTANT", "ADMIN", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER")
def api_commercial_eval_queue(request):
    role = get_user_role(request.user)
    qs = PurchaseRequisition.objects.filter(
        rfqs__quotations__technical_status="Technically Accepted"
    ).distinct().select_related(
        "selected_vendor", "assigned_officer", "requester_user", "hod_user", "final_hod_user", "procurement_po"
    ).prefetch_related(
        "items",
        Prefetch("rfqs", queryset=RFQ.objects.select_related("requisition").prefetch_related(_quote_prefetch()).order_by("-id")),
    ).order_by("-id")

    if role == "PROCUREMENT_OFFICER":
        qs = qs.filter(assigned_officer=request.user)

    items = []
    for r in qs:
        rfqs_list = list(r.rfqs.all())
        rfq = rfqs_list[0] if rfqs_list else None
        # ONLY technically accepted quotations proceed to commercial evaluation!
        tech_accepted_quotes = [
            serialize_quotation(q) for q in rfq.quotations.all() if q.technical_status == "Technically Accepted"
        ] if rfq else []
        items.append({
            "requisition": serialize_requisition_queue_card(r),
            "rfq_number": rfq.rfq_number if rfq else "",
            "quotations": tech_accepted_quotes,
        })
    return JsonResponse({"success": True, "count": len(items), "items": items})


@csrf_exempt
@role_required("ACCOUNTANT", "ADMIN")
def api_submit_commercial_evaluation(request, pk):
    """
    POST /api/procurement/requisitions/<id>/commercial-eval/
    Accountant evaluates ONLY Technically Accepted quotations.
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    req = _get_req_by_pk_or_code(pk)
    rfq = req.rfqs.order_by("-id").first()
    if not rfq:
        return JsonResponse({"success": False, "error": "No RFQ found for this requisition."}, status=400)

    body = _parse_json_body(request)
    evals = body.get("evaluations", [])
    if not evals:
        return JsonResponse({"success": False, "error": "Commercial evaluation entries are required."}, status=400)

    actor_name = request.user.get_full_name() or request.user.username
    with transaction.atomic():
        for ev in evals:
            qid = ev.get("quotation_id")
            q = get_object_or_404(VendorQuotation, pk=qid, rfq=rfq)
            if q.technical_status != "Technically Accepted":
                return JsonResponse({
                    "success": False,
                    "error": f"Quotation {q.quote_number} ({q.vendor.name}) is '{q.technical_status}' and cannot proceed to Commercial Evaluation without technical acceptance.",
                }, status=400)

            decision = ev.get("decision", "Commercially Accepted")
            remarks = (ev.get("remarks") or "").strip()
            if not remarks:
                return JsonResponse({"success": False, "error": f"Commercial remarks are mandatory for {q.vendor.name}."}, status=400)

            basic_price = q.unit_price
            qty = q.quoted_quantity or 1
            gross = q.gross_amount or (basic_price * Decimal(qty))
            disc = q.discount_amount or Decimal("0.00")
            gst = q.gst_amount or Decimal("0.00")
            other_tax = q.other_taxes or Decimal("0.00")
            freight = q.delivery_charges or Decimal("0.00")
            install = q.installation_charges or Decimal("0.00")
            other_ch = q.other_charges or Decimal("0.00")
            landed = max(Decimal("0.00"), gross - disc + gst + other_tax + freight + install + other_ch)

            CommercialEvaluation.objects.update_or_create(
                quotation=q,
                defaults={
                    "requisition": req,
                    "evaluated_by": request.user,
                    "basic_price": basic_price,
                    "quantity": qty,
                    "gross_amount": gross,
                    "discount_amount": disc,
                    "gst_amount": gst,
                    "other_taxes": other_tax,
                    "freight_charges": freight,
                    "installation_charges": install,
                    "other_charges": other_ch,
                    "final_landed_cost": landed,
                    "calculations_verified": bool(ev.get("calculations_verified", True)),
                    "payment_terms_acceptable": bool(ev.get("payment_terms_acceptable", True)),
                    "delivery_period_acceptable": bool(ev.get("delivery_period_acceptable", True)),
                    "warranty_terms_acceptable": bool(ev.get("warranty_terms_acceptable", True)),
                    "decision": decision,
                    "remarks": remarks,
                },
            )
            q.commercial_status = decision
            q.total_landed_cost = landed
            q.total_quote_price = landed
            q.save()

        comm_accepted = rfq.quotations.filter(technical_status="Technically Accepted", commercial_status="Commercially Accepted").count()
        old_status = req.status
        if comm_accepted > 0:
            req.status = "Comparative Statement Pending"
            req.current_step = 8
            req.save()
            record_workflow_transition(req, 7, 8, old_status, "Comparative Statement Pending", "Commercially Accepted", f"{comm_accepted} quote(s) commercially verified.", actor_name)
            log_audit(req, 7, "Commercial Evaluation Completed", actor_name, "Accountant", f"{comm_accepted} offer(s) Commercially Accepted. Ready for Comparative Statement.")
            if req.assigned_officer:
                create_notification([req.assigned_officer], req, f"Prepare Comparative Statement: {req.requisition_id}", f"Commercial evaluation completed for {req.requisition_id}. Prepare Comparative Statement (CS).", "CS_READY", "cs")
        else:
            req.status = "Commercial Clarification"
            req.current_step = 7
            req.save()
            record_workflow_transition(req, 7, 7, old_status, "Commercial Clarification", "Clarification/Rejected", "No offers commercially accepted.", actor_name)
            log_audit(req, 7, "Commercial Evaluation Returned", actor_name, "Accountant", "No offers commercially accepted; clarification needed.")
            if req.assigned_officer:
                create_notification([req.assigned_officer], req, f"Commercial Clarification Needed: {req.requisition_id}", f"Accountant rejected/flagged commercial terms for {req.requisition_id}.", "COMM_CLARIFICATION", "rfq")

    return JsonResponse({
        "success": True,
        "message": f"Commercial evaluation saved ({comm_accepted} Commercially Accepted).",
        "requisition": serialize_requisition_detail(req),
    })


# -----------------------------------------------------------------------------
# MODULE 7: COMPARATIVE STATEMENT (CS)
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT", "ADMIN")
def api_comparative_statements_list(request):
    role = get_user_role(request.user)
    # Show both already-created CS and PRs ready for CS preparation
    cs_qs = ComparativeStatement.objects.select_related(
        "requisition", "rfq", "recommended_vendor", "lowest_landed_vendor", "prepared_by", "procurement_head_user", "final_hod_user"
    ).prefetch_related("requisition__items", _rfq_quote_prefetch()).all().order_by("-prepared_at")
    ready_qs = PurchaseRequisition.objects.filter(status="Comparative Statement Pending").select_related(
        "selected_vendor", "assigned_officer", "requester_user", "hod_user", "final_hod_user", "procurement_po"
    ).prefetch_related("items").order_by("-id")

    if role == "PROCUREMENT_OFFICER":
        cs_qs = cs_qs.filter(requisition__assigned_officer=request.user)
        ready_qs = ready_qs.filter(assigned_officer=request.user)

    return JsonResponse({
        "success": True,
        "comparative_statements": [serialize_cs(cs) for cs in cs_qs],
        "ready_for_cs": [serialize_requisition_queue_card(r) for r in ready_qs],
    })


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "ADMIN")
def api_create_comparative_statement(request, pk):
    """
    POST /api/procurement/requisitions/<id>/comparative-statement/
    Prepares/updates Comparative Statement (CS), allows selecting ANY compliant vendor
    with mandatory justification (does NOT auto-pick lowest price), forwards to Procurement Head.
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    req = _get_req_by_pk_or_code(pk)
    err = _check_officer_isolation(request, req)
    if err:
        return err

    rfq = req.rfqs.order_by("-id").first()
    if not rfq:
        return JsonResponse({"success": False, "error": "No RFQ linked to this PR."}, status=400)

    compliant_quotes = list(rfq.quotations.filter(technical_status="Technically Accepted", commercial_status="Commercially Accepted").select_related("vendor"))
    if not compliant_quotes:
        return JsonResponse({"success": False, "error": "Comparative Statement requires at least one Technically and Commercially Accepted quotation."}, status=400)

    body = _parse_json_body(request)
    rec_vendor_id = body.get("recommended_vendor_id")
    justification = (body.get("selection_justification") or "").strip()
    comp_notes = (body.get("comparison_notes") or "").strip()

    if not rec_vendor_id:
        return JsonResponse({"success": False, "error": "recommended_vendor_id is required."}, status=400)
    if not justification:
        return JsonResponse({"success": False, "error": "Vendor selection justification is mandatory."}, status=400)

    rec_quote = rfq.quotations.filter(vendor_id=rec_vendor_id, technical_status="Technically Accepted", commercial_status="Commercially Accepted").first()
    if not rec_quote:
        return JsonResponse({"success": False, "error": "Recommended vendor must have a Technically and Commercially Accepted quotation."}, status=400)

    lowest_quote = min(compliant_quotes, key=lambda q: q.total_landed_cost or q.total_quote_price)
    actor_name = request.user.get_full_name() or request.user.username

    with transaction.atomic():
        rfq.quotations.update(is_selected=False)
        rec_quote.is_selected = True
        rec_quote.selection_justification = justification
        rec_quote.save()

        explicit_cs = body.get("cs_number")
        existing_cs = getattr(req, "comparative_statement", None)
        cs = None
        for _ in range(10):
            if explicit_cs:
                cs_num = explicit_cs
            elif existing_cs:
                cs_num = existing_cs.cs_number
            else:
                cs_num = next_sequential_code(ComparativeStatement, "cs_number", "CS-2026-", width=4)
            try:
                with transaction.atomic():
                    cs, _ = ComparativeStatement.objects.update_or_create(
                        requisition=req,
                        defaults={
                            "cs_number": cs_num,
                            "rfq": rfq,
                            "recommended_vendor": rec_quote.vendor,
                            "recommended_quotation": rec_quote,
                            "lowest_landed_vendor": lowest_quote.vendor,
                            "lowest_landed_cost": lowest_quote.total_landed_cost or lowest_quote.total_quote_price,
                            "recommended_landed_cost": rec_quote.total_landed_cost or rec_quote.total_quote_price,
                            "selection_justification": justification,
                            "comparison_notes": comp_notes,
                            "prepared_by": request.user,
                            "procurement_head_status": "Pending",
                            "final_hod_status": "Pending",
                        },
                    )
                break
            except IntegrityError:
                if explicit_cs or existing_cs:
                    return JsonResponse({"success": False, "error": f"CS number '{cs_num}' already exists."}, status=400)
        if not cs:
            return JsonResponse({"success": False, "error": "Could not allocate unique CS number."}, status=500)

        old_status = req.status
        req.selected_vendor = rec_quote.vendor
        req.procurement_approval_status = "Pending"
        req.final_hod_approval_status = "Pending"
        req.status = "Procurement Approval Pending"
        req.current_step = 9
        req.save()

        record_workflow_transition(req, 8, 9, old_status, "Procurement Approval Pending", "CS Submitted", justification, actor_name)
        log_audit(req, 8, "Comparative Statement Prepared", actor_name, "Procurement Officer", f"CS {cs.cs_number} recommended {rec_quote.vendor.name} ({format_inr(cs.recommended_landed_cost)}). Forwarded to Procurement Head.")

    notify_roles(["PROCUREMENT_HEAD"], req, f"Procurement Approval Pending: {cs.cs_number}", f"CS {cs.cs_number} for {req.requisition_id} recommends {rec_quote.vendor.name} ({format_inr(cs.recommended_landed_cost)}).", "PROCUREMENT_APPROVAL_PENDING", "procapproval")
    return JsonResponse({"success": True, "message": f"Comparative Statement {cs.cs_number} submitted for Procurement Approval.", "comparative_statement": serialize_cs(cs)})


@csrf_exempt
@procurement_access_required
def api_cs_pdf(request, pk):
    cs = get_object_or_404(ComparativeStatement, pk=pk)
    err = _check_officer_isolation(request, cs.requisition)
    if err:
        return err
    pdf_bytes = generate_cs_pdf(cs)
    resp = HttpResponse(pdf_bytes, content_type="application/pdf")
    resp["Content-Disposition"] = f'inline; filename="{cs.cs_number}.pdf"'
    return resp


# -----------------------------------------------------------------------------
# MODULE 8: PROCUREMENT APPROVAL (RESPONSIBLE: PROCUREMENT HEAD)
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("PROCUREMENT_HEAD", "ADMIN")
def api_procurement_approval_queue(request):
    pending_cs = ComparativeStatement.objects.filter(
        requisition__status="Procurement Approval Pending"
    ).select_related(
        "requisition", "rfq", "recommended_vendor", "lowest_landed_vendor", "prepared_by", "procurement_head_user", "final_hod_user"
    ).prefetch_related("requisition__items", _rfq_quote_prefetch()).order_by("-prepared_at")
    history_cs = ComparativeStatement.objects.exclude(
        procurement_head_status="Pending"
    ).select_related(
        "requisition", "rfq", "recommended_vendor", "lowest_landed_vendor", "prepared_by", "procurement_head_user", "final_hod_user"
    ).prefetch_related("requisition__items", _rfq_quote_prefetch()).order_by("-procurement_head_decided_at")[:30]

    return JsonResponse({
        "success": True,
        "pending_approvals": [serialize_cs(cs) for cs in pending_cs],
        "approval_history": [serialize_cs(cs) for cs in history_cs],
    })


@csrf_exempt
@role_required("PROCUREMENT_HEAD", "ADMIN")
def api_procurement_head_decide(request, pk):
    """
    POST /api/procurement/comparative-statements/<id>/procurement-decide/
    Body: {"decision": "Approve" | "Reject" | "Clarification" | "Revised CS", "remarks": "..."}
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    cs = get_object_or_404(ComparativeStatement, pk=pk)
    req = cs.requisition
    if req.status != "Procurement Approval Pending":
        return JsonResponse({"success": False, "error": f"PR {req.requisition_id} is not awaiting Procurement Head approval."}, status=400)

    body = _parse_json_body(request)
    decision = body.get("decision", "Approve")
    remarks = (body.get("remarks") or "").strip()
    if decision != "Approve" and not remarks:
        return JsonResponse({"success": False, "error": "Remarks are mandatory when rejecting or returning for clarification/revision."}, status=400)

    actor_name = request.user.get_full_name() or request.user.username
    with transaction.atomic():
        old_status = req.status
        cs.procurement_head_user = request.user
        cs.procurement_head_remarks = remarks or "Approved by Procurement Head."
        cs.procurement_head_decided_at = timezone.now()

        if decision == "Approve":
            cs.procurement_head_status = "Approved"
            req.procurement_approval_status = "Approved"
            req.status = "Final HOD Approval Pending"
            req.current_step = 10
            msg = f"Procurement approval completed for {cs.cs_number}; forwarded to HOD for final vendor approval."
            notify_roles(["HOD"], req, f"Final HOD Vendor Approval Pending: {req.requisition_id}", f"Procurement Head approved {cs.recommended_vendor.name} ({format_inr(cs.recommended_landed_cost)}) for {req.requisition_id}.", "FINAL_HOD_PENDING", "finalhod", department=req.department)
        elif decision == "Reject":
            cs.procurement_head_status = "Rejected"
            req.procurement_approval_status = "Rejected"
            req.status = "Procurement Rejected"
            req.current_step = 9
            msg = f"Procurement recommendation rejected for {cs.cs_number}."
            if req.assigned_officer:
                create_notification([req.assigned_officer], req, f"CS Rejected by Procurement Head: {req.requisition_id}", f"Remarks: {remarks}", "PROC_REJECTED", "cs")
        elif decision == "Revised CS":
            cs.procurement_head_status = "Revised Requested"
            req.procurement_approval_status = "Revised CS Requested"
            req.status = "Comparative Statement Pending"
            req.current_step = 8
            msg = f"Revised Comparative Statement requested for {req.requisition_id}."
            if req.assigned_officer:
                create_notification([req.assigned_officer], req, f"Revised CS Requested: {req.requisition_id}", f"Procurement Head requested revised CS: {remarks}", "REVISED_CS", "cs")
        else:
            cs.procurement_head_status = "Clarification"
            req.procurement_approval_status = "Clarification"
            req.status = "Procurement Clarification"
            req.current_step = 8
            msg = f"Clarification requested on {cs.cs_number}."
            if req.assigned_officer:
                create_notification([req.assigned_officer], req, f"Procurement Clarification Needed: {req.requisition_id}", f"Remarks: {remarks}", "PROC_CLARIFICATION", "cs")

        cs.save()
        req.procurement_head_user = request.user
        req.procurement_approval_date = timezone.now()
        req.procurement_head_remarks = cs.procurement_head_remarks
        req.save()

        record_workflow_transition(req, 9, req.current_step, old_status, req.status, decision, cs.procurement_head_remarks, actor_name)
        log_audit(req, 9, f"Procurement Approval: {decision}", actor_name, "Procurement Head", cs.procurement_head_remarks)

    return JsonResponse({"success": True, "message": msg, "comparative_statement": serialize_cs(cs)})


# -----------------------------------------------------------------------------
# MODULE 9: FINAL HOD VENDOR APPROVAL (RESPONSIBLE: HOD)
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("HOD", "ADMIN")
def api_final_hod_approval_queue(request):
    role = get_user_role(request.user)
    pending_cs = ComparativeStatement.objects.filter(
        requisition__status="Final HOD Approval Pending",
        procurement_head_status="Approved",
    ).select_related(
        "requisition", "rfq", "recommended_vendor", "lowest_landed_vendor", "prepared_by", "procurement_head_user", "final_hod_user"
    ).prefetch_related("requisition__items", _rfq_quote_prefetch()).order_by("-procurement_head_decided_at")

    history_cs = ComparativeStatement.objects.exclude(
        final_hod_status="Pending"
    ).select_related(
        "requisition", "rfq", "recommended_vendor", "lowest_landed_vendor", "prepared_by", "procurement_head_user", "final_hod_user"
    ).prefetch_related("requisition__items", _rfq_quote_prefetch()).order_by("-final_hod_decided_at")

    dept_filter = (request.GET.get("dept") or "").strip()
    if dept_filter:
        dept_q = Q(requisition__department__iexact=dept_filter) | Q(requisition__department="") | Q(requisition__procurement_po__isnull=False)
        pending_cs = pending_cs.filter(dept_q)
        history_cs = history_cs.filter(dept_q)

    return JsonResponse({
        "success": True,
        "pending_approvals": [serialize_cs(cs) for cs in pending_cs],
        "approval_history": [serialize_cs(cs) for cs in history_cs[:30]],
    })


@csrf_exempt
@role_required("HOD", "ADMIN")
def api_final_hod_decide(request, pk):
    """
    POST /api/procurement/comparative-statements/<id>/final-hod-decide/
    Body: {"decision": "Approve" | "Reject" | "Clarification", "remarks": "..."}
    Only after Final HOD Approval can a Purchase Order be created.
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    cs = get_object_or_404(ComparativeStatement, pk=pk)
    req = cs.requisition
    if cs.procurement_head_status != "Approved" or req.status != "Final HOD Approval Pending":
        return JsonResponse({"success": False, "error": "PR must have Procurement Head approval and be awaiting Final HOD Vendor Approval."}, status=400)

    body = _parse_json_body(request)
    decision = body.get("decision", "Approve")
    remarks = (body.get("remarks") or "").strip()
    if decision != "Approve" and not remarks:
        return JsonResponse({"success": False, "error": "Remarks are mandatory when rejecting or requesting clarification."}, status=400)

    actor_name = request.user.get_full_name() or request.user.username
    with transaction.atomic():
        old_status = req.status
        cs.final_hod_user = request.user
        cs.final_hod_remarks = remarks or "Selected vendor approved for Purchase Order generation."
        cs.final_hod_decided_at = timezone.now()

        if decision == "Approve":
            cs.final_hod_status = "Approved"
            req.final_hod_approval_status = "Approved"
            req.status = "Ready for PO"
            req.current_step = 11
            msg = f"Final HOD vendor approval granted for {req.requisition_id} ({cs.recommended_vendor.name}). Purchase Order can now be generated."
            if req.assigned_officer:
                create_notification([req.assigned_officer], req, f"Final HOD Approved - Ready for PO: {req.requisition_id}", f"HOD approved {cs.recommended_vendor.name}. You may now generate the Purchase Order.", "FINAL_HOD_APPROVED", "po")
        elif decision == "Reject":
            cs.final_hod_status = "Rejected"
            req.final_hod_approval_status = "Rejected"
            req.status = "Final HOD Rejected"
            req.current_step = 10
            msg = f"Final HOD vendor selection rejected for {req.requisition_id}."
            if req.assigned_officer:
                create_notification([req.assigned_officer], req, f"Final HOD Rejected Vendor: {req.requisition_id}", f"HOD rejected selected vendor: {remarks}", "FINAL_HOD_REJECTED", "cs")
        else:
            cs.final_hod_status = "Clarification"
            req.final_hod_approval_status = "Clarification"
            req.status = "Final HOD Clarification"
            req.current_step = 10
            msg = f"Final HOD requested clarification for {req.requisition_id}."
            if req.assigned_officer:
                create_notification([req.assigned_officer], req, f"Final HOD Clarification Needed: {req.requisition_id}", f"HOD requested clarification: {remarks}", "FINAL_HOD_CLARIFICATION", "cs")

        cs.save()
        req.final_hod_user = request.user
        req.final_hod_decision_date = timezone.now()
        req.final_hod_remarks = cs.final_hod_remarks
        req.save()

        record_workflow_transition(req, 10, req.current_step, old_status, req.status, decision, cs.final_hod_remarks, actor_name)
        log_audit(req, 10, f"Final HOD Vendor Approval: {decision}", actor_name, "HOD", cs.final_hod_remarks)

    return JsonResponse({"success": True, "message": msg, "comparative_statement": serialize_cs(cs)})


# -----------------------------------------------------------------------------
# MODULE 10: PURCHASE ORDER (PO) CREATION & ISSUANCE
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("REQUESTER", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT", "STORE_USER", "ADMIN")
def api_proc_pos_list(request):
    role = get_user_role(request.user)
    if request.method == "GET":
        pos = ProcurementPO.objects.select_related(
            "requisition",
            "requisition__assigned_officer",
            "requisition__hod_user",
            "requisition__final_hod_user",
            "vendor",
            "approved_quotation",
            "created_by",
        ).prefetch_related("po_items", "requisition__items", "grns", "proc_payments").all().order_by("-id")
        ready_prs = PurchaseRequisition.objects.filter(
            final_hod_approval_status="Approved", status="Ready for PO"
        ).filter(
            Q(procurement_po__isnull=True) | Q(procurement_po__status__in=["Draft", "Pending HOD Approval"])
        ).select_related(
            "selected_vendor", "requester_user", "assigned_officer", "hod_user", "final_hod_user", "procurement_po"
        ).prefetch_related("items").order_by("-id")

        if role == "PROCUREMENT_OFFICER":
            pos = pos.filter(Q(requisition__assigned_officer=request.user) | Q(requisition__requester_user=request.user))
            ready_prs = ready_prs.filter(assigned_officer=request.user)
        elif role == "REQUESTER":
            pos = pos.filter(requisition__requester_user=request.user)
            ready_prs = ready_prs.none()
        elif role == "STORE_USER":
            pos = pos.filter(status__in=["Issued", "Partially Fulfilled", "Fulfilled"])

        vendors_list = [serialize_vendor(v) for v in ProcurementVendor.objects.filter(is_approved=True).order_by("name")]
        officers_list = [
            {
                "id": p.user.id,
                "username": p.user.username,
                "name": p.user.get_full_name() or p.user.username,
                "department": p.department,
                "designation": p.designation,
            }
            for p in UserProfile.objects.filter(role="PROCUREMENT_OFFICER", user__is_active=True).select_related("user")
        ]
        return JsonResponse({
            "success": True,
            "next_po_number": next_sequential_code(ProcurementPO, "po_number", "PO-PROC-2026-", width=4),
            "purchase_orders": [serialize_proc_po(p) for p in pos],
            "ready_for_po": [serialize_requisition_queue_card(r) for r in ready_prs],
            "vendors": vendors_list,
            "officers": officers_list,
        })

    elif request.method == "POST":
        if role not in ("ADMIN", "REQUESTER", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"):
            return JsonResponse(
                {"success": False, "error": "Only Requesters, Procurement Team, or Admins can submit Purchase Orders."},
                status=403,
            )

        body = _parse_json_body(request)
        vendor_id = body.get("vendor_id")
        vendor_name = (body.get("vendor_name") or "").strip()
        raw_items = body.get("items") or []
        if not isinstance(raw_items, list) or not any((it.get("item_name") or "").strip() for it in raw_items):
            return JsonResponse({"success": False, "error": "At least one product line item with an item_name is required."}, status=400)

        submit_for_hod_flag = bool(body.get("submit_for_hod", False)) or (role not in ("ADMIN", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD"))
        vendor = None
        if vendor_id:
            vendor = ProcurementVendor.objects.filter(pk=vendor_id).first()
        if not vendor and vendor_name:
            vendor = ProcurementVendor.objects.filter(name__iexact=vendor_name).first()
        if not vendor and vendor_name:
            for _ in range(10):
                v_code = next_sequential_code(ProcurementVendor, "vendor_code", "VEN-2026-", width=4)
                try:
                    with transaction.atomic():
                        vendor = ProcurementVendor.objects.create(
                            vendor_code=v_code,
                            name=vendor_name,
                            contact_person=(body.get("vendor_contact") or "Sales Desk").strip(),
                            email=(body.get("vendor_email") or "").strip(),
                            phone=(body.get("vendor_phone") or "").strip(),
                            category=(raw_items[0].get("category") or "General Procurement").strip(),
                            is_approved=True,
                            vetting_status="Vetted",
                        )
                    break
                except IntegrityError:
                    continue
        if not vendor and not submit_for_hod_flag:
            return JsonResponse({"success": False, "error": "Vendor selection or vendor name is required."}, status=400)

        try:
            tax_rate = max(Decimal("0.00"), Decimal(str(body.get("tax_rate", 18) or 0)))
            addl = max(Decimal("0.00"), Decimal(str(body.get("additional_charges", 0) or 0)))
            disc_type = str(body.get("discount_type") or "fixed").strip().lower()
            disc_val = max(Decimal("0.00"), Decimal(str(body.get("discount_value", body.get("discount_amount", 0)) or 0)))
            issue_date_str = str(body.get("issue_date") or body.get("order_date") or datetime.date.today().isoformat())[:10]
            due_date_str = str(body.get("delivery_due_date") or (datetime.date.today() + datetime.timedelta(days=14)).isoformat())[:10]
            issue_date = datetime.date.fromisoformat(issue_date_str)
            due_date = datetime.date.fromisoformat(due_date_str)
        except (ValueError, TypeError, InvalidOperation):
            return JsonResponse({"success": False, "error": "Invalid dates or numeric tax/discount values."}, status=400)

        parsed_items = []
        subtotal = Decimal("0.00")
        for it in raw_items:
            iname = (it.get("item_name") or "").strip()
            if not iname:
                continue
            try:
                qty = int(it.get("quantity") or 1)
                up = Decimal(str(it.get("unit_price") or 0))
                it_disc_pct = Decimal(str(it.get("discount_percent") or 0))
                if qty <= 0 or up < 0 or it_disc_pct < 0 or it_disc_pct > 100:
                    return JsonResponse({"success": False, "error": f"Invalid qty/price/discount for item '{iname}'."}, status=400)
            except (ValueError, TypeError, InvalidOperation):
                return JsonResponse({"success": False, "error": f"Invalid numeric values for item '{iname}'."}, status=400)
            gross = Decimal(qty) * up
            item_disc = (gross * it_disc_pct / Decimal("100")).quantize(Decimal("0.01"))
            net_line = max(Decimal("0.00"), gross - item_disc)
            subtotal += net_line
            parsed_items.append({
                "item_name": iname,
                "category": (it.get("category") or "Hardware").strip(),
                "specifications": (it.get("specifications") or "").strip(),
                "quantity": qty,
                "unit_measure": (it.get("unit_measure") or "Units").strip(),
                "unit_price": up,
                "item_disc": item_disc,
                "net_line": net_line,
            })

        if not parsed_items:
            return JsonResponse({"success": False, "error": "At least one valid item is required."}, status=400)

        tax_amt = (subtotal * tax_rate / Decimal("100")).quantize(Decimal("0.01"))
        after_tax = subtotal + tax_amt
        if disc_type in ("percent", "percentage"):
            disc_amt = (after_tax * disc_val / Decimal("100")).quantize(Decimal("0.01"))
        else:
            disc_amt = disc_val
        disc_amt = min(disc_amt, after_tax)
        total_amt = max(Decimal("0.00"), after_tax - disc_amt + addl)

        submit_for_hod = submit_for_hod_flag
        issue_now = False if submit_for_hod else bool(body.get("issue_immediately", True))
        explicit_po_num = (body.get("po_number") or "").strip()
        actor_name = request.user.get_full_name() or request.user.username
        profile_dept = request.user.profile.department if hasattr(request.user, "profile") and request.user.profile else "Procurement"
        dept_name = (body.get("department") or profile_dept or "Engineering").strip()

        po = None
        created_req = None
        for _ in range(12):
            pr_num = next_sequential_code(PurchaseRequisition, "requisition_id", "PR-2026-", width=4)
            po_num = explicit_po_num or next_sequential_code(ProcurementPO, "po_number", "PO-PROC-2026-", width=4)
            try:
                with transaction.atomic():
                    if submit_for_hod:
                        req_status = "Pending HOD Approval"
                        req_step = 2
                        hod_status = "Pending"
                        hod_usr = None
                        hod_dt = None
                        asg_officer = None
                        asg_status = "Unassigned"
                        proc_app_status = "Pending"
                        proc_head_usr = None
                        fin_hod_status = "Pending"
                        fin_hod_usr = None
                        po_status = "Pending HOD Approval"
                    else:
                        req_status = "PO Issued" if issue_now else "Ready for PO"
                        req_step = 12 if issue_now else 11
                        hod_status = "Approved"
                        hod_usr = request.user
                        hod_dt = timezone.now()
                        asg_officer = request.user
                        asg_status = "Assigned"
                        proc_app_status = "Approved"
                        proc_head_usr = request.user
                        fin_hod_status = "Approved"
                        fin_hod_usr = request.user
                        po_status = "Issued" if issue_now else "Draft"

                    vendor_label = vendor.name if vendor else "Sourcing Pending"
                    req = PurchaseRequisition.objects.create(
                        requisition_id=pr_num,
                        title=(body.get("title") or f"Request: {parsed_items[0]['item_name']}").strip()[:200],
                        requester_user=request.user,
                        requester_name=actor_name,
                        department=dept_name,
                        requisition_date=issue_date,
                        required_delivery_date=due_date,
                        urgency=(body.get("priority") or "Standard").strip(),
                        reason_for_purchase=parsed_items[0]["category"],
                        business_justification=(body.get("notes") or f"Purchase Request {pr_num} ({vendor_label}).").strip(),
                        status=req_status,
                        current_step=req_step,
                        hod_approval_status=hod_status,
                        hod_user=hod_usr,
                        hod_decision_date=hod_dt,
                        assigned_officer=asg_officer,
                        assignment_status=asg_status,
                        selected_vendor=vendor,
                        procurement_approval_status=proc_app_status,
                        procurement_head_user=proc_head_usr,
                        final_hod_approval_status=fin_hod_status,
                        final_hod_user=fin_hod_usr,
                        estimated_total_cost=total_amt,
                    )
                    for it in parsed_items:
                        RequisitionItem.objects.create(
                            requisition=req,
                            item_name=it["item_name"],
                            category=it["category"],
                            specifications=it["specifications"],
                            quantity=it["quantity"],
                            unit_measure=it["unit_measure"],
                            estimated_unit_price=it["unit_price"],
                            estimated_total=it["net_line"],
                        )

                    if vendor:
                        po = ProcurementPO.objects.create(
                            requisition=req,
                            po_number=po_num,
                            vendor=vendor,
                            issue_date=issue_date,
                            delivery_due_date=due_date,
                            delivery_schedule=(body.get("delivery_schedule") or "Within agreed lead time").strip(),
                            payment_terms=(body.get("payment_terms") or "Net 30 Days").strip(),
                            warranty_terms=(body.get("warranty_terms") or "24 Months OEM Warranty").strip(),
                            subtotal_amount=subtotal,
                            discount_amount=disc_amt,
                            tax_rate=tax_rate,
                            tax_amount=tax_amt,
                            additional_charges=addl,
                            total_amount=total_amt,
                            authorized_by=actor_name,
                            created_by=request.user,
                            approved_by=None if submit_for_hod else request.user,
                            status=po_status,
                            issued_at=timezone.now() if issue_now else None,
                            shipping_address=(body.get("shipping_address") or "Adhoc Enterprise Corp, Receiving Dock A, Tech Park, Bengaluru 560066").strip(),
                            billing_address=(body.get("billing_address") or "Adhoc Enterprise Corp Accounts Payable, Tech Park, Bengaluru 560066").strip(),
                            terms_and_conditions=(body.get("terms_and_conditions") or "1. Quote PO number on all delivery notes and invoices.\n2. Goods subject to quality inspection on receipt.\n3. Payment released after 3-way match verification.").strip(),
                            notes=(body.get("notes") or f"Purchase Order created for {vendor.name}").strip(),
                        )
                        for it in parsed_items:
                            it_gst = (it["net_line"] * tax_rate / Decimal("100")).quantize(Decimal("0.01"))
                            ProcurementPOItem.objects.create(
                                procurement_po=po,
                                item_name=it["item_name"],
                                category=it["category"],
                                specifications=it["specifications"],
                                quantity=it["quantity"],
                                unit_measure=it["unit_measure"],
                                unit_price=it["unit_price"],
                                discount_amount=it["item_disc"],
                                gst_rate=tax_rate,
                                gst_amount=it_gst,
                                line_total=it["net_line"] + it_gst,
                            )

                        action_label = (
                            "Purchase Order Submitted for HOD Review"
                            if submit_for_hod
                            else ("Direct Purchase Order Issued" if issue_now else "Direct Purchase Order Saved as Draft")
                        )
                        log_audit(req, 2 if submit_for_hod else (11 if issue_now else 10), action_label, actor_name, role, f"{po.po_number} ordered from {vendor.name} for {format_inr(total_amt)}.")
                    else:
                        log_audit(req, 2, "Purchase Request Submitted for HOD Review", actor_name, role, f"{req.requisition_id} submitted for {format_inr(total_amt)}.")
                    created_req = req
                break
            except IntegrityError:
                if explicit_po_num and ProcurementPO.objects.filter(po_number__iexact=explicit_po_num).exists():
                    return JsonResponse({"success": False, "error": f"PO Number '{explicit_po_num}' already exists."}, status=400)
        if not created_req:
            return JsonResponse({"success": False, "error": "Could not allocate unique request/PO number."}, status=500)

        if not po:
            notify_roles(
                ["HOD"],
                created_req,
                f"Purchase Request Awaiting HOD Approval: {created_req.requisition_id}",
                f"{actor_name} submitted Purchase Request {created_req.requisition_id} ({format_inr(total_amt)}). Review and assign Procurement Team.",
                "PR_PENDING_HOD",
                "hod",
            )
            return JsonResponse(
                {
                    "success": True,
                    "message": f"Purchase Request {created_req.requisition_id} submitted for HOD review.",
                    "requisition": serialize_requisition_summary(created_req),
                    "next_po_number": next_sequential_code(ProcurementPO, "po_number", "PO-PROC-2026-", width=4),
                },
                status=201,
            )

        if submit_for_hod:
            notify_roles(
                ["HOD"],
                po.requisition,
                f"Purchase Order Awaiting HOD Approval: {po.po_number}",
                f"{actor_name} submitted Purchase Order {po.po_number} for {vendor.name} ({format_inr(total_amt)}). Review and assign Procurement Team.",
                "PO_PENDING_HOD",
                "hod",
            )
            return JsonResponse(
                {
                    "success": True,
                    "message": f"Purchase Order {po.po_number} submitted for HOD review.",
                    "purchase_order": serialize_proc_po(po),
                    "next_po_number": next_sequential_code(ProcurementPO, "po_number", "PO-PROC-2026-", width=4),
                },
                status=201,
            )

        if issue_now:
            notify_roles(["STORE_USER"], po.requisition, f"New Purchase Order Issued: {po.po_number}", f"PO {po.po_number} issued to {vendor.name} ({format_inr(total_amt)}).", "PO_ISSUED", "grn")

        return JsonResponse(
            {
                "success": True,
                "message": f"Purchase Order {po.po_number} {'issued' if issue_now else 'saved as draft'}.",
                "purchase_order": serialize_proc_po(po),
                "next_po_number": next_sequential_code(ProcurementPO, "po_number", "PO-PROC-2026-", width=4),
            },
            status=201,
        )

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ADMIN")
def api_create_proc_po(request, pk):
    """
    POST /api/procurement/requisitions/<id>/create-po/
    Strictly blocks PO creation if Final HOD Vendor Approval has NOT been granted!
    If a provisional Draft PO already exists from Stage 1, updates it cleanly with Final HOD-approved terms.
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    req = _get_req_by_pk_or_code(pk)
    err = _check_officer_isolation(request, req)
    if err:
        return err

    if req.final_hod_approval_status != "Approved":
        return JsonResponse({
            "success": False,
            "error": "Purchase Order creation blocked: Final HOD Vendor Approval is mandatory before creating a Purchase Order.",
            "code": "FINAL_HOD_APPROVAL_REQUIRED",
        }, status=400)

    existing_po = getattr(req, "procurement_po", None)
    if existing_po and existing_po.status in ("Issued", "Partially Fulfilled", "Fulfilled", "Completed"):
        return JsonResponse({"success": False, "error": f"Purchase Order {existing_po.po_number} has already been issued and cannot be overwritten."}, status=400)

    body = _parse_json_body(request)
    cs = getattr(req, "comparative_statement", None)
    q = cs.recommended_quotation if cs else None
    vendor = (cs.recommended_vendor if cs else None) or req.selected_vendor
    if not vendor:
        return JsonResponse({"success": False, "error": "No approved vendor found on this requisition."}, status=400)

    issue_now = bool(body.get("issue_immediately", True))
    explicit_po_num = body.get("po_number")

    subtotal = Decimal(str(body.get("subtotal_amount") or (q.gross_amount if (q and q.gross_amount) else req.estimated_total_cost)))
    disc_amt = Decimal(str(body.get("discount_amount") or (q.discount_amount if q else 0)))
    tax_rate = Decimal(str(body.get("tax_rate") or (q.gst_percentage if q else 18)))
    tax_amt = Decimal(str(body.get("tax_amount") or (q.gst_amount if q else ((max(Decimal("0"), subtotal - disc_amt)) * tax_rate / Decimal("100")).quantize(Decimal("0.01")))))
    addl = Decimal(str(body.get("additional_charges") or (((q.delivery_charges or 0) + (q.installation_charges or 0) + (q.other_charges or 0)) if q else 0)))
    total_amt = Decimal(str(body.get("total_amount") or max(Decimal("0"), subtotal - disc_amt + tax_amt + addl)))

    actor_name = request.user.get_full_name() or request.user.username
    po = None
    for _ in range(10):
        po_num = explicit_po_num or (existing_po.po_number if existing_po else next_sequential_code(ProcurementPO, "po_number", "PO-PROC-2026-", width=4))
        try:
            with transaction.atomic():
                defaults_po = {
                    "po_number": po_num,
                    "vendor": vendor,
                    "approved_quotation": q,
                    "issue_date": body.get("issue_date") or datetime.date.today(),
                    "delivery_due_date": body.get("delivery_due_date") or (datetime.date.today() + datetime.timedelta(days=(q.delivery_lead_time_days if q else 14))),
                    "delivery_schedule": body.get("delivery_schedule") or f"Within {q.delivery_lead_time_days if q else 14} days from PO date",
                    "payment_terms": body.get("payment_terms") or (q.payment_terms if q else "Net 30 Days"),
                    "warranty_terms": body.get("warranty_terms") or (f"{q.warranty_months} Months OEM Warranty" if q else "24 Months OEM Warranty"),
                    "subtotal_amount": subtotal,
                    "discount_amount": disc_amt,
                    "tax_rate": tax_rate,
                    "tax_amount": tax_amt,
                    "additional_charges": addl,
                    "total_amount": total_amt,
                    "authorized_by": actor_name,
                    "created_by": existing_po.created_by if (existing_po and existing_po.created_by) else request.user,
                    "approved_by": req.final_hod_user,
                    "status": "Issued" if issue_now else "Approved",
                    "issued_at": timezone.now() if issue_now else None,
                    "shipping_address": body.get("shipping_address") or (existing_po.shipping_address if existing_po else "Adhoc Enterprise Corp, Receiving Dock A, Tech Park, Bengaluru 560066"),
                    "billing_address": body.get("billing_address") or (existing_po.billing_address if existing_po else "Adhoc Enterprise Corp Accounts Payable, Tech Park, Bengaluru 560066"),
                    "terms_and_conditions": body.get("terms_and_conditions") or (existing_po.terms_and_conditions if existing_po else "1. Quote PO number on all delivery notes and invoices.\n2. Goods subject to quality inspection on receipt.\n3. Payment released after 3-way match verification."),
                    "notes": body.get("notes") or f"Generated from approved CS {cs.cs_number if cs else ''}",
                }
                if existing_po:
                    for k_fld, k_val in defaults_po.items():
                        setattr(existing_po, k_fld, k_val)
                    existing_po.save()
                    po = existing_po
                    po.po_items.all().delete()
                else:
                    po = ProcurementPO.objects.create(requisition=req, **defaults_po)

                # Populate PO Line Items proportionally matched to quotation subtotal
                req_items = list(req.items.all())
                if req_items:
                    est_sum = sum(it.estimated_total for it in req_items) or Decimal("1")
                    for it in req_items:
                        share = it.estimated_total / est_sum
                        item_sub = (subtotal * share).quantize(Decimal("0.01"))
                        item_up = (item_sub / Decimal(max(1, it.quantity))).quantize(Decimal("0.01"))
                        item_gst = (item_sub * tax_rate / Decimal("100")).quantize(Decimal("0.01"))
                        ProcurementPOItem.objects.create(
                            procurement_po=po,
                            item_name=it.item_name,
                            category=it.category,
                            specifications=it.specifications,
                            quantity=it.quantity,
                            unit_measure=it.unit_measure,
                            unit_price=item_up,
                            discount_amount=(disc_amt * share).quantize(Decimal("0.01")),
                            gst_rate=tax_rate,
                            gst_amount=item_gst,
                            line_total=item_sub + item_gst,
                        )

                if issue_now:
                    old_status = req.status
                    req.status = "PO Issued"
                    req.current_step = 12
                    req.save()
                    record_workflow_transition(req, 11, 12, old_status, "PO Issued", "PO Issued", f"Issued {po.po_number}", actor_name)
                    log_audit(req, 11, "Purchase Order Issued", actor_name, "Procurement Officer", f"Issued PO {po.po_number} to {vendor.name} for {format_inr(total_amt)}.")
                    notify_roles(["STORE_USER"], req, f"New Purchase Order Issued: {po.po_number}", f"PO {po.po_number} issued to {vendor.name} ({format_inr(total_amt)}). Prepare for Goods Receipt.", "PO_ISSUED", "grn")
                    if req.requester_user:
                        create_notification([req.requester_user], req, f"PO Issued for {req.requisition_id}", f"Purchase Order {po.po_number} issued to {vendor.name}.", "PO_ISSUED", "po")
                else:
                    log_audit(req, 11, "Purchase Order Saved as Draft", actor_name, "Procurement Officer", f"Saved draft PO {po.po_number}.")
            break
        except IntegrityError:
            if explicit_po_num or hasattr(req, "procurement_po"):
                return JsonResponse({"success": False, "error": f"Purchase Order already exists or PO number '{po_num}' conflicts."}, status=400)
    if not po:
        return JsonResponse({"success": False, "error": "Could not allocate unique PO number."}, status=500)

    return JsonResponse({"success": True, "message": f"Purchase Order {po.po_number} {'issued' if issue_now else 'saved as draft'}.", "purchase_order": serialize_proc_po(po)}, status=201)


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ADMIN")
def api_issue_proc_po(request, pk):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    po = get_object_or_404(ProcurementPO, pk=pk)
    req = po.requisition
    err = _check_officer_isolation(request, req)
    if err:
        return err
    if req.final_hod_approval_status != "Approved":
        return JsonResponse({"success": False, "error": "Cannot issue PO without Final HOD approval."}, status=400)
    if po.status in ("Issued", "Partially Fulfilled", "Fulfilled", "Completed"):
        return JsonResponse({"success": False, "error": f"PO {po.po_number} is already {po.status}."}, status=400)

    po.status = "Issued"
    po.issued_at = timezone.now()
    po.save()
    old_status = req.status
    req.status = "PO Issued"
    req.current_step = 12
    req.save()

    actor_name = request.user.get_full_name() or request.user.username
    record_workflow_transition(req, 11, 12, old_status, "PO Issued", "PO Issued", f"Issued {po.po_number}", actor_name)
    log_audit(req, 11, "Purchase Order Issued", actor_name, get_user_role(request.user), f"Issued PO {po.po_number} ({format_inr(po.total_amount)}).")
    notify_roles(["STORE_USER"], req, f"PO Issued: {po.po_number}", f"PO {po.po_number} issued to {po.vendor.name}. Awaiting Goods Receipt.", "PO_ISSUED", "grn")
    return JsonResponse({"success": True, "message": f"PO {po.po_number} issued.", "purchase_order": serialize_proc_po(po)})


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ADMIN")
def api_confirm_proc_po_supplier(request, pk):
    """POST /api/procurement/purchase-orders/<id>/confirm-supplier/ - Records vendor acknowledgment of an issued PO."""
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    po = get_object_or_404(ProcurementPO, pk=pk)
    req = po.requisition
    err = _check_officer_isolation(request, req)
    if err:
        return err
    if po.status not in ("Issued", "Partially Fulfilled", "Fulfilled"):
        return JsonResponse({"success": False, "error": f"PO {po.po_number} must be Issued before recording supplier confirmation."}, status=400)

    body = _parse_json_body(request)
    ref = (body.get("confirmation_ref") or f"ACK-{po.po_number}").strip()
    notes = (body.get("confirmation_notes") or "Supplier confirmed delivery schedule and PO terms.").strip()
    actor_name = request.user.get_full_name() or request.user.username

    po.supplier_confirmed = True
    po.supplier_confirmed_at = timezone.now()
    po.supplier_confirmation_ref = ref
    po.supplier_confirmation_notes = notes
    po.save(update_fields=["supplier_confirmed", "supplier_confirmed_at", "supplier_confirmation_ref", "supplier_confirmation_notes"])

    log_audit(req, 11, "Supplier Confirmation Recorded", actor_name, get_user_role(request.user), f"PO {po.po_number} acknowledged by supplier. Ref: {ref}. {notes}")
    record_workflow_transition(req, req.current_step, req.current_step, req.status, req.status, "Supplier Confirmed", f"Ref: {ref}", actor_name)
    notify_roles(["STORE_USER", "HOD"], req, f"Supplier Confirmed PO: {po.po_number}", f"{po.vendor.name} acknowledged PO {po.po_number} (Ref: {ref}).", "SUPPLIER_CONFIRMED", "grn")
    return JsonResponse({"success": True, "message": f"Supplier confirmation recorded for PO {po.po_number}.", "purchase_order": serialize_proc_po(po)})


@csrf_exempt
@procurement_access_required
def api_proc_po_pdf(request, pk):
    po = get_object_or_404(ProcurementPO, pk=pk)
    err = _check_officer_isolation(request, po.requisition)
    if err:
        return err
    pdf_bytes = generate_procurement_po_pdf(po)
    resp = HttpResponse(pdf_bytes, content_type="application/pdf")
    resp["Content-Disposition"] = f'inline; filename="{po.po_number}.pdf"'
    return resp


# -----------------------------------------------------------------------------
# MODULE 11: GOODS RECEIPT (GR) & AUTOMATIC STOCK UPDATE
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("STORE_USER", "PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ACCOUNTANT", "ADMIN")
def api_proc_grns_list_create(request):
    role = get_user_role(request.user)
    if request.method == "GET":
        grns = ProcurementGRN.objects.select_related("procurement_po__vendor", "requisition").prefetch_related("grn_items").all().order_by("-id")
        issued_pos = ProcurementPO.objects.filter(status__in=["Issued", "Partially Fulfilled"]).select_related(
            "vendor", "requisition", "requisition__assigned_officer", "requisition__hod_user", "requisition__final_hod_user", "created_by"
        ).prefetch_related("po_items", "requisition__items", "grns", "proc_payments").order_by("-id")
        if role == "PROCUREMENT_OFFICER":
            grns = grns.filter(requisition__assigned_officer=request.user)
            issued_pos = issued_pos.filter(requisition__assigned_officer=request.user)
        return JsonResponse({
            "success": True,
            "goods_receipts": [serialize_proc_grn(g) for g in grns],
            "issued_pos": [serialize_proc_po(p) for p in issued_pos],
        })

    elif request.method == "POST":
        if role not in ("STORE_USER", "ADMIN"):
            return JsonResponse({"success": False, "error": "Only Store / Goods Receipt Users or Admins can record Goods Receipts."}, status=403)
        body = _parse_json_body(request)
        po_id = body.get("po_id")
        if not po_id:
            return JsonResponse({"success": False, "error": "po_id is required."}, status=400)
        po = get_object_or_404(ProcurementPO, pk=po_id)
        if po.status not in ("Issued", "Partially Fulfilled"):
            return JsonResponse({"success": False, "error": f"PO {po.po_number} is in status '{po.status}' and cannot receive goods."}, status=400)

        req = po.requisition
        explicit_grn_num = body.get("grn_number")
        confirm_now = bool(body.get("confirm_and_update_stock", True))
        is_disputed = bool(body.get("is_disputed", False))

        items_in = body.get("items", [])
        # Pre-validate received & accepted quantities against outstanding PO quantities
        parsed_grn_items = []
        tot_ord = 0
        tot_recv = 0
        tot_acc = 0
        tot_rej = 0
        tot_dmg = 0

        try:
            if items_in:
                for it in items_in:
                    po_item = ProcurementPOItem.objects.filter(pk=it.get("po_item_id"), procurement_po=po).first() if it.get("po_item_id") else None
                    item_name = it.get("item_name") or (po_item.item_name if po_item else req.title)
                    ord_q = int(po_item.quantity if po_item else (it.get("ordered_quantity") or 1))
                    recv_q = int(it.get("received_quantity") or 0)
                    acc_q = int(it.get("accepted_quantity") if it.get("accepted_quantity") is not None else (0 if is_disputed else recv_q))
                    rej_q = int(it.get("rejected_quantity") or 0)
                    dmg_q = int(it.get("damaged_quantity") or 0)
                    if min(recv_q, acc_q, rej_q, dmg_q) < 0:
                        return JsonResponse({"success": False, "error": f"Quantities cannot be negative for '{item_name}'."}, status=400)
                    if not is_disputed and recv_q <= 0 and len(items_in) == 1:
                        return JsonResponse({"success": False, "error": f"Received quantity must be greater than zero for '{item_name}'."}, status=400)
                    if acc_q + rej_q + dmg_q > recv_q and recv_q > 0:
                        return JsonResponse({"success": False, "error": f"Accepted + Rejected + Damaged ({acc_q + rej_q + dmg_q}) cannot exceed Received ({recv_q}) for '{item_name}'."}, status=400)

                    prev_acc = sum(
                        gi.accepted_quantity
                        for gi in ProcurementGRNItem.objects.filter(grn__procurement_po=po, grn__stock_updated=True, item_name=item_name)
                    )
                    outstanding = max(0, ord_q - prev_acc)
                    if recv_q > outstanding or acc_q > outstanding:
                        return JsonResponse({
                            "success": False,
                            "error": f"Over-receipt blocked for '{item_name}': Received/Accepted qty ({recv_q}) exceeds remaining outstanding PO qty ({outstanding} of {ord_q}).",
                        }, status=400)

                    parsed_grn_items.append({
                        "po_item": po_item,
                        "item_name": item_name,
                        "category": it.get("category") or (po_item.category if po_item else "Hardware"),
                        "unit_measure": it.get("unit_measure") or (po_item.unit_measure if po_item else "Units"),
                        "ordered_quantity": ord_q,
                        "previously_received_quantity": prev_acc,
                        "received_quantity": recv_q,
                        "accepted_quantity": acc_q,
                        "rejected_quantity": rej_q,
                        "damaged_quantity": dmg_q,
                        "batch_number": it.get("batch_number") or "",
                        "remarks": it.get("remarks", ""),
                    })
                    tot_ord += ord_q
                    tot_recv += recv_q
                    tot_acc += acc_q
                    tot_rej += rej_q
                    tot_dmg += dmg_q
            else:
                tot_ord = sum(i.quantity for i in po.po_items.all()) or 1
                tot_recv = int(body.get("received_quantity") or tot_ord)
                tot_acc = int(body.get("accepted_quantity") if body.get("accepted_quantity") is not None else (0 if is_disputed else tot_recv))
                tot_rej = int(body.get("rejected_quantity") or (tot_recv if is_disputed else 0))
                tot_dmg = int(body.get("damaged_quantity") or 0)
                if min(tot_recv, tot_acc, tot_rej, tot_dmg) < 0:
                    return JsonResponse({"success": False, "error": "Quantities cannot be negative."}, status=400)
                prev_tot_acc = sum(g.accepted_quantity for g in po.grns.filter(stock_updated=True))
                outstanding_tot = max(0, tot_ord - prev_tot_acc)
                if tot_recv > outstanding_tot or tot_acc > outstanding_tot:
                    return JsonResponse({
                        "success": False,
                        "error": f"Over-receipt blocked: Received qty ({tot_recv}) exceeds remaining outstanding PO qty ({outstanding_tot}).",
                    }, status=400)
        except (ValueError, TypeError):
            return JsonResponse({"success": False, "error": "Invalid numeric quantity in Goods Receipt."}, status=400)

        grn = None
        for _ in range(10):
            grn_num = explicit_grn_num or next_sequential_code(ProcurementGRN, "grn_number", "GRN-PROC-2026-", width=4)
            try:
                with transaction.atomic():
                    grn = ProcurementGRN.objects.create(
                        requisition=req,
                        procurement_po=po,
                        grn_number=grn_num,
                        delivery_note_ref=body.get("delivery_note_ref") or f"DN-{grn_num.split('-')[-1]}",
                        delivered_date=body.get("delivered_date") or datetime.date.today(),
                        batch_number=body.get("batch_number", ""),
                        warehouse_location=body.get("warehouse_location", "Central Store Warehouse A"),
                        item_specification_verified=bool(body.get("item_specification_verified", True)),
                        product_condition_working=not is_disputed,
                        inspection_status="Disputed" if is_disputed else "Pending Inspection",
                        decision="Disputed" if is_disputed else "Accepted",
                        is_accepted=not is_disputed,
                        dispute_reason=body.get("dispute_reason", "") if is_disputed else "",
                        remarks=body.get("remarks", ""),
                        received_by=request.user.get_full_name() or request.user.username,
                        received_by_user=request.user,
                    )

                    for gi_data in parsed_grn_items:
                        ProcurementGRNItem.objects.create(
                            grn=grn,
                            po_item=gi_data["po_item"],
                            item_name=gi_data["item_name"],
                            category=gi_data["category"],
                            unit_measure=gi_data["unit_measure"],
                            ordered_quantity=gi_data["ordered_quantity"],
                            previously_received_quantity=gi_data["previously_received_quantity"],
                            received_quantity=gi_data["received_quantity"],
                            accepted_quantity=gi_data["accepted_quantity"],
                            rejected_quantity=gi_data["rejected_quantity"],
                            damaged_quantity=gi_data["damaged_quantity"],
                            batch_number=gi_data["batch_number"] or grn.batch_number,
                            remarks=gi_data["remarks"],
                        )

                    grn.ordered_quantity = tot_ord
                    grn.received_quantity = tot_recv
                    grn.accepted_quantity = tot_acc
                    grn.rejected_quantity = tot_rej
                    grn.damaged_quantity = tot_dmg
                    grn.save()

                    if is_disputed:
                        req.status = "Delivery Disputed"
                        req.save()
                        log_audit(req, 12, "Goods Receipt Disputed", grn.received_by, "Store / GR User", f"GRN {grn.grn_number} disputed: {grn.dispute_reason}")
                    elif confirm_now and tot_acc > 0:
                        grn = confirm_grn_and_update_stock(grn.id, request.user)
                break
            except IntegrityError:
                if explicit_grn_num:
                    return JsonResponse({"success": False, "error": f"GRN number '{explicit_grn_num}' already exists."}, status=400)
        if not grn:
            return JsonResponse({"success": False, "error": "Could not allocate unique GRN number."}, status=500)

        return JsonResponse({
            "success": True,
            "message": f"Goods Receipt {grn.grn_number} recorded" + (" and inventory stock updated!" if grn.stock_updated else "."),
            "goods_receipt": serialize_proc_grn(grn),
        }, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@role_required("STORE_USER", "ADMIN")
def api_confirm_proc_grn(request, pk):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    try:
        grn = confirm_grn_and_update_stock(int(pk), request.user)
        return JsonResponse({"success": True, "message": f"GRN {grn.grn_number} confirmed and stock updated.", "goods_receipt": serialize_proc_grn(grn)})
    except ValueError as ve:
        return JsonResponse({"success": False, "error": str(ve)}, status=400)


@csrf_exempt
@procurement_access_required
def api_stock_inventory(request):
    stock_items = [
        {
            "id": s.id,
            "item_code": s.item_code,
            "item_name": s.item_name,
            "category": s.category,
            "unit_measure": s.unit_measure,
            "available_quantity": s.available_quantity,
            "reserved_quantity": s.reserved_quantity,
            "last_unit_cost": float(s.last_unit_cost),
            "last_unit_cost_formatted": format_inr(s.last_unit_cost),
            "stock_value": float(s.last_unit_cost * s.available_quantity),
            "stock_value_formatted": format_inr(s.last_unit_cost * s.available_quantity),
            "warehouse_location": s.warehouse_location,
            "updated_at": s.updated_at.strftime("%Y-%m-%d %H:%M"),
        }
        for s in StockItem.objects.all()
    ]
    txns = [
        {
            "id": t.id,
            "transaction_number": t.transaction_number,
            "item_code": t.stock_item.item_code,
            "item_name": t.stock_item.item_name,
            "transaction_type": t.transaction_type,
            "quantity_change": t.quantity_change,
            "balance_after": t.balance_after,
            "grn_number": t.procurement_grn.grn_number if t.procurement_grn else "",
            "po_number": t.procurement_po.po_number if t.procurement_po else "",
            "pr_number": t.requisition.requisition_id if t.requisition else "",
            "batch_number": t.batch_number,
            "performed_by": (t.performed_by.get_full_name() or t.performed_by.username) if t.performed_by else "System",
            "remarks": t.remarks,
            "created_at": t.created_at.strftime("%Y-%m-%d %H:%M:%S"),
        }
        for t in StockTransaction.objects.select_related("stock_item", "procurement_grn", "procurement_po", "requisition", "performed_by").all()[:100]
    ]
    return JsonResponse({"success": True, "stock_items": stock_items, "transactions": txns})


# -----------------------------------------------------------------------------
# MODULE 12: SUPPLIER INVOICE ENTRY & THREE-WAY MATCHING
# -----------------------------------------------------------------------------
@csrf_exempt
@role_required("ACCOUNTANT", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER", "ADMIN")
def api_proc_invoices_list_create(request):
    role = get_user_role(request.user)
    if request.method == "GET":
        invs = ProcurementInvoice.objects.select_related("procurement_po", "procurement_grn", "requisition", "vendor", "verified_by").prefetch_related("items").all().order_by("-id")
        grns_ready = ProcurementGRN.objects.filter(stock_updated=True).select_related("procurement_po__vendor", "requisition").prefetch_related("grn_items").order_by("-id")
        pos_list = ProcurementPO.objects.select_related(
            "vendor", "requisition", "requisition__assigned_officer", "requisition__hod_user", "requisition__final_hod_user", "created_by"
        ).prefetch_related("po_items", "requisition__items", "grns", "proc_payments").all().order_by("-id")
        if role == "PROCUREMENT_OFFICER":
            invs = invs.filter(requisition__assigned_officer=request.user)
            grns_ready = grns_ready.filter(requisition__assigned_officer=request.user)
            pos_list = pos_list.filter(requisition__assigned_officer=request.user)
        return JsonResponse({
            "success": True,
            "next_invoice_number": next_sequential_code(ProcurementInvoice, "invoice_number", "SINV-2026-", width=4),
            "invoices": [serialize_proc_invoice(i) for i in invs],
            "confirmed_grns": [serialize_proc_grn(g) for g in grns_ready],
            "purchase_orders": [serialize_proc_po(p) for p in pos_list],
        })

    elif request.method == "POST":
        if role not in ("ACCOUNTANT", "ADMIN"):
            return JsonResponse({"success": False, "error": "Only Accountants or Admins can enter and verify Supplier Invoices."}, status=403)
        body = _parse_json_body(request)
        po_id = body.get("po_id")
        grn_id = body.get("grn_id")
        if not po_id:
            return JsonResponse({"success": False, "error": "po_id is required."}, status=400)
        po = get_object_or_404(ProcurementPO, pk=po_id)
        grn = ProcurementGRN.objects.filter(pk=grn_id, procurement_po=po).first() if grn_id else po.grns.filter(stock_updated=True).last()

        explicit_inv_num = (body.get("invoice_number") or "").strip()
        if explicit_inv_num and (
            ProcurementInvoice.objects.filter(invoice_number__iexact=explicit_inv_num).exists()
            or (po.vendor and ProcurementInvoice.objects.filter(vendor=po.vendor, invoice_number__iexact=explicit_inv_num).exists())
        ):
            return JsonResponse({"success": False, "error": f"Duplicate invoice rejected: Invoice number '{explicit_inv_num}' already exists."}, status=400)

        try:
            basic = Decimal(str(body.get("basic_amount") or 0))
            disc = Decimal(str(body.get("discount_amount") or 0))
            gst = Decimal(str(body.get("gst_amount") or 0))
            addl = Decimal(str(body.get("additional_charges") or 0))
            total_inv = Decimal(str(body.get("total_invoice_amount") or max(Decimal("0"), basic - disc + gst + addl)))
            qty = max(1, int(body.get("invoiced_quantity") or (grn.accepted_quantity if grn else 1)))
        except (ValueError, TypeError, InvalidOperation):
            return JsonResponse({"success": False, "error": "Invalid numeric values for invoice quantity or amounts."}, status=400)

        uploaded_file = request.FILES.get("invoice_file") if hasattr(request, "FILES") else None
        fname = (body.get("invoice_file_name") or (uploaded_file.name if uploaded_file else "")).strip()

        inv = None
        for _ in range(10):
            inv_num = explicit_inv_num or next_sequential_code(ProcurementInvoice, "invoice_number", "SINV-2026-", width=4)
            try:
                with transaction.atomic():
                    inv = ProcurementInvoice.objects.create(
                        invoice_number=inv_num,
                        requisition=po.requisition,
                        procurement_po=po,
                        procurement_grn=grn,
                        vendor=po.vendor,
                        supplier_name=(body.get("supplier_name") or (po.vendor.name if po.vendor else "")).strip(),
                        invoice_date=body.get("invoice_date") or datetime.date.today(),
                        due_date=body.get("due_date") or (datetime.date.today() + datetime.timedelta(days=30)),
                        payment_terms=body.get("payment_terms") or po.payment_terms or "Net 30 Days",
                        invoice_file=uploaded_file,
                        invoice_file_name=fname,
                        invoiced_quantity=qty,
                        basic_amount=basic,
                        discount_amount=disc,
                        gst_amount=gst,
                        additional_charges=addl,
                        total_invoice_amount=total_inv,
                        created_by=request.user,
                    )
                    items_in = body.get("items")
                    if isinstance(items_in, str):
                        try:
                            items_in = json.loads(items_in)
                        except Exception:
                            items_in = []
                    if isinstance(items_in, list):
                        for it in items_in:
                            ProcurementInvoiceItem.objects.create(
                                invoice=inv,
                                item_name=it.get("item_name", po.requisition.title),
                                quantity=int(it.get("quantity", qty)),
                                unit_price=Decimal(str(it.get("unit_price", 0))),
                                tax_amount=Decimal(str(it.get("tax_amount", 0))),
                                line_total=Decimal(str(it.get("line_total", 0))),
                            )

                    actor_name = request.user.get_full_name() or request.user.username
                    log_audit(po.requisition, 13, "Supplier Invoice Submitted", actor_name, "Accountant", f"Submitted invoice {inv.invoice_number} for {format_inr(total_inv)}.")
                    notify_roles(["ADMIN", "PROCUREMENT_HEAD"], po.requisition, f"Supplier Invoice Submitted: {inv.invoice_number}", f"Invoice {inv.invoice_number} ({format_inr(total_inv)}) submitted against {po.po_number}.", "INVOICE_SUBMITTED", "invoices")

                    # Run 3-way matching immediately!
                    inv = perform_three_way_match(inv.id, request.user)
                break
            except IntegrityError:
                if explicit_inv_num:
                    return JsonResponse({"success": False, "error": f"Invoice number '{explicit_inv_num}' already exists."}, status=400)
        if not inv:
            return JsonResponse({"success": False, "error": "Could not allocate unique invoice number."}, status=500)

        return JsonResponse({
            "success": True,
            "message": f"Invoice {inv.invoice_number} status: {inv.match_status}.",
            "invoice": serialize_proc_invoice(inv),
            "next_invoice_number": next_sequential_code(ProcurementInvoice, "invoice_number", "SINV-2026-", width=4),
        }, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@role_required("ACCOUNTANT", "ADMIN")
def api_proc_invoice_match(request, pk):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    inv = perform_three_way_match(int(pk), request.user)
    return JsonResponse({"success": True, "message": f"Three-way match result: {inv.match_status}", "invoice": serialize_proc_invoice(inv)})


@csrf_exempt
@role_required("ACCOUNTANT", "ADMIN")
def api_proc_invoice_correct_rematch(request, pk):
    """POST /api/procurement/invoices/<id>/correct-rematch/ - Authorized invoice correction + automatic 3-way re-match."""
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    inv = get_object_or_404(ProcurementInvoice, pk=pk)
    body = _parse_json_body(request)
    reason = (body.get("correction_reason") or body.get("reason") or "").strip()
    if not reason:
        return JsonResponse({"success": False, "error": "Correction reason is mandatory."}, status=400)

    try:
        if "invoiced_quantity" in body and body["invoiced_quantity"] not in (None, ""):
            inv.invoiced_quantity = max(1, int(body["invoiced_quantity"]))
        if "basic_amount" in body and body["basic_amount"] not in (None, ""):
            inv.basic_amount = Decimal(str(body["basic_amount"]))
        if "discount_amount" in body and body["discount_amount"] not in (None, ""):
            inv.discount_amount = Decimal(str(body["discount_amount"]))
        if "gst_amount" in body and body["gst_amount"] not in (None, ""):
            inv.gst_amount = Decimal(str(body["gst_amount"]))
        if "additional_charges" in body and body["additional_charges"] not in (None, ""):
            inv.additional_charges = Decimal(str(body["additional_charges"]))
        if "total_invoice_amount" in body and body["total_invoice_amount"] not in (None, ""):
            inv.total_invoice_amount = Decimal(str(body["total_invoice_amount"]))
        else:
            inv.total_invoice_amount = max(Decimal("0.00"), inv.basic_amount - inv.discount_amount + inv.gst_amount + inv.additional_charges)
        if body.get("supplier_name"):
            inv.supplier_name = str(body["supplier_name"]).strip()
    except (ValueError, TypeError, InvalidOperation):
        return JsonResponse({"success": False, "error": "Invalid numeric values for corrected invoice fields."}, status=400)

    actor_name = request.user.get_full_name() or request.user.username
    with transaction.atomic():
        inv.investigation_notes = f"Corrected by {actor_name}: {reason}".strip()
        inv.save()
        log_audit(inv.requisition, 13, "Invoice Corrected & Re-matched", actor_name, get_user_role(request.user), f"Updated {inv.invoice_number}: Qty={inv.invoiced_quantity}, Total={format_inr(inv.total_invoice_amount)}. Reason: {reason}")
        inv = perform_three_way_match(inv.id, request.user)

    return JsonResponse({
        "success": True,
        "message": f"Invoice {inv.invoice_number} corrected. Re-match status: {inv.match_status}.",
        "invoice": serialize_proc_invoice(inv),
    })


@csrf_exempt
@role_required("ACCOUNTANT", "ADMIN")
def api_proc_invoice_investigate(request, pk):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    inv = get_object_or_404(ProcurementInvoice, pk=pk)
    body = _parse_json_body(request)
    notes = (body.get("investigation_notes") or "").strip()
    if not notes:
        return JsonResponse({"success": False, "error": "Investigation notes are mandatory."}, status=400)
    action = body.get("action", "Note")

    inv.investigation_notes = notes
    if action == "Resolve" and body.get("confirm_verified"):
        inv.match_status = "Resolved"
        inv.verified_by = request.user
        inv.verified_at = timezone.now()
        inv.requisition.status = "Process Complete"
        inv.requisition.current_step = 14
        inv.requisition.save()
    inv.save()

    actor_name = request.user.get_full_name() or request.user.username
    log_audit(inv.requisition, 13, f"Invoice Exception Investigated ({action})", actor_name, get_user_role(request.user), notes)
    return JsonResponse({"success": True, "message": f"Investigation recorded for {inv.invoice_number}.", "invoice": serialize_proc_invoice(inv)})


@csrf_exempt
@procurement_access_required
def api_proc_invoice_file(request, pk):
    inv = get_object_or_404(ProcurementInvoice, pk=pk)
    err = _check_officer_isolation(request, inv.requisition)
    if err:
        return err
    if not inv.invoice_file:
        return JsonResponse({"success": False, "error": "No PDF file attached."}, status=404)
    fname = inv.invoice_file_name or inv.invoice_file.name.split("/")[-1]
    resp = FileResponse(inv.invoice_file.open("rb"))
    resp["Content-Disposition"] = f'inline; filename="{fname}"'
    return resp


# -----------------------------------------------------------------------------
# NOTIFICATIONS & ADMIN USER/ROLE MANAGEMENT
# -----------------------------------------------------------------------------
@csrf_exempt
@procurement_access_required
def api_notifications(request):
    notifs = ProcurementNotification.objects.filter(recipient=request.user).select_related("requisition").order_by("-created_at")[:50]
    unread = ProcurementNotification.objects.filter(recipient=request.user, is_read=False).count()
    return JsonResponse({
        "success": True,
        "unread_count": unread,
        "notifications": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "event_type": n.event_type,
                "target_screen": n.target_screen,
                "pr_number": n.requisition.requisition_id if n.requisition else None,
                "is_read": n.is_read,
                "created_at": n.created_at.strftime("%Y-%m-%d %H:%M"),
            }
            for n in notifs
        ],
    })


@csrf_exempt
@procurement_access_required
def api_notifications_mark_read(request):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    body = _parse_json_body(request)
    nid = body.get("notification_id")
    if nid:
        ProcurementNotification.objects.filter(pk=nid, recipient=request.user).update(is_read=True)
    else:
        ProcurementNotification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
    return JsonResponse({"success": True, "unread_count": ProcurementNotification.objects.filter(recipient=request.user, is_read=False).count()})


@csrf_exempt
@role_required("ADMIN")
def api_admin_users(request):
    if request.method == "GET":
        users = User.objects.all().select_related("profile").order_by("id")
        return JsonResponse({
            "success": True,
            "roles": [r[0] for r in UserProfile.ROLE_CHOICES],
            "users": [
                {
                    "id": u.id,
                    "username": u.username,
                    "name": u.get_full_name() or u.username,
                    "email": u.email,
                    "role": get_user_role(u),
                    "department": u.profile.department if hasattr(u, "profile") and u.profile else "Operations",
                    "designation": u.profile.designation if hasattr(u, "profile") and u.profile else "",
                    "is_active": u.is_active,
                }
                for u in users
            ],
        })
    elif request.method == "POST":
        if get_user_role(request.user) not in ("ADMIN", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"):
            return JsonResponse({"success": False, "error": "Only Procurement Team or Admins can register suppliers."}, status=403)
        body = _parse_json_body(request)
        username = (body.get("username") or "").strip()
        password = body.get("password") or "pass1234"
        if not username or User.objects.filter(username__iexact=username).exists():
            return JsonResponse({"success": False, "error": "Unique username is required."}, status=400)
        valid_roles = {r[0] for r in UserProfile.ROLE_CHOICES}
        role = (body.get("role") or "REQUESTER").upper().strip()
        if role not in valid_roles:
            return JsonResponse({"success": False, "error": f"Invalid role '{role}'. Valid roles: {', '.join(sorted(valid_roles))}."}, status=400)
        try:
            with transaction.atomic():
                u = User.objects.create_user(
                    username=username,
                    email=body.get("email", f"{username}@adhoc.corp"),
                    password=password,
                    first_name=body.get("first_name", username.capitalize()),
                    last_name=body.get("last_name", ""),
                    is_staff=(role == "ADMIN"),
                    is_superuser=(role == "ADMIN"),
                )
                UserProfile.objects.create(
                    user=u,
                    role=role,
                    department=body.get("department", "Engineering"),
                    designation=body.get("designation", role.replace("_", " ").title()),
                )
        except IntegrityError:
            return JsonResponse({"success": False, "error": "Username or email already exists."}, status=400)
        return JsonResponse({"success": True, "message": f"User {username} ({role}) created.", "user": {"id": u.id, "username": u.username, "role": role}}, status=201)
    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@role_required("ADMIN")
def api_admin_user_update(request, pk):
    if request.method not in ("PUT", "PATCH", "POST"):
        return HttpResponseNotAllowed(["PUT", "PATCH", "POST"])
    u = get_object_or_404(User, pk=pk)
    body = _parse_json_body(request)
    prof, _ = UserProfile.objects.get_or_create(user=u)
    if "role" in body and body["role"]:
        valid_roles = {r[0] for r in UserProfile.ROLE_CHOICES}
        new_role = str(body["role"]).upper().strip()
        if new_role not in valid_roles:
            return JsonResponse({"success": False, "error": f"Invalid role '{new_role}'."}, status=400)
        prof.role = new_role
        u.is_staff = prof.role == "ADMIN"
        u.is_superuser = prof.role == "ADMIN"
    if "department" in body:
        prof.department = body["department"]
    if "designation" in body:
        prof.designation = body["designation"]
    if "is_active" in body:
        u.is_active = bool(body["is_active"])
    u.save()
    prof.save()
    return JsonResponse({"success": True, "message": f"Updated user {u.username} ({prof.role})."})


# -----------------------------------------------------------------------------
# VENDORS, AUDIT LOGS, REPORTS & LEGACY ENDPOINTS
# -----------------------------------------------------------------------------
@csrf_exempt
@procurement_access_required
def api_procurement_vendors(request):
    if request.method == "GET":
        qs = ProcurementVendor.objects.all().order_by("name")
        return JsonResponse({"success": True, "count": qs.count(), "vendors": [serialize_vendor(v) for v in qs]})
    elif request.method == "POST":
        if get_user_role(request.user) not in ("ADMIN", "PROCUREMENT_HEAD", "PROCUREMENT_OFFICER"):
            return JsonResponse({"success": False, "error": "Only Procurement Team or Admins can register suppliers."}, status=403)
        body = _parse_json_body(request)
        name = (body.get("name") or body.get("vendor_name") or "").strip()
        if not name:
            return JsonResponse({"success": False, "error": "Vendor name is required."}, status=400)
        explicit_code = (body.get("vendor_code") or "").strip()
        v = None
        for _ in range(10):
            code = explicit_code or next_sequential_code(ProcurementVendor, "vendor_code", "VEN-2026-", width=3)
            try:
                with transaction.atomic():
                    v = ProcurementVendor.objects.create(
                        name=name,
                        vendor_code=code,
                        contact_person=body.get("contact_person", ""),
                        email=body.get("email") or body.get("official_email") or "sales@vendor.com",
                        phone=body.get("phone", ""),
                        address=body.get("address") or body.get("business_address") or "",
                        tax_id=body.get("tax_id", ""),
                        category=body.get("category") or body.get("primary_category") or "Hardware & Compute",
                        vetting_status=body.get("vetting_status", "Vetted"),
                        is_approved=bool(body.get("is_approved", True)),
                        rating=Decimal(str(body.get("rating", 4.5))),
                        bank_account_last4=str(body.get("bank_account_last4", "") or "")[:12],
                        bank_details_verified=bool(body.get("bank_details_verified", True)),
                    )
                break
            except IntegrityError:
                if explicit_code:
                    return JsonResponse({"success": False, "error": f"Vendor code '{explicit_code}' already exists."}, status=400)
        if not v:
            return JsonResponse({"success": False, "error": "Could not allocate unique vendor code."}, status=500)
        return JsonResponse({"success": True, "message": f"Vendor {v.name} registered.", "vendor": serialize_vendor(v)}, status=201)
    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@role_required("ADMIN", "PROCUREMENT_HEAD", "HOD", "ACCOUNTANT")
def api_procurement_audit_logs(request):
    role = get_user_role(request.user)
    req_id = request.GET.get("req_id")
    search_q = (request.GET.get("q") or "").strip()

    qs = ProcurementAuditLog.objects.select_related("requisition").all().order_by("-timestamp")
    wh_qs = WorkflowHistory.objects.select_related("requisition").all().order_by("-timestamp")

    if role == "PROCUREMENT_OFFICER":
        qs = qs.filter(requisition__assigned_officer=request.user)
        wh_qs = wh_qs.filter(requisition__assigned_officer=request.user)
    if req_id:
        qs = qs.filter(requisition__requisition_id=req_id)
        wh_qs = wh_qs.filter(requisition__requisition_id=req_id)
    if search_q:
        qs = qs.filter(
            Q(requisition__requisition_id__icontains=search_q)
            | Q(action__icontains=search_q)
            | Q(actor_name__icontains=search_q)
            | Q(details__icontains=search_q)
        )
        wh_qs = wh_qs.filter(
            Q(requisition__requisition_id__icontains=search_q)
            | Q(from_status__icontains=search_q)
            | Q(to_status__icontains=search_q)
            | Q(actor__icontains=search_q)
            | Q(comments__icontains=search_q)
        )

    logs = [
        {
            "id": lg.id,
            "requisition_id": lg.requisition.requisition_id if lg.requisition else "GLOBAL",
            "step_number": lg.step_number,
            "step_name": lg.step_name,
            "action": lg.action,
            "actor_name": lg.actor_name,
            "actor_role": lg.actor_role,
            "timestamp": lg.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
            "details": lg.details,
        }
        for lg in qs[:150]
    ]
    transitions = [
        {
            "id": wh.id,
            "requisition_id": wh.requisition.requisition_id if wh.requisition else "GLOBAL",
            "from_step": wh.from_step,
            "to_step": wh.to_step,
            "previous_status": wh.from_status,
            "new_status": wh.to_status,
            "decision": wh.decision,
            "action_by": wh.actor,
            "timestamp": wh.timestamp.strftime("%Y-%m-%d %H:%M:%S") if wh.timestamp else "",
            "remarks": wh.comments,
        }
        for wh in wh_qs[:100]
    ]
    return JsonResponse({"success": True, "count": len(logs), "audit_logs": logs, "workflow_history": transitions})


@csrf_exempt
@role_required("ADMIN", "PROCUREMENT_HEAD", "ACCOUNTANT", "HOD")
def api_procurement_reports(request):
    """GET /api/procurement/reports/ - Complete procurement summary & financial metrics."""
    dept_spend = []
    for row in PurchaseRequisition.objects.values("department").annotate(pr_count=Count("id"), est_total=Sum("estimated_total_cost")).order_by("-est_total"):
        dept_spend.append({
            "department": row["department"],
            "pr_count": row["pr_count"],
            "estimated_total": float(row["est_total"] or 0),
            "estimated_total_formatted": format_inr(row["est_total"] or 0),
        })
    vendor_spend = []
    for row in ProcurementPO.objects.values("vendor__name").annotate(po_count=Count("id"), po_total=Sum("total_amount")).order_by("-po_total"):
        vendor_spend.append({
            "vendor_name": row["vendor__name"],
            "po_count": row["po_count"],
            "po_total": float(row["po_total"] or 0),
            "po_total_formatted": format_inr(row["po_total"] or 0),
        })
    return JsonResponse({
        "success": True,
        "department_spend": dept_spend,
        "vendor_spend": vendor_spend,
        "stock_valuation": format_inr(sum(s.last_unit_cost * s.available_quantity for s in StockItem.objects.all())),
        "total_invoices_matched": ProcurementInvoice.objects.filter(match_status__in=["Matched / Verified", "Resolved"]).count(),
        "total_invoices_exception": ProcurementInvoice.objects.filter(match_status="Exception / On Hold").count(),
        "workflow_kpis": compute_procurement_kpis(),
    })


@csrf_exempt
@procurement_access_required
def api_procurement_assets(request):
    qs = AssetRegister.objects.select_related("requisition").all().order_by("-id")
    assets = [
        {
            "id": a.id, "asset_tag": a.asset_tag, "name": a.name, "category": a.category,
            "serial_number": a.serial_number, "purchase_cost": float(a.purchase_cost),
            "purchase_date": str(a.purchase_date), "useful_life_months": a.useful_life_months,
            "custodian": a.custodian, "location": a.location, "status": a.status,
            "requisition_id": a.requisition.requisition_id if a.requisition else "",
        }
        for a in qs
    ]
    return JsonResponse({"success": True, "count": len(assets), "assets": assets})


@csrf_exempt
@procurement_access_required
def api_procurement_licences(request):
    qs = LicenceRegister.objects.select_related("requisition").all().order_by("-id")
    licences = [
        {
            "id": l.id, "license_id": l.license_id, "software_name": l.software_name,
            "publisher": l.publisher, "license_type": l.license_type, "seats_allocated": l.seats_allocated,
            "assigned_department": l.assigned_department, "expiry_date": str(l.expiry_date),
            "annual_cost": float(l.annual_cost), "status": l.status,
            "requisition_id": l.requisition.requisition_id if l.requisition else "",
        }
        for l in qs
    ]
    return JsonResponse({"success": True, "count": len(licences), "licences": licences})


# Legacy step compatibility endpoints
@csrf_exempt
@admin_required
def api_procurement_step_2_budget(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    execute_step_2_check_budget(req, body.get("is_approved", True), body.get("cost_centre", req.cost_centre), body.get("allocated_budget", 50000), body.get("available_balance", 45000), body.get("rejection_reason", ""), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@role_required("HOD", "ADMIN")
def api_procurement_step_3_dept_approval(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    execute_step_3_dept_approval(req, body.get("is_approved", True), body.get("comments", ""), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "ADMIN")
def api_procurement_step_4_rfq(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    execute_step_4_request_quotes(req, body.get("title"), body.get("specifications"), body.get("delivery_requirements"), body.get("submission_deadline"), body.get("vendor_ids", []), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "ADMIN")
def api_procurement_step_5_compare_and_pick(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    rfq = req.rfqs.last() or execute_step_4_request_quotes(req, f"RFQ for {req.title}", req.specification_notes, "", None, [], request.user)
    execute_step_5_compare_and_pick(req, rfq, body.get("quotes", []), body.get("selected_vendor_id"), body.get("justification", "Best value"), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@admin_required
def api_procurement_step_6_vet_vendor(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    execute_step_6_vet_vendor(req, body.get("is_approved", True), True, True, True, True, body.get("notes", ""), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@admin_required
def api_procurement_step_7_sign_contract(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    execute_step_7_sign_contract(req, body.get("title"), True, True, True, True, body.get("legal_comments", ""), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "ADMIN")
def api_procurement_step_8_issue_po(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    try:
        execute_step_8_issue_po(req, body.get("payment_terms", "Net 30 Days"), body.get("delivery_due_date"), body.get("notes", ""), request.user)
    except ValueError as ve:
        return JsonResponse({"success": False, "error": str(ve)}, status=400)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@procurement_access_required
def api_procurement_step_8_po_pdf(request, pk):
    req = _get_req_by_pk_or_code(pk)
    if not hasattr(req, "procurement_po"):
        return JsonResponse({"success": False, "error": "Purchase Order has not been issued yet."}, status=400)
    pdf_bytes = generate_procurement_po_pdf(req.procurement_po)
    resp = HttpResponse(pdf_bytes, content_type="application/pdf")
    resp["Content-Disposition"] = f'attachment; filename="Purchase_Order_{req.procurement_po.po_number}.pdf"'
    return resp


@csrf_exempt
@role_required("STORE_USER", "ADMIN")
def api_procurement_step_9_receive_delivery(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    execute_step_9_receive_delivery(req, body.get("delivery_note_ref"), body.get("received_quantity"), body.get("item_specification_verified", True), body.get("product_condition_working", True), body.get("is_accepted", True), body.get("dispute_notes", ""), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@role_required("ACCOUNTANT", "ADMIN")
def api_procurement_step_10_match_invoice(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    execute_step_10_match_invoice(req, body.get("vendor_invoice_number"), body.get("invoice_date"), body.get("invoice_subtotal"), body.get("invoice_tax"), body.get("invoice_total"), body.get("is_matched", True), body.get("discrepancy_details", ""), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@role_required("ACCOUNTANT", "ADMIN")
def api_procurement_step_11_approve_and_pay(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    execute_step_11_approve_and_pay(req, body.get("payment_method"), body.get("payment_reference"), body.get("payment_voucher_number"), body.get("finance_notes"), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@role_required("ACCOUNTANT", "ADMIN")
def api_procurement_step_12_record_in_books(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    execute_step_12_record_in_books(req, body.get("classification", "CapEx"), body.get("debit_account"), body.get("credit_account"), body.get("is_asset", True), body.get("asset_data", {}), body.get("is_license", False), body.get("license_data", {}), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ADMIN")
def api_procurement_step_13_vendor_scorecard(request, pk):
    req = _get_req_by_pk_or_code(pk)
    body = _parse_json_body(request)
    execute_step_13_vendor_scorecard(req, body.get("delivery_score", 5), body.get("quality_score", 5), body.get("reliability_score", 5), body.get("support_score", 5), body.get("strengths", ""), body.get("issues_reported", ""), body.get("future_recommendation", ""), request.user)
    return JsonResponse({"success": True, "requisition": serialize_requisition_detail(req)})


@csrf_exempt
@procurement_access_required
def api_rfq_comparison(request, pk):
    rfq = get_object_or_404(RFQ, pk=pk)
    err = _check_officer_isolation(request, rfq.requisition)
    if err:
        return err
    quotes = list(rfq.quotations.all().select_related("vendor"))
    if not quotes:
        return JsonResponse({"success": True, "has_quotes": False, "rfq": serialize_rfq(rfq), "quotes": [], "quotations": [], "comparison": None})
    lowest_price = min((q.total_landed_cost or q.total_quote_price) for q in quotes)
    max_warranty = max(q.warranty_months for q in quotes)
    min_lead_time = min(q.delivery_lead_time_days for q in quotes)
    matrix = [
        {
            "quotation": serialize_quotation(q),
            "is_lowest_price": (q.total_landed_cost or q.total_quote_price) == lowest_price,
            "is_best_warranty": q.warranty_months == max_warranty,
            "is_fastest_delivery": q.delivery_lead_time_days == min_lead_time,
        }
        for q in quotes
    ]
    return JsonResponse({
        "success": True,
        "has_quotes": True,
        "rfq": serialize_rfq(rfq),
        "lowest_price": float(lowest_price),
        "lowest_price_formatted": format_inr(lowest_price),
        "quotes": matrix,
        "quotations": [serialize_quotation(q) for q in quotes],
    })


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "ADMIN")
def api_rfq_submit_selection(request, pk):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    rfq = get_object_or_404(RFQ, pk=pk)
    err = _check_officer_isolation(request, rfq.requisition)
    if err:
        return err
    body = _parse_json_body(request)
    vendor_id = body.get("winning_vendor_id") or body.get("selected_vendor_id")
    justification = (body.get("selection_justification") or body.get("justification") or "").strip()
    if not vendor_id or not justification:
        return JsonResponse({"success": False, "error": "winning_vendor_id and justification are required."}, status=400)
    # Delegate to Comparative Statement creation if tech/comm accepted, or save directly
    req = rfq.requisition
    winning_vendor = get_object_or_404(ProcurementVendor, pk=vendor_id)
    rec_q = rfq.quotations.filter(vendor=winning_vendor).first()
    if rec_q and rec_q.technical_status == "Technically Accepted" and rec_q.commercial_status == "Commercially Accepted":
        request._body = json.dumps({
            "recommended_vendor_id": vendor_id,
            "selection_justification": justification,
            "comparison_notes": body.get("comparison_notes", ""),
        }).encode("utf-8")
        return api_create_comparative_statement(request, req.id)
    return JsonResponse({
        "success": False,
        "error": "Selected vendor quotation must pass Technical Evaluation (Requester) and Commercial Evaluation (Accountant) before Comparative Statement submission.",
    }, status=400)


# -----------------------------------------------------------------------------
# 9-STEP WORKFLOW STATUS REPORT, ORDER FULFILLMENT & VENDOR BANK DETAILS
# -----------------------------------------------------------------------------
@csrf_exempt
@procurement_access_required
def api_requisition_workflow_status(request, pk):
    """GET /api/procurement/requisitions/<pk>/workflow-status/ - Standardized 9-step & 5-part output."""
    req = _get_req_by_pk_or_code(pk)
    err = _check_officer_isolation(request, req)
    if err:
        return err
    return JsonResponse({
        "success": True,
        "workflow_status": build_nine_step_status(req),
        "steps_meta": NINE_STEP_FLOW_META,
    })


@csrf_exempt
@procurement_access_required
def api_workflow_overview(request):
    """GET /api/procurement/workflow-overview/ - Summary of PRs mapped into Steps 1-9."""
    role = get_user_role(request.user)
    qs = PurchaseRequisition.objects.select_related(
        "selected_vendor", "assigned_officer", "hod_user", "procurement_head_user", "final_hod_user",
        "procurement_po", "procurement_po__vendor", "comparative_statement", "payment_approval",
    ).prefetch_related(
        "rfqs", "procurement_grns", "procurement_invoices", "procurement_po__proc_payments"
    ).order_by("-id")
    if role == "PROCUREMENT_OFFICER":
        qs = qs.filter(assigned_officer=request.user)
    elif role == "REQUESTER":
        qs = qs.filter(Q(requester_user=request.user) | Q(requester_name__iexact=request.user.get_full_name()))

    items = [build_nine_step_status(r) for r in qs[:50]]
    return JsonResponse({
        "success": True,
        "count": len(items),
        "steps_meta": NINE_STEP_FLOW_META,
        "workflow_kpis": compute_procurement_kpis(),
        "records": items,
    })


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "STORE_USER", "ADMIN")
def api_proc_po_fulfillment(request, pk):
    """POST /api/procurement/purchase-orders/<pk>/fulfillment/ - Updates Step 5 dispatch/shipment tracking."""
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    po = get_object_or_404(ProcurementPO, pk=pk)
    err = _check_officer_isolation(request, po.requisition)
    if err:
        return err
    body = _parse_json_body(request)
    new_ship = (body.get("shipment_status") or "").strip()
    valid_ship = ("Awaiting Shipment", "Dispatched", "In Transit", "Partially Delivered", "Delivered")
    if new_ship and new_ship not in valid_ship:
        return JsonResponse({"success": False, "error": f"Invalid shipment_status. Allowed: {', '.join(valid_ship)}"}, status=400)
    if new_ship:
        po.shipment_status = new_ship
    if "dispatch_tracking" in body:
        po.dispatch_tracking = str(body.get("dispatch_tracking") or "")[:140]
    if po.shipment_status == "Delivered" and not po.fulfilled_at:
        po.fulfilled_at = timezone.now()
    po.save()
    actor = request.user.get_full_name() or request.user.username
    log_audit(po.requisition, 12, "Order Fulfillment Updated", actor, get_user_role(request.user), f"PO {po.po_number}: {po.shipment_status} (Ref: {po.dispatch_tracking or '-'})")
    return JsonResponse({"success": True, "message": f"PO {po.po_number} fulfillment updated to {po.shipment_status}.", "purchase_order": serialize_proc_po(po)})


@csrf_exempt
@role_required("PROCUREMENT_OFFICER", "PROCUREMENT_HEAD", "ACCOUNTANT", "ADMIN")
def api_vendor_bank_update(request, pk):
    """POST /api/procurement/vendors/<pk>/bank-details/ - Informational vendor bank update/verification."""
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    v = get_object_or_404(ProcurementVendor, pk=pk)
    body = _parse_json_body(request)
    if "bank_account_last4" in body:
        v.bank_account_last4 = str(body.get("bank_account_last4") or "")[:12]
    if "bank_details_verified" in body:
        v.bank_details_verified = bool(body.get("bank_details_verified"))
    if "is_approved" in body:
        v.is_approved = bool(body.get("is_approved"))
    v.save()
    return JsonResponse({"success": True, "message": f"Vendor {v.name} details updated.", "vendor": serialize_vendor(v)})
