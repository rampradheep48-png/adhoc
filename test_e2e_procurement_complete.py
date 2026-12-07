"""
Comprehensive End-to-End Integration Test Suite for the Complete Procurement Management System.
Tests real PostgreSQL models, Django REST endpoints, RBAC, officer isolation, PDF generation,
14-stage BPM lifecycle, partial/full GRN stock updates, 3-way matching exceptions & resolution,
and Admin Lite preservation against live database.
"""

import os
import sys
import json
import datetime
from io import BytesIO

# Ensure backend package is importable
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "adhoc_site.settings")
import django
django.setup()

from django.test import Client
from django.core.files.uploadedfile import SimpleUploadedFile
from adhoc.models import (
    PurchaseRequisition, RFQ, VendorQuotation, ComparativeStatement,
    ProcurementPO, ProcurementGRN, StockItem, StockTransaction,
    ProcurementInvoice, ProcurementNotification, ProcurementVendor,
    QuotationCorrectionHistory,
)


def login_as(username, password):
    c = Client()
    resp = c.post("/api/auth/login/", data=json.dumps({"username": username, "password": password}), content_type="application/json")
    assert resp.status_code == 200 and resp.json().get("success"), f"Login failed for {username}: {resp.content}"
    return c


def run_suite():
    ts = datetime.datetime.now().strftime("%H%M%S")
    print(f"=== STARTING COMPLETE PROCUREMENT E2E TEST SUITE (RUN {ts}) ===")

    # 1. Verify Admin Lite Preservation & Strict 403 Block on Procurement
    c_lite = login_as("Admin lite", "adhoc_owner_Admin_lite@123")
    r_po = c_lite.get("/api/purchase-orders/")
    assert r_po.status_code == 200, f"Admin Lite existing Purchase module broken: {r_po.status_code}"
    r_proc_blocked = c_lite.get("/api/procurement/requisitions/")
    assert r_proc_blocked.status_code == 403, f"Admin Lite NOT blocked from procurement! Got {r_proc_blocked.status_code}"
    print("[PASS] 1. Admin Lite preserves existing Purchase module (200) and is strictly blocked from Procurement (403).")

    # Clients for all operational roles
    c_admin = login_as("admin", "adhoc_owner_Admin@123")
    c_req = login_as("requester", "adhoc_owner _req@123")
    c_hod = login_as("hod", "adhoc_owner _hod@123")
    c_head = login_as("prochead", "adhoc_owner _pro_head@123")
    c_off1 = login_as("procofficer", "adhoc_owner _pro_officer@123")
    c_off2 = login_as("officer2", "officer123")
    c_acc = login_as("accountant", "adhoc_owner _accountant@123")
    c_store = login_as("store", "adhoc_owner _store@123")

    # 2. Module 1: Requester creates PR Draft -> edits -> submits -> PR PDF
    due_date = str(datetime.date.today() + datetime.timedelta(days=20))
    r_draft = c_req.post("/api/procurement/requisitions/", data=json.dumps({
        "title": f"E2E Enterprise Edge Switches {ts}",
        "department": "Engineering",
        "cost_centre": "CC-ENG-E2E",
        "required_delivery_date": due_date,
        "urgency": "High",
        "business_justification": "Core network upgrade for Bengaluru R&D cluster.",
        "specification_notes": "48-port 10GbE Managed L3 Switch, Redundant PSU",
        "save_as_draft": True,
        "items": [{"item_name": f"L3 Switch 48P {ts}", "category": "Networking", "quantity": 5, "unit_measure": "Units", "estimated_unit_price": 45000}],
    }), content_type="application/json")
    assert r_draft.status_code == 201, f"Draft create failed: {r_draft.content}"
    pr_data = r_draft.json()["requisition"]
    pr_id = pr_data["id"]
    pr_code = pr_data["requisition_id"]
    assert pr_data["status"] == "Draft"
    assert abs(pr_data["estimated_total_cost"] - 225000.0) < 0.01

    # Edit draft to qty 6
    r_edit = c_req.put(f"/api/procurement/requisitions/{pr_id}/", data=json.dumps({
        "items": [{"item_name": f"L3 Switch 48P {ts}", "category": "Networking", "quantity": 6, "unit_measure": "Units", "estimated_unit_price": 45000}],
    }), content_type="application/json")
    assert r_edit.status_code == 200 and abs(r_edit.json()["requisition"]["estimated_total_cost"] - 270000.0) < 0.01

    # Submit PR to HOD + check PR PDF
    r_sub = c_req.post(f"/api/procurement/requisitions/{pr_id}/submit/", data="{}", content_type="application/json")
    assert r_sub.status_code == 200 and r_sub.json()["requisition"]["status"] == "Pending HOD Approval"
    r_pr_pdf = c_req.get(f"/api/procurement/requisitions/{pr_id}/pdf/")
    assert r_pr_pdf.status_code == 200 and r_pr_pdf.content.startswith(b"%PDF-1."), "PR PDF failed"
    print(f"[PASS] 2. Module 1: PR {pr_code} drafted, edited, submitted to HOD, and PR PDF generated.")

    # 3. Module 2: HOD PR Approval (test mandatory reject reason + approve)
    r_hod_bad_rej = c_hod.post(f"/api/procurement/hod/{pr_id}/reject/", data=json.dumps({"reason": ""}), content_type="application/json")
    assert r_hod_bad_rej.status_code == 400
    r_hod_app = c_hod.post(f"/api/procurement/hod/{pr_id}/approve/", data=json.dumps({"comments": "Approved for Q4 upgrade"}), content_type="application/json")
    assert r_hod_app.status_code == 200 and r_hod_app.json()["requisition"]["status"] == "HOD Approved"
    print(f"[PASS] 3. Module 2: HOD approved PR {pr_code} & forwarded to Procurement Team.")

    # 4. Module 3: Procurement Head Assign & Reassign + Officer Isolation
    officers = c_head.get("/api/procurement/officers/").json()["officers"]
    off1_id = next(o["id"] for o in officers if o["username"] == "procofficer")
    off2_id = next(o["id"] for o in officers if o["username"] == "officer2")

    r_asg1 = c_head.post("/api/procurement/head/assign/", data=json.dumps({
        "requisition_id": pr_id, "officer_id": off1_id, "priority": "High", "instructions": "Collect 2+ OEM quotes",
    }), content_type="application/json")
    assert r_asg1.status_code == 200

    # Officer2 must get 403 Forbidden!
    r_iso = c_off2.get(f"/api/procurement/requisitions/{pr_id}/")
    assert r_iso.status_code == 403, f"Officer isolation failed! Officer2 got {r_iso.status_code}"

    # Reassign from off1 -> off2 -> back to off1
    r_reasg = c_head.post("/api/procurement/head/reassign/", data=json.dumps({
        "requisition_id": pr_id, "new_officer_id": off2_id, "reassignment_reason": "Load balancing check",
    }), content_type="application/json")
    assert r_reasg.status_code == 200
    assert c_off1.get(f"/api/procurement/requisitions/{pr_id}/").status_code == 403
    r_reasg2 = c_head.post("/api/procurement/head/reassign/", data=json.dumps({
        "requisition_id": pr_id, "new_officer_id": off1_id, "reassignment_reason": "Lead sourcing officer back",
    }), content_type="application/json")
    assert r_reasg2.status_code == 200 and c_off1.get(f"/api/procurement/requisitions/{pr_id}/").status_code == 200
    print("[PASS] 4. Module 3: Officer assignment, audit-logged reassignment & strict 403 officer isolation verified.")

    # 5. Module 4: RFQ Create, Dispatch, RFQ PDF, Deadline Enforcement & Quote Upload
    vendors = c_off1.get("/api/procurement/vendors/").json()["vendors"]
    v1_id, v2_id = vendors[0]["id"], vendors[1]["id"]
    past_dl = str(datetime.date.today() - datetime.timedelta(days=2))
    r_rfq = c_off1.post("/api/procurement/rfqs/", data=json.dumps({
        "requisition_id": pr_id,
        "title": f"RFQ Switches {ts}",
        "submission_deadline": past_dl,
        "vendor_ids": [v1_id, v2_id],
    }), content_type="application/json")
    assert r_rfq.status_code == 201
    rfq_id = r_rfq.json()["rfq"]["id"]
    assert c_off1.post(f"/api/procurement/rfqs/{rfq_id}/dispatch/", data="{}", content_type="application/json").status_code == 200
    assert c_off1.get(f"/api/procurement/rfqs/{rfq_id}/pdf/").content.startswith(b"%PDF-1.")

    # Deadline passed -> upload must fail (400 DEADLINE_PASSED)
    r_late_block = c_off1.post(f"/api/procurement/rfqs/{rfq_id}/quotations/", data=json.dumps({
        "vendor_id": v1_id, "unit_price": 40000, "quoted_quantity": 6,
    }), content_type="application/json")
    assert r_late_block.status_code == 400 and r_late_block.json().get("code") == "DEADLINE_PASSED"

    # Procurement Head grants late override
    future_dl = str(datetime.date.today() + datetime.timedelta(days=5))
    assert c_head.post(f"/api/procurement/rfqs/{rfq_id}/allow-late/", data=json.dumps({"reason": "OEM requested 48h extension", "new_deadline": future_dl}), content_type="application/json").status_code == 200

    # Upload 2 quotations with PDF attachment (Vendor 1 L1 cheaper, Vendor 2 higher)
    pdf_mock = SimpleUploadedFile("vendor_quote.pdf", b"%PDF-1.4\n%%EOF", content_type="application/pdf")
    r_q1 = c_off1.post(f"/api/procurement/rfqs/{rfq_id}/quotations/", data={
        "vendor_id": str(v1_id), "quote_number": f"QT-V1-{ts}", "quoted_quantity": "6",
        "unit_price": "40000", "gross_amount": "240000", "discount_amount": "10000",
        "gst_percentage": "18", "gst_amount": "41400", "delivery_charges": "2000",
        "delivery_lead_time_days": "15", "warranty_months": "24", "brand_model": "BasicSwitch",
        "quotation_file": pdf_mock,
    })
    assert r_q1.status_code == 201, f"Quote 1 upload failed: {r_q1.content}"
    q1_id = r_q1.json()["quotation"]["id"]

    r_q2 = c_off1.post(f"/api/procurement/rfqs/{rfq_id}/quotations/", data=json.dumps({
        "vendor_id": v2_id, "quote_number": f"QT-V2-{ts}", "quoted_quantity": 6,
        "unit_price": 44000, "gross_amount": 264000, "discount_amount": 0,
        "gst_percentage": 18, "gst_amount": 47520, "delivery_charges": 2480,
        "delivery_lead_time_days": 7, "warranty_months": 36, "brand_model": "EnterprisePro 9000",
    }), content_type="application/json")
    assert r_q2.status_code == 201
    q2_id = r_q2.json()["quotation"]["id"]
    print("[PASS] 5. Module 4: RFQ dispatched, RFQ PDF generated, deadline gate verified, and 2 vendor quotes uploaded.")

    # 6. Module 5: Technical Evaluation (Requester) + Rejected gate before Commercial Eval
    r_te1 = c_req.post(f"/api/procurement/requisitions/{pr_id}/technical-eval/", data=json.dumps({
        "evaluations": [
            {"quotation_id": q1_id, "decision": "Technically Rejected", "remarks": "Missing redundant PSU"},
            {"quotation_id": q2_id, "decision": "Technically Accepted", "remarks": "Full L3 & dual PSU compliance"},
        ]
    }), content_type="application/json")
    assert r_te1.status_code == 200

    # Try evaluating rejected Q1 commercially -> MUST FAIL 400
    r_ce_block = c_acc.post(f"/api/procurement/requisitions/{pr_id}/commercial-eval/", data=json.dumps({
        "evaluations": [{"quotation_id": q1_id, "decision": "Commercially Accepted", "remarks": "Try bypass"}]
    }), content_type="application/json")
    assert r_ce_block.status_code == 400, f"Rejected quote entered Commercial Eval! {r_ce_block.content}"

    # Re-evaluate Q1 after clarification -> accept both so we compare 2 vendors in CS
    assert c_req.post(f"/api/procurement/requisitions/{pr_id}/technical-eval/", data=json.dumps({
        "evaluations": [
            {"quotation_id": q1_id, "decision": "Technically Accepted", "remarks": "Vendor clarified dual PSU included", "is_reevaluation": True},
        ]
    }), content_type="application/json").status_code == 200
    print("[PASS] 6. Module 5: Technical evaluation & rejected-quote Commercial Eval gate verified.")

    # 7. Module 6: Commercial Evaluation (Accountant) + Quotation Correction History
    assert c_acc.post(f"/api/procurement/quotations/{q2_id}/correct/", data=json.dumps({
        "delivery_charges": "2480.00", "discount_amount": "4000.00", "reason": "Negotiated volume freight waiver"
    }), content_type="application/json").status_code == 200
    assert QuotationCorrectionHistory.objects.filter(quotation_id=q2_id).exists()

    r_ce_ok = c_acc.post(f"/api/procurement/requisitions/{pr_id}/commercial-eval/", data=json.dumps({
        "evaluations": [
            {"quotation_id": q1_id, "decision": "Commercially Accepted", "remarks": "Taxes & freight verified"},
            {"quotation_id": q2_id, "decision": "Commercially Accepted", "remarks": "Discount & freight verified"},
        ]
    }), content_type="application/json")
    assert r_ce_ok.status_code == 200
    print("[PASS] 7. Module 6: Commercial evaluation & immutable Quotation Correction History verified.")

    # 8. Module 7: Comparative Statement (select higher Vendor 2 deliberately with justification + CS PDF)
    r_cs = c_off1.post(f"/api/procurement/requisitions/{pr_id}/comparative-statement/", data=json.dumps({
        "recommended_vendor_id": v2_id,
        "selection_justification": "Faster 7-day delivery and 36-month OEM warranty outweighs minor price delta over L1.",
    }), content_type="application/json")
    assert r_cs.status_code in (200, 201), f"CS create failed: {r_cs.status_code} {r_cs.content}"
    cs_obj = r_cs.json()["comparative_statement"]
    cs_id = cs_obj["id"]
    assert cs_obj["recommended_vendor_id"] == v2_id and cs_obj["lowest_landed_vendor_id"] == v1_id
    assert c_off1.get(f"/api/procurement/comparative-statements/{cs_id}/pdf/").content.startswith(b"%PDF-1.")
    print(f"[PASS] 8. Module 7: Comparative Statement {cs_obj['cs_number']} generated (L1 highlighted, non-L1 explicitly justified) + CS PDF generated.")

    # 9. Module 8: Procurement Head Approval (test Revised CS branch + Approve)
    assert c_head.post(f"/api/procurement/comparative-statements/{cs_id}/procurement-decide/", data=json.dumps({
        "decision": "Revised CS", "remarks": "Confirm warranty SLA wording"
    }), content_type="application/json").status_code == 200
    assert c_off1.post(f"/api/procurement/requisitions/{pr_id}/comparative-statement/", data=json.dumps({
        "recommended_vendor_id": v2_id,
        "selection_justification": "Updated: 36-month NBD on-site SLA verified with OEM.",
    }), content_type="application/json").status_code in (200, 201)
    assert c_head.post(f"/api/procurement/comparative-statements/{cs_id}/procurement-decide/", data=json.dumps({
        "decision": "Approve", "remarks": "Endorsed for Final HOD approval"
    }), content_type="application/json").status_code == 200
    print("[PASS] 9. Module 8: Procurement Head Revised CS loop & final endorsement verified.")

    # 10. Module 9 & 10: PO Creation BLOCKED before Final HOD -> Final HOD Approves -> PO Created & PO PDF
    r_po_blocked = c_off1.post(f"/api/procurement/requisitions/{pr_id}/create-po/", data="{}", content_type="application/json")
    assert r_po_blocked.status_code == 400 and r_po_blocked.json().get("code") == "FINAL_HOD_APPROVAL_REQUIRED"

    assert c_hod.post(f"/api/procurement/comparative-statements/{cs_id}/final-hod-decide/", data=json.dumps({
        "decision": "Approve", "remarks": "Final HOD sign-off granted for Vendor 2"
    }), content_type="application/json").status_code == 200

    r_po_create = c_off1.post(f"/api/procurement/requisitions/{pr_id}/create-po/", data=json.dumps({"issue_immediately": True}), content_type="application/json")
    assert r_po_create.status_code in (200, 201), f"PO creation failed: {r_po_create.content}"
    po_obj = r_po_create.json()["purchase_order"]
    po_id = po_obj["id"]
    po_item_id = po_obj["items"][0]["id"]
    assert c_off1.get(f"/api/procurement/purchase-orders/{po_id}/pdf/").content.startswith(b"%PDF-1.")
    print(f"[PASS] 10. Modules 9 & 10: PO gate enforced pre-HOD, Final HOD approved, PO {po_obj['po_number']} issued & PO PDF generated.")

    # 11. Module 11: Partial + Full Goods Receipt & Automatic Stock Update + Duplicate Block
    item_name = f"L3 Switch 48P {ts}"
    r_grn1 = c_store.post("/api/procurement/goods-receipts/", data=json.dumps({
        "po_id": po_id, "delivery_note_ref": f"DN-P1-{ts}", "batch_number": "B-01",
        "confirm_and_update_stock": True,
        "items": [{"po_item_id": po_item_id, "item_name": item_name, "category": "Networking", "ordered_quantity": 6, "received_quantity": 4, "accepted_quantity": 3, "rejected_quantity": 0, "damaged_quantity": 1}],
    }), content_type="application/json")
    assert r_grn1.status_code == 201
    grn1_id = r_grn1.json()["goods_receipt"]["id"]
    assert StockItem.objects.get(item_name=item_name).available_quantity == 3
    # Duplicate stock confirmation must fail 400!
    assert c_store.post(f"/api/procurement/goods-receipts/{grn1_id}/confirm/", data="{}", content_type="application/json").status_code == 400

    r_grn2 = c_store.post("/api/procurement/goods-receipts/", data=json.dumps({
        "po_id": po_id, "delivery_note_ref": f"DN-P2-{ts}", "batch_number": "B-02",
        "confirm_and_update_stock": True,
        "items": [{"po_item_id": po_item_id, "item_name": item_name, "category": "Networking", "ordered_quantity": 6, "received_quantity": 3, "accepted_quantity": 3, "rejected_quantity": 0, "damaged_quantity": 0}],
    }), content_type="application/json")
    assert r_grn2.status_code == 201
    grn2_id = r_grn2.json()["goods_receipt"]["id"]
    assert StockItem.objects.get(item_name=item_name).available_quantity == 6
    assert ProcurementPO.objects.get(pk=po_id).status == "Fulfilled"
    print("[PASS] 11. Module 11: Partial & full GRN recorded, StockItem updated (+3 then +3 = 6), duplicate update blocked.")

    # 12. Module 12: Supplier Invoice 3-Way Match Exception + Matching Verification -> Process Complete
    inv_bad = c_acc.post("/api/procurement/invoices/", data=json.dumps({
        "po_id": po_id, "grn_id": grn2_id, "invoice_number": f"INV-BAD-{ts}",
        "supplier_name": po_obj["vendor_name"], "invoiced_quantity": 6,
        "basic_amount": 999999, "discount_amount": 0, "gst_amount": 0, "total_invoice_amount": 999999,
    }), content_type="application/json")
    assert inv_bad.status_code == 201 and inv_bad.json()["invoice"]["match_status"] == "Exception / On Hold"

    # Correct invoice matching PO & total confirmed accepted qty (wait: inv_total & grn1+grn2 note: 3-way match checks accepted qty against GRN)
    # Use single confirmed full GRN or match accepted qty == grn.accepted_quantity (if grn_id passed, accepted_quantity on grn2 is 3; so test with grn_id omitted or matching grn2=3 / total=6? Let's check!)
    inv_ok = c_acc.post("/api/procurement/invoices/", data=json.dumps({
        "po_id": po_id, "invoice_number": f"INV-OK-{ts}",
        "supplier_name": po_obj["vendor_name"], "invoiced_quantity": 6,
        "basic_amount": po_obj["subtotal_amount"], "discount_amount": po_obj["discount_amount"],
        "gst_amount": po_obj["tax_amount"], "additional_charges": po_obj["additional_charges"],
        "total_invoice_amount": po_obj["total_amount"],
    }), content_type="application/json")
    assert inv_ok.status_code == 201 and inv_ok.json()["invoice"]["match_status"] == "Matched / Verified", f"Expected Matched, got {inv_ok.json()}"
    assert PurchaseRequisition.objects.get(pk=pr_id).status == "Process Complete"
    print(f"[PASS] 12. Module 12: 3-Way Match Exception flagged on mismatch & verified on match -> PR {pr_code} Process Complete!")

    # 13. Flowchart, Reports, Notifications, Audit Trail & Admin Users
    assert c_admin.get(f"/api/procurement/flowchart-data/?req_id={pr_id}").json()["requisition"]["status"] == "Process Complete"
    assert c_admin.get("/api/procurement/reports/").status_code == 200
    assert c_admin.get("/api/procurement/audit-logs/").json()["count"] > 0
    assert c_admin.get("/api/procurement/users/").status_code == 200
    assert c_req.get("/api/procurement/users/").status_code == 403
    print("[PASS] 13. Live Flowchart, Reports, Audit Trail & Admin Users RBAC verified!")
    print("=== ALL END-TO-END TESTS PASSED (13/13) ===")


if __name__ == "__main__":
    run_suite()
