"""
Deterministic, relationship-safe Indian enterprise procurement demo dataset builder
and cleanup routines for Adhoc Technologies Private Limited (Coimbatore, Tamil Nadu).

All records are fictional demo entities linked cleanly across models without
altering schema or overwriting pre-existing production/test accounts.
"""

import datetime
from decimal import Decimal

from django.contrib.auth.models import User
from django.db import transaction
from django.utils import timezone

from .employee_ids import allocate_next_employee_id, sync_employee_id_sequence
from .models import (
    AccountingEntry,
    Branch,
    CommercialEvaluation,
    ComparativeStatement,
    Department,
    DepartmentApproval,
    Designation,
    Employee,
    EmployeeAddress,
    EmployeeContact,
    EmployeeDocument,
    EmployeeEmployment,
    InvoiceMatching,
    PaymentApproval,
    ProcurementAssignment,
    ProcurementAuditLog,
    ProcurementGRN,
    ProcurementGRNItem,
    ProcurementInvoice,
    ProcurementInvoiceItem,
    ProcurementNotification,
    ProcurementPO,
    ProcurementPOItem,
    ProcurementVendor,
    PurchaseRequisition,
    QuotationCorrectionHistory,
    RequisitionItem,
    RFQ,
    RFQVendor,
    StockItem,
    StockTransaction,
    TechnicalEvaluation,
    UserProfile,
    VendorDocument,
    VendorPerformance,
    VendorQuotation,
    VendorQuotationItem,
    VendorPayment,
    WorkflowHistory,
)
from .procurement_engine import (
    confirm_grn_and_update_stock,
    format_inr,
    log_audit,
    next_sequential_code,
    perform_three_way_match,
    record_workflow_transition,
)

DEMO_MARKER = "[PROC_DEMO_SEED]"
DEMO_EMAIL_DOMAIN = "adhoc-tech.demo"

DEMO_DEPARTMENTS = [
    ("IT", "IT"),
    ("PROC", "Procurement"),
    ("FIN", "Finance"),
    ("STORES", "Stores"),
    ("ADMIN", "Administration"),
    ("HR", "HR"),
    ("OPS", "Operations"),
]

DEMO_DESIGNATIONS = {
    "IT": ["Systems Engineer", "IT Lead", "Network Engineer"],
    "Procurement": ["Procurement Officer"],
    "Finance": ["Senior Accountant", "Finance Analyst"],
    "Stores": ["Store Keeper"],
    "Administration": ["Head of Department", "System Administrator"],
    "HR": ["HR Specialist"],
    "Operations": ["Operations Executive"],
}

DEMO_EMPLOYEES = [
    {
        "preferred_id": "EMP-1001",
        "name": "Arjun Kumar",
        "department": "IT",
        "designation": "Systems Engineer",
        "email": f"arjun.kumar@{DEMO_EMAIL_DOMAIN}",
        "mobile": "+91-98422-10101",
        "gender": "Male",
    },
    {
        "preferred_id": "EMP-1002",
        "name": "Priya Sharma",
        "department": "IT",
        "designation": "IT Lead",
        "email": f"priya.sharma@{DEMO_EMAIL_DOMAIN}",
        "mobile": "+91-98422-10102",
        "gender": "Female",
    },
    {
        "preferred_id": "EMP-1003",
        "name": "Karthik Raj",
        "department": "Procurement",
        "designation": "Procurement Officer",
        "email": f"karthik.raj@{DEMO_EMAIL_DOMAIN}",
        "mobile": "+91-98422-10103",
        "gender": "Male",
    },
    {
        "preferred_id": "EMP-1004",
        "name": "Divya Menon",
        "department": "Finance",
        "designation": "Senior Accountant",
        "email": f"divya.menon@{DEMO_EMAIL_DOMAIN}",
        "mobile": "+91-98422-10104",
        "gender": "Female",
    },
    {
        "preferred_id": "EMP-1005",
        "name": "Suresh Kumar",
        "department": "Stores",
        "designation": "Store Keeper",
        "email": f"suresh.kumar@{DEMO_EMAIL_DOMAIN}",
        "mobile": "+91-98422-10105",
        "gender": "Male",
    },
    {
        "preferred_id": "EMP-1006",
        "name": "Meera Krishnan",
        "department": "Administration",
        "designation": "Head of Department",
        "email": f"meera.krishnan@{DEMO_EMAIL_DOMAIN}",
        "mobile": "+91-98422-10106",
        "gender": "Female",
    },
    {
        "preferred_id": "EMP-1007",
        "name": "Rahul Anand",
        "department": "HR",
        "designation": "HR Specialist",
        "email": f"rahul.anand@{DEMO_EMAIL_DOMAIN}",
        "mobile": "+91-98422-10107",
        "gender": "Male",
    },
    {
        "preferred_id": "EMP-1008",
        "name": "Naveen Kumar",
        "department": "Operations",
        "designation": "Operations Executive",
        "email": f"naveen.kumar@{DEMO_EMAIL_DOMAIN}",
        "mobile": "+91-98422-10108",
        "gender": "Male",
    },
    {
        "preferred_id": "EMP-1009",
        "name": "Ananya Rao",
        "department": "Finance",
        "designation": "Finance Analyst",
        "email": f"ananya.rao@{DEMO_EMAIL_DOMAIN}",
        "mobile": "+91-98422-10109",
        "gender": "Female",
    },
    {
        "preferred_id": "EMP-1010",
        "name": "Vikram Raj",
        "department": "IT",
        "designation": "Network Engineer",
        "email": f"vikram.raj@{DEMO_EMAIL_DOMAIN}",
        "mobile": "+91-98422-10110",
        "gender": "Male",
    },
]

DEMO_USERS = [
    {"username": "admin", "role": "ADMIN", "emp_preferred": "EMP-1006"},
    {"username": "arjun", "role": "REQUESTER", "emp_preferred": "EMP-1001"},
    {"username": "meera", "role": "HOD", "emp_preferred": "EMP-1006"},
    {"username": "priya", "role": "PROCUREMENT_HEAD", "emp_preferred": "EMP-1002"},
    {"username": "karthik", "role": "PROCUREMENT_OFFICER", "emp_preferred": "EMP-1003"},
    {"username": "divya", "role": "ACCOUNTANT", "emp_preferred": "EMP-1004"},
    {"username": "suresh", "role": "STORE_USER", "emp_preferred": "EMP-1005"},
    {"username": "admin_lite", "role": "ADMIN_LITE", "emp_preferred": "EMP-1008"},
]

DEMO_VENDORS = [
    {
        "vendor_code": "VEN-2026-001",
        "name": "TechNova Systems",
        "category": "IT Hardware",
        "vetting_status": "Vetted",
        "is_approved": True,
        "contact_person": "Ramesh Narayanan",
        "email": f"sales@technova.{DEMO_EMAIL_DOMAIN}",
        "phone": "+91-422-4100101",
        "tax_id": "33AABCT1001A1Z5",
        "address": "142 Avinashi Road, Peelamedu, Coimbatore, Tamil Nadu 641004",
        "bank_account_last4": "4101",
    },
    {
        "vendor_code": "VEN-2026-002",
        "name": "ByteBridge Technologies",
        "category": "IT Hardware",
        "vetting_status": "Vetted",
        "is_approved": True,
        "contact_person": "Kavitha Subramanian",
        "email": f"quotes@bytebridge.{DEMO_EMAIL_DOMAIN}",
        "phone": "+91-422-4100102",
        "tax_id": "33AABCB2002B1Z3",
        "address": "28 Race Course Road, Coimbatore, Tamil Nadu 641018",
        "bank_account_last4": "4102",
    },
    {
        "vendor_code": "VEN-2026-003",
        "name": "Apex Infotech Solutions",
        "category": "IT Hardware",
        "vetting_status": "Vetted",
        "is_approved": True,
        "contact_person": "Siddharth Iyer",
        "email": f"enterprise@apexinfotech.{DEMO_EMAIL_DOMAIN}",
        "phone": "+91-422-4100103",
        "tax_id": "33AABCA3003C1Z1",
        "address": "77 Trichy Road, Singanallur, Coimbatore, Tamil Nadu 641005",
        "bank_account_last4": "4103",
    },
    {
        "vendor_code": "VEN-2026-004",
        "name": "Southern Office Supplies",
        "category": "Office Supplies",
        "vetting_status": "Vetted",
        "is_approved": True,
        "contact_person": "Lakshmi Venkat",
        "email": f"orders@southernoffice.{DEMO_EMAIL_DOMAIN}",
        "phone": "+91-422-4100104",
        "tax_id": "33AABCS4004D1Z9",
        "address": "19 Cross Cut Road, Gandhipuram, Coimbatore, Tamil Nadu 641012",
        "bank_account_last4": "4104",
    },
    {
        "vendor_code": "VEN-2026-005",
        "name": "Prime Industrial Components",
        "category": "Industrial Equipment",
        "vetting_status": "Pending",
        "is_approved": False,
        "contact_person": "Senthil Murugan",
        "email": f"sales@primeindustrial.{DEMO_EMAIL_DOMAIN}",
        "phone": "+91-422-4100105",
        "tax_id": "33AABCP5005E1Z7",
        "address": "Plot 18, SIDCO Industrial Estate, Kurichi, Coimbatore, Tamil Nadu 641021",
        "bank_account_last4": "4105",
    },
    {
        "vendor_code": "VEN-2026-006",
        "name": "GreenTech Solutions",
        "category": "Electrical Equipment",
        "vetting_status": "Vetted",
        "is_approved": True,
        "contact_person": "Arvind Balaji",
        "email": f"billing@greentech.{DEMO_EMAIL_DOMAIN}",
        "phone": "+91-422-4100106",
        "tax_id": "33AABCG6006F1Z5",
        "address": "64 Mettupalayam Road, Saibaba Colony, Coimbatore, Tamil Nadu 641011",
        "bank_account_last4": "4106",
    },
    {
        "vendor_code": "VEN-2026-007",
        "name": "Metro Logistics",
        "category": "Logistics",
        "vetting_status": "Vetted",
        "is_approved": True,
        "contact_person": "Prakash Shetty",
        "email": f"dispatch@metrologistics.{DEMO_EMAIL_DOMAIN}",
        "phone": "+91-422-4100107",
        "tax_id": "33AABCM7007G1Z3",
        "address": "401 L&T Bypass, Neelambur, Coimbatore, Tamil Nadu 641062",
        "bank_account_last4": "4107",
    },
    {
        "vendor_code": "VEN-2026-008",
        "name": "SecureNet Technologies",
        "category": "IT Security",
        "vetting_status": "Vetted",
        "is_approved": True,
        "contact_person": "Deepak Natarajan",
        "email": f"security@securenet.{DEMO_EMAIL_DOMAIN}",
        "phone": "+91-422-4100108",
        "tax_id": "33AABCS8008H1Z1",
        "address": "52 Saravanampatti IT Corridor, Coimbatore, Tamil Nadu 641035",
        "bank_account_last4": "4108",
    },
]

DEMO_CATALOG_PRODUCTS = [
    {"code": "IT-001", "name": "Business Laptop i5", "category": "Laptop", "unit": "Nos", "price": "52000.00", "gst": "18", "opening_qty": 5},
    {"code": "IT-002", "name": "Business Laptop i7", "category": "Laptop", "unit": "Nos", "price": "74000.00", "gst": "18", "opening_qty": 3},
    {"code": "IT-003", "name": "Desktop Computer", "category": "Computer", "unit": "Nos", "price": "45000.00", "gst": "18", "opening_qty": 6},
    {"code": "IT-004", "name": "Wireless Mouse", "category": "Accessories", "unit": "Nos", "price": "500.00", "gst": "18", "opening_qty": 25},
    {"code": "IT-005", "name": "Keyboard", "category": "Accessories", "unit": "Nos", "price": "850.00", "gst": "18", "opening_qty": 20},
    {"code": "IT-006", "name": "Laptop Bag", "category": "Accessories", "unit": "Nos", "price": "1000.00", "gst": "18", "opening_qty": 12},
    {"code": "IT-007", "name": "24-inch Monitor", "category": "Monitor", "unit": "Nos", "price": "14500.00", "gst": "18", "opening_qty": 8},
    {"code": "IT-008", "name": "Network Switch", "category": "Networking", "unit": "Nos", "price": "28000.00", "gst": "18", "opening_qty": 2},
    {"code": "IT-009", "name": "Office Printer", "category": "Printer", "unit": "Nos", "price": "25000.00", "gst": "18", "opening_qty": 2},
    {"code": "IT-010", "name": "UPS 1KVA", "category": "Electrical", "unit": "Nos", "price": "8000.00", "gst": "18", "opening_qty": 4},
    {"code": "IT-011", "name": "Server Rack", "category": "Infrastructure", "unit": "Nos", "price": "65000.00", "gst": "18", "opening_qty": 1},
    {"code": "IT-012", "name": "Office Chair", "category": "Furniture", "unit": "Nos", "price": "5000.00", "gst": "18", "opening_qty": 10},
    {"code": "IT-013", "name": "Office Desk", "category": "Furniture", "unit": "Nos", "price": "12000.00", "gst": "18", "opening_qty": 6},
    {"code": "IT-014", "name": "CCTV Camera", "category": "Security", "unit": "Nos", "price": "7500.00", "gst": "18", "opening_qty": 4},
    {"code": "IT-015", "name": "Network Cable", "category": "Networking", "unit": "Meter", "price": "45.00", "gst": "18", "opening_qty": 500},
]

DEMO_PR_IDS = [f"PR-2026-{i:04d}" for i in range(1, 23)]


def get_planned_counts() -> dict:
    """Return deterministic planned counts per model for dry-run previews."""
    return {
        "Department": len(DEMO_DEPARTMENTS),
        "Designation": sum(len(v) for v in DEMO_DESIGNATIONS.values()),
        "Branch": 1,
        "Employee": len(DEMO_EMPLOYEES),
        "User (missing only)": len(DEMO_USERS),
        "ProcurementVendor": len(DEMO_VENDORS),
        "StockItem": len(DEMO_CATALOG_PRODUCTS),
        "PurchaseRequisition": len(DEMO_PR_IDS),
        "RFQ": 15,
        "VendorQuotation": 19,
        "TechnicalEvaluation": 16,
        "CommercialEvaluation": 14,
        "ComparativeStatement": 8,
        "ProcurementPO": 5,
        "ProcurementGRN": 5,
        "ProcurementInvoice": 4,
        "InvoiceMatching": 4,
        "VendorPayment": 2,
        "AccountingEntry": 4,
    }


def _bump(counts, model_name, created):
    if created:
        counts[model_name] = counts.get(model_name, 0) + 1


def _alloc_code(model_cls, field_name, preferred, fallback_prefix, width=4):
    """Use preferred reference code if unused; otherwise allocate the next safe sequential code."""
    if not model_cls.objects.filter(**{field_name: preferred}).exists():
        return preferred
    return next_sequential_code(model_cls, field_name, fallback_prefix, width=width)


def _seed_master_entities(counts, demo_password=None):
    """Create departments, branch, demo employees, users, vendors, and stock items safely."""
    branch, created = Branch.objects.get_or_create(
        code="CBE-HQ",
        defaults={
            "name": "Adhoc Technologies Pvt Ltd — Coimbatore HQ",
            "city": "Coimbatore",
            "state": "Tamil Nadu",
            "is_active": True,
        },
    )
    _bump(counts, "Branch", created)

    depts = {}
    for code, name in DEMO_DEPARTMENTS:
        dept, created = Department.objects.get_or_create(
            code=code,
            defaults={"name": name, "is_active": True},
        )
        depts[name] = dept
        _bump(counts, "Department", created)

    desigs = {}
    for dname, titles in DEMO_DESIGNATIONS.items():
        for title in titles:
            d, created = Designation.objects.get_or_create(
                department=depts[dname],
                name=title,
                defaults={"is_active": True},
            )
            desigs[(dname, title)] = d
            _bump(counts, "Designation", created)

    employees_by_pref = {}
    base_dob = datetime.date(1992, 5, 14)
    base_join = datetime.date(2023, 4, 10)
    for idx, spec in enumerate(DEMO_EMPLOYEES):
        emp = Employee.objects.filter(email=spec["email"]).first()
        if not emp:
            pref = spec["preferred_id"]
            if Employee.objects.filter(emp_id=pref).exists():
                emp_id_val = allocate_next_employee_id()
            else:
                emp_id_val = pref
                sync_employee_id_sequence(pref)
            emp = Employee.objects.create(
                emp_id=emp_id_val,
                name=spec["name"],
                email=spec["email"],
                department=spec["department"],
                designation=spec["designation"],
            )
            _bump(counts, "Employee", True)

            EmployeeEmployment.objects.get_or_create(
                employee=emp,
                defaults={
                    "date_of_birth": base_dob + datetime.timedelta(days=idx * 120),
                    "gender": spec["gender"],
                    "department": depts[spec["department"]],
                    "designation": desigs[(spec["department"], spec["designation"])],
                    "branch": branch,
                    "date_joined": base_join + datetime.timedelta(days=idx * 15),
                    "employment_type": "Permanent",
                    "employment_status": "Active",
                },
            )
            EmployeeContact.objects.get_or_create(
                employee=emp,
                defaults={"mobile": spec["mobile"], "alternate_email": spec["email"]},
            )
            EmployeeAddress.objects.get_or_create(
                employee=emp,
                defaults={
                    "address_line_1": f"No. {12 + idx}, Tidel Park Approach Road",
                    "address_line_2": f"Peelamedu {DEMO_MARKER}",
                    "city": "Coimbatore",
                    "state": "Tamil Nadu",
                    "postal_code": "641014",
                    "country": "India",
                },
            )
            EmployeeDocument.objects.get_or_create(
                file_reference=f"demo://proc-seed/emp/{emp.emp_id}/offer",
                defaults={
                    "employee": emp,
                    "document_type": "Offer Letter",
                    "document_name": f"{emp.name} Offer Letter {DEMO_MARKER}",
                },
            )
        employees_by_pref[spec["preferred_id"]] = emp

    # Users: NEVER overwrite existing users like admin / admin_lite!
    users = {}
    for u_spec in DEMO_USERS:
        uname = u_spec["username"]
        emp = employees_by_pref[u_spec["emp_preferred"]]
        existing_u = User.objects.filter(username=uname).first()
        if existing_u:
            users[uname] = existing_u
            continue
        first, _, last = emp.name.partition(" ")
        user = User.objects.create(
            username=uname,
            email=emp.email,
            first_name=first,
            last_name=last,
            is_active=True,
            is_staff=(u_spec["role"] == "ADMIN"),
            is_superuser=(u_spec["role"] == "ADMIN"),
        )
        if demo_password:
            user.set_password(demo_password)
        else:
            user.set_unusable_password()
        user.save()
        UserProfile.objects.get_or_create(
            user=user,
            defaults={
                "role": u_spec["role"],
                "department": emp.department,
                "designation": emp.designation,
                "phone": emp.contact.mobile if hasattr(emp, "contact") else "",
            },
        )
        _bump(counts, "User", True)
        users[uname] = user

    # Optional pre-existing portal test accounts (never created or overwritten)
    role_fallbacks = [
        ("requester", "arjun"),
        ("hod", "meera"),
        ("prochead", "priya"),
        ("procofficer", "karthik"),
        ("accountant", "divya"),
        ("store", "suresh"),
    ]
    for portal_uname, fallback_key in role_fallbacks:
        users[f"opt_{portal_uname}"] = User.objects.filter(username=portal_uname).first() or users[fallback_key]

    # Vendors VEN-2026-001 .. VEN-2026-008
    vendors = {}
    for v_spec in DEMO_VENDORS:
        v, created = ProcurementVendor.objects.get_or_create(
            vendor_code=v_spec["vendor_code"],
            defaults={
                "name": v_spec["name"],
                "contact_person": v_spec["contact_person"],
                "email": v_spec["email"],
                "phone": v_spec["phone"],
                "tax_id": v_spec["tax_id"],
                "category": v_spec["category"],
                "address": v_spec["address"],
                "is_approved": v_spec["is_approved"],
                "vetting_status": v_spec["vetting_status"],
                "rating": Decimal("4.6") if v_spec["is_approved"] else Decimal("3.5"),
                "bank_account_last4": v_spec["bank_account_last4"],
                "bank_details_verified": v_spec["is_approved"],
            },
        )
        vendors[v_spec["vendor_code"]] = v
        _bump(counts, "ProcurementVendor", created)
        VendorDocument.objects.get_or_create(
            vendor=v,
            doc_type="Tax Registration",
            defaults={
                "document_name": f"{v.name} GST Registration ({v.tax_id}) {DEMO_MARKER}",
                "file_path": f"demo://proc-seed/vendor/{v.vendor_code}/gst",
                "is_verified": v.is_approved,
                "verified_by": users.get("priya"),
            },
        )

    # Stock items / Catalog Products IT-001 .. IT-015
    stock_items = {}
    for p_spec in DEMO_CATALOG_PRODUCTS:
        stk = StockItem.objects.filter(item_name=p_spec["name"]).first()
        if not stk:
            code_val = p_spec["code"]
            if StockItem.objects.filter(item_code=code_val).exists():
                code_val = f"DEMO-{code_val}"
            stk = StockItem.objects.create(
                item_code=code_val,
                item_name=p_spec["name"],
                category=p_spec["category"],
                unit_measure=p_spec["unit"],
                available_quantity=p_spec["opening_qty"],
                last_unit_cost=Decimal(p_spec["price"]),
                warehouse_location="Coimbatore Central Store A",
            )
            _bump(counts, "StockItem", True)
            StockTransaction.objects.get_or_create(
                transaction_number=f"TXN-OPEN-{p_spec['code']}",
                defaults={
                    "stock_item": stk,
                    "transaction_type": "ADJUSTMENT",
                    "quantity_change": p_spec["opening_qty"],
                    "balance_after": p_spec["opening_qty"],
                    "performed_by": users.get("suresh"),
                    "remarks": f"Opening inventory for {p_spec['name']} {DEMO_MARKER}",
                },
            )
        stock_items[p_spec["code"]] = stk

    return {
        "branch": branch,
        "employees": employees_by_pref,
        "users": users,
        "vendors": vendors,
        "stock": stock_items,
    }


def _create_pr_with_items(counts, data, items):
    pr, created = PurchaseRequisition.objects.get_or_create(
        requisition_id=data["requisition_id"],
        defaults=data,
    )
    _bump(counts, "PurchaseRequisition", created)
    if created:
        for it in items:
            q = it["quantity"]
            up = Decimal(str(it["estimated_unit_price"]))
            RequisitionItem.objects.create(
                requisition=pr,
                item_name=it["item_name"],
                category=it["category"],
                quantity=q,
                unit_measure=it.get("unit_measure", "Nos"),
                estimated_unit_price=up,
                estimated_total=Decimal(q) * up,
                specifications=it.get("specifications", ""),
            )
    return pr, created


def _seed_scenario_a_completed(counts, ctx):
    """PR-2026-0001: Complete lifecycle through PO, 2 GRNs, stock 5->11->15, 3-way match, payment & balanced accounting."""
    u = ctx["users"]
    v = ctx["vendors"]
    arjun = u["arjun"]
    meera = u["meera"]
    priya = u["priya"]
    karthik = u["karthik"]
    divya = u["divya"]
    suresh = u["suresh"]
    technova = v["VEN-2026-001"]
    bytebridge = v["VEN-2026-002"]
    apex = v["VEN-2026-003"]

    pr, created = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0001",
            "title": "Business Laptop Purchase",
            "requester_name": "Arjun Kumar",
            "requester_user": arjun,
            "department": "IT",
            "cost_centre": "CC-IT-001",
            "requisition_date": datetime.date(2026, 12, 1),
            "required_delivery_date": datetime.date(2026, 12, 22),
            "estimated_total_cost": Decimal("535000.00"),
            "reason_for_purchase": f"Replacement of outdated employee laptops (Budget IT-CAPEX-2026, Cap ₹6,00,000) {DEMO_MARKER}",
            "business_justification": "Replacement of outdated employee laptops across Coimbatore engineering & IT support teams.",
            "specification_notes": (
                f"Intel Core i5 or equivalent, 16 GB RAM, 512 GB SSD, 3-year warranty, delivery within 15 days. "
                f"Primary RFQ-2026-0001 / PO-2026-0001 scopes 10 x Business Laptop i5; Laptop Bag & Wireless Mouse tracked on PR. {DEMO_MARKER}"
            ),
            "urgency": "High",
            "current_step": 14,
            "status": "Process Complete",
            "selected_vendor": technova,
            "assigned_officer": karthik,
            "assignment_status": "Completed",
            "hod_approval_status": "Approved",
            "hod_decision_date": timezone.make_aware(datetime.datetime(2026, 12, 2, 10, 30)),
            "hod_remarks": "Approved within IT-CAPEX-2026 budget ceiling (₹6,00,000).",
            "hod_user": meera,
            "procurement_approval_status": "Approved",
            "procurement_approval_date": timezone.make_aware(datetime.datetime(2026, 12, 7, 15, 0)),
            "procurement_head_remarks": "Technically compliant and commercially competitive.",
            "procurement_head_user": priya,
            "final_hod_approval_status": "Approved",
            "final_hod_decision_date": timezone.make_aware(datetime.datetime(2026, 12, 8, 11, 15)),
            "final_hod_remarks": "Approved for purchase order issuance.",
            "final_hod_user": meera,
        },
        [
            {"item_name": "Business Laptop i5", "category": "Laptop", "quantity": 10, "estimated_unit_price": "52000.00", "specifications": "i5 / 16 GB RAM / 512 GB SSD / 3-Yr Warranty"},
            {"item_name": "Laptop Bag", "category": "Accessories", "quantity": 10, "estimated_unit_price": "1000.00", "specifications": "Water-resistant 15.6-inch backpack"},
            {"item_name": "Wireless Mouse", "category": "Accessories", "quantity": 10, "estimated_unit_price": "500.00", "specifications": "Ergonomic 2.4GHz wireless mouse"},
        ],
    )
    if not created:
        return

    DepartmentApproval.objects.create(
        requisition=pr,
        department_head="Meera Krishnan",
        approval_limit=Decimal("1000000.00"),
        is_within_limit=True,
        decision="Approved",
        is_approved=True,
        comments="Approved within IT-CAPEX-2026 ceiling (₹6,00,000).",
        signed_record_ref="HOD-PR-2026-0001",
    )

    # Reassignment history demo: initial assignment -> reassigned to Karthik Raj
    ProcurementAssignment.objects.create(
        requisition=pr,
        assigned_by=priya,
        assigned_officer=priya,
        assignment_status="Reassigned",
        priority="High",
        instructions="Initial triage by Procurement Head.",
        reassignment_reason="Transferred to Procurement Officer Karthik Raj for Coimbatore IT hardware sourcing.",
        completed_at=timezone.make_aware(datetime.datetime(2026, 12, 3, 9, 0)),
    )
    ProcurementAssignment.objects.create(
        requisition=pr,
        assigned_by=priya,
        assigned_officer=karthik,
        assignment_status="Completed",
        priority="High",
        instructions="Float RFQ to IT Hardware vendors; scope primary laptop lot and document accessory items separately.",
        expected_completion_date=datetime.date(2026, 12, 19),
        completed_at=timezone.make_aware(datetime.datetime(2026, 12, 20, 17, 0)),
    )

    rfq = RFQ.objects.create(
        requisition=pr,
        rfq_number=_alloc_code(RFQ, "rfq_number", "RFQ-2026-0001", "RFQ-DEMO-2026-"),
        solicitation_type="RFQ",
        title="Business Laptop i5 Procurement (Coimbatore IT Refresh)",
        created_by=karthik,
        specifications=(
            "Line Scope: 10 Nos Business Laptop i5 (Remaining PR items: 10x Laptop Bag & 10x Wireless Mouse tracked for separate accessory order). "
            "Mandatory Specs: Intel Core i5 or equivalent, 16 GB RAM, 512 GB SSD, 3-Year Onsite Warranty, Delivery within 15 days."
        ),
        delivery_requirements="Deliver to Adhoc Technologies Private Limited, Peelamedu, Coimbatore within 15 days.",
        delivery_location="Coimbatore, Tamil Nadu",
        warranty_requirements="3 Years Comprehensive On-site Warranty",
        submission_deadline=datetime.date(2026, 12, 6),
        required_delivery_date=datetime.date(2026, 12, 19),
        status="Awarded",
        rfq_status="Closed",
        dispatched_at=timezone.make_aware(datetime.datetime(2026, 12, 3, 11, 0)),
    )
    _bump(counts, "RFQ", True)

    for vend, ack_dt in [
        (technova, datetime.datetime(2026, 12, 4, 10, 0)),
        (bytebridge, datetime.datetime(2026, 12, 5, 14, 0)),
        (apex, datetime.datetime(2026, 12, 5, 16, 30)),
    ]:
        RFQVendor.objects.create(
            rfq=rfq,
            vendor=vend,
            invitation_status="Quoted",
            dispatched_at=timezone.make_aware(datetime.datetime(2026, 12, 3, 11, 0)),
            response_status="Quotation Submitted on Time",
            invitation_notes=f"Invited {vend.name} for RFQ-2026-0001.",
        )

    laptop_item = pr.items.filter(item_name="Business Laptop i5").first()
    quote_specs = [
        (technova, "TN-Q-101", "50000.00", "500000.00", "90000.00", "5000.00", "595000.00", "Intel i5 13th Gen, 16 GB RAM, 512 GB SSD, 3 Years Warranty", 36, "Technically Accepted", "Commercially Accepted", True, "demo://proc-seed/quotes/TN-Q-101-placeholder.pdf"),
        (bytebridge, "BB-Q-202", "48500.00", "485000.00", "87300.00", "4000.00", "576300.00", "Intel i5 12th Gen, 8 GB RAM, 512 GB SSD, 2 Years Warranty", 24, "Technically Rejected", "Commercially Accepted", False, "demo://proc-seed/quotes/BB-Q-202-placeholder.pdf"),
        (apex, "AP-Q-303", "51200.00", "512000.00", "92160.00", "5000.00", "609160.00", "Intel i5 13th Gen, 16 GB RAM, 512 GB SSD, 3 Years Warranty", 36, "Technically Accepted", "Commercially Accepted", False, "demo://proc-seed/quotes/AP-Q-303-placeholder.pdf"),
    ]
    quotes = {}
    for vend, qnum, up, gross, gst, freight, total, specs, war_m, tstat, cstat, selected, docref in quote_specs:
        q_obj = VendorQuotation.objects.create(
            rfq=rfq,
            vendor=vend,
            quote_number=qnum,
            quotation_date=datetime.date(2026, 12, 5),
            offered_specifications=specs,
            brand_model=f"{vend.name.split()[0]} ProBook i5",
            quoted_quantity=10,
            unit_price=Decimal(up),
            gross_amount=Decimal(gross),
            total_quote_price=Decimal(total),
            gst_percentage=Decimal("18.00"),
            gst_amount=Decimal(gst),
            delivery_charges=Decimal(freight),
            total_landed_cost=Decimal(total),
            valid_until=datetime.date(2026, 12, 31),
            delivery_lead_time_days=10,
            warranty_months=war_m,
            payment_terms="Net 30",
            quote_doc_name=docref,
            attached_pdf_name=f"{qnum}_demo_placeholder.pdf",
            technical_status=tstat,
            commercial_status=cstat,
            is_selected=selected,
            selection_justification="Lowest technically qualified L1 bid." if selected else "",
            submitted_by=karthik,
        )
        VendorQuotationItem.objects.create(
            quotation=q_obj,
            requisition_item=laptop_item,
            item_name="Business Laptop i5",
            offered_specifications=specs,
            brand_model=q_obj.brand_model,
            quantity=10,
            unit_price=Decimal(up),
            tax_percent=Decimal("18.00"),
            line_total=Decimal(gross) + Decimal(gst),
        )
        quotes[qnum] = q_obj
        _bump(counts, "VendorQuotation", True)

    # Quotation correction history demo on ByteBridge
    QuotationCorrectionHistory.objects.create(
        quotation=quotes["BB-Q-202"],
        field_changed="delivery_charges",
        old_value="5500.00",
        new_value="4000.00",
        reason="Vendor revised Coimbatore road freight charge prior to evaluation.",
        corrected_by=divya,
    )

    # Technical Evaluations (Arjun Kumar)
    TechnicalEvaluation.objects.create(
        quotation=quotes["TN-Q-101"],
        requisition=pr,
        evaluated_by=arjun,
        spec_compliance="Compliant (Score: 95/100)",
        quality_rating="95/100 - Qualified",
        brand_model_verified=True,
        performance_rating="i5 Pass | 16GB RAM Pass | 512GB SSD Pass",
        warranty_compliance=True,
        certifications_verified=True,
        other_requirements_met=True,
        decision="Technically Accepted",
        remarks="Score 95/100. Processor: Pass, RAM (16 GB): Pass, Storage (512 GB SSD): Pass, Warranty (3 Years): Pass. Qualified.",
    )
    TechnicalEvaluation.objects.create(
        quotation=quotes["BB-Q-202"],
        requisition=pr,
        evaluated_by=arjun,
        spec_compliance="Non-Compliant (Score: 65/100)",
        quality_rating="65/100 - Not Qualified",
        brand_model_verified=True,
        performance_rating="i5 Pass | 8GB RAM FAIL | 512GB SSD Pass",
        warranty_compliance=False,
        certifications_verified=True,
        other_requirements_met=False,
        decision="Technically Rejected",
        remarks="Score 65/100. Processor: Pass, RAM (8 GB < 16 GB): Fail, Storage: Pass, Warranty (2 yrs < 3 yrs): Fail. Excluded from L1.",
    )
    TechnicalEvaluation.objects.create(
        quotation=quotes["AP-Q-303"],
        requisition=pr,
        evaluated_by=arjun,
        spec_compliance="Compliant (Score: 92/100)",
        quality_rating="92/100 - Qualified",
        brand_model_verified=True,
        performance_rating="i5 Pass | 16GB RAM Pass | 512GB SSD Pass",
        warranty_compliance=True,
        certifications_verified=True,
        other_requirements_met=True,
        decision="Technically Accepted",
        remarks="Score 92/100. All mandatory requirements passed. Qualified (Ranked L2 on price).",
    )
    counts["TechnicalEvaluation"] = counts.get("TechnicalEvaluation", 0) + 3

    # Commercial Evaluations (Divya Menon)
    for qnum, comm_rem in [
        ("TN-Q-101", "Basic ₹5,00,000 + 18% GST ₹90,000 + Freight ₹5,000 = ₹5,95,000 verified. Net 30 accepted."),
        ("BB-Q-202", "Commercial math ₹5,76,300 verified; however ineligible for L1 due to Technical disqualification."),
        ("AP-Q-303", "Basic ₹5,12,000 + 18% GST ₹92,160 + Freight ₹5,000 = ₹6,09,160 verified. Ranked L2."),
    ]:
        qo = quotes[qnum]
        CommercialEvaluation.objects.create(
            quotation=qo,
            requisition=pr,
            evaluated_by=divya,
            basic_price=qo.unit_price,
            quantity=10,
            gross_amount=qo.gross_amount,
            gst_amount=qo.gst_amount,
            freight_charges=qo.delivery_charges,
            final_landed_cost=qo.total_landed_cost,
            decision="Commercially Accepted",
            remarks=comm_rem,
        )
        counts["CommercialEvaluation"] = counts.get("CommercialEvaluation", 0) + 1

    ComparativeStatement.objects.create(
        cs_number=_alloc_code(ComparativeStatement, "cs_number", "CS-2026-0001", "CS-DEMO-2026-"),
        requisition=pr,
        rfq=rfq,
        recommended_vendor=technova,
        recommended_quotation=quotes["TN-Q-101"],
        lowest_landed_vendor=technova,
        lowest_landed_cost=Decimal("595000.00"),
        recommended_landed_cost=Decimal("595000.00"),
        selection_justification="TechNova Systems is L1 among technically qualified bidders (₹5,95,000 vs Apex ₹6,09,160). ByteBridge excluded due to 8GB RAM & 2-year warranty failure.",
        comparison_notes="TechNova: L1 Qualified ₹5,95,000 | Apex: L2 Qualified ₹6,09,160 | ByteBridge: Not Qualified ₹5,76,300.",
        prepared_by=karthik,
        procurement_head_status="Approved",
        procurement_head_user=priya,
        procurement_head_remarks="Technically compliant and commercially competitive.",
        procurement_head_decided_at=timezone.make_aware(datetime.datetime(2026, 12, 7, 15, 0)),
        final_hod_status="Approved",
        final_hod_user=meera,
        final_hod_remarks="Approved for purchase order issuance.",
        final_hod_decided_at=timezone.make_aware(datetime.datetime(2026, 12, 8, 11, 15)),
    )
    _bump(counts, "ComparativeStatement", True)

    po = ProcurementPO.objects.create(
        requisition=pr,
        po_number=_alloc_code(ProcurementPO, "po_number", "PO-2026-0001", "PO-DEMO-2026-"),
        vendor=technova,
        approved_quotation=quotes["TN-Q-101"],
        issue_date=datetime.date(2026, 12, 9),
        delivery_due_date=datetime.date(2026, 12, 19),
        delivery_schedule="Partial tranches allowed; full lot by 19-12-2026",
        payment_terms="Net 30",
        warranty_terms="3 Years On-site Warranty",
        subtotal_amount=Decimal("500000.00"),
        discount_amount=Decimal("0.00"),
        tax_rate=Decimal("18.00"),
        tax_amount=Decimal("90000.00"),
        additional_charges=Decimal("5000.00"),
        total_amount=Decimal("595000.00"),
        authorized_by="Meera Krishnan (HOD)",
        created_by=karthik,
        approved_by=meera,
        status="Completed",
        shipping_address="Adhoc Technologies Pvt Ltd, Peelamedu Receiving Bay, Coimbatore, Tamil Nadu 641004",
        billing_address="Adhoc Technologies Pvt Ltd Accounts Payable, Coimbatore, Tamil Nadu 641004",
        notes=f"CGST ₹45,000 + SGST ₹45,000 + Freight ₹5,000. PR remaining accessories tracked separately. {DEMO_MARKER}",
        supplier_confirmed=True,
        supplier_confirmed_at=timezone.make_aware(datetime.datetime(2026, 12, 10, 9, 45)),
        supplier_confirmation_ref="TN-CONF-101",
        supplier_confirmation_notes="Confirmed 10 units Business Laptop i5 for delivery by 19-12-2026.",
        shipment_status="Delivered",
        dispatch_tracking="ML-CBE-8801",
        issued_at=timezone.make_aware(datetime.datetime(2026, 12, 9, 10, 0)),
        fulfilled_at=timezone.make_aware(datetime.datetime(2026, 12, 19, 16, 0)),
    )
    _bump(counts, "ProcurementPO", True)

    po_item = ProcurementPOItem.objects.create(
        procurement_po=po,
        item_name="Business Laptop i5",
        category="Laptop",
        specifications="Intel i5 / 16 GB RAM / 512 GB SSD / 3 Years Warranty",
        quantity=10,
        unit_measure="Nos",
        unit_price=Decimal("50000.00"),
        gst_rate=Decimal("18.00"),
        gst_amount=Decimal("90000.00"),
        line_total=Decimal("590000.00"),
    )

    # Two GRNs: GRN-2026-0001 (6 units: stock 5 -> 11) and GRN-2026-0002 (4 units: stock 11 -> 15)
    created_grns = []
    for gnum, dn, ddate, q_qty, prev_qty, batch in [
        ("GRN-2026-0001", "TN-DN-1001", datetime.date(2026, 12, 15), 6, 0, "B-TN-01"),
        ("GRN-2026-0002", "TN-DN-1002", datetime.date(2026, 12, 19), 4, 6, "B-TN-02"),
    ]:
        grn = ProcurementGRN.objects.create(
            requisition=pr,
            procurement_po=po,
            grn_number=_alloc_code(ProcurementGRN, "grn_number", gnum, "GRN-DEMO-2026-"),
            delivery_note_ref=dn,
            delivered_date=ddate,
            ordered_quantity=10,
            received_quantity=q_qty,
            accepted_quantity=q_qty,
            rejected_quantity=0,
            damaged_quantity=0,
            batch_number=batch,
            warehouse_location="Coimbatore Central Store A",
            remarks="Passed specs, physical condition, packaging, serial & warranty checks.",
            received_by="Suresh Kumar",
            received_by_user=suresh,
        )
        ProcurementGRNItem.objects.create(
            grn=grn,
            po_item=po_item,
            item_name="Business Laptop i5",
            category="Laptop",
            unit_measure="Nos",
            ordered_quantity=10,
            previously_received_quantity=prev_qty,
            received_quantity=q_qty,
            accepted_quantity=q_qty,
            rejected_quantity=0,
            batch_number=batch,
            remarks="Serials & 3-year warranty certificates verified.",
        )
        confirm_grn_and_update_stock(grn.id, suresh)
        created_grns.append(grn)
        _bump(counts, "ProcurementGRN", True)

    inv = ProcurementInvoice.objects.create(
        invoice_number=_alloc_code(ProcurementInvoice, "invoice_number", "TN-INV-2026-001", "SINV-DEMO-2026-"),
        requisition=pr,
        procurement_po=po,
        procurement_grn=created_grns[-1],
        vendor=technova,
        supplier_name=technova.name,
        invoice_date=datetime.date(2026, 12, 19),
        due_date=datetime.date(2027, 1, 18),
        payment_terms="Net 30",
        invoice_file_name="TN-INV-2026-001_demo.pdf",
        invoiced_quantity=10,
        basic_amount=Decimal("500000.00"),
        discount_amount=Decimal("0.00"),
        gst_amount=Decimal("90000.00"),
        additional_charges=Decimal("5000.00"),
        total_invoice_amount=Decimal("595000.00"),
        created_by=divya,
    )
    ProcurementInvoiceItem.objects.create(
        invoice=inv,
        item_name="Business Laptop i5",
        quantity=10,
        unit_price=Decimal("50000.00"),
        tax_amount=Decimal("90000.00"),
        line_total=Decimal("590000.00"),
    )
    _bump(counts, "ProcurementInvoice", True)
    inv = perform_three_way_match(inv.id, divya)
    _bump(counts, "InvoiceMatching", True)

    # Restore exact PR & PO completed state + PV-2026-0001 + balanced accounting entries
    pa, _ = PaymentApproval.objects.update_or_create(
        requisition=pr,
        defaults={
            "invoice_matching": pr.invoice_matching,
            "payment_voucher_number": _alloc_code(PaymentApproval, "payment_voucher_number", "PV-2026-0001", "PV-DEMO-2026-"),
            "payable_amount": Decimal("595000.00"),
            "payment_due_date": datetime.date(2027, 1, 18),
            "payment_terms_verified": True,
            "status": "Paid",
            "approved_by": divya,
            "payment_method": "NEFT",
            "payment_reference": "NEFT-DEMO-2026-001",
            "paid_date": datetime.date(2026, 12, 20),
            "finance_notes": f"Full settlement ₹5,95,000 via NEFT against TN-INV-2026-001. {DEMO_MARKER}",
        },
    )
    VendorPayment.objects.get_or_create(
        payment_number="PAY-DEMO-2026-001",
        defaults={
            "procurement_po": po,
            "procurement_invoice": inv,
            "vendor_name": technova.name,
            "payment_date": datetime.date(2026, 12, 20),
            "amount_paid": Decimal("595000.00"),
            "payment_type": "Full",
            "payment_method": "Bank Wire",
            "reference_number": "NEFT-DEMO-2026-001",
            "notes": f"Voucher PV-2026-0001 full payment {DEMO_MARKER}",
        },
    )
    _bump(counts, "VendorPayment", True)

    # Balanced Accounting Entries (Invoice booking + Bank Settlement)
    AccountingEntry.objects.get_or_create(
        journal_entry_number="JE-DEMO-2026-001",
        defaults={
            "requisition": pr,
            "entry_date": datetime.date(2026, 12, 19),
            "classification": "CapEx",
            "debit_account": "1510 - IT Hardware & Input GST (Dr)",
            "credit_account": "2010 - Vendor Payable - TechNova Systems (Cr)",
            "amount": Decimal("595000.00"),
            "cost_centre": "CC-IT-001",
            "narration": f"Invoice TN-INV-2026-001 matched & booked against PO-2026-0001 {DEMO_MARKER}",
            "posted_by": divya,
        },
    )
    AccountingEntry.objects.get_or_create(
        journal_entry_number="JE-DEMO-2026-002",
        defaults={
            "requisition": pr,
            "entry_date": datetime.date(2026, 12, 20),
            "classification": "CapEx",
            "debit_account": "2010 - Vendor Payable - TechNova Systems (Dr)",
            "credit_account": "1010 - Corporate Bank Account - NEFT (Cr)",
            "amount": Decimal("595000.00"),
            "cost_centre": "CC-IT-001",
            "narration": f"Payment PV-2026-0001 / NEFT-DEMO-2026-001 settled ₹5,95,000 {DEMO_MARKER}",
            "posted_by": divya,
        },
    )
    counts["AccountingEntry"] = counts.get("AccountingEntry", 0) + 2

    VendorPerformance.objects.get_or_create(
        requisition=pr,
        defaults={
            "vendor": technova,
            "delivery_score": 5,
            "quality_score": 5,
            "reliability_score": 5,
            "support_score": 5,
            "overall_rating": Decimal("5.0"),
            "evaluated_by": karthik,
        },
    )

    po.status = "Completed"
    po.save(update_fields=["status"])
    pr.status = "Process Complete"
    pr.current_step = 14
    pr.save(update_fields=["status", "current_step"])

    # Full milestone audit trail entries for Stage 17
    for step_num, act, actor, a_role, det in [
        (1, "PR Created", "Arjun Kumar", "REQUESTER", f"Created PR-2026-0001 ({DEMO_MARKER})"),
        (1, "PR Submitted", "Arjun Kumar", "REQUESTER", "Submitted PR-2026-0001 for HOD approval."),
        (2, "HOD Approved", "Meera Krishnan", "HOD", "HOD approved IT-CAPEX-2026 laptop request."),
        (3, "Procurement Officer Assigned", "Priya Sharma", "PROCUREMENT_HEAD", "Assigned PR-2026-0001 to Karthik Raj."),
        (5, "RFQ Created", "Karthik Raj", "PROCUREMENT_OFFICER", "Created RFQ-2026-0001 for 3 IT hardware vendors."),
        (5, "RFQ Published", "Karthik Raj", "PROCUREMENT_OFFICER", "Dispatched RFQ-2026-0001 to TechNova, ByteBridge, Apex."),
        (5, "Quotations Received", "Karthik Raj", "PROCUREMENT_OFFICER", "Recorded TN-Q-101, BB-Q-202, AP-Q-303."),
        (6, "Technical Evaluation Completed", "Arjun Kumar", "REQUESTER", "TechNova 95 Qualified, Apex 92 Qualified, ByteBridge 65 Rejected."),
        (7, "Commercial Evaluation Completed", "Divya Menon", "ACCOUNTANT", "Verified GST 18% and freight charges."),
        (8, "Comparative Statement Generated", "Karthik Raj", "PROCUREMENT_OFFICER", "Generated CS-2026-0001 recommending L1 TechNova Systems."),
        (9, "Procurement Approval", "Priya Sharma", "PROCUREMENT_HEAD", "Approved CS-2026-0001."),
        (10, "Final HOD Approval", "Meera Krishnan", "HOD", "Final vendor sign-off for TechNova Systems."),
        (11, "PO Created", "Karthik Raj", "PROCUREMENT_OFFICER", "Created PO-2026-0001 (₹5,95,000.00)."),
        (11, "PO Issued", "Karthik Raj", "PROCUREMENT_OFFICER", "Issued PO-2026-0001 to TechNova Systems."),
        (11, "Supplier Confirmed", "TechNova Systems", "Vendor", "Confirmation ref TN-CONF-101 recorded."),
        (13, "Payment Approved", "Divya Menon", "ACCOUNTANT", "Approved voucher PV-2026-0001."),
        (14, "Payment Recorded", "Divya Menon", "ACCOUNTANT", "Settled ₹5,95,000.00 via NEFT-DEMO-2026-001."),
        (14, "PO Completed", "System", "ACCOUNTANT", "PO-2026-0001 synchronized to Completed."),
    ]:
        log_audit(pr, step_num, act, actor, a_role, det)
    record_workflow_transition(pr, 13, 14, "3-Way Match Verified", "Process Complete", "Paid", "Settled PV-2026-0001", "Divya Menon")


def _seed_scenarios_b_to_l(counts, ctx):
    """Seed Scenarios B through L covering every active queue, evaluation, approval, exception, partial pay, and rejection."""
    u = ctx["users"]
    v = ctx["vendors"]
    arjun = u["arjun"]
    meera = u["meera"]
    priya = u["priya"]
    karthik = u["karthik"]
    divya = u["divya"]
    suresh = u["suresh"]
    admin_lite_u = u["admin_lite"]

    # B: PR-2026-0002 Pending HOD Approval (Operations - 20 Office Chairs)
    pr2, c2 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0002",
            "title": "Office Furniture",
            "requester_name": "Naveen Kumar",
            "requester_user": admin_lite_u,
            "department": "Operations",
            "cost_centre": "CC-OPS-002",
            "requisition_date": datetime.date(2026, 12, 5),
            "required_delivery_date": datetime.date(2026, 12, 26),
            "estimated_total_cost": Decimal("100000.00"),
            "reason_for_purchase": f"Ergonomic chairs for Coimbatore operations floor {DEMO_MARKER}",
            "business_justification": "Seating expansion for 20 new operations staff.",
            "specification_notes": f"20x Mesh High-Back Office Chairs {DEMO_MARKER}",
            "urgency": "Standard",
            "current_step": 2,
            "status": "Pending HOD Approval",
        },
        [{"item_name": "Office Chair", "category": "Furniture", "quantity": 20, "estimated_unit_price": "5000.00"}],
    )
    if c2:
        log_audit(pr2, 1, "PR Submitted", "Naveen Kumar", "OPERATIONS", f"Submitted PR-2026-0002 for HOD approval {DEMO_MARKER}")

    # C: PR-2026-0003 Approved - Awaiting Assignment (Vikram Raj - Network Equipment)
    pr3, c3 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0003",
            "title": "Network Equipment",
            "requester_name": "Vikram Raj",
            "requester_user": arjun,
            "department": "IT",
            "cost_centre": "CC-IT-003",
            "requisition_date": datetime.date(2026, 12, 4),
            "required_delivery_date": datetime.date(2026, 12, 24),
            "estimated_total_cost": Decimal("150000.00"),
            "reason_for_purchase": f"Core switch & Cat6 cabling upgrade {DEMO_MARKER}",
            "business_justification": "Expand Coimbatore lab LAN ports.",
            "specification_notes": f"4x Managed 24-Port Network Switches + 840m Cat6 Network Cable {DEMO_MARKER}",
            "urgency": "High",
            "current_step": 3,
            "status": "HOD Approved",
            "hod_approval_status": "Approved",
            "hod_user": meera,
            "hod_decision_date": timezone.make_aware(datetime.datetime(2026, 12, 6, 10, 0)),
            "hod_remarks": "Approved by HOD; awaiting Procurement Head officer assignment.",
            "assignment_status": "Unassigned",
        },
        [
            {"item_name": "Network Switch", "category": "Networking", "quantity": 4, "estimated_unit_price": "28000.00"},
            {"item_name": "Network Cable", "category": "Networking", "quantity": 844, "unit_measure": "Meter", "estimated_unit_price": "45.00"},
        ],
    )
    if c3:
        DepartmentApproval.objects.create(requisition=pr3, department_head="Meera Krishnan", decision="Approved", is_approved=True, comments="HOD Approved - Unassigned queue demo.")
        log_audit(pr3, 2, "HOD Approved (Awaiting Assignment)", "Meera Krishnan", "HOD", f"Approved PR-2026-0003 awaiting officer assignment {DEMO_MARKER}")

    # PR-2026-0004 Clarification Requested (Ananya Rao - Finance - Office Printers)
    pr4, c4 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0004",
            "title": "Office Printers",
            "requester_name": "Ananya Rao",
            "requester_user": divya,
            "department": "Finance",
            "cost_centre": "CC-FIN-004",
            "requisition_date": datetime.date(2026, 12, 4),
            "required_delivery_date": datetime.date(2026, 12, 27),
            "estimated_total_cost": Decimal("75000.00"),
            "reason_for_purchase": f"Duplex laser printers for Finance cheque & voucher printing {DEMO_MARKER}",
            "business_justification": "Replace slow aging printers.",
            "specification_notes": f"3x Monochrome Duplex Network Printers {DEMO_MARKER}",
            "urgency": "Low",
            "current_step": 2,
            "status": "Clarification Required",
            "hod_approval_status": "Clarification",
            "hod_user": meera,
            "hod_decision_date": timezone.make_aware(datetime.datetime(2026, 12, 6, 12, 0)),
            "hod_remarks": "Please confirm toner AMC cost & departmental print volume.",
        },
        [{"item_name": "Office Printer", "category": "Printer", "quantity": 3, "estimated_unit_price": "25000.00"}],
    )
    if c4:
        log_audit(pr4, 2, "Clarification Requested", "Meera Krishnan", "HOD", f"Clarification requested on PR-2026-0004 {DEMO_MARKER}")

    # L: PR-2026-0005 Rejected Purchase (Arjun Kumar - UPS 1KVA)
    pr5, c5 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0005",
            "title": "Electrical Equipment",
            "requester_name": "Arjun Kumar",
            "requester_user": arjun,
            "department": "IT",
            "cost_centre": "CC-IT-005",
            "requisition_date": datetime.date(2026, 12, 3),
            "required_delivery_date": datetime.date(2026, 12, 21),
            "estimated_total_cost": Decimal("80000.00"),
            "reason_for_purchase": f"Backup 1KVA UPS units {DEMO_MARKER}",
            "business_justification": "Additional desk backup.",
            "specification_notes": f"10x UPS 1KVA {DEMO_MARKER}",
            "urgency": "Standard",
            "current_step": 2,
            "status": "HOD Rejected",
            "hod_approval_status": "Rejected",
            "hod_user": meera,
            "hod_decision_date": timezone.make_aware(datetime.datetime(2026, 12, 5, 16, 0)),
            "hod_remarks": "Rejected: Facility central DG/UPS upgrade already covers Bay B.",
        },
        [{"item_name": "UPS 1KVA", "category": "Electrical", "quantity": 10, "estimated_unit_price": "8000.00"}],
    )
    if c5:
        DepartmentApproval.objects.create(requisition=pr5, department_head="Meera Krishnan", decision="Rejected", is_approved=False, comments="Covered under facility central UPS.")
        log_audit(pr5, 2, "PR Rejected by HOD", "Meera Krishnan", "HOD", f"Rejected PR-2026-0005; downstream RFQ/PO blocked {DEMO_MARKER}")

    # D: PR-2026-0006 RFQ in Progress (Published, awaiting quotations)
    pr6, c6 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0006",
            "title": "Enterprise Multifunction Printers",
            "requester_name": "Ananya Rao",
            "requester_user": divya,
            "department": "Finance",
            "cost_centre": "CC-FIN-006",
            "requisition_date": datetime.date(2026, 12, 5),
            "required_delivery_date": datetime.date(2026, 12, 28),
            "estimated_total_cost": Decimal("100000.00"),
            "specification_notes": f"4x Heavy-duty duplex laser printers {DEMO_MARKER}",
            "urgency": "Standard",
            "current_step": 5,
            "status": "RFQ Sent",
            "hod_approval_status": "Approved",
            "hod_user": meera,
            "assigned_officer": karthik,
            "assignment_status": "Assigned",
        },
        [{"item_name": "Office Printer", "category": "Printer", "quantity": 4, "estimated_unit_price": "25000.00"}],
    )
    if c6:
        ProcurementAssignment.objects.create(requisition=pr6, assigned_by=priya, assigned_officer=karthik, priority="Standard", instructions="Issue RFQ to Office Supplies & IT Hardware vendors.")
        rfq2 = RFQ.objects.create(requisition=pr6, rfq_number=_alloc_code(RFQ, "rfq_number", "RFQ-2026-0002", "RFQ-DEMO-2026-"), title="Enterprise Printers Solicitation", created_by=karthik, specifications="4x Duplex Printers", delivery_requirements="Coimbatore HQ", delivery_location="Coimbatore", submission_deadline=datetime.date(2026, 12, 16), status="Open", rfq_status="Sent")
        _bump(counts, "RFQ", True)
        RFQVendor.objects.create(rfq=rfq2, vendor=v["VEN-2026-004"], invitation_status="Sent")
        RFQVendor.objects.create(rfq=rfq2, vendor=v["VEN-2026-003"], invitation_status="Invited")
        log_audit(pr6, 5, "RFQ Published", "Karthik Raj", "PROCUREMENT_OFFICER", f"Published RFQ-2026-0002 {DEMO_MARKER}")

    # Also extra Furniture & Networking RFQs requested in Stage 4 ("another RFQ for office furniture and one for networking equipment")
    # E: PR-2026-0007 Technical Evaluation Pending (IT Equipment + Furniture RFQ)
    pr7, c7 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0007",
            "title": "IT Workstation & Monitor Refresh",
            "requester_name": "Arjun Kumar",
            "requester_user": arjun,
            "department": "IT",
            "cost_centre": "CC-IT-007",
            "requisition_date": datetime.date(2026, 12, 3),
            "required_delivery_date": datetime.date(2026, 12, 26),
            "estimated_total_cost": Decimal("119000.00"),
            "specification_notes": f"2x Desktop Computer + 2x 24-inch Monitor {DEMO_MARKER}",
            "urgency": "High",
            "current_step": 6,
            "status": "Technical Evaluation Pending",
            "hod_approval_status": "Approved",
            "hod_user": meera,
            "assigned_officer": karthik,
            "assignment_status": "Assigned",
        },
        [
            {"item_name": "Desktop Computer", "category": "Computer", "quantity": 2, "estimated_unit_price": "45000.00"},
            {"item_name": "24-inch Monitor", "category": "Monitor", "quantity": 2, "estimated_unit_price": "14500.00"},
        ],
    )
    if c7:
        ProcurementAssignment.objects.create(requisition=pr7, assigned_by=priya, assigned_officer=karthik, priority="High")
        rfq3 = RFQ.objects.create(requisition=pr7, rfq_number=_alloc_code(RFQ, "rfq_number", "RFQ-2026-0003", "RFQ-DEMO-2026-"), title="Workstations & Monitors RFQ", created_by=karthik, specifications="Core i7 Desktop + IPS 24in Monitor", delivery_requirements="Coimbatore", delivery_location="Coimbatore", submission_deadline=datetime.date(2026, 12, 12), status="Open", rfq_status="Responses Completed")
        _bump(counts, "RFQ", True)
        for vend, qnum, amt in [(v["VEN-2026-001"], "TN-Q-701", "114000.00"), (v["VEN-2026-003"], "AP-Q-702", "118500.00")]:
            RFQVendor.objects.create(rfq=rfq3, vendor=vend, invitation_status="Quoted")
            VendorQuotation.objects.create(rfq=rfq3, vendor=vend, quote_number=qnum, quoted_quantity=4, unit_price=Decimal("28500.00"), gross_amount=Decimal(amt), total_quote_price=Decimal(amt), total_landed_cost=Decimal(amt), technical_status="Pending", commercial_status="Pending", submitted_by=karthik)
            _bump(counts, "VendorQuotation", True)

    # F: PR-2026-0008 Commercial Evaluation Pending (Office Furniture RFQ)
    pr8, c8 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0008",
            "title": "Corporate Office Desks",
            "requester_name": "Meera Krishnan",
            "requester_user": arjun,
            "department": "Administration",
            "cost_centre": "CC-ADM-008",
            "requisition_date": datetime.date(2026, 12, 2),
            "required_delivery_date": datetime.date(2026, 12, 24),
            "estimated_total_cost": Decimal("120000.00"),
            "specification_notes": f"10x Modular Ergonomic Office Desks {DEMO_MARKER}",
            "urgency": "Standard",
            "current_step": 7,
            "status": "Commercial Evaluation Pending",
            "hod_approval_status": "Approved",
            "hod_user": meera,
            "assigned_officer": karthik,
            "assignment_status": "Assigned",
        },
        [{"item_name": "Office Desk", "category": "Furniture", "quantity": 10, "estimated_unit_price": "12000.00"}],
    )
    if c8:
        ProcurementAssignment.objects.create(requisition=pr8, assigned_by=priya, assigned_officer=karthik)
        rfq4 = RFQ.objects.create(requisition=pr8, rfq_number=_alloc_code(RFQ, "rfq_number", "RFQ-2026-0004", "RFQ-DEMO-2026-"), title="Office Furniture Desks RFQ", created_by=karthik, specifications="Modular 5ft office desks", delivery_requirements="Coimbatore", delivery_location="Coimbatore", submission_deadline=datetime.date(2026, 12, 11), status="Closed", rfq_status="Closed")
        _bump(counts, "RFQ", True)
        q4 = VendorQuotation.objects.create(rfq=rfq4, vendor=v["VEN-2026-004"], quote_number="SOS-Q-801", quoted_quantity=10, unit_price=Decimal("11500.00"), gross_amount=Decimal("115000.00"), gst_amount=Decimal("20700.00"), delivery_charges=Decimal("2500.00"), total_quote_price=Decimal("138200.00"), total_landed_cost=Decimal("138200.00"), technical_status="Technically Accepted", commercial_status="Pending", submitted_by=karthik)
        _bump(counts, "VendorQuotation", True)
        TechnicalEvaluation.objects.create(quotation=q4, requisition=pr8, evaluated_by=arjun, decision="Technically Accepted", remarks="Furniture dimensions & laminate thickness compliant.")
        _bump(counts, "TechnicalEvaluation", True)

    # G: PR-2026-0009 Comparative Statement / Procurement Head Approval Pending (Networking RFQ + Revision History demo)
    pr9, c9 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0009",
            "title": "Campus Core Networking Switches",
            "requester_name": "Vikram Raj",
            "requester_user": arjun,
            "department": "IT",
            "cost_centre": "CC-IT-009",
            "requisition_date": datetime.date(2026, 12, 1),
            "required_delivery_date": datetime.date(2026, 12, 23),
            "estimated_total_cost": Decimal("140000.00"),
            "specification_notes": f"5x Managed L3 Network Switches {DEMO_MARKER}",
            "urgency": "High",
            "current_step": 9,
            "status": "Procurement Approval Pending",
            "hod_approval_status": "Approved",
            "hod_user": meera,
            "assigned_officer": karthik,
            "assignment_status": "Assigned",
            "procurement_approval_status": "Revised CS Requested",
            "procurement_head_remarks": "Include 5-year NBD RMA support clause in justification.",
        },
        [{"item_name": "Network Switch", "category": "Networking", "quantity": 5, "estimated_unit_price": "28000.00"}],
    )
    if c9:
        ProcurementAssignment.objects.create(requisition=pr9, assigned_by=priya, assigned_officer=karthik, priority="High")
        rfq5 = RFQ.objects.create(requisition=pr9, rfq_number=_alloc_code(RFQ, "rfq_number", "RFQ-2026-0005", "RFQ-DEMO-2026-"), title="Networking Switches RFQ", created_by=karthik, specifications="5x 24-Port Managed PoE+ Switch", delivery_requirements="Coimbatore", delivery_location="Coimbatore", submission_deadline=datetime.date(2026, 12, 10), status="Closed", rfq_status="Closed")
        _bump(counts, "RFQ", True)
        q5a = VendorQuotation.objects.create(rfq=rfq5, vendor=v["VEN-2026-001"], quote_number="TN-Q-901", quoted_quantity=5, unit_price=Decimal("26000.00"), gross_amount=Decimal("130000.00"), gst_amount=Decimal("23400.00"), total_quote_price=Decimal("153400.00"), total_landed_cost=Decimal("153400.00"), technical_status="Technically Accepted", commercial_status="Commercially Accepted", submitted_by=karthik)
        q5b = VendorQuotation.objects.create(rfq=rfq5, vendor=v["VEN-2026-003"], quote_number="AP-Q-902", quoted_quantity=5, unit_price=Decimal("27200.00"), gross_amount=Decimal("136000.00"), gst_amount=Decimal("24480.00"), total_quote_price=Decimal("160480.00"), total_landed_cost=Decimal("160480.00"), technical_status="Technically Accepted", commercial_status="Commercially Accepted", submitted_by=karthik)
        counts["VendorQuotation"] = counts.get("VendorQuotation", 0) + 2
        for qo in (q5a, q5b):
            TechnicalEvaluation.objects.create(quotation=qo, requisition=pr9, evaluated_by=arjun, decision="Technically Accepted", remarks="Passed Layer-3 Throughput tests.")
            CommercialEvaluation.objects.create(quotation=qo, requisition=pr9, evaluated_by=divya, basic_price=qo.unit_price, quantity=5, gross_amount=qo.gross_amount, gst_amount=qo.gst_amount, final_landed_cost=qo.total_landed_cost, decision="Commercially Accepted", remarks="Taxes verified.")
        counts["TechnicalEvaluation"] = counts.get("TechnicalEvaluation", 0) + 2
        counts["CommercialEvaluation"] = counts.get("CommercialEvaluation", 0) + 2
        ComparativeStatement.objects.create(cs_number=_alloc_code(ComparativeStatement, "cs_number", "CS-2026-0002", "CS-DEMO-2026-"), requisition=pr9, rfq=rfq5, recommended_vendor=v["VEN-2026-001"], recommended_quotation=q5a, lowest_landed_vendor=v["VEN-2026-001"], lowest_landed_cost=Decimal("153400.00"), recommended_landed_cost=Decimal("153400.00"), selection_justification="L1 offer with NBD RMA clarification appended.", prepared_by=karthik, procurement_head_status="Revised Requested", procurement_head_remarks="Revision requested: verify NBD RMA SLA.")
        _bump(counts, "ComparativeStatement", True)

    # H: PR-2026-0010 Final HOD Approval Pending (Industrial / Server Infrastructure)
    pr10, c10 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0010",
            "title": "Server Rack Infrastructure",
            "requester_name": "Naveen Kumar",
            "requester_user": arjun,
            "department": "Operations",
            "cost_centre": "CC-OPS-010",
            "requisition_date": datetime.date(2026, 12, 1),
            "required_delivery_date": datetime.date(2026, 12, 24),
            "estimated_total_cost": Decimal("130000.00"),
            "specification_notes": f"2x 42U Enterprise Server Racks {DEMO_MARKER}",
            "urgency": "High",
            "current_step": 10,
            "status": "Final HOD Approval Pending",
            "selected_vendor": v["VEN-2026-001"],
            "hod_approval_status": "Approved",
            "hod_user": meera,
            "assigned_officer": karthik,
            "assignment_status": "Assigned",
            "procurement_approval_status": "Approved",
            "procurement_head_user": priya,
            "procurement_head_remarks": "Recommended for Final HOD Sign-off.",
        },
        [{"item_name": "Server Rack", "category": "Infrastructure", "quantity": 2, "estimated_unit_price": "65000.00"}],
    )
    if c10:
        ProcurementAssignment.objects.create(requisition=pr10, assigned_by=priya, assigned_officer=karthik)
        rfq6 = RFQ.objects.create(requisition=pr10, rfq_number=_alloc_code(RFQ, "rfq_number", "RFQ-2026-0006", "RFQ-DEMO-2026-"), title="Server Rack RFQ", created_by=karthik, specifications="42U 800x1000 Perforated Server Racks", delivery_requirements="Coimbatore", delivery_location="Coimbatore", submission_deadline=datetime.date(2026, 12, 8), status="Closed", rfq_status="Closed")
        _bump(counts, "RFQ", True)
        q6 = VendorQuotation.objects.create(rfq=rfq6, vendor=v["VEN-2026-001"], quote_number="TN-Q-1001", quoted_quantity=2, unit_price=Decimal("64000.00"), gross_amount=Decimal("128000.00"), gst_amount=Decimal("23040.00"), total_quote_price=Decimal("151040.00"), total_landed_cost=Decimal("151040.00"), technical_status="Technically Accepted", commercial_status="Commercially Accepted", is_selected=True, submitted_by=karthik)
        _bump(counts, "VendorQuotation", True)
        TechnicalEvaluation.objects.create(quotation=q6, requisition=pr10, evaluated_by=arjun, decision="Technically Accepted", remarks="Structural load rating passed.")
        CommercialEvaluation.objects.create(quotation=q6, requisition=pr10, evaluated_by=divya, basic_price=Decimal("64000.00"), quantity=2, gross_amount=Decimal("128000.00"), gst_amount=Decimal("23040.00"), final_landed_cost=Decimal("151040.00"), decision="Commercially Accepted", remarks="Commercially within cap.")
        _bump(counts, "TechnicalEvaluation", True)
        _bump(counts, "CommercialEvaluation", True)
        ComparativeStatement.objects.create(cs_number=_alloc_code(ComparativeStatement, "cs_number", "CS-2026-0003", "CS-DEMO-2026-"), requisition=pr10, rfq=rfq6, recommended_vendor=v["VEN-2026-001"], recommended_quotation=q6, lowest_landed_vendor=v["VEN-2026-001"], lowest_landed_cost=Decimal("151040.00"), recommended_landed_cost=Decimal("151040.00"), selection_justification="L1 compliant rack quotation.", prepared_by=karthik, procurement_head_status="Approved", procurement_head_user=priya, procurement_head_decided_at=timezone.now(), final_hod_status="Pending")
        _bump(counts, "ComparativeStatement", True)

    # I: PR-2026-0011 GRN Pending (Approved & Issued PO, Supplier Confirmed, Awaiting Store GRN)
    pr11, c11 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0011",
            "title": "Campus CCTV Security Cameras",
            "requester_name": "Arjun Kumar",
            "requester_user": arjun,
            "department": "IT",
            "cost_centre": "CC-IT-011",
            "requisition_date": datetime.date(2026, 12, 1),
            "required_delivery_date": datetime.date(2026, 12, 22),
            "estimated_total_cost": Decimal("60000.00"),
            "specification_notes": f"8x IP PoE CCTV Cameras {DEMO_MARKER}",
            "urgency": "High",
            "current_step": 12,
            "status": "PO Issued",
            "selected_vendor": v["VEN-2026-008"],
            "hod_approval_status": "Approved",
            "hod_user": meera,
            "assigned_officer": karthik,
            "assignment_status": "Assigned",
            "procurement_approval_status": "Approved",
            "procurement_head_user": priya,
            "final_hod_approval_status": "Approved",
            "final_hod_user": meera,
        },
        [{"item_name": "CCTV Camera", "category": "Security", "quantity": 8, "estimated_unit_price": "7500.00"}],
    )
    if c11:
        po2 = ProcurementPO.objects.create(requisition=pr11, po_number=_alloc_code(ProcurementPO, "po_number", "PO-2026-0002", "PO-DEMO-2026-"), vendor=v["VEN-2026-008"], issue_date=datetime.date(2026, 12, 10), delivery_due_date=datetime.date(2026, 12, 22), payment_terms="Net 30", subtotal_amount=Decimal("60000.00"), tax_rate=Decimal("18.00"), tax_amount=Decimal("10800.00"), total_amount=Decimal("70800.00"), created_by=karthik, approved_by=meera, status="Issued", supplier_confirmed=True, supplier_confirmed_at=timezone.now(), supplier_confirmation_ref="SN-CONF-201", shipment_status="In Transit", notes=f"GRN pending scenario {DEMO_MARKER}", issued_at=timezone.now())
        ProcurementPOItem.objects.create(procurement_po=po2, item_name="CCTV Camera", category="Security", quantity=8, unit_measure="Nos", unit_price=Decimal("7500.00"), gst_amount=Decimal("10800.00"), line_total=Decimal("70800.00"))
        _bump(counts, "ProcurementPO", True)

    # J: PR-2026-0012 Invoice Matching Exception (Mismatch blocks payment)
    pr12, c12 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0012",
            "title": "Operations UPS Backup Units",
            "requester_name": "Naveen Kumar",
            "requester_user": arjun,
            "department": "Operations",
            "cost_centre": "CC-OPS-012",
            "requisition_date": datetime.date(2026, 12, 1),
            "required_delivery_date": datetime.date(2026, 12, 20),
            "estimated_total_cost": Decimal("80000.00"),
            "specification_notes": f"10x UPS 1KVA — Mismatch Exception Demo {DEMO_MARKER}",
            "urgency": "Standard",
            "current_step": 13,
            "status": "Invoice Exception",
            "selected_vendor": v["VEN-2026-006"],
            "hod_approval_status": "Approved",
            "hod_user": meera,
            "assigned_officer": karthik,
            "assignment_status": "Assigned",
            "procurement_approval_status": "Approved",
            "procurement_head_user": priya,
            "final_hod_approval_status": "Approved",
            "final_hod_user": meera,
        },
        [{"item_name": "UPS 1KVA", "category": "Electrical", "quantity": 10, "estimated_unit_price": "8000.00"}],
    )
    if c12:
        po3 = ProcurementPO.objects.create(requisition=pr12, po_number=_alloc_code(ProcurementPO, "po_number", "PO-2026-0003", "PO-DEMO-2026-"), vendor=v["VEN-2026-006"], issue_date=datetime.date(2026, 12, 8), delivery_due_date=datetime.date(2026, 12, 20), subtotal_amount=Decimal("80000.00"), tax_rate=Decimal("18.00"), tax_amount=Decimal("14400.00"), total_amount=Decimal("94400.00"), created_by=karthik, approved_by=meera, status="Fulfilled", supplier_confirmed=True, supplier_confirmation_ref="GT-CONF-301", notes=f"Exception scenario {DEMO_MARKER}")
        pi3 = ProcurementPOItem.objects.create(procurement_po=po3, item_name="UPS 1KVA", category="Electrical", quantity=10, unit_measure="Nos", unit_price=Decimal("8000.00"), gst_amount=Decimal("14400.00"), line_total=Decimal("94400.00"))
        _bump(counts, "ProcurementPO", True)
        grn3 = ProcurementGRN.objects.create(requisition=pr12, procurement_po=po3, grn_number=_alloc_code(ProcurementGRN, "grn_number", "GRN-2026-0003", "GRN-DEMO-2026-"), delivery_note_ref="GT-DN-301", delivered_date=datetime.date(2026, 12, 16), ordered_quantity=10, received_quantity=10, accepted_quantity=10, received_by="Suresh Kumar", received_by_user=suresh)
        ProcurementGRNItem.objects.create(grn=grn3, po_item=pi3, item_name="UPS 1KVA", category="Electrical", unit_measure="Nos", ordered_quantity=10, received_quantity=10, accepted_quantity=10)
        confirm_grn_and_update_stock(grn3.id, suresh)
        _bump(counts, "ProcurementGRN", True)
        inv3 = ProcurementInvoice.objects.create(invoice_number=_alloc_code(ProcurementInvoice, "invoice_number", "GT-INV-2026-099", "SINV-DEMO-2026-"), requisition=pr12, procurement_po=po3, procurement_grn=grn3, vendor=v["VEN-2026-006"], supplier_name=v["VEN-2026-006"].name, invoice_date=datetime.date(2026, 12, 17), due_date=datetime.date(2027, 1, 16), invoiced_quantity=12, basic_amount=Decimal("90000.00"), gst_amount=Decimal("16200.00"), total_invoice_amount=Decimal("106200.00"), created_by=divya)
        ProcurementInvoiceItem.objects.create(invoice=inv3, item_name="UPS 1KVA", quantity=12, unit_price=Decimal("7500.00"), tax_amount=Decimal("16200.00"), line_total=Decimal("106200.00"))
        _bump(counts, "ProcurementInvoice", True)
        perform_three_way_match(inv3.id, divya)
        _bump(counts, "InvoiceMatching", True)

    # K: PR-2026-0013 Partial Payment (Invoice matched ₹59,000, ₹25,000 paid, ₹34,000 balance)
    pr13, c13 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0013",
            "title": "Annual Keyboard & Mouse Batch",
            "requester_name": "Vikram Raj",
            "requester_user": arjun,
            "department": "IT",
            "cost_centre": "CC-IT-013",
            "requisition_date": datetime.date(2026, 12, 1),
            "required_delivery_date": datetime.date(2026, 12, 18),
            "estimated_total_cost": Decimal("50000.00"),
            "specification_notes": f"100x Wireless Mouse — Partial Payment Demo {DEMO_MARKER}",
            "urgency": "Standard",
            "current_step": 14,
            "status": "Process Complete",
            "selected_vendor": v["VEN-2026-002"],
            "hod_approval_status": "Approved",
            "hod_user": meera,
            "assigned_officer": karthik,
            "assignment_status": "Assigned",
            "procurement_approval_status": "Approved",
            "procurement_head_user": priya,
            "final_hod_approval_status": "Approved",
            "final_hod_user": meera,
        },
        [{"item_name": "Wireless Mouse", "category": "Accessories", "quantity": 100, "estimated_unit_price": "500.00"}],
    )
    if c13:
        po4 = ProcurementPO.objects.create(requisition=pr13, po_number=_alloc_code(ProcurementPO, "po_number", "PO-2026-0004", "PO-DEMO-2026-"), vendor=v["VEN-2026-002"], issue_date=datetime.date(2026, 12, 8), delivery_due_date=datetime.date(2026, 12, 18), subtotal_amount=Decimal("50000.00"), tax_rate=Decimal("18.00"), tax_amount=Decimal("9000.00"), total_amount=Decimal("59000.00"), created_by=karthik, approved_by=meera, status="Fulfilled", supplier_confirmed=True, supplier_confirmation_ref="BB-CONF-401", notes=f"Partial payment scenario {DEMO_MARKER}")
        pi4 = ProcurementPOItem.objects.create(procurement_po=po4, item_name="Wireless Mouse", category="Accessories", quantity=100, unit_measure="Nos", unit_price=Decimal("500.00"), gst_amount=Decimal("9000.00"), line_total=Decimal("59000.00"))
        _bump(counts, "ProcurementPO", True)
        grn4 = ProcurementGRN.objects.create(requisition=pr13, procurement_po=po4, grn_number=_alloc_code(ProcurementGRN, "grn_number", "GRN-2026-0004", "GRN-DEMO-2026-"), delivery_note_ref="BB-DN-401", delivered_date=datetime.date(2026, 12, 14), ordered_quantity=100, received_quantity=100, accepted_quantity=100, received_by="Suresh Kumar", received_by_user=suresh)
        ProcurementGRNItem.objects.create(grn=grn4, po_item=pi4, item_name="Wireless Mouse", category="Accessories", unit_measure="Nos", ordered_quantity=100, received_quantity=100, accepted_quantity=100)
        confirm_grn_and_update_stock(grn4.id, suresh)
        _bump(counts, "ProcurementGRN", True)
        inv4 = ProcurementInvoice.objects.create(invoice_number=_alloc_code(ProcurementInvoice, "invoice_number", "BB-INV-2026-050", "SINV-DEMO-2026-"), requisition=pr13, procurement_po=po4, procurement_grn=grn4, vendor=v["VEN-2026-002"], supplier_name=v["VEN-2026-002"].name, invoice_date=datetime.date(2026, 12, 15), due_date=datetime.date(2027, 1, 14), invoiced_quantity=100, basic_amount=Decimal("50000.00"), gst_amount=Decimal("9000.00"), total_invoice_amount=Decimal("59000.00"), created_by=divya)
        ProcurementInvoiceItem.objects.create(invoice=inv4, item_name="Wireless Mouse", quantity=100, unit_price=Decimal("500.00"), tax_amount=Decimal("9000.00"), line_total=Decimal("59000.00"))
        _bump(counts, "ProcurementInvoice", True)
        inv4 = perform_three_way_match(inv4.id, divya)
        _bump(counts, "InvoiceMatching", True)

        PaymentApproval.objects.update_or_create(
            requisition=pr13,
            defaults={
                "invoice_matching": pr13.invoice_matching,
                "payment_voucher_number": _alloc_code(PaymentApproval, "payment_voucher_number", "PV-2026-0002", "PV-DEMO-2026-"),
                "payable_amount": Decimal("59000.00"),
                "payment_due_date": datetime.date(2027, 1, 14),
                "payment_terms_verified": True,
                "status": "Approved",
                "approved_by": divya,
                "payment_method": "NEFT",
                "payment_reference": "NEFT-DEMO-2026-002-PART",
                "finance_notes": f"Partial payment ₹25,000 paid; ₹34,000 outstanding. {DEMO_MARKER}",
            },
        )
        VendorPayment.objects.get_or_create(
            payment_number="PAY-DEMO-2026-002",
            defaults={
                "procurement_po": po4,
                "procurement_invoice": inv4,
                "vendor_name": v["VEN-2026-002"].name,
                "payment_date": datetime.date(2026, 12, 18),
                "amount_paid": Decimal("25000.00"),
                "payment_type": "Partial",
                "payment_method": "Bank Wire",
                "reference_number": "NEFT-DEMO-2026-002-PART",
                "notes": f"Partial tranche ₹25,000 of ₹59,000 ({DEMO_MARKER})",
            },
        )
        _bump(counts, "VendorPayment", True)
        AccountingEntry.objects.get_or_create(
            journal_entry_number="JE-DEMO-2026-003",
            defaults={
                "requisition": pr13,
                "entry_date": datetime.date(2026, 12, 15),
                "classification": "OpEx",
                "debit_account": "5020 - IT Consumables & Input GST (Dr)",
                "credit_account": "2010 - Vendor Payable - ByteBridge Technologies (Cr)",
                "amount": Decimal("59000.00"),
                "cost_centre": "CC-IT-013",
                "narration": f"Invoice BB-INV-2026-050 matched {DEMO_MARKER}",
                "posted_by": divya,
            },
        )
        AccountingEntry.objects.get_or_create(
            journal_entry_number="JE-DEMO-2026-004",
            defaults={
                "requisition": pr13,
                "entry_date": datetime.date(2026, 12, 18),
                "classification": "OpEx",
                "debit_account": "2010 - Vendor Payable - ByteBridge Technologies (Dr)",
                "credit_account": "1010 - Corporate Bank Account - NEFT (Cr)",
                "amount": Decimal("25000.00"),
                "cost_centre": "CC-IT-013",
                "narration": f"Partial payment PAY-DEMO-2026-002 settled ₹25,000; ₹34,000 due {DEMO_MARKER}",
                "posted_by": divya,
            },
        )
        counts["AccountingEntry"] = counts.get("AccountingEntry", 0) + 2
        # Keep PO status Fulfilled (not Completed) because balance remains unpaid!
        po4.status = "Fulfilled"
        po4.save(update_fields=["status"])
        pr13.status = "3-Way Match Verified"
        pr13.current_step = 13
        pr13.save(update_fields=["status", "current_step"])

    # Also ensure ComparativeStatement exists for Dashboard count if PR-2026-0011 has a CS
    if c11 and not hasattr(pr11, "comparative_statement"):
        rfq11 = RFQ.objects.create(requisition=pr11, rfq_number=_alloc_code(RFQ, "rfq_number", "RFQ-2026-0007", "RFQ-DEMO-2026-"), title="CCTV Security RFQ", created_by=karthik, specifications="8x IP PoE CCTV Cameras", delivery_requirements="Coimbatore", delivery_location="Coimbatore", submission_deadline=datetime.date(2026, 12, 7), status="Awarded", rfq_status="Closed")
        q11 = VendorQuotation.objects.create(rfq=rfq11, vendor=v["VEN-2026-008"], quote_number="SN-Q-1101", quoted_quantity=8, unit_price=Decimal("7500.00"), gross_amount=Decimal("60000.00"), gst_amount=Decimal("10800.00"), total_quote_price=Decimal("70800.00"), total_landed_cost=Decimal("70800.00"), technical_status="Technically Accepted", commercial_status="Commercially Accepted", is_selected=True, submitted_by=karthik)
        TechnicalEvaluation.objects.create(quotation=q11, requisition=pr11, evaluated_by=arjun, decision="Technically Accepted", remarks="IP67 night-vision passed.")
        CommercialEvaluation.objects.create(quotation=q11, requisition=pr11, evaluated_by=divya, basic_price=Decimal("7500.00"), quantity=8, gross_amount=Decimal("60000.00"), gst_amount=Decimal("10800.00"), final_landed_cost=Decimal("70800.00"), decision="Commercially Accepted", remarks="Verified.")
        ComparativeStatement.objects.create(cs_number=_alloc_code(ComparativeStatement, "cs_number", "CS-2026-0004", "CS-DEMO-2026-"), requisition=pr11, rfq=rfq11, recommended_vendor=v["VEN-2026-008"], recommended_quotation=q11, lowest_landed_vendor=v["VEN-2026-008"], lowest_landed_cost=Decimal("70800.00"), recommended_landed_cost=Decimal("70800.00"), selection_justification="L1 qualified IP CCTV bid.", prepared_by=karthik, procurement_head_status="Approved", procurement_head_user=priya, final_hod_status="Approved", final_hod_user=meera)
        _bump(counts, "RFQ", True)
        _bump(counts, "VendorQuotation", True)
        _bump(counts, "TechnicalEvaluation", True)
        _bump(counts, "CommercialEvaluation", True)
        _bump(counts, "ComparativeStatement", True)

    # M: PR-2026-0014 Comparative Statement Pending (Evaluations Complete, Ready for CS Preparation)
    pr14, c14 = _create_pr_with_items(
        counts,
        {
            "requisition_id": "PR-2026-0014",
            "title": "Coimbatore Campus Laptops (i7 Dev Batch)",
            "requester_name": "Arjun Kumar",
            "requester_user": arjun,
            "department": "IT",
            "cost_centre": "CC-IT-014",
            "requisition_date": datetime.date(2026, 12, 2),
            "required_delivery_date": datetime.date(2026, 12, 25),
            "estimated_total_cost": Decimal("222000.00"),
            "specification_notes": f"3x Business Laptop i7 — Ready for Comparative Statement {DEMO_MARKER}",
            "urgency": "High",
            "current_step": 8,
            "status": "Comparative Statement Pending",
            "hod_approval_status": "Approved",
            "hod_user": meera,
            "assigned_officer": karthik,
            "assignment_status": "Assigned",
        },
        [{"item_name": "Business Laptop i7", "category": "Laptop", "quantity": 3, "estimated_unit_price": "74000.00"}],
    )
    if c14:
        ProcurementAssignment.objects.create(requisition=pr14, assigned_by=priya, assigned_officer=karthik, priority="High")
        rfq8 = RFQ.objects.create(requisition=pr14, rfq_number=_alloc_code(RFQ, "rfq_number", "RFQ-2026-0008", "RFQ-DEMO-2026-"), title="Developer Laptop i7 RFQ", created_by=karthik, specifications="3x Business Laptop i7 (32GB RAM / 1TB SSD)", delivery_requirements="Coimbatore", delivery_location="Coimbatore", submission_deadline=datetime.date(2026, 12, 9), status="Closed", rfq_status="Closed")
        _bump(counts, "RFQ", True)
        q8a = VendorQuotation.objects.create(rfq=rfq8, vendor=v["VEN-2026-001"], quote_number="TN-Q-1401", quoted_quantity=3, unit_price=Decimal("71000.00"), gross_amount=Decimal("213000.00"), gst_amount=Decimal("38340.00"), total_quote_price=Decimal("251340.00"), total_landed_cost=Decimal("251340.00"), technical_status="Technically Accepted", commercial_status="Commercially Accepted", submitted_by=karthik)
        q8b = VendorQuotation.objects.create(rfq=rfq8, vendor=v["VEN-2026-003"], quote_number="AP-Q-1402", quoted_quantity=3, unit_price=Decimal("73000.00"), gross_amount=Decimal("219000.00"), gst_amount=Decimal("39420.00"), total_quote_price=Decimal("258420.00"), total_landed_cost=Decimal("258420.00"), technical_status="Technically Accepted", commercial_status="Commercially Accepted", submitted_by=karthik)
        counts["VendorQuotation"] = counts.get("VendorQuotation", 0) + 2
        for qo in (q8a, q8b):
            RFQVendor.objects.create(rfq=rfq8, vendor=qo.vendor, invitation_status="Quoted")
            TechnicalEvaluation.objects.create(quotation=qo, requisition=pr14, evaluated_by=arjun, decision="Technically Accepted", remarks="32GB RAM & 1TB NVMe verified.")
            CommercialEvaluation.objects.create(quotation=qo, requisition=pr14, evaluated_by=divya, basic_price=qo.unit_price, quantity=3, gross_amount=qo.gross_amount, gst_amount=qo.gst_amount, final_landed_cost=qo.total_landed_cost, decision="Commercially Accepted", remarks="GST 18% & Net 30 verified.")
        counts["TechnicalEvaluation"] = counts.get("TechnicalEvaluation", 0) + 2
        counts["CommercialEvaluation"] = counts.get("CommercialEvaluation", 0) + 2
        log_audit(pr14, 7, "Commercial Evaluation Completed -> Comparative Statement Pending", "Divya Menon", "ACCOUNTANT", f"Evaluated quotations for PR-2026-0014; ready for CS preparation {DEMO_MARKER}")

    _seed_officer_ready_to_po_and_portal_workflows(counts, ctx)


def _seed_sourced_pr_stage(counts, ctx, cfg):
    """Create a sourced PR and advance it deterministically to the configured stage."""
    v = ctx["vendors"]
    u = ctx["users"]
    vendor = v[cfg["vendor_code"]]
    alt_vendor = v.get(cfg.get("alt_vendor_code"))
    officer = cfg["officer"]
    requester_u = cfg["requester"]
    req_display = requester_u.get_full_name() or requester_u.username
    hod_u = cfg["hod"]
    head_u = cfg["head"]
    acct_u = cfg["accountant"]

    qty = cfg["qty"]
    unit_price = Decimal(cfg["unit_price"])
    basic = unit_price * qty
    gst = (basic * Decimal("0.18")).quantize(Decimal("0.01"))
    total = basic + gst

    pr, created = _create_pr_with_items(
        counts,
        {
            "requisition_id": cfg["pr_id"],
            "title": cfg["title"],
            "requester_name": req_display,
            "requester_user": requester_u,
            "department": cfg["department"],
            "cost_centre": cfg["cost_centre"],
            "requisition_date": datetime.date(2026, 12, 3),
            "required_delivery_date": datetime.date(2026, 12, 27),
            "estimated_total_cost": total,
            "specification_notes": f"{qty}x {cfg['item_name']} — {cfg['stage_note']} {DEMO_MARKER}",
            "urgency": cfg.get("priority", "High"),
            "current_step": cfg["step"],
            "status": cfg["status"],
            "selected_vendor": vendor if cfg.get("has_cs") else None,
            "assigned_officer": officer,
            "assignment_status": "Assigned",
            "hod_approval_status": "Approved",
            "hod_user": hod_u,
            "hod_decision_date": timezone.now(),
            "procurement_approval_status": cfg.get("proc_app_status", "Pending"),
            "procurement_head_user": head_u if cfg.get("proc_app_status") == "Approved" else None,
            "final_hod_approval_status": cfg.get("final_hod_status", "Pending"),
            "final_hod_user": hod_u if cfg.get("final_hod_status") == "Approved" else None,
        },
        [{"item_name": cfg["item_name"], "category": cfg["category"], "quantity": qty, "estimated_unit_price": cfg["unit_price"]}],
    )
    if not created:
        return

    ProcurementAssignment.objects.create(
        requisition=pr,
        assigned_by=head_u,
        assigned_officer=officer,
        priority=cfg.get("priority", "High"),
        instructions=f"Assigned for sourcing ({cfg['stage_note']}).",
    )
    if not cfg.get("has_rfq"):
        log_audit(pr, 4, "Assigned Procurement Officer", head_u.get_full_name() or head_u.username, "PROCUREMENT_HEAD", f"Assigned {cfg['pr_id']} {DEMO_MARKER}")
        return

    rfq_status_val = "Closed" if cfg.get("has_cs") else ("Evaluated" if cfg.get("comm_done") else "Open")
    rfq = RFQ.objects.create(
        requisition=pr,
        rfq_number=_alloc_code(RFQ, "rfq_number", cfg["rfq_id"], "RFQ-DEMO-2026-"),
        title=f"RFQ — {cfg['title']}",
        created_by=officer,
        specifications=f"{qty}x {cfg['item_name']} per enterprise specification",
        delivery_requirements="Coimbatore HQ",
        delivery_location="Coimbatore",
        submission_deadline=datetime.date(2026, 12, 18),
        status="Awarded" if cfg.get("has_po") else "Open",
        rfq_status=rfq_status_val,
    )
    _bump(counts, "RFQ", True)

    tech_st = "Technically Accepted" if cfg.get("tech_done") else "Pending"
    comm_st = "Commercially Accepted" if cfg.get("comm_done") else "Pending"
    primary_q = VendorQuotation.objects.create(
        rfq=rfq,
        vendor=vendor,
        quote_number=cfg["quote_num"],
        quoted_quantity=qty,
        unit_price=unit_price,
        gross_amount=basic,
        gst_amount=gst,
        total_quote_price=total,
        total_landed_cost=total,
        technical_status=tech_st,
        commercial_status=comm_st,
        is_selected=bool(cfg.get("has_cs")),
        submitted_by=officer,
    )
    RFQVendor.objects.create(rfq=rfq, vendor=vendor, invitation_status="Quoted")
    _bump(counts, "VendorQuotation", True)

    if alt_vendor:
        alt_up = (unit_price * Decimal("1.05")).quantize(Decimal("0.01"))
        alt_basic = alt_up * qty
        alt_gst = (alt_basic * Decimal("0.18")).quantize(Decimal("0.01"))
        alt_q = VendorQuotation.objects.create(
            rfq=rfq,
            vendor=alt_vendor,
            quote_number=f"{cfg['quote_num']}-ALT",
            quoted_quantity=qty,
            unit_price=alt_up,
            gross_amount=alt_basic,
            gst_amount=alt_gst,
            total_quote_price=alt_basic + alt_gst,
            total_landed_cost=alt_basic + alt_gst,
            technical_status=tech_st,
            commercial_status=comm_st,
            submitted_by=officer,
        )
        RFQVendor.objects.create(rfq=rfq, vendor=alt_vendor, invitation_status="Quoted")
        _bump(counts, "VendorQuotation", True)
        eval_quotes = (primary_q, alt_q)
    else:
        eval_quotes = (primary_q,)

    if cfg.get("tech_done"):
        for q_obj in eval_quotes:
            TechnicalEvaluation.objects.create(
                quotation=q_obj,
                requisition=pr,
                evaluated_by=requester_u,
                decision="Technically Accepted",
                remarks="Specifications verified and approved.",
            )
            _bump(counts, "TechnicalEvaluation", True)

    if cfg.get("comm_done"):
        for q_obj in eval_quotes:
            CommercialEvaluation.objects.create(
                quotation=q_obj,
                requisition=pr,
                evaluated_by=acct_u,
                basic_price=q_obj.unit_price,
                quantity=qty,
                gross_amount=q_obj.gross_amount,
                gst_amount=q_obj.gst_amount,
                final_landed_cost=q_obj.total_landed_cost,
                decision="Commercially Accepted",
                remarks="18% GST and Net 30 commercial terms verified.",
            )
            _bump(counts, "CommercialEvaluation", True)

    if cfg.get("has_cs"):
        cs = ComparativeStatement.objects.create(
            cs_number=_alloc_code(ComparativeStatement, "cs_number", cfg["cs_id"], "CS-DEMO-2026-"),
            requisition=pr,
            rfq=rfq,
            recommended_vendor=vendor,
            recommended_quotation=primary_q,
            lowest_landed_vendor=vendor,
            lowest_landed_cost=total,
            recommended_landed_cost=total,
            selection_justification=f"Lowest qualified offer by {vendor.name} ({cfg['stage_note']}).",
            prepared_by=officer,
            procurement_head_status=cfg.get("proc_app_status", "Pending"),
            procurement_head_user=head_u if cfg.get("proc_app_status") == "Approved" else None,
            procurement_head_remarks="Approved after commercial check." if cfg.get("proc_app_status") == "Approved" else "",
            final_hod_status=cfg.get("final_hod_status", "Pending"),
            final_hod_user=hod_u if cfg.get("final_hod_status") == "Approved" else None,
            final_hod_remarks="Final vendor authorization granted." if cfg.get("final_hod_status") == "Approved" else "",
        )
        _bump(counts, "ComparativeStatement", True)

    if cfg.get("has_po"):
        po = ProcurementPO.objects.create(
            requisition=pr,
            po_number=_alloc_code(ProcurementPO, "po_number", cfg["po_id"], "PO-DEMO-2026-"),
            vendor=vendor,
            approved_quotation=primary_q,
            issue_date=datetime.date(2026, 12, 10),
            delivery_due_date=datetime.date(2026, 12, 22),
            payment_terms="Net 30",
            subtotal_amount=basic,
            tax_rate=Decimal("18.00"),
            tax_amount=gst,
            additional_charges=Decimal("0.00"),
            total_amount=total,
            authorized_by=hod_u.get_full_name() or hod_u.username,
            created_by=officer,
            approved_by=hod_u,
            status="Issued",
            supplier_confirmed=True,
            supplier_confirmation_ref=f"{cfg['po_id']}-ACK",
            notes=f"Issued & confirmed {DEMO_MARKER}",
        )
        _bump(counts, "ProcurementPO", True)
        po_item = ProcurementPOItem.objects.create(
            procurement_po=po,
            item_name=cfg["item_name"],
            category=cfg["category"],
            quantity=qty,
            unit_measure="Nos",
            unit_price=unit_price,
            gst_rate=Decimal("18.00"),
            gst_amount=gst,
            line_total=total,
        )
        store_u = u["opt_store"]
        grn = ProcurementGRN.objects.create(
            requisition=pr,
            procurement_po=po,
            grn_number=_alloc_code(ProcurementGRN, "grn_number", cfg["grn_id"], "GRN-DEMO-2026-"),
            delivery_note_ref=f"DN-{cfg['grn_id']}",
            delivered_date=datetime.date(2026, 12, 15),
            ordered_quantity=qty,
            received_quantity=qty,
            accepted_quantity=qty,
            rejected_quantity=0,
            warehouse_location="Coimbatore Central Store A",
            remarks="Full delivery verified cleanly.",
            received_by=store_u.get_full_name() or store_u.username,
            received_by_user=store_u,
        )
        ProcurementGRNItem.objects.create(
            grn=grn,
            po_item=po_item,
            item_name=cfg["item_name"],
            category=cfg["category"],
            unit_measure="Nos",
            ordered_quantity=qty,
            received_quantity=qty,
            accepted_quantity=qty,
        )
        confirm_grn_and_update_stock(grn.id, store_u)
        _bump(counts, "ProcurementGRN", True)

        inv = ProcurementInvoice.objects.create(
            invoice_number=_alloc_code(ProcurementInvoice, "invoice_number", cfg["inv_id"], "SINV-DEMO-2026-"),
            requisition=pr,
            procurement_po=po,
            procurement_grn=grn,
            vendor=vendor,
            supplier_name=vendor.name,
            invoice_date=datetime.date(2026, 12, 15),
            due_date=datetime.date(2027, 1, 14),
            payment_terms="Net 30",
            invoice_file_name=f"{cfg['inv_id']}_demo.pdf",
            invoiced_quantity=qty,
            basic_amount=basic,
            gst_amount=gst,
            additional_charges=Decimal("0.00"),
            total_invoice_amount=total,
            created_by=acct_u,
        )
        ProcurementInvoiceItem.objects.create(
            invoice=inv,
            item_name=cfg["item_name"],
            quantity=qty,
            unit_price=unit_price,
            tax_amount=gst,
            line_total=total,
        )
        _bump(counts, "ProcurementInvoice", True)
        perform_three_way_match(inv.id, acct_u)
        _bump(counts, "InvoiceMatching", True)

    log_audit(pr, cfg["step"], cfg["stage_note"], officer.get_full_name() or officer.username, "PROCUREMENT_OFFICER", f"{cfg['pr_id']} seeded at {cfg['status']} {DEMO_MARKER}")


def _seed_officer_ready_to_po_and_portal_workflows(counts, ctx):
    """Ensure Ready for PO queue & portal logins (procofficer/requester/hod/prochead) all see populated data."""
    u = ctx["users"]
    karthik = u["karthik"]
    arjun = u["arjun"]
    meera = u["meera"]
    priya = u["priya"]
    divya = u["divya"]

    # PR-2026-0015: Final HOD Approved & Ready for PO generation (populates Ready for PO tab for Karthik & Admin)
    _seed_sourced_pr_stage(counts, ctx, {
        "pr_id": "PR-2026-0015",
        "title": "Enterprise Backup Firewall Appliance",
        "department": "IT",
        "cost_centre": "CC-IT-015",
        "item_name": "Network Switch",
        "category": "Networking",
        "qty": 4,
        "unit_price": "28000.00",
        "vendor_code": "VEN-2026-008",
        "officer": karthik,
        "requester": arjun,
        "hod": meera,
        "head": priya,
        "accountant": divya,
        "step": 11,
        "status": "Ready for PO",
        "proc_app_status": "Approved",
        "final_hod_status": "Approved",
        "rfq_id": "RFQ-2026-0009",
        "quote_num": "SN-Q-1501",
        "cs_id": "CS-2026-0005",
        "has_rfq": True,
        "tech_done": True,
        "comm_done": True,
        "has_cs": True,
        "has_po": False,
        "stage_note": "Final HOD approved — Ready for PO generation",
    })

    # PR-2026-0016 .. PR-2026-0022: Populate every stage for opt_procofficer & opt_requester while preserving officer isolation!
    p_off = u["opt_procofficer"]
    p_req = u["opt_requester"]
    p_hod = u["opt_hod"]
    p_head = u["opt_prochead"]
    p_acct = u["opt_accountant"]

    portal_stages = [
        {"pr_id": "PR-2026-0016", "title": "Engineering Lab Monitors Batch", "cost_centre": "CC-ENG-016", "item_name": "24-inch Monitor", "category": "Monitor", "qty": 6, "unit_price": "14500.00", "vendor_code": "VEN-2026-001", "step": 4, "status": "Officer Assigned", "has_rfq": False, "stage_note": "Assigned to officer — RFQ Pending"},
        {"pr_id": "PR-2026-0017", "title": "Engineering Workstations Accessories", "cost_centre": "CC-ENG-017", "item_name": "Wireless Mouse", "category": "Accessories", "qty": 30, "unit_price": "500.00", "vendor_code": "VEN-2026-002", "alt_vendor_code": "VEN-2026-003", "step": 6, "status": "Quotations Received", "rfq_id": "RFQ-2026-0010", "quote_num": "BB-Q-1701", "has_rfq": True, "stage_note": "Quotations received — Pending Technical Eval"},
        {"pr_id": "PR-2026-0018", "title": "CAD Engineering Desktop Systems", "cost_centre": "CC-ENG-018", "item_name": "Desktop Computer", "category": "Computer", "qty": 5, "unit_price": "45000.00", "vendor_code": "VEN-2026-001", "alt_vendor_code": "VEN-2026-003", "step": 7, "status": "Commercial Evaluation Pending", "rfq_id": "RFQ-2026-0011", "quote_num": "TN-Q-1801", "has_rfq": True, "tech_done": True, "stage_note": "Tech Accepted — Pending Commercial Eval"},
        {"pr_id": "PR-2026-0019", "title": "Server Room Cooling & UPS Expansion", "cost_centre": "CC-ENG-019", "item_name": "UPS 1KVA", "category": "Electrical", "qty": 10, "unit_price": "8000.00", "vendor_code": "VEN-2026-006", "alt_vendor_code": "VEN-2026-001", "step": 8, "status": "Comparative Statement Pending", "rfq_id": "RFQ-2026-0012", "quote_num": "GT-Q-1901", "has_rfq": True, "tech_done": True, "comm_done": True, "stage_note": "Ready for Comparative Statement"},
        {"pr_id": "PR-2026-0020", "title": "Engineering Lab Network Cabling", "cost_centre": "CC-ENG-020", "item_name": "Network Cable", "category": "Networking", "qty": 400, "unit_price": "45.00", "vendor_code": "VEN-2026-003", "step": 9, "status": "Procurement Approval Pending", "rfq_id": "RFQ-2026-0013", "quote_num": "AP-Q-2001", "cs_id": "CS-2026-0006", "has_rfq": True, "tech_done": True, "comm_done": True, "has_cs": True, "stage_note": "CS awaiting Procurement Head decision"},
        {"pr_id": "PR-2026-0021", "title": "Campus CCTV Security Coverage", "cost_centre": "CC-ENG-021", "item_name": "CCTV Camera", "category": "Security", "qty": 6, "unit_price": "7500.00", "vendor_code": "VEN-2026-008", "step": 11, "status": "Ready for PO", "proc_app_status": "Approved", "final_hod_status": "Approved", "rfq_id": "RFQ-2026-0014", "quote_num": "SN-Q-2101", "cs_id": "CS-2026-0007", "has_rfq": True, "tech_done": True, "comm_done": True, "has_cs": True, "stage_note": "Ready for officer PO issuance"},
        {"pr_id": "PR-2026-0022", "title": "Engineering Keyboards Replenishment", "cost_centre": "CC-ENG-022", "item_name": "Keyboard", "category": "Accessories", "qty": 25, "unit_price": "850.00", "vendor_code": "VEN-2026-004", "step": 13, "status": "3-Way Match Verified", "proc_app_status": "Approved", "final_hod_status": "Approved", "rfq_id": "RFQ-2026-0015", "quote_num": "SO-Q-2201", "cs_id": "CS-2026-0008", "po_id": "PO-2026-0005", "grn_id": "GRN-2026-0005", "inv_id": "SO-INV-2026-001", "has_rfq": True, "tech_done": True, "comm_done": True, "has_cs": True, "has_po": True, "stage_note": "PO fulfilled, GRN stocked & 3-way matched"},
    ]
    for st in portal_stages:
        st.update({
            "department": "Engineering",
            "officer": p_off,
            "requester": p_req,
            "hod": p_hod,
            "head": p_head,
            "accountant": p_acct,
        })
        _seed_sourced_pr_stage(counts, ctx, st)

    # Seed unread notifications for portal role logins if they currently have none
    notif_targets = [
        (p_req, "PR-2026-0017", "Technical Evaluation Required: PR-2026-0017", "2 supplier quotations are ready for your technical review.", "TECH_EVAL_PENDING", "techeval"),
        (p_off, "PR-2026-0021", "Final HOD Approved - Ready for PO: PR-2026-0021", "You can now issue the Purchase Order from the PO queue.", "FINAL_HOD_APPROVED", "po"),
        (p_hod, "PR-2026-0002", "Pending HOD Approval: PR-2026-0002", "Office Furniture requisition awaits HOD review.", "HOD_PENDING", "hod"),
        (p_head, "PR-2026-0020", "Comparative Statement Pending Approval: CS-2026-0006", "Procurement Head decision needed for CS-2026-0006.", "PROC_APPROVAL_PENDING", "procapproval"),
        (p_acct, "PR-2026-0018", "Commercial Evaluation Pending: PR-2026-0018", "Technically accepted quotes await commercial check.", "COMM_EVAL_PENDING", "commeval"),
        (u["opt_store"], "PR-2026-0009", "PO Ready for Goods Receipt: PO-2026-0002", "8x 24-inch Monitors expected at Coimbatore Central Store A.", "GRN_PENDING", "grn"),
    ]
    for target_u, pr_code, title, msg, ntype, tab in notif_targets:
        pr_obj = PurchaseRequisition.objects.filter(requisition_id=pr_code).first()
        if pr_obj and not ProcurementNotification.objects.filter(recipient=target_u, event_type=ntype, title=title).exists():
            ProcurementNotification.objects.create(
                recipient=target_u,
                requisition=pr_obj,
                title=title,
                message=msg,
                event_type=ntype,
                target_screen=tab,
            )


def seed_procurement_demo_data(demo_password=None) -> dict:
    """Idempotently seed all master & transactional procurement demo records atomically."""
    counts = {}
    with transaction.atomic():
        ctx = _seed_master_entities(counts, demo_password=demo_password)
        _seed_scenario_a_completed(counts, ctx)
        _seed_scenarios_b_to_l(counts, ctx)
    return counts


def clear_procurement_demo_data() -> dict:
    """Delete ONLY records created by seed_procurement_demo, never real/existing accounts or records."""
    deleted = {}
    with transaction.atomic():
        demo_prs = list(PurchaseRequisition.objects.filter(requisition_id__in=DEMO_PR_IDS))
        demo_pos = list(ProcurementPO.objects.filter(requisition__in=demo_prs))
        demo_grns = list(ProcurementGRN.objects.filter(requisition__in=demo_prs))

        # Roll back stock adjustments caused by demo GRNs & opening stock transactions
        grn_txns = StockTransaction.objects.filter(
            procurement_grn__in=demo_grns
        ).select_related("stock_item")
        for txn in grn_txns:
            stk = txn.stock_item
            stk.available_quantity = max(0, stk.available_quantity - int(txn.quantity_change or 0))
            stk.save(update_fields=["available_quantity"])
        grn_tx_del, _ = StockTransaction.objects.filter(procurement_grn__in=demo_grns).delete()

        vp_del, _ = VendorPayment.objects.filter(notes__contains=DEMO_MARKER).delete()
        deleted["VendorPayment"] = vp_del

        tx_del, _ = StockTransaction.objects.filter(remarks__contains=DEMO_MARKER).delete()
        deleted["StockTransaction"] = tx_del + grn_tx_del

        # Cascading deletion of demo PRs cleans PR items, DeptApproval, Assignments, RFQs, Quotes, Evaluations, CS, POs, GRNs, Invoices, Matching, PaymentApproval, AccountingEntry, AuditLog, WorkflowHistory, Notifications
        pr_del, _ = PurchaseRequisition.objects.filter(requisition_id__in=DEMO_PR_IDS).delete()
        deleted["PurchaseRequisition(+children)"] = pr_del

        # Remove demo catalog StockItems that now have 0 non-demo transactions
        stk_cnt = 0
        for p_spec in DEMO_CATALOG_PRODUCTS:
            stk = StockItem.objects.filter(item_name=p_spec["name"], warehouse_location="Coimbatore Central Store A").first()
            if stk and not stk.transactions.exists():
                stk.delete()
                stk_cnt += 1
        deleted["StockItem"] = stk_cnt

        # Remove demo vendors only if no non-demo relations remain
        v_cnt = 0
        for v_spec in DEMO_VENDORS:
            v = ProcurementVendor.objects.filter(vendor_code=v_spec["vendor_code"]).first()
            if v and not (v.procurement_pos.exists() or v.quotations.exists() or v.rfq_invitations.exists() or v.awarded_requisitions.exists()):
                v.delete()
                v_cnt += 1
        deleted["ProcurementVendor"] = v_cnt

        # Remove ONLY demo users created with DEMO_EMAIL_DOMAIN (never admin or admin_lite!)
        u_del, _ = User.objects.filter(
            email__endswith=f"@{DEMO_EMAIL_DOMAIN}",
        ).exclude(username__in=["admin", "admin_lite"]).delete()
        deleted["User"] = u_del

        emp_del, _ = Employee.objects.filter(email__endswith=f"@{DEMO_EMAIL_DOMAIN}").delete()
        deleted["Employee"] = emp_del

        br_del, _ = Branch.objects.filter(code="CBE-HQ").delete()
        deleted["Branch"] = br_del

    return deleted
