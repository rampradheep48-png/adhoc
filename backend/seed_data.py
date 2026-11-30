import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "adhoc_site.settings")
django.setup()

from django.contrib.auth.models import User
from adhoc.models import Employee, PurchaseOrder, PurchaseOrderItem, GoodsReceipt, GoodsReceiptItem, SupplierInvoice, VendorPayment

# 1. Superuser / demo user
if not User.objects.filter(username="employee").exists():
    User.objects.create_user("employee", "employee@adhoc.local", "employee1")
    print("Created user 'employee' with password 'employee1'")
else:
    u = User.objects.get(username="employee")
    u.set_password("employee1")
    u.save()
    print("Updated user 'employee'")

# 2. Seed Employees
if not Employee.objects.exists():
    employees_data = [
        ("EMP-1001", "Alice Johnson", "alice.johnson@adhoc.corp", "Engineering", "Senior Full-Stack Engineer"),
        ("EMP-1002", "Robert Chen", "robert.chen@adhoc.corp", "Product", "Lead Product Manager"),
        ("EMP-1003", "Elena Rostova", "elena.rostova@adhoc.corp", "Finance", "Senior Financial Analyst"),
        ("EMP-1004", "Marcus Brody", "marcus.brody@adhoc.corp", "Operations", "Director of Supply Chain"),
        ("EMP-1005", "Sophia Patel", "sophia.patel@adhoc.corp", "Human Resources", "People Operations Lead"),
    ]
    for emp_id, name, email, dept, desig in employees_data:
        Employee.objects.create(
            emp_id=emp_id,
            name=name,
            email=email,
            department=dept,
            designation=desig,
        )
    print("Seeded 5 demo employees")

# 3. Seed Purchase Orders
if not PurchaseOrder.objects.exists():
    po1 = PurchaseOrder.objects.create(
        po_number="PO-2026-001",
        vendor_name="Dell Technologies",
        company_details="Dell Technologies Inc.\nOne Dell Way, Round Rock, TX 78682\nContact: enterprise-sales@dell.com | +1 (800) 456-3355\nTax ID: US-74-2487834",
        company_queries="Requested warranty extension to 4-year on-site service. Confirmed bulk shipment by end of month.",
        order_date="2026-11-10",
        subtotal_amount=15740.00,
        discount_type="fixed",
        discount_value=250.00,
        discount_amount=250.00,
        total_amount=15490.00,
        status="Approved",
        description="Engineering high-performance workstations and 4K developer monitors",
    )
    PurchaseOrderItem.objects.create(
        purchase_order=po1,
        product_name="Dell Precision 5680 Workstation (i9 / 64GB / RTX 4000)",
        product_type="Hardware & Compute",
        quantity=5,
        unit_price=2750.00,
        discount_percent=0.00,
        line_total=13750.00,
    )
    PurchaseOrderItem.objects.create(
        purchase_order=po1,
        product_name="Dell UltraSharp 32 4K USB-C Hub Monitor (U3223QE)",
        product_type="Monitors & Displays",
        quantity=4,
        unit_price=497.50,
        discount_percent=0.00,
        line_total=1990.00,
    )

    po2 = PurchaseOrder.objects.create(
        po_number="PO-2026-002",
        vendor_name="Amazon Web Services (AWS)",
        company_details="Amazon Web Services, Inc.\n410 Terry Ave N, Seattle, WA 98109\nContact: aws-enterprise-billing@amazon.com\nTax ID: US-91-1646860",
        company_queries="",
        order_date="2026-11-12",
        subtotal_amount=9800.00,
        discount_type="percent",
        discount_value=10.00,
        discount_amount=980.00,
        total_amount=8820.00,
        status="Completed",
        description="Reserved Cloud Infrastructure Instances for production workload",
    )
    PurchaseOrderItem.objects.create(
        purchase_order=po2,
        product_name="Amazon EC2 1-Year Compute Savings Plans ($2.50/hr tier)",
        product_type="Cloud & Hosting",
        quantity=1,
        unit_price=9800.00,
        discount_percent=0.00,
        line_total=9800.00,
    )

    po3 = PurchaseOrder.objects.create(
        po_number="PO-2026-003",
        vendor_name="Herman Miller / MillerKnoll",
        company_details="MillerKnoll Inc.\n855 East Main Ave, Zeeland, MI 49464\nContact: commercial@hermanmiller.com | +1 (888) 798-0202\nTax ID: US-38-0837640",
        company_queries="Checked ergonomics compliance certificate for floor 3 remodel.",
        order_date="2026-11-15",
        subtotal_amount=7730.00,
        discount_type="fixed",
        discount_value=300.00,
        discount_amount=300.00,
        total_amount=7430.00,
        status="Pending",
        description="Office ergonomics upgrade for engineering floor",
    )
    PurchaseOrderItem.objects.create(
        purchase_order=po3,
        product_name="Herman Miller Aeron Ergonomic Task Chair (Size B/C)",
        product_type="Office & Facilities",
        quantity=5,
        unit_price=1250.00,
        discount_percent=0.00,
        line_total=6250.00,
    )
    PurchaseOrderItem.objects.create(
        purchase_order=po3,
        product_name="Flo Dual Monitor Dynamic Spring Arm",
        product_type="Office & Facilities",
        quantity=5,
        unit_price=296.00,
        discount_percent=0.00,
        line_total=1480.00,
    )
    print("Seeded demo purchase orders with items")

# 4. Seed Goods Receipts (GRN)
if not GoodsReceipt.objects.exists():
    po_dell = PurchaseOrder.objects.filter(po_number="PO-2026-001").first()
    grn1 = GoodsReceipt.objects.create(
        grn_number="GRN-2026-001",
        purchase_order=po_dell,
        vendor_name="Dell Technologies",
        challan_number="DC-DELL-992384",
        received_date="2026-11-14",
        received_by="Marcus Brody (Supply Chain)",
        warehouse_location="Central Depot Bay 3",
        qc_status="Accepted",
        remarks="All items received in pristine factory-sealed condition. Passed hardware bench check.",
    )
    GoodsReceiptItem.objects.create(
        goods_receipt=grn1,
        product_name="Dell Precision 5680 Workstation (i9 / 64GB / RTX 4000)",
        ordered_quantity=5,
        received_quantity=5,
        accepted_quantity=5,
        rejected_quantity=0,
        condition="Good / Sealed",
    )
    GoodsReceiptItem.objects.create(
        goods_receipt=grn1,
        product_name="Dell UltraSharp 32 4K USB-C Hub Monitor (U3223QE)",
        ordered_quantity=4,
        received_quantity=4,
        accepted_quantity=4,
        rejected_quantity=0,
        condition="Good / QC Passed",
    )

    po_hm = PurchaseOrder.objects.filter(po_number="PO-2026-003").first()
    grn2 = GoodsReceipt.objects.create(
        grn_number="GRN-2026-002",
        purchase_order=po_hm,
        vendor_name="Herman Miller / MillerKnoll",
        challan_number="BOL-HM-7721",
        received_date="2026-11-17",
        received_by="David Miller (Facilities)",
        warehouse_location="HQ Building 2 Loading Dock",
        qc_status="Accepted",
        remarks="Chairs and dual monitor arms delivered and assembled in staging area.",
    )
    GoodsReceiptItem.objects.create(
        goods_receipt=grn2,
        product_name="Herman Miller Aeron Ergonomic Task Chair (Size B/C)",
        ordered_quantity=5,
        received_quantity=5,
        accepted_quantity=5,
        rejected_quantity=0,
        condition="Assembled / Verified",
    )
    print("Seeded demo Goods Receipts")

# 5. Seed Supplier Invoices
if not SupplierInvoice.objects.exists():
    po_dell = PurchaseOrder.objects.filter(po_number="PO-2026-001").first()
    SupplierInvoice.objects.create(
        invoice_number="INV-DELL-2026-8812",
        purchase_order=po_dell,
        vendor_name="Dell Technologies",
        invoice_date="2026-11-14",
        due_date="2026-12-14",
        payment_terms="Net 30",
        invoice_amount=15490.00,
        tax_amount=1239.20,
        total_payable=16729.20,
        payment_status="Approved",
        notes="Matched 3-way with PO-2026-001 and GRN-2026-001. Approved for payment release.",
    )

    po_aws = PurchaseOrder.objects.filter(po_number="PO-2026-002").first()
    SupplierInvoice.objects.create(
        invoice_number="INV-AWS-904211",
        purchase_order=po_aws,
        vendor_name="Amazon Web Services (AWS)",
        invoice_date="2026-11-12",
        due_date="2026-11-26",
        payment_terms="Due on Receipt",
        invoice_amount=8820.00,
        tax_amount=705.60,
        total_payable=9525.60,
        payment_status="Paid",
        notes="Automated corporate card settlement for AWS annual savings plan.",
    )
    print("Seeded demo Supplier Invoices")

# 6. Seed Vendor Payments
if not VendorPayment.objects.exists():
    po_dell = PurchaseOrder.objects.filter(po_number="PO-2026-001").first()
    inv_dell = SupplierInvoice.objects.filter(invoice_number="INV-DELL-2026-8812").first()
    if po_dell:
        # Half payment for Dell (50%)
        VendorPayment.objects.create(
            payment_number="PAY-2026-001",
            purchase_order=po_dell,
            supplier_invoice=inv_dell,
            vendor_name="Dell Technologies",
            payment_date="2026-11-16",
            amount_paid=8364.60,
            payment_type="Half",
            payment_method="Bank Wire",
            reference_number="WIRE-DELL-88231",
            notes="50% advance / half payment released upon hardware bench inspection.",
        )

    po_aws = PurchaseOrder.objects.filter(po_number="PO-2026-002").first()
    inv_aws = SupplierInvoice.objects.filter(invoice_number="INV-AWS-904211").first()
    if po_aws:
        # Full payment for AWS (100%)
        VendorPayment.objects.create(
            payment_number="PAY-2026-002",
            purchase_order=po_aws,
            supplier_invoice=inv_aws,
            vendor_name="Amazon Web Services (AWS)",
            payment_date="2026-11-12",
            amount_paid=9525.60,
            payment_type="Full",
            payment_method="Corporate Card",
            reference_number="TXN-AWS-9923841",
            notes="Full 100% settlement via automated corporate procurement card.",
        )
    print("Seeded demo Vendor Payments (Full and Half payments)")

