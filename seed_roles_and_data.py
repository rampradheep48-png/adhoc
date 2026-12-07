import os
import django
from decimal import Decimal
from datetime import date, timedelta
from django.utils import timezone

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "adhoc_site.settings")
django.setup()

from django.contrib.auth.models import User
from adhoc.models import (
    UserProfile,
    ProcurementVendor,
    PurchaseRequisition,
    RequisitionItem,
    BudgetVerification,
    DepartmentApproval,
    RFQ,
    RFQVendor,
    VendorQuotation,
    QuotationComparison,
    ProcurementAssignment,
    ProcurementAuditLog,
)

def run_seed():
    print("=== SEEDING ROLES AND OPERATIONAL ACCOUNTS ===")
    
    # User roles matrix
    users_data = [
        {
            "username": "admin",
            "password": "adhoc_owner_Admin@123",
            "email": "admin@adhoc.corp",
            "first_name": "Chief",
            "last_name": "Administrator",
            "role": "ADMIN",
            "dept": "Executive Management",
            "title": "System Administrator",
            "is_staff": True,
            "is_superuser": True,
        },
        {
            "username": "employee",
            "password": "adhoc_owner_Admin_lite@123",
            "email": "employee@adhoc.corp",
            "first_name": "John",
            "last_name": "Storeman",
            "role": "ADMIN_LITE",
            "dept": "Operations",
            "title": "Inventory Storekeeper",
            "is_staff": False,
            "is_superuser": False,
        },
        {
            "username": "admin_lite",
            "password": "adhoc_owner_Admin_lite@123",
            "email": "adminlite@adhoc.corp",
            "first_name": "Alex",
            "last_name": "Clerk",
            "role": "ADMIN_LITE",
            "dept": "Operations",
            "title": "Purchase Clerk",
            "is_staff": False,
            "is_superuser": False,
        },
        {
            "username": "requester",
            "password": "adhoc_owner _req@123",
            "email": "requester@adhoc.corp",
            "first_name": "Priya",
            "last_name": "Sharma",
            "role": "REQUESTER",
            "dept": "Engineering",
            "title": "Senior Lead Engineer",
            "is_staff": False,
            "is_superuser": False,
        },
        {
            "username": "finance",
            "password": "finance123",
            "email": "finance@adhoc.corp",
            "first_name": "Rajesh",
            "last_name": "Mehta",
            "role": "FINANCE",
            "dept": "Finance & Accounts",
            "title": "Finance Controller",
            "is_staff": False,
            "is_superuser": False,
        },
        {
            "username": "hod",
            "password": "adhoc_owner _hod@123",
            "email": "hod@adhoc.corp",
            "first_name": "Dr. Arvind",
            "last_name": "Kumar",
            "role": "HOD",
            "dept": "Engineering",
            "title": "Head of Engineering Department",
            "is_staff": False,
            "is_superuser": False,
        },
        {
            "username": "prochead",
            "password": "adhoc_owner _pro_head@123",
            "email": "prochead@adhoc.corp",
            "first_name": "Vikram",
            "last_name": "Singhania",
            "role": "PROCUREMENT_HEAD",
            "dept": "Procurement",
            "title": "Chief Procurement Officer / Head",
            "is_staff": False,
            "is_superuser": False,
        },
        {
            "username": "procofficer",
            "password": "adhoc_owner _pro_officer@123",
            "email": "procofficer@adhoc.corp",
            "first_name": "Ananya",
            "last_name": "Iyer",
            "role": "PROCUREMENT_OFFICER",
            "dept": "Procurement",
            "title": "Senior Procurement Officer",
            "is_staff": False,
            "is_superuser": False,
        },
        {
            "username": "officer2",
            "password": "officer123",
            "email": "officer2@adhoc.corp",
            "first_name": "Rohit",
            "last_name": "Verma",
            "role": "PROCUREMENT_OFFICER",
            "dept": "Procurement",
            "title": "Procurement Sourcing Specialist",
            "is_staff": False,
            "is_superuser": False,
        },
        {
            "username": "legal",
            "password": "legal123",
            "email": "legal@adhoc.corp",
            "first_name": "Meera",
            "last_name": "Nair",
            "role": "LEGAL",
            "dept": "Legal & Corporate Compliance",
            "title": "Legal Counsel",
            "is_staff": False,
            "is_superuser": False,
        },
        {
            "username": "accountant",
            "password": "adhoc_owner _accountant@123",
            "email": "accountant@adhoc.corp",
            "first_name": "Rohan",
            "last_name": "Gupta",
            "role": "ACCOUNTANT",
            "dept": "Finance & Accounts",
            "title": "Senior Commercial Accountant",
            "is_staff": False,
            "is_superuser": False,
        },
        {
            "username": "store",
            "password": "adhoc_owner _store@123",
            "email": "store@adhoc.corp",
            "first_name": "Manoj",
            "last_name": "Tiwari",
            "role": "STORE_USER",
            "dept": "Central Warehouse & Inventory",
            "title": "Store / Goods Receiving Officer",
            "is_staff": False,
            "is_superuser": False,
        },
    ]

    for ud in users_data:
        user, created = User.objects.get_or_create(username=ud["username"])
        user.email = ud["email"]
        user.first_name = ud["first_name"]
        user.last_name = ud["last_name"]
        user.is_staff = ud["is_staff"]
        user.is_superuser = ud["is_superuser"]
        user.set_password(ud["password"])
        user.save()

        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.role = ud["role"]
        profile.department = ud["dept"]
        profile.designation = ud["title"]
        profile.save()
        print(f"  User: {user.username} | Role: {profile.role} | Name: {user.get_full_name()}")

    print("\n=== VERIFYING REGISTERED VENDORS ===")
    vendors = [
        {
            "code": "VEN-IN-001",
            "name": "Tata Elxsi Systems & Hardware Ltd",
            "contact": "Kiran Deshmukh",
            "email": "sales@tataelxsi.co.in",
            "phone": "+91 22 6789 1234",
            "tax_id": "27AAACT2727Q1ZB",
            "category": "Hardware & Compute",
            "address": "IT Park, Whitefield, Bengaluru, Karnataka 560066",
            "rating": Decimal("4.8"),
        },
        {
            "code": "VEN-IN-002",
            "name": "Wipro Enterprise Digital Solutions",
            "contact": "Suresh Raina",
            "email": "enterprise@wipro.com",
            "phone": "+91 80 2844 0011",
            "tax_id": "29AABCW3456K1Z1",
            "category": "Cloud & Infrastructure",
            "address": "Doddakannelli, Sarjapur Road, Bengaluru 560035",
            "rating": Decimal("4.6"),
        },
        {
            "code": "VEN-IN-003",
            "name": "HCL Infosystems Infrastructure Pvt Ltd",
            "contact": "Deepak Chopra",
            "email": "procurement.bids@hcl.in",
            "phone": "+91 120 252 0977",
            "tax_id": "07AAACH1234M1Z2",
            "category": "Network & Telecom",
            "address": "Sector 3, Noida, Uttar Pradesh 201301",
            "rating": Decimal("4.7"),
        },
        {
            "code": "VEN-IN-004",
            "name": "Godrej Interio Corporate Solutions",
            "contact": "Sunita Patil",
            "email": "commercial@godrej.com",
            "phone": "+91 22 6796 5656",
            "tax_id": "27AAACG0001A1ZU",
            "category": "Office Furniture & Ergonomics",
            "address": "Pirojshanagar, Vikhroli, Mumbai 400079",
            "rating": Decimal("4.9"),
        },
    ]

    for v in vendors:
        vend_obj, _ = ProcurementVendor.objects.update_or_create(
            vendor_code=v["code"],
            defaults={
                "name": v["name"],
                "contact_person": v["contact"],
                "email": v["email"],
                "phone": v["phone"],
                "tax_id": v["tax_id"],
                "category": v["category"],
                "address": v["address"],
                "is_approved": True,
                "vetting_status": "Vetted",
                "rating": v["rating"],
            }
        )
        print(f"  Vendor: {vend_obj.vendor_code} - {vend_obj.name}")

    print("\n=== SEEDING SAMPLE REQUISITIONS ACROSS WORKFLOW STAGES ===")
    u_requester = User.objects.get(username="requester")
    u_hod = User.objects.get(username="hod")
    u_officer = User.objects.get(username="procofficer")
    u_head = User.objects.get(username="prochead")

    # Requisition 1: Pending HOD Approval (Step 2 completed, awaiting Step 3)
    pr1, created1 = PurchaseRequisition.objects.update_or_create(
        requisition_id="PR-2026-0101",
        defaults={
            "title": "High-Performance AI & Machine Learning Compute Cluster",
            "requester_name": "Priya Sharma",
            "requester_user": u_requester,
            "department": "Engineering",
            "cost_centre": "CC-ENG-402",
            "reason_for_purchase": "Core infrastructure compute cluster required for offline neural model inference and distributed training pipelines.",
            "business_justification": "Approved under FY26 Q4 AI expansion initiative. Existing server fleet is running at 94% saturation, bottlenecking client deliveries.",
            "required_delivery_date": date.today() + timedelta(days=20),
            "estimated_total_cost": Decimal("850000.00"),
            "specification_notes": "4x Dual Intel Xeon Platinum, 512GB ECC DDR5, 4x NVIDIA RTX 6000 Ada GPUs with dual redundant 1600W Titanium PSUs.",
            "current_step": 3,
            "status": "Pending Dept Approval",
            "urgency": "Urgent",
            "hod_approval_status": "Pending",
            "assignment_status": "Unassigned",
        }
    )
    if created1:
        RequisitionItem.objects.create(
            requisition=pr1,
            item_name="NVIDIA GPU Compute Server Unit",
            category="Hardware",
            quantity=2,
            unit_measure="Nodes",
            estimated_unit_price=Decimal("425000.00"),
            estimated_total=Decimal("850000.00"),
            specifications="Dual Xeon, 512GB RAM, 2x RTX 6000 Ada per node.",
        )
        BudgetVerification.objects.update_or_create(
            requisition=pr1,
            defaults={
                "cost_centre": "CC-ENG-402",
                "allocated_budget": Decimal("2500000.00"),
                "committed_spend": Decimal("1100000.00"),
                "available_balance": Decimal("1400000.00"),
                "decision": "Approved",
                "is_approved": True,
                "rejection_reason": "",
                "budget_report_ref": "FIN-BUD-Q4-ENG402",
            }
        )

    # Requisition 2: HOD Approved, Ready for Procurement Head Assignment (Step 3 completed)
    pr2, created2 = PurchaseRequisition.objects.update_or_create(
        requisition_id="PR-2026-0102",
        defaults={
            "title": "Ergonomic Engineering Workstations & Dual-Monitor Desk Arms",
            "requester_name": "Priya Sharma",
            "requester_user": u_requester,
            "department": "Engineering",
            "cost_centre": "CC-ENG-101",
            "reason_for_purchase": "Facility equipment refresh for newly inducted R&D engineering cohort.",
            "business_justification": "Occupational health compliance; reduces strain injuries and boosts developer multi-monitor productivity.",
            "required_delivery_date": date.today() + timedelta(days=15),
            "estimated_total_cost": Decimal("320000.00"),
            "specification_notes": "15x Godrej Aeron-style high-back mesh ergonomic chairs with adjustable lumbar and 15x dual-gas spring monitor arms.",
            "current_step": 4,
            "status": "RFQ In Progress",
            "urgency": "Standard",
            "hod_approval_status": "Approved",
            "hod_remarks": "Approved. Essential ergonomic setup within departmental capex limits.",
            "hod_decision_date": timezone.now(),
            "hod_user": u_hod,
            "assignment_status": "Unassigned",
        }
    )
    if created2:
        RequisitionItem.objects.create(
            requisition=pr2,
            item_name="Godrej Heavy Duty Ergonomic Mesh Chairs",
            category="Furniture",
            quantity=15,
            unit_measure="Units",
            estimated_unit_price=Decimal("16000.00"),
            estimated_total=Decimal("240000.00"),
            specifications="High back mesh, multi-tilt lock, 3D armrests.",
        )
        RequisitionItem.objects.create(
            requisition=pr2,
            item_name="Heavy Duty Dual Monitor Gas-Spring Arms",
            category="Accessories",
            quantity=15,
            unit_measure="Units",
            estimated_unit_price=Decimal("5333.33"),
            estimated_total=Decimal("80000.00"),
            specifications="VESA 75/100 compatible, up to 32-inch displays.",
        )
        BudgetVerification.objects.update_or_create(
            requisition=pr2,
            defaults={
                "cost_centre": "CC-ENG-101",
                "allocated_budget": Decimal("800000.00"),
                "committed_spend": Decimal("220000.00"),
                "available_balance": Decimal("580000.00"),
                "decision": "Approved",
                "is_approved": True,
                "budget_report_ref": "FIN-BUD-Q4-ENG101",
            }
        )
        DepartmentApproval.objects.update_or_create(
            requisition=pr2,
            defaults={
                "department_head": "Dr. Arvind Kumar",
                "approval_limit": Decimal("500000.00"),
                "is_within_limit": True,
                "decision": "Approved",
                "is_approved": True,
                "comments": "Approved. Essential ergonomic setup within departmental capex limits.",
                "signed_record_ref": "DHA-SIGN-2026-0102",
            }
        )

    # Requisition 3: Assigned to Procurement Officer Ananya Iyer (RFQ In Progress)
    pr3, created3 = PurchaseRequisition.objects.update_or_create(
        requisition_id="PR-2026-0103",
        defaults={
            "title": "Enterprise Cloud Database Backup & Disaster Recovery SAN Storage",
            "requester_name": "Priya Sharma",
            "requester_user": u_requester,
            "department": "Engineering",
            "cost_centre": "CC-ENG-305",
            "reason_for_purchase": "Mission critical high-speed secondary SAN enclosure for database replication.",
            "business_justification": "Statutory SOC2 and ISO27001 data resilience requirement for transactional banking applications.",
            "required_delivery_date": date.today() + timedelta(days=25),
            "estimated_total_cost": Decimal("1250000.00"),
            "specification_notes": "100TB All-Flash NVMe Array with dual active-active controllers, 25GbE optical interfaces, and 5-yr mission critical support.",
            "current_step": 4,
            "status": "RFQ In Progress",
            "urgency": "Critical",
            "hod_approval_status": "Approved",
            "hod_remarks": "Approved unanimously by IT Steering Committee.",
            "hod_decision_date": timezone.now(),
            "hod_user": u_hod,
            "assigned_officer": u_officer,
            "assignment_status": "Assigned",
        }
    )
    if created3:
        RequisitionItem.objects.create(
            requisition=pr3,
            item_name="100TB All-Flash NVMe SAN Storage Enclosure",
            category="Hardware",
            quantity=1,
            unit_measure="System",
            estimated_unit_price=Decimal("1250000.00"),
            estimated_total=Decimal("1250000.00"),
            specifications="Dual Active-Active, 25GbE SFP28, 5Y 4-hr SLA.",
        )
        BudgetVerification.objects.update_or_create(
            requisition=pr3,
            defaults={
                "cost_centre": "CC-ENG-305",
                "allocated_budget": Decimal("3000000.00"),
                "committed_spend": Decimal("1200000.00"),
                "available_balance": Decimal("1800000.00"),
                "decision": "Approved",
                "is_approved": True,
                "budget_report_ref": "FIN-BUD-Q4-ENG305",
            }
        )
        DepartmentApproval.objects.update_or_create(
            requisition=pr3,
            defaults={
                "department_head": "Dr. Arvind Kumar",
                "approval_limit": Decimal("1500000.00"),
                "is_within_limit": True,
                "decision": "Approved",
                "is_approved": True,
                "comments": "Approved unanimously by IT Steering Committee.",
                "signed_record_ref": "DHA-SIGN-2026-0103",
            }
        )
        ProcurementAssignment.objects.create(
            requisition=pr3,
            assigned_by=u_head,
            assigned_officer=u_officer,
            priority="Critical",
            instructions="Please issue RFQs to accredited enterprise storage partners. Strict requirement for 5-year 4-hour on-site OEM SLA.",
            expected_completion_date=date.today() + timedelta(days=10),
        )

        # Create active RFQ for PR-2026-0103
        rfq3 = RFQ.objects.create(
            requisition=pr3,
            rfq_number="RFQ-2026-0041",
            title="RFQ for 100TB All-Flash NVMe SAN Storage Solution",
            created_by=u_officer,
            specifications="Supply, installation, commissioning of 100TB All-Flash NVMe Array with dual controllers, 25GbE cards, and 5-year 24x7 4-hour response support.",
            delivery_requirements="Deliver to Server Room 4B, Cyber Tower, Sector 12, Bengaluru. Inclusive of rack mounting and initial SAN setup.",
            delivery_location="Adhoc Data Center, Cyber Tower, Bengaluru",
            warranty_requirements="60 Months Comprehensive On-site 24x7 4-Hour Response OEM Warranty",
            delivery_terms="DDP Destination with complete staging & verification",
            payment_terms_requested="30% advance on PO, 60% on delivery & commissioning, 10% after 30-day acceptance sign-off.",
            submission_deadline=date.today() + timedelta(days=7),
            rfq_status="Sent",
        )

        v1 = ProcurementVendor.objects.get(vendor_code="VEN-IN-001")
        v2 = ProcurementVendor.objects.get(vendor_code="VEN-IN-002")
        RFQVendor.objects.create(rfq=rfq3, vendor=v1, invitation_status="Quoted", response_status="Quotation Submitted")
        RFQVendor.objects.create(rfq=rfq3, vendor=v2, invitation_status="Sent", response_status="Awaiting Response")

        # Quotation 1 from Tata Elxsi
        VendorQuotation.objects.create(
            rfq=rfq3,
            vendor=v1,
            quote_number="TEL-SAN-2026-89",
            unit_price=Decimal("1180000.00"),
            total_quote_price=Decimal("1392400.00"),
            gst_percentage=Decimal("18.00"),
            gst_amount=Decimal("212400.00"),
            discount_amount=Decimal("25000.00"),
            delivery_charges=Decimal("0.00"),
            valid_until=date.today() + timedelta(days=30),
            delivery_lead_time_days=14,
            warranty_months=60,
            payment_terms="Net 30 Days after commissioning",
            quality_compliance_rating="A+ (Tier-1 OEM Certified)",
            support_sla="24x7 4-hour on-site replacement guaranteed",
            quote_doc_name="Tata_Elxsi_SAN_Quote_89.pdf",
            is_selected=False,
            selection_justification="",
        )

    print("=== SEEDING COMPLETED SUCCESSFULLY ===")

if __name__ == "__main__":
    run_seed()
