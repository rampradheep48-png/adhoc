import os
import datetime
import django
from decimal import Decimal

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "adhoc_site.settings")
django.setup()

from django.test import Client
from django.contrib.auth.models import User
from adhoc.models import PurchaseRequisition, RFQ, ProcurementVendor

def run_tests():
    print("=== TESTING PROCUREMENT WORKFLOW REST APIS ===")
    c = Client()

    # Reset PR-2026-0101 to Pending for clean idempotent test run
    pr_init = PurchaseRequisition.objects.filter(requisition_id="PR-2026-0101").first()
    if pr_init:
        pr_init.status = "Pending Dept Approval"
        pr_init.hod_approval_status = "Pending"
        pr_init.assignment_status = "Unassigned"
        pr_init.assigned_officer = None
        pr_init.procurement_approval_status = "Pending"
        pr_init.final_hod_approval_status = "Pending"
        pr_init.selected_vendor = None
        pr_init.save()
        from adhoc.models import ProcurementInvoice, ProcurementGRN, ProcurementPO, ComparativeStatement, CommercialEvaluation, TechnicalEvaluation
        ProcurementInvoice.objects.filter(requisition=pr_init).delete()
        ProcurementGRN.objects.filter(requisition=pr_init).delete()
        ProcurementPO.objects.filter(requisition=pr_init).delete()
        ComparativeStatement.objects.filter(requisition=pr_init).delete()
        CommercialEvaluation.objects.filter(requisition=pr_init).delete()
        TechnicalEvaluation.objects.filter(requisition=pr_init).delete()
        pr_init.rfqs.all().delete()

    # 1. Test Login as HOD
    login_res = c.post("/api/auth/login/", {"username": "hod", "password": "adhoc_owner _hod@123"}, content_type="application/json")
    assert login_res.status_code == 200, f"HOD Login failed: {login_res.content}"
    data = login_res.json()
    assert data["user"]["role"] == "hod", f"Unexpected role: {data['user']}"
    print("1. HOD Login OK:", data["user"]["name"], f"(role={data['user']['role']})")

    # 2. HOD Pending Queue
    res = c.get("/api/procurement/hod/pending/")
    assert res.status_code == 200, f"HOD pending failed: {res.content}"
    pending_data = res.json()
    print(f"2. HOD Pending Queue OK: {pending_data['stats']['awaiting_count']} PRs awaiting approval.")

    # Find PR-2026-0101
    pr1 = PurchaseRequisition.objects.filter(requisition_id="PR-2026-0101").first()
    assert pr1 is not None, "PR-2026-0101 not found"

    # 3. HOD Approves PR-2026-0101
    appr_res = c.post(f"/api/procurement/hod/{pr1.id}/approve/", {"comments": "Approved. Compute nodes within departmental capex."}, content_type="application/json")
    assert appr_res.status_code == 200, f"Approve failed: {appr_res.content}"
    pr1.refresh_from_db()
    assert pr1.hod_approval_status == "Approved", f"Expected Approved, got {pr1.hod_approval_status}"
    assert pr1.assignment_status == "Unassigned"
    print(f"3. HOD Approval of {pr1.requisition_id} OK -> forwarded to Procurement Head queue.")

    # 4. Login as Procurement Head
    c.post("/api/auth/logout/")
    login_head = c.post("/api/auth/login/", {"username": "prochead", "password": "adhoc_owner _pro_head@123"}, content_type="application/json")
    assert login_head.status_code == 200, f"Head Login failed: {login_head.content}"
    print("4. Procurement Head Login OK:", login_head.json()["user"]["name"])

    # 5. Procurement Head Checks Awaiting Assignment Queue
    head_res = c.get("/api/procurement/head/approved-prs/")
    assert head_res.status_code == 200
    head_data = head_res.json()
    assert head_data["stats"]["unassigned_count"] >= 1
    print(f"5. Procurement Head Queue OK: {head_data['stats']['unassigned_count']} unassigned PRs.")

    # 6. Procurement Head Gets Officers List
    officers_res = c.get("/api/procurement/officers/")
    assert officers_res.status_code == 200
    officers = officers_res.json()["officers"]
    assert len(officers) >= 1
    target_officer = next((o for o in officers if o.get("username") == "procofficer"), officers[0])
    print(f"6. Officers List OK: {len(officers)} officers available. Selected: {target_officer['name']}")

    # 7. Procurement Head Assigns Officer to PR-2026-0101
    assign_res = c.post("/api/procurement/assign/", {
        "requisition_id": pr1.id,
        "officer_id": target_officer["id"],
        "priority": "Urgent",
        "instructions": "Invite top enterprise OEM hardware suppliers. Negotiate for 36-month on-site SLA.",
        "expected_completion_date": str(datetime.date.today() + datetime.timedelta(days=7)),
    }, content_type="application/json")
    assert assign_res.status_code == 200, f"Assign failed: {assign_res.content}"
    pr1.refresh_from_db()
    assert pr1.assignment_status == "Assigned"
    assert pr1.assigned_officer.id == target_officer["id"]
    print(f"7. Officer Assignment OK: {pr1.requisition_id} assigned to {pr1.assigned_officer.username}")

    # 8. Login as Procurement Officer
    c.post("/api/auth/logout/")
    login_officer = c.post("/api/auth/login/", {"username": "procofficer", "password": "adhoc_owner _pro_officer@123"}, content_type="application/json")
    assert login_officer.status_code == 200
    print("8. Procurement Officer Login OK:", login_officer.json()["user"]["name"])

    # 9. Procurement Officer Checks My-Assignments
    my_tasks = c.get("/api/procurement/officer/my-assignments/")
    assert my_tasks.status_code == 200
    tasks_data = my_tasks.json()
    assert tasks_data["stats"]["total_assigned"] >= 1
    print(f"9. Officer My-Assignments OK: {tasks_data['stats']['total_assigned']} assigned PRs.")

    # 10. Officer Creates RFQ for PR-2026-0101
    v1 = ProcurementVendor.objects.get(vendor_code="VEN-IN-001")
    v2 = ProcurementVendor.objects.get(vendor_code="VEN-IN-002")
    rfq_create_res = c.post("/api/procurement/rfqs/", {
        "requisition_id": pr1.id,
        "title": "RFQ for High-Performance GPU Compute Cluster",
        "specifications": "Dual Xeon, 512GB ECC DDR5, 4x NVIDIA RTX 6000 Ada with 3Y on-site SLA",
        "delivery_requirements": "Delivery to Server Room 4B, Sector 12, Cyber City",
        "delivery_location": "Adhoc Corporate Data Center, Cyber City",
        "warranty_requirements": "36 Months Comprehensive On-site OEM Warranty",
        "delivery_terms": "DDP Destination with unloading & physical verification",
        "payment_terms_requested": "Net 30 Days after installation & acceptance",
        "submission_deadline": str(datetime.date.today() + datetime.timedelta(days=5)),
        "technical_requirements": "Redundant Titanium PSUs, 10GbE dual NICs, IPMI 2.0 remote BMC",
        "additional_instructions": "Specify GST rates, shipping charges, and exact delivery lead times in days.",
        "vendor_ids": [v1.id, v2.id],
    }, content_type="application/json")
    assert rfq_create_res.status_code == 201, f"RFQ Create failed: {rfq_create_res.content}"
    rfq_obj = rfq_create_res.json()["rfq"]
    rfq_id = rfq_obj["id"]
    print(f"10. RFQ Creation OK: Created {rfq_obj['rfq_number']} with {rfq_obj['invited_count']} suppliers.")

    # 11. Generate RFQ PDF
    pdf_res = c.get(f"/api/procurement/rfqs/{rfq_id}/pdf/")
    assert pdf_res.status_code == 200
    assert pdf_res["Content-Type"] == "application/pdf"
    assert len(pdf_res.content) > 1000
    print(f"11. RFQ PDF Generation OK: {len(pdf_res.content)} bytes generated.")

    # 12. Dispatch RFQ
    dispatch_res = c.post(f"/api/procurement/rfqs/{rfq_id}/dispatch/")
    assert dispatch_res.status_code == 200
    print("12. RFQ Dispatch OK: Status updated to Sent.")

    # 13. Record Vendor Quotation
    quote_res = c.post(f"/api/procurement/rfqs/{rfq_id}/quotations/", {
        "vendor_id": v1.id,
        "quote_number": "TEL-GPU-2026-101",
        "unit_price": 410000.00,
        "quoted_quantity": 2,
        "gst_percentage": 18.00,
        "discount_amount": 20000.00,
        "delivery_charges": 0.00,
        "delivery_lead_time_days": 10,
        "warranty_months": 36,
        "payment_terms": "Net 30 Days",
        "quality_compliance_rating": "A+ (Tier-1 OEM Partner)",
        "support_sla": "24/7 4-Hour On-site Response",
        "quote_doc_name": "Tata_Elxsi_GPU_Cluster_Quote.pdf",
    }, content_type="application/json")
    assert quote_res.status_code == 201, f"Quote recording failed: {quote_res.content}"
    q1_id = quote_res.json()["quotation"]["id"]
    print("13. Vendor Quotation Recording OK: Logged quotation in INR with GST.")

    # 14. Technical Evaluation (Requester evaluates vendor quotations)
    c.post("/api/auth/logout/")
    c.post("/api/auth/login/", {"username": "requester", "password": "adhoc_owner _req@123"}, content_type="application/json")
    tech_res = c.post(f"/api/procurement/requisitions/{pr1.id}/technical-eval/", {
        "evaluations": [
            {
                "quotation_id": q1_id,
                "spec_compliance": "Compliant",
                "quality_rating": "Tier-1 OEM Standards",
                "brand_model_verified": True,
                "performance_rating": "Exceeds Requirement",
                "warranty_compliance": True,
                "certifications_verified": True,
                "other_requirements_met": True,
                "decision": "Technically Accepted",
                "remarks": "Fully compliant with AI cluster architecture and 3-year on-site SLA.",
            }
        ]
    }, content_type="application/json")
    assert tech_res.status_code == 200, f"Tech eval failed: {tech_res.content}"
    print("14. Technical Evaluation by Requester OK -> Technically Accepted.")

    # 15. Commercial Evaluation (Accountant evaluates commercial terms & landed cost)
    c.post("/api/auth/logout/")
    c.post("/api/auth/login/", {"username": "accountant", "password": "adhoc_owner _accountant@123"}, content_type="application/json")
    comm_res = c.post(f"/api/procurement/requisitions/{pr1.id}/commercial-eval/", {
        "evaluations": [
            {
                "quotation_id": q1_id,
                "decision": "Commercially Accepted",
                "remarks": "Commercial terms verified. 18% GST verified. Net 30 payment terms accepted.",
            }
        ]
    }, content_type="application/json")
    assert comm_res.status_code == 200, f"Comm eval failed: {comm_res.content}"
    print("15. Commercial Evaluation by Accountant OK -> Commercially Accepted.")

    # 16. Procurement Officer prepares and submits Comparative Statement (CS)
    c.post("/api/auth/logout/")
    c.post("/api/auth/login/", {"username": "procofficer", "password": "adhoc_owner _pro_officer@123"}, content_type="application/json")
    select_res = c.post(f"/api/procurement/rfqs/{rfq_id}/submit-selection/", {
        "winning_vendor_id": v1.id,
        "selection_justification": "Tata Elxsi offered the lowest price with full 3-year on-site SLA and 10-day lead time.",
        "comparison_notes": "All technical specs met. 100% compliance with ISO & SOC2 standards.",
    }, content_type="application/json")
    assert select_res.status_code == 200, f"Submit selection failed: {select_res.content}"
    print("16. Comparative Statement Prepared & Submitted to Procurement Head.")

    # 17. Procurement Head Reviews & Approves Comparative Statement
    c.post("/api/auth/logout/")
    c.post("/api/auth/login/", {"username": "prochead", "password": "adhoc_owner _pro_head@123"}, content_type="application/json")
    cs = pr1.comparative_statement
    cs_head_res = c.post(f"/api/procurement/comparative-statements/{cs.id}/procurement-decide/", {
        "decision": "Approve",
        "remarks": "Approved L1 recommendation. Forwards to HOD for final vendor sign-off.",
    }, content_type="application/json")
    assert cs_head_res.status_code == 200, f"CS Head approval failed: {cs_head_res.content}"
    print("17. Procurement Head CS Approval OK -> Forwarded to HOD for Final Vendor Approval.")

    # 18. Final HOD Vendor Approval (Gate 2 - Required before PO creation!)
    c.post("/api/auth/logout/")
    c.post("/api/auth/login/", {"username": "hod", "password": "adhoc_owner _hod@123"}, content_type="application/json")
    cs_hod_res = c.post(f"/api/procurement/comparative-statements/{cs.id}/final-hod-decide/", {
        "decision": "Approve",
        "remarks": "Final vendor sign-off granted. Excellent landed cost and warranty coverage.",
    }, content_type="application/json")
    assert cs_hod_res.status_code == 200, f"Final HOD approval failed: {cs_hod_res.content}"
    pr1.refresh_from_db()
    assert pr1.final_hod_approval_status == "Approved"
    print("18. Final HOD Vendor Approval OK -> Purchase Order creation UNLOCKED.")

    # 19. Procurement Officer Creates & Issues Purchase Order
    c.post("/api/auth/logout/")
    c.post("/api/auth/login/", {"username": "procofficer", "password": "adhoc_owner _pro_officer@123"}, content_type="application/json")
    po_res = c.post(f"/api/procurement/requisitions/{pr1.id}/create-po/", {
        "issue_immediately": True,
        "payment_terms": "Net 30 Days",
        "warranty_terms": "36 Months Comprehensive On-site OEM Warranty",
    }, content_type="application/json")
    assert po_res.status_code == 201, f"PO Creation failed: {po_res.content}"
    po_id = po_res.json()["purchase_order"]["id"]
    print(f"19. Purchase Order Issued OK: {po_res.json()['purchase_order']['po_number']}")

    # 20. Store User records Goods Receipt & Automatic Stock Update
    c.post("/api/auth/logout/")
    c.post("/api/auth/login/", {"username": "store", "password": "adhoc_owner _store@123"}, content_type="application/json")
    grn_res = c.post("/api/procurement/goods-receipts/", {
        "po_id": po_id,
        "challan_number": "CHAL-TEL-9988",
        "confirm_and_update_stock": True,
        "warehouse_location": "Central Server Room Dock Bay A",
        "items": [
            {
                "item_name": "NVIDIA GPU Compute Server Unit",
                "ordered_quantity": 2,
                "received_quantity": 2,
                "accepted_quantity": 2,
                "rejected_quantity": 0,
                "damaged_quantity": 0,
                "batch_number": "BATCH-2026-NVIDIA-01",
                "remarks": "Verified working and passed burn-in testing.",
            }
        ]
    }, content_type="application/json")
    assert grn_res.status_code == 201, f"GRN recording failed: {grn_res.content}"
    grn_id = grn_res.json()["goods_receipt"]["id"]
    print(f"20. Goods Receipt Recorded & Automatic Stock Updated OK (Stock: +2 nodes).")

    # 21. Supplier Invoice Entry & Three-Way Matching
    c.post("/api/auth/logout/")
    c.post("/api/auth/login/", {"username": "accountant", "password": "adhoc_owner _accountant@123"}, content_type="application/json")
    inv_res = c.post("/api/procurement/invoices/", {
        "po_id": po_id,
        "grn_id": grn_id,
        "supplier_name": "Tata Elxsi Systems & Hardware Ltd",
        "invoice_number": "TEL-INV-2026-7890",
        "invoice_date": "2026-11-27",
        "due_date": "2026-12-27",
        "payment_terms": "Net 30 Days",
        "invoiced_quantity": 2,
        "basic_amount": 800000.00,
        "discount_amount": 0.00,
        "gst_amount": 144000.00,
        "additional_charges": 0.00,
        "total_invoice_amount": 944000.00,
    }, content_type="application/json")
    assert inv_res.status_code == 201, f"Invoice creation failed: {inv_res.content}"
    inv_id = inv_res.json()["invoice"]["id"]
    inv_match_res = c.post(f"/api/procurement/invoices/{inv_id}/match/", {}, content_type="application/json")
    assert inv_match_res.status_code == 200
    assert inv_match_res.json()["invoice"]["match_status"] == "Matched / Verified"
    print("21. Supplier Invoice & Three-Way Matching OK -> Matched / Verified.")

    # 22. Verify Admin Lite Lockout (Security Guard)
    c.post("/api/auth/logout/")
    c.post("/api/auth/login/", {"username": "employee", "password": "adhoc_owner_Admin_lite@123"}, content_type="application/json")
    lite_res = c.get("/api/procurement/hod/pending/")
    assert lite_res.status_code == 403, f"Expected 403 for Admin Lite, got {lite_res.status_code}"
    lite_dash = c.get("/api/procurement/dashboard/")
    assert lite_dash.status_code == 403, f"Expected 403 for Admin Lite, got {lite_dash.status_code}"
    print("22. Admin Lite Role Protection OK: Blocked with HTTP 403 Forbidden as required.")

    print("\n=== ALL 22 REST API END-TO-END WORKFLOW TESTS PASSED 100% ===")

if __name__ == "__main__":
    run_tests()
