import os
import sys
import django
import datetime
from decimal import Decimal

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "adhoc_site.settings")
django.setup()

from django.contrib.auth.models import User
from adhoc.models import (
    ProcurementVendor,
    VendorDocument,
    PurchaseRequisition,
    RequisitionItem,
    BudgetVerification,
    DepartmentApproval,
    RFQ,
    VendorQuotation,
    QuotationComparison,
    VendorVerification,
    VendorContract,
    ProcurementPO,
    ProcurementGRN,
    InvoiceMatching,
    PaymentApproval,
    AccountingEntry,
    AssetRegister,
    LicenceRegister,
    VendorPerformance,
    ProcurementAuditLog,
    WorkflowHistory,
)
from adhoc.procurement_engine import (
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

def seed():
    print("Seeding Procurement Vendors and Workflows...")

    # Ensure admin user
    admin_user = User.objects.filter(username="admin").first()
    if not admin_user:
        admin_user = User.objects.create_superuser("admin", "admin@adhoc.internal", "admin123")

    # 1. Seed Vendors
    vendors_data = [
        {
            "name": "Dell Enterprise Solutions Inc.",
            "vendor_code": "VEN-DELL-001",
            "contact_person": "Sarah Jenkins",
            "email": "sarah.jenkins@dell-enterprise.com",
            "phone": "+1 (800) 456-3355",
            "address": "One Dell Way, Round Rock, TX 78682",
            "tax_id": "US-TAX-74-1234567",
            "category": "Hardware & Compute",
            "vetting_status": "Vetted",
            "is_approved": True,
            "rating": Decimal("4.9"),
        },
        {
            "name": "Cisco Systems Global",
            "vendor_code": "VEN-CSCO-002",
            "contact_person": "Robert Chang",
            "email": "rchang@cisco-direct.com",
            "phone": "+1 (408) 526-4000",
            "address": "170 West Tasman Dr., San Jose, CA 95134",
            "tax_id": "US-TAX-94-2839401",
            "category": "Networking",
            "vetting_status": "Vetted",
            "is_approved": True,
            "rating": Decimal("4.8"),
        },
        {
            "name": "Microsoft Corporation",
            "vendor_code": "VEN-MSFT-003",
            "contact_person": "Amanda Ross",
            "email": "aross@microsoft.com",
            "phone": "+1 (425) 882-8080",
            "address": "One Microsoft Way, Redmond, WA 98052",
            "tax_id": "US-TAX-91-1144442",
            "category": "Software",
            "vetting_status": "Vetted",
            "is_approved": True,
            "rating": Decimal("5.0"),
        },
        {
            "name": "Lenovo Global Technology",
            "vendor_code": "VEN-LENV-004",
            "contact_person": "David Miller",
            "email": "dmiller@lenovo-corp.com",
            "phone": "+1 (919) 294-0683",
            "address": "8001 Development Dr, Morrisville, NC 27560",
            "tax_id": "US-TAX-56-2394821",
            "category": "Hardware & Compute",
            "vetting_status": "Vetted",
            "is_approved": True,
            "rating": Decimal("4.6"),
        },
    ]

    vendor_objs = {}
    for v_info in vendors_data:
        v, _ = ProcurementVendor.objects.update_or_create(
            vendor_code=v_info["vendor_code"],
            defaults=v_info
        )
        vendor_objs[v_info["vendor_code"]] = v

    print(f"Loaded {len(vendor_objs)} vendors.")

    # 2. Workflow 1: FULLY COMPLETED (13 STEPS)
    # Dell PowerEdge Cluster
    if not PurchaseRequisition.objects.filter(requisition_id="REQ-2026-001").exists():
        req1_data = {
            "requisition_id": "REQ-2026-001",
            "title": "Dell PowerEdge High-Performance AI Compute Servers",
            "requester_name": "Alexander Hayes",
            "department": "Engineering",
            "cost_centre": "CC-ENG-101",
            "reason_for_purchase": "Capacity expansion for training on-prem machine learning models.",
            "business_justification": "Current cluster utilization is at 98%. 2 additional nodes will decrease build queue latency by 45%.",
            "required_delivery_date": datetime.date.today() + datetime.timedelta(days=14),
            "estimated_total_cost": 42500.00,
            "specification_notes": "Dual Xeon 64-core processors, 512GB ECC DDR5 RAM, 4x 3.84TB NVMe Enterprise SSDs per node.",
            "urgency": "High",
            "items": [
                {
                    "item_name": "Dell PowerEdge R760 Rack Server",
                    "category": "Hardware",
                    "quantity": 2,
                    "unit_measure": "Units",
                    "estimated_unit_price": 21250.00,
                    "estimated_total": 42500.00,
                    "specifications": "Dual Intel Xeon Gold 6430, 512GB RAM, redundant 1400W Titanium PSUs."
                }
            ]
        }
        # Step 1
        req1 = execute_step_1_create_requisition(req1_data, admin_user)
        # Step 2: Budget Check
        execute_step_2_check_budget(req1, True, "CC-ENG-101", 100000.00, 85000.00, "", admin_user)
        # Step 3: Dept Head Approval
        execute_step_3_dept_approval(req1, True, "Crucial compute infrastructure for AI team roadmap. Approved.", admin_user)
        # Step 4: RFQ
        rfq1 = execute_step_4_request_quotes(
            req1,
            "RFQ - AI Compute Server Expansion",
            req1.specification_notes,
            "Delivery to Datacenter Rack 4B within 14 calendar days.",
            datetime.date.today() + datetime.timedelta(days=5),
            [vendor_objs["VEN-DELL-001"].id, vendor_objs["VEN-LENV-004"].id],
            admin_user
        )
        # Step 5: Quotes & Pick Vendor
        quotes_list1 = [
            {
                "vendor_id": vendor_objs["VEN-DELL-001"].id,
                "quote_number": "QT-DELL-2026-901",
                "unit_price": 21000.00,
                "total_quote_price": 42000.00,
                "delivery_lead_time_days": 10,
                "warranty_months": 36,
                "payment_terms": "Net 30 Days",
                "quality_compliance_rating": "A+ (Fully Certified ISO-9001)",
                "support_sla": "4-Hour Onsite Mission Critical Support",
                "quote_doc_name": "Quotation_Dell_R760_Signed.pdf"
            },
            {
                "vendor_id": vendor_objs["VEN-LENV-004"].id,
                "quote_number": "QT-LENV-2026-442",
                "unit_price": 21800.00,
                "total_quote_price": 43600.00,
                "delivery_lead_time_days": 18,
                "warranty_months": 24,
                "payment_terms": "Net 30 Days",
                "quality_compliance_rating": "A (Standard)",
                "support_sla": "Next Business Day Support",
                "quote_doc_name": "Quotation_Lenovo_ThinkSystem.pdf"
            }
        ]
        execute_step_5_compare_and_pick(
            req1, rfq1, quotes_list1, vendor_objs["VEN-DELL-001"].id,
            "Dell offers $1,600 lower total price, 8-day faster delivery, and superior 4-hour mission critical SLA.",
            admin_user
        )
        # Step 6: Vet Vendor
        execute_step_6_vet_vendor(req1, True, True, True, True, True, "All corporate registrations, SOC-2, and W-9 tax forms validated.", admin_user)
        # Step 7: Sign Contract
        execute_step_7_sign_contract(
            req1, "Master Hardware Supply & Maintenance Agreement",
            True, True, True, True, "Liability capped at 2x contract value; exit terms and hardware escrow approved.", admin_user
        )
        # Step 8: Issue PO
        execute_step_8_issue_po(req1, "Net 30 Days", req1.required_delivery_date, "Dispatched official purchase order to Dell Global Order Management.", admin_user)
        # Step 9: Receive Delivery (GRN)
        execute_step_9_receive_delivery(
            req1, "DN-DELL-US-89102", 2, True, True, True, "", admin_user
        )
        # Step 10: Three-Way Match
        po1 = req1.procurement_po
        execute_step_10_match_invoice(
            req1, f"INV-DELL-{po1.po_number}", datetime.date.today(),
            po1.subtotal_amount, po1.tax_amount, po1.total_amount, True, "", admin_user
        )
        # Step 11: Approve and Pay
        execute_step_11_approve_and_pay(
            req1, "Bank Wire (SWIFT / Fedwire)", f"FEDWIRE-TXN-2026-{po1.id:04d}", f"PV-2026-001",
            "Payment verified by CFO and settled via Treasury Fedwire.", admin_user
        )
        # Step 12: Record in Books & Registers
        execute_step_12_record_in_books(
            req1, "CapEx", "1510 - IT Computer Hardware", "2010 - Accounts Payable",
            True, {
                "asset_tag": "AST-2026-001",
                "name": "Dell PowerEdge R760 Cluster (2 Nodes)",
                "category": "Hardware & Compute",
                "serial_number": "SN-DELL-R760-9921",
                "useful_life_months": 36,
                "custodian": "Alexander Hayes (Head of Infrastructure)",
                "location": "San Jose Datacenter, Rack 4B"
            },
            False, {}, admin_user
        )
        # Step 13: Vendor Scorecard & Complete
        execute_step_13_vendor_scorecard(
            req1, 5, 5, 5, 5,
            "Flawless delivery 3 days ahead of schedule. Packaging intact and servers operational on rack insertion.",
            "None", "Highly Recommended for Future Engagements", admin_user
        )
        print("Created Requisition 1: Fully completed (Steps 1 to 13).")

    # 3. Workflow 2: Active at Step 8 / 9 (Contract Signed, PO Issued)
    if not PurchaseRequisition.objects.filter(requisition_id="REQ-2026-002").exists():
        req2_data = {
            "requisition_id": "REQ-2026-002",
            "title": "Cisco Secure Firewall 3100 Series Threat Defense",
            "requester_name": "Marcus Vance",
            "department": "Security",
            "cost_centre": "CC-SEC-202",
            "reason_for_purchase": "Core perimeter firewall upgrade and next-gen VPN gateway.",
            "business_justification": "Compliance requirement for SOC 2 Type II zero-trust architecture upgrade.",
            "required_delivery_date": datetime.date.today() + datetime.timedelta(days=10),
            "estimated_total_cost": 28500.00,
            "specification_notes": "Cisco Firepower 3120 with IPS, Malware Defense, and URL Filtering licenses.",
            "urgency": "Critical",
            "items": [
                {
                    "item_name": "Cisco Secure Firewall 3120 Appliance",
                    "category": "Networking",
                    "quantity": 1,
                    "unit_measure": "Units",
                    "estimated_unit_price": 28500.00,
                    "estimated_total": 28500.00,
                    "specifications": "1U rack appliance, 17 Gbps firewall throughput, redundant power."
                }
            ]
        }
        req2 = execute_step_1_create_requisition(req2_data, admin_user)
        execute_step_2_check_budget(req2, True, "CC-SEC-202", 75000.00, 60000.00, "", admin_user)
        execute_step_3_dept_approval(req2, True, "Approved for cybersecurity perimeter hardening.", admin_user)
        rfq2 = execute_step_4_request_quotes(
            req2, "RFQ - Cisco Firewall Hardware & Subscriptions",
            req2.specification_notes, "Express delivery required within 10 days.",
            datetime.date.today() + datetime.timedelta(days=3),
            [vendor_objs["VEN-CSCO-002"].id], admin_user
        )
        execute_step_5_compare_and_pick(
            req2, rfq2,
            [{
                "vendor_id": vendor_objs["VEN-CSCO-002"].id,
                "quote_number": "QT-CSCO-3120-001",
                "unit_price": 28500.00,
                "total_quote_price": 28500.00,
                "delivery_lead_time_days": 7,
                "warranty_months": 36,
                "payment_terms": "Net 30 Days",
                "quality_compliance_rating": "A+ (Enterprise Standard)",
                "support_sla": "Cisco SMARTnet 24x7x4",
                "quote_doc_name": "Quotation_Cisco_Firewall_3120.pdf"
            }],
            vendor_objs["VEN-CSCO-002"].id,
            "Direct OEM supplier offering immediate stock dispatch and bundled SMARTnet support.",
            admin_user
        )
        execute_step_6_vet_vendor(req2, True, True, True, True, True, "Vendor vetted with global enterprise account clearance.", admin_user)
        execute_step_7_sign_contract(req2, "Cisco Enterprise Security Hardware Agreement", True, True, True, True, "Standard Cisco master terms validated by Legal.", admin_user)
        execute_step_8_issue_po(req2, "Net 30 Days", req2.required_delivery_date, "PO released for immediate dispatch. Awaiting shipment and GRN.", admin_user)
        print("Created Requisition 2: Active at Step 9 (PO Issued, awaiting delivery).")

    # 4. Workflow 3: Active at Step 5 (Quotes Received, Ready for Selection & Vetting)
    if not PurchaseRequisition.objects.filter(requisition_id="REQ-2026-003").exists():
        req3_data = {
            "requisition_id": "REQ-2026-003",
            "title": "Microsoft 365 E5 Security & Compliance Enterprise Licenses",
            "requester_name": "Elena Rostova",
            "department": "Information Technology",
            "cost_centre": "CC-IT-303",
            "reason_for_purchase": "Annual license renewal and upgrade to E5 suite for identity governance.",
            "business_justification": "Provides Microsoft Defender for Endpoint, Purview data governance, and automated eDiscovery.",
            "required_delivery_date": datetime.date.today() + datetime.timedelta(days=30),
            "estimated_total_cost": 36000.00,
            "specification_notes": "50 user licenses for Microsoft 365 E5 Cloud Subscription.",
            "urgency": "Standard",
            "items": [
                {
                    "item_name": "Microsoft 365 E5 License (Annual)",
                    "category": "Software",
                    "quantity": 50,
                    "unit_measure": "Seats",
                    "estimated_unit_price": 720.00,
                    "estimated_total": 36000.00,
                    "specifications": "Cloud tenant allocation for adhoc.internal domain."
                }
            ]
        }
        req3 = execute_step_1_create_requisition(req3_data, admin_user)
        execute_step_2_check_budget(req3, True, "CC-IT-303", 90000.00, 72000.00, "", admin_user)
        execute_step_3_dept_approval(req3, True, "Approved annual enterprise licensing renewal.", admin_user)
        rfq3 = execute_step_4_request_quotes(
            req3, "RFQ - Microsoft Enterprise E5 Suite",
            req3.specification_notes, "Electronic tenant activation within 5 business days.",
            datetime.date.today() + datetime.timedelta(days=7),
            [vendor_objs["VEN-MSFT-003"].id], admin_user
        )
        print("Created Requisition 3: Active at Step 5 (RFQ issued, quotes ready for comparison).")

    # 5. Workflow 4: Active at Step 2 (Pending Finance Budget Check)
    if not PurchaseRequisition.objects.filter(requisition_id="REQ-2026-004").exists():
        req4_data = {
            "requisition_id": "REQ-2026-004",
            "title": "Ergonomic Adjustable Standing Desks & Chairs",
            "requester_name": "Rachel Zane",
            "department": "Operations",
            "cost_centre": "CC-OPS-404",
            "reason_for_purchase": "Workplace ergonomics enhancement for engineering bullpen.",
            "business_justification": "Occupational health recommendation to alleviate repetitive strain and back issues.",
            "required_delivery_date": datetime.date.today() + datetime.timedelta(days=21),
            "estimated_total_cost": 12800.00,
            "specification_notes": "10 dual-motor standing desks and 10 ergonomic mesh chairs.",
            "urgency": "Standard",
            "items": [
                {
                    "item_name": "Dual-Motor Electric Standing Desk",
                    "category": "Furniture",
                    "quantity": 10,
                    "unit_measure": "Units",
                    "estimated_unit_price": 750.00,
                    "estimated_total": 7500.00,
                    "specifications": "Solid bamboo top, programmable memory height controller."
                },
                {
                    "item_name": "Ergonomic Lumbar Support Office Chair",
                    "category": "Furniture",
                    "quantity": 10,
                    "unit_measure": "Units",
                    "estimated_unit_price": 530.00,
                    "estimated_total": 5300.00,
                    "specifications": "Breathable mesh, 4D adjustable armrests."
                }
            ]
        }
        req4 = execute_step_1_create_requisition(req4_data, admin_user)
        print("Created Requisition 4: Active at Step 2 (Pending Finance budget verification).")

    # 6. Workflow 5: Step 2 Rejected -> Looped back to Step 1 for Revision
    if not PurchaseRequisition.objects.filter(requisition_id="REQ-2026-005").exists():
        req5_data = {
            "requisition_id": "REQ-2026-005",
            "title": "Custom Executive VR Simulation Lounge Hardware",
            "requester_name": "Brian Collins",
            "department": "Marketing",
            "cost_centre": "CC-MKT-505",
            "reason_for_purchase": "Experimental VR demonstration pod for trade expo.",
            "business_justification": "High-impact customer engagement display for Q4 product launch.",
            "required_delivery_date": datetime.date.today() + datetime.timedelta(days=15),
            "estimated_total_cost": 48000.00,
            "specification_notes": "Haptic feedback suits and high-refresh wireless VR headsets.",
            "urgency": "Low",
            "items": [
                {
                    "item_name": "Enterprise VR Headset Suite",
                    "category": "Electronics",
                    "quantity": 4,
                    "unit_measure": "Units",
                    "estimated_unit_price": 12000.00,
                    "estimated_total": 48000.00,
                    "specifications": "Full immersion enterprise VR suite."
                }
            ]
        }
        req5 = execute_step_1_create_requisition(req5_data, admin_user)
        # Step 2 Rejected with reason -> Loops back to Step 1
        execute_step_2_check_budget(
            req5, False, "CC-MKT-505", 25000.00, 10000.00,
            "Cost Centre CC-MKT-505 has only $10,000 available balance in Q4. Requisition of $48,000 exceeds available budget by $38,000.",
            admin_user
        )
        print("Created Requisition 5: Rejected at Step 2 -> Looped back to Step 1 for revision.")

    print("Procurement Seeding Completed Successfully!")

if __name__ == "__main__":
    seed()
