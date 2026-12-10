from io import StringIO
import datetime
from decimal import Decimal
import json

from django.contrib.auth.models import User
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import Client, TestCase

from adhoc.models import (
    AccountingEntry,
    ComparativeStatement,
    Employee,
    InvoiceMatching,
    PaymentApproval,
    ProcurementAuditLog,
    ProcurementGRN,
    ProcurementInvoice,
    ProcurementPO,
    ProcurementVendor,
    PurchaseRequisition,
    RFQ,
    StockItem,
    TechnicalEvaluation,
    UserProfile,
    VendorPayment,
    VendorQuotation,
)
from adhoc.procurement_demo_data import DEMO_PR_IDS, DEMO_VENDORS


class ProcurementDemoSeedAndWorkflowTests(TestCase):
    def setUp(self):
        # Simulate pre-existing production-like users that MUST NEVER be overwritten or cleared
        self.admin_user = User.objects.create_superuser("admin", "existing.admin@example.com", "AdminPass!123")
        UserProfile.objects.create(user=self.admin_user, role="ADMIN", department="Administration")

        self.admin_lite = User.objects.create_user("admin_lite", "existing.lite@example.com", "LitePass!123")
        UserProfile.objects.create(user=self.admin_lite, role="ADMIN_LITE", department="Operations")

        self.other_officer = User.objects.create_user("procofficer", "other.officer@example.com", "OfficerPass!123")
        UserProfile.objects.create(user=self.other_officer, role="PROCUREMENT_OFFICER", department="Procurement")

        self.preexisting_emp = Employee.objects.create(
            emp_id="EMP-1001",
            name="PreExisting Employee",
            email="preexisting@example.com",
            department="Engineering",
            designation="Lead Engineer",
        )

    def test_dry_run_performs_no_writes_and_seed_then_clear_is_safe(self):
        out = StringIO()
        call_command("seed_procurement_demo", "--dry-run", stdout=out)
        self.assertIn("Dry run only", out.getvalue())
        self.assertEqual(PurchaseRequisition.objects.count(), 0)

        call_command("seed_procurement_demo", stdout=StringIO())
        # Second run must be idempotent without duplicates
        out2 = StringIO()
        call_command("seed_procurement_demo", stdout=out2)
        self.assertIn("0 new records created", out2.getvalue())

        self.assertEqual(PurchaseRequisition.objects.filter(requisition_id__in=DEMO_PR_IDS).count(), 22)
        self.assertEqual(ProcurementVendor.objects.filter(vendor_code__in=[v["vendor_code"] for v in DEMO_VENDORS]).count(), 8)
        self.assertEqual(Employee.objects.count(), 11)  # 1 preexisting + 10 demo
        self.assertEqual(Employee.objects.get(email="preexisting@example.com").name, "PreExisting Employee")

        # Verify Laptop stock opening (5) + GRN1 (6) + GRN2 (4) = 15
        laptop_stk = StockItem.objects.get(item_name="Business Laptop i5")
        self.assertEqual(laptop_stk.available_quantity, 15)

        # Verify PR-2026-0001 relationships & totals
        pr1 = PurchaseRequisition.objects.get(requisition_id="PR-2026-0001")
        self.assertEqual(pr1.status, "Process Complete")
        self.assertEqual(pr1.items.count(), 3)
        self.assertEqual(pr1.estimated_total_cost, Decimal("535000.00"))
        self.assertEqual(pr1.procurement_po.po_number, "PO-2026-0001")
        self.assertEqual(pr1.procurement_po.total_amount, Decimal("595000.00"))
        self.assertEqual(pr1.comparative_statement.recommended_vendor.name, "TechNova Systems")
        self.assertEqual(
            pr1.technical_evaluations.get(quotation__quote_number="BB-Q-202").decision,
            "Technically Rejected",
        )
        self.assertEqual(VendorPayment.objects.filter(procurement_po=pr1.procurement_po).count(), 1)
        self.assertEqual(AccountingEntry.objects.filter(requisition=pr1).count(), 2)
        self.assertGreaterEqual(ProcurementAuditLog.objects.filter(requisition=pr1).count(), 18)

        # Clear removes ONLY demo records and preserves pre-existing data & users
        call_command("clear_procurement_demo", stdout=StringIO())
        self.assertEqual(PurchaseRequisition.objects.filter(requisition_id__in=DEMO_PR_IDS).count(), 0)
        self.assertEqual(ProcurementVendor.objects.filter(vendor_code__in=[v["vendor_code"] for v in DEMO_VENDORS]).count(), 0)
        self.assertTrue(User.objects.filter(username="admin").exists())
        self.assertTrue(User.objects.filter(username="admin_lite").exists())
        self.assertTrue(Employee.objects.filter(email="preexisting@example.com").exists())
        self.assertFalse(StockItem.objects.filter(item_name="Business Laptop i5").exists())

    def test_workflow_rbac_negative_cases_and_pdfs(self):
        call_command("seed_procurement_demo", "--demo-password", "DemoPass!2026", stdout=StringIO())

        # 1. Admin Lite strictly blocked (403) from Procurement endpoints
        lite_client = Client()
        lite_client.force_login(self.admin_lite)
        self.assertEqual(lite_client.get("/api/procurement/dashboard/").status_code, 403)
        self.assertEqual(lite_client.get("/api/procurement/requisitions/").status_code, 403)
        self.assertEqual(lite_client.get("/api/purchase-orders/").status_code, 200)

        # 2. Officer isolation: procofficer cannot access karthik's PR-2026-0001
        pr1 = PurchaseRequisition.objects.get(requisition_id="PR-2026-0001")
        off_client = Client()
        off_client.force_login(self.other_officer)
        self.assertEqual(off_client.get(f"/api/procurement/requisitions/{pr1.id}/").status_code, 403)

        # 3. Rejected PR-2026-0005 cannot trigger RFQ or PO
        admin_client = Client()
        admin_client.force_login(self.admin_user)
        pr5 = PurchaseRequisition.objects.get(requisition_id="PR-2026-0005")
        resp_rfq = admin_client.post(
            "/api/procurement/rfqs/",
            data=json.dumps({"requisition_id": pr5.id, "title": "Should Fail", "vendor_ids": [ProcurementVendor.objects.first().id]}),
            content_type="application/json",
        )
        self.assertEqual(resp_rfq.status_code, 400)

        # 4. Over-receipt GRN against PO-2026-0002 (8 ordered -> try 12) must return HTTP 400
        po2 = ProcurementPO.objects.get(po_number="PO-2026-0002")
        resp_grn = admin_client.post(
            "/api/procurement/goods-receipts/",
            data=json.dumps({"po_id": po2.id, "received_quantity": 12, "accepted_quantity": 12}),
            content_type="application/json",
        )
        self.assertEqual(resp_grn.status_code, 400)

        # 5. Duplicate invoice TN-INV-2026-001 must return HTTP 400
        po1 = ProcurementPO.objects.get(po_number="PO-2026-0001")
        resp_dup = admin_client.post(
            "/api/procurement/invoices/",
            data=json.dumps({
                "po_id": po1.id,
                "invoice_number": "TN-INV-2026-001",
                "basic_amount": "500000.00",
                "gst_amount": "90000.00",
                "total_invoice_amount": "595000.00",
            }),
            content_type="application/json",
        )
        self.assertEqual(resp_dup.status_code, 400)

        # 6. Payment against exception PO-2026-0003 & overpayment on PO-2026-0004 blocked (400)
        po3 = ProcurementPO.objects.get(po_number="PO-2026-0003")
        resp_pay_exc = admin_client.post(
            "/api/payments/",
            data=json.dumps({"po_id": f"proc-{po3.id}", "amount_paid": "94400.00"}),
            content_type="application/json",
        )
        self.assertEqual(resp_pay_exc.status_code, 400)

        po4 = ProcurementPO.objects.get(po_number="PO-2026-0004")
        resp_overpay = admin_client.post(
            "/api/payments/",
            data=json.dumps({"po_id": f"proc-{po4.id}", "amount_paid": "40000.00"}),
            content_type="application/json",
        )
        self.assertEqual(resp_overpay.status_code, 400)

        # 7. Dashboard KPIs & all 4 ReportLab PDFs return HTTP 200
        dash = admin_client.get("/api/procurement/dashboard/")
        self.assertEqual(dash.status_code, 200)
        dash_json = dash.json()
        self.assertEqual(dash_json["kpis"]["total_requisitions"], 22)
        self.assertGreaterEqual(dash_json["kpis"]["pending_hod_pr"], 1)
        self.assertGreaterEqual(dash_json["kpis"]["pending_cs"], 1)
        self.assertGreaterEqual(dash_json["kpis"]["invoice_exceptions"], 1)

        # 8. Role logins (procofficer + HOD cross-dept) see non-empty authorized queues
        po_list = off_client.get("/api/procurement/purchase-orders/").json()
        self.assertGreaterEqual(len(po_list["ready_for_po"]), 1)
        self.assertGreaterEqual(len(po_list["purchase_orders"]), 1)
        cs_list = off_client.get("/api/procurement/comparative-statements/").json()
        self.assertGreaterEqual(len(cs_list["ready_for_cs"]), 1)

        hod_user = User.objects.get(username="meera")
        hod_client = Client()
        hod_client.force_login(hod_user)
        self.assertGreaterEqual(len(hod_client.get("/api/procurement/hod/pending/").json()["pending_requisitions"]), 1)
        self.assertGreaterEqual(len(hod_client.get("/api/procurement/final-hod-approval/").json()["pending_approvals"]), 1)

        rfq1 = RFQ.objects.get(rfq_number="RFQ-2026-0001")
        cs1 = ComparativeStatement.objects.get(cs_number="CS-2026-0001")
        for pdf_url in [
            f"/api/procurement/requisitions/{pr1.id}/pdf/",
            f"/api/procurement/rfqs/{rfq1.id}/pdf/",
            f"/api/procurement/comparative-statements/{cs1.id}/pdf/",
            f"/api/procurement/purchase-orders/{po1.id}/pdf/",
        ]:
            r_pdf = admin_client.get(pdf_url)
            self.assertEqual(r_pdf.status_code, 200)
            self.assertEqual(r_pdf["Content-Type"], "application/pdf")
