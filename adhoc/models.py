from decimal import Decimal
from django.db import models
from django.contrib.auth.models import User


DEPARTMENT_CHOICES = [
    ("Engineering", "Engineering"),
    ("Human Resources", "Human Resources"),
    ("Finance", "Finance"),
    ("Marketing", "Marketing"),
    ("Sales", "Sales"),
    ("Operations", "Operations"),
    ("Product", "Product"),
    ("Procurement", "Procurement"),
]

PO_STATUS_CHOICES = [
    ("Draft", "Draft"),
    ("Pending", "Pending Approval"),
    ("Approved", "Approved"),
    ("Completed", "Completed"),
    ("Cancelled", "Cancelled"),
]


class Employee(models.Model):
    emp_id = models.CharField(
        max_length=20,
        unique=True,
        verbose_name="Employee ID",
        help_text="Unique identifier, e.g. EMP-101",
    )
    name = models.CharField(
        max_length=100,
        verbose_name="Full Name",
    )
    email = models.EmailField(
        unique=True,
        verbose_name="Email Address",
    )
    department = models.CharField(
        max_length=50,
        choices=DEPARTMENT_CHOICES,
        default="Engineering",
        verbose_name="Department",
    )
    designation = models.CharField(
        max_length=60,
        verbose_name="Designation",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["emp_id"]
        verbose_name = "Employee"
        verbose_name_plural = "Employees"

    def __str__(self):
        return f"{self.emp_id} - {self.name} ({self.designation})"


class EmployeeIdSequence(models.Model):
    sequence_name = models.CharField(max_length=32, primary_key=True)
    last_value = models.PositiveIntegerField(default=1000)

    class Meta:
        db_table = "adhoc_employee_id_sequence"


class Department(models.Model):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=80, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Designation(models.Model):
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="designations")
    name = models.CharField(max_length=80)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["department__name", "name"]
        constraints = [
            models.UniqueConstraint(fields=["department", "name"], name="adhoc_dept_designation_unique"),
        ]

    def __str__(self):
        return self.name


class Branch(models.Model):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=100, unique=True)
    city = models.CharField(max_length=80)
    state = models.CharField(max_length=80)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.city})"


class EmployeeEmployment(models.Model):
    GENDER_CHOICES = [
        ("Female", "Female"),
        ("Male", "Male"),
        ("Non-binary", "Non-binary"),
        ("Prefer not to say", "Prefer not to say"),
    ]
    EMPLOYMENT_TYPE_CHOICES = [
        ("Permanent", "Permanent"),
        ("Contract", "Contract"),
        ("Intern", "Intern"),
        ("Consultant", "Consultant"),
    ]
    STATUS_CHOICES = [
        ("Active", "Active"),
        ("On Leave", "On Leave"),
        ("Separated", "Separated"),
    ]

    employee = models.OneToOneField(Employee, on_delete=models.CASCADE, related_name="employment")
    date_of_birth = models.DateField()
    gender = models.CharField(max_length=24, choices=GENDER_CHOICES)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="employees")
    designation = models.ForeignKey(Designation, on_delete=models.PROTECT, related_name="employees")
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name="employees")
    date_joined = models.DateField()
    date_left = models.DateField(null=True, blank=True)
    employment_type = models.CharField(max_length=20, choices=EMPLOYMENT_TYPE_CHOICES)
    employment_status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="Active")
    reporting_manager = models.ForeignKey(
        Employee,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="direct_reports",
    )

    class Meta:
        ordering = ["employee__emp_id"]
        indexes = [
            models.Index(fields=["employment_status", "department"], name="emp_status_dept_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(date_of_birth__lt=models.F("date_joined")),
                name="emp_birth_before_join",
            ),
            models.CheckConstraint(
                condition=models.Q(date_left__isnull=True) | models.Q(date_left__gte=models.F("date_joined")),
                name="emp_left_after_join",
            ),
            models.CheckConstraint(
                condition=~models.Q(employee=models.F("reporting_manager")),
                name="emp_not_own_manager",
            ),
        ]

    def __str__(self):
        return f"{self.employee.emp_id} employment"


class EmployeeContact(models.Model):
    employee = models.OneToOneField(Employee, on_delete=models.CASCADE, related_name="contact")
    mobile = models.CharField(max_length=20, unique=True)
    alternate_email = models.EmailField(blank=True)

    def __str__(self):
        return f"{self.employee.emp_id} contact"


class EmployeeAddress(models.Model):
    employee = models.OneToOneField(Employee, on_delete=models.CASCADE, related_name="address")
    address_line_1 = models.CharField(max_length=150)
    address_line_2 = models.CharField(max_length=150, blank=True)
    city = models.CharField(max_length=80)
    state = models.CharField(max_length=80)
    postal_code = models.CharField(max_length=10)
    country = models.CharField(max_length=60, default="India")

    def __str__(self):
        return f"{self.employee.emp_id} address"


class EmployeeDocument(models.Model):
    DOCUMENT_TYPE_CHOICES = [
        ("Offer Letter", "Offer Letter"),
        ("Resume", "Resume"),
    ]

    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name="documents")
    document_type = models.CharField(max_length=30, choices=DOCUMENT_TYPE_CHOICES)
    document_name = models.CharField(max_length=120)
    file_reference = models.CharField(max_length=255, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["employee__emp_id", "document_type"]

    def __str__(self):
        return f"{self.employee.emp_id} {self.document_type}"


class PurchaseOrder(models.Model):
    po_number = models.CharField(
        max_length=30,
        unique=True,
        verbose_name="PO Number",
        help_text="e.g. PO-2026-001",
    )
    vendor_name = models.CharField(
        max_length=150,
        verbose_name="Seller / Supplier Name",
    )
    company_details = models.TextField(
        blank=True,
        null=True,
        verbose_name="Company Details",
        help_text="Supplier address, contact email/phone, tax ID, registration",
    )
    company_queries = models.TextField(
        blank=True,
        null=True,
        verbose_name="Queries about Company",
        help_text="Inquiries, compliance notes, terms, or queries regarding the seller",
    )
    order_date = models.DateField(
        verbose_name="Date of Purchase",
    )
    subtotal_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        verbose_name="Amount Before Tax ($)",
        help_text="Gross subtotal of all items before taxes and discounts",
    )
    tax_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=8.00,
        verbose_name="Tax Rate (%)",
        help_text="Applicable Tax / VAT percentage",
    )
    tax_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        verbose_name="Tax Amount ($)",
        help_text="Total tax calculated on amount before tax",
    )
    amount_after_tax = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        verbose_name="Amount After Tax ($)",
        help_text="Subtotal amount plus calculated tax",
    )
    discount_type = models.CharField(
        max_length=10,
        default="fixed",
        choices=[("fixed", "$ Fixed"), ("percent", "% Percent")],
        verbose_name="Discount Type",
    )
    discount_value = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0.00,
        verbose_name="Discount Value",
    )
    discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        verbose_name="Calculated Discount ($)",
    )
    total_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        verbose_name="Net Amount ($)",
        help_text="Net amount of whole purchase product after discount",
    )
    status = models.CharField(
        max_length=30,
        choices=PO_STATUS_CHOICES,
        default="Pending",
        verbose_name="Status",
    )
    description = models.TextField(
        blank=True,
        null=True,
        verbose_name="Remarks / Itemized Summary",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-id"]
        verbose_name = "Purchase Order"
        verbose_name_plural = "Purchase Orders"

    def __str__(self):
        return f"{self.po_number} - {self.vendor_name} (Net: ${self.total_amount})"


class PurchaseOrderItem(models.Model):
    purchase_order = models.ForeignKey(
        PurchaseOrder,
        on_delete=models.CASCADE,
        related_name="items",
        verbose_name="Purchase Order",
    )
    product_name = models.CharField(
        max_length=150,
        verbose_name="Product Name / Description",
    )
    product_type = models.CharField(
        max_length=80,
        blank=True,
        default="",
        verbose_name="Product Type / Category",
        help_text="e.g. Hardware, Software, Office Equipment, Services, Accessories",
    )
    quantity = models.PositiveIntegerField(
        default=1,
        verbose_name="Quantity",
    )
    unit_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        verbose_name="Unit Price ($)",
    )
    discount_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0.00,
        verbose_name="Item Discount (%)",
    )
    line_total = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        verbose_name="Line Total ($)",
    )

    class Meta:
        ordering = ["id"]
        verbose_name = "Purchase Order Item"
        verbose_name_plural = "Purchase Order Items"

    def __str__(self):
        return f"{self.product_name} ({self.quantity} x ${self.unit_price} = ${self.line_total})"


class GoodsReceipt(models.Model):
    grn_number = models.CharField(
        max_length=30,
        unique=True,
        verbose_name="GRN Number",
        help_text="e.g. GRN-2026-001",
    )
    purchase_order = models.ForeignKey(
        PurchaseOrder,
        on_delete=models.CASCADE,
        related_name="goods_receipts",
        null=True,
        blank=True,
        verbose_name="Purchase Order",
    )
    vendor_name = models.CharField(max_length=150, verbose_name="Supplier Name")
    challan_number = models.CharField(max_length=60, blank=True, verbose_name="Delivery Challan / Tracking No")
    received_date = models.DateField(verbose_name="Received Date")
    received_by = models.CharField(max_length=100, default="Warehouse Officer", verbose_name="Received By")
    warehouse_location = models.CharField(max_length=120, default="Main Warehouse Bay A", verbose_name="Warehouse / Location")
    qc_status = models.CharField(
        max_length=30,
        choices=[("Accepted", "Fully Accepted"), ("Partial", "Partially Accepted"), ("Pending QC", "Pending QC Inspection"), ("Rejected", "Rejected")],
        default="Accepted",
        verbose_name="QC Status",
    )
    remarks = models.TextField(blank=True, null=True, verbose_name="Inspection / Receiving Remarks")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-id"]
        verbose_name = "Goods Receipt"
        verbose_name_plural = "Goods Receipts"

    def __str__(self):
        return f"{self.grn_number} - {self.vendor_name} ({self.qc_status})"

    @property
    def total_received_quantity(self):
        return sum(item.received_quantity for item in self.items.all())

    @property
    def total_accepted_quantity(self):
        return sum(item.accepted_quantity for item in self.items.all())

    @property
    def total_ordered_quantity(self):
        return sum(item.ordered_quantity for item in self.items.all())

    @property
    def total_rejected_quantity(self):
        return sum(item.rejected_quantity for item in self.items.all())


class GoodsReceiptItem(models.Model):
    goods_receipt = models.ForeignKey(
        GoodsReceipt,
        on_delete=models.CASCADE,
        related_name="items",
        verbose_name="Goods Receipt",
    )
    product_name = models.CharField(max_length=150, verbose_name="Product Name")
    ordered_quantity = models.PositiveIntegerField(default=1, verbose_name="Ordered Qty")
    received_quantity = models.PositiveIntegerField(default=1, verbose_name="Received Qty")
    accepted_quantity = models.PositiveIntegerField(default=1, verbose_name="Accepted Qty")
    rejected_quantity = models.PositiveIntegerField(default=0, verbose_name="Rejected Qty")
    condition = models.CharField(max_length=80, default="Good / Passed QC", verbose_name="Condition")

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.product_name} (Recv: {self.received_quantity}/{self.ordered_quantity})"


class SupplierInvoice(models.Model):
    invoice_number = models.CharField(
        max_length=40,
        unique=True,
        verbose_name="Invoice Number",
        help_text="e.g. INV-2026-8910",
    )
    purchase_order = models.ForeignKey(
        PurchaseOrder,
        on_delete=models.SET_NULL,
        related_name="invoices",
        null=True,
        blank=True,
        verbose_name="Purchase Order",
    )
    vendor_name = models.CharField(max_length=150, verbose_name="Supplier Name")
    invoice_date = models.DateField(verbose_name="Invoice Date")
    due_date = models.DateField(verbose_name="Payment Due Date")
    payment_terms = models.CharField(max_length=50, default="Net 30", verbose_name="Payment Terms")
    quantity = models.PositiveIntegerField(
        default=1,
        verbose_name="Invoiced Quantity",
        help_text="Total number of items / units billed on this invoice",
    )
    invoice_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Invoice Subtotal ($)")
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Tax / VAT ($)")
    total_payable = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Total Payable ($)")
    payment_status = models.CharField(
        max_length=30,
        choices=[("Pending", "Pending Approval"), ("Approved", "Approved for Payment"), ("Paid", "Paid"), ("Disputed", "Disputed")],
        default="Pending",
        verbose_name="Payment Status",
    )
    invoice_file = models.FileField(upload_to="invoices/", blank=True, null=True, verbose_name="Supplier Invoice Document")
    invoice_file_name = models.CharField(max_length=255, blank=True, default="", verbose_name="Attachment Name")
    notes = models.TextField(blank=True, null=True, verbose_name="Billing Notes")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-id"]
        verbose_name = "Supplier Invoice"
        verbose_name_plural = "Supplier Invoices"

    def __str__(self):
        return f"{self.invoice_number} - {self.vendor_name} (${self.total_payable})"


class VendorPayment(models.Model):
    payment_number = models.CharField(
        max_length=30,
        unique=True,
        verbose_name="Payment Number",
        help_text="e.g. PAY-2026-001",
    )
    purchase_order = models.ForeignKey(
        PurchaseOrder,
        on_delete=models.CASCADE,
        related_name="payments",
        null=True,
        blank=True,
        verbose_name="Purchase Order",
    )
    procurement_po = models.ForeignKey(
        "ProcurementPO",
        on_delete=models.CASCADE,
        related_name="proc_payments",
        null=True,
        blank=True,
        verbose_name="Procurement Purchase Order",
    )
    procurement_invoice = models.ForeignKey(
        "ProcurementInvoice",
        on_delete=models.SET_NULL,
        related_name="proc_payments",
        null=True,
        blank=True,
        verbose_name="Procurement Invoice",
    )
    supplier_invoice = models.ForeignKey(
        SupplierInvoice,
        on_delete=models.SET_NULL,
        related_name="payments",
        null=True,
        blank=True,
        verbose_name="Supplier Invoice",
    )
    vendor_name = models.CharField(max_length=150, verbose_name="Supplier Company")
    payment_date = models.DateField(verbose_name="Payment Date")
    amount_paid = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        verbose_name="Amount Paid ($)",
    )
    payment_type = models.CharField(
        max_length=30,
        choices=[("Full", "Full Payment (100%)"), ("Half", "Half Payment (50%)"), ("Partial", "Custom Partial Payment")],
        default="Full",
        verbose_name="Payment Type",
    )
    payment_method = models.CharField(
        max_length=50,
        choices=[
            ("Bank Wire", "Bank Wire / NEFT / RTGS"),
            ("ACH Transfer", "ACH Transfer"),
            ("Corporate Card", "Corporate Card"),
            ("Check", "Company Check"),
            ("Cash", "Cash"),
        ],
        default="Bank Wire",
        verbose_name="Payment Method",
    )
    reference_number = models.CharField(max_length=80, blank=True, verbose_name="Transaction / Check Ref")
    notes = models.TextField(blank=True, null=True, verbose_name="Payment Notes")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-id"]
        verbose_name = "Vendor Payment"
        verbose_name_plural = "Vendor Payments"

    def __str__(self):
        return f"{self.payment_number} - {self.vendor_name} (${self.amount_paid})"


# =============================================================================
# PROCUREMENT MANAGEMENT MODULE (13-STEP BUSINESS PROCESS FLOWCHART)
# =============================================================================

class ProcurementVendor(models.Model):
    vendor_code = models.CharField(max_length=30, unique=True, verbose_name="Vendor Code")
    name = models.CharField(max_length=150, verbose_name="Vendor / Company Name")
    contact_person = models.CharField(max_length=100, blank=True, verbose_name="Contact Person")
    email = models.EmailField(verbose_name="Official Email")
    phone = models.CharField(max_length=40, blank=True, verbose_name="Phone Number")
    tax_id = models.CharField(max_length=60, blank=True, verbose_name="Tax / GST ID")
    category = models.CharField(max_length=80, default="Hardware & Compute", verbose_name="Category")
    address = models.TextField(blank=True, verbose_name="Registered Address")
    is_approved = models.BooleanField(default=True, verbose_name="Approved Vendor")
    vetting_status = models.CharField(
        max_length=30,
        choices=[("Pending", "Pending Vetting"), ("Vetted", "Vetted & Verified"), ("Failed", "Failed Vetting"), ("Suspended", "Suspended")],
        default="Vetted",
        verbose_name="Vetting Status"
    )
    rating = models.DecimalField(max_digits=3, decimal_places=1, default=4.5, verbose_name="Historical Rating (1-5)")
    bank_account_last4 = models.CharField(max_length=12, blank=True, default="", verbose_name="Bank Account Last 4")
    bank_details_verified = models.BooleanField(default=True, verbose_name="Banking Details Verified")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "Procurement Vendor"
        verbose_name_plural = "Procurement Vendors"

    def __str__(self):
        return f"{self.vendor_code} - {self.name}"


class VendorDocument(models.Model):
    vendor = models.ForeignKey(ProcurementVendor, on_delete=models.CASCADE, related_name="documents")
    doc_type = models.CharField(
        max_length=60,
        choices=[
            ("Vendor Registration", "Vendor Registration Form"),
            ("Tax Registration", "Tax Registration / GST / W-9"),
            ("Security Questionnaire", "Security & Data Protection Questionnaire"),
            ("Financial Statement", "Audited Financial Statement"),
            ("NDA", "Non-Disclosure Agreement (NDA)"),
            ("Service Agreement", "Master Service Agreement / Contract"),
            ("Certificate", "ISO / Compliance Certificate"),
        ],
        verbose_name="Document Type"
    )
    document_name = models.CharField(max_length=200, verbose_name="Document Name")
    file_path = models.CharField(max_length=255, blank=True, verbose_name="File Reference / URL")
    is_verified = models.BooleanField(default=True, verbose_name="Verified")
    verified_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-uploaded_at"]


class PurchaseRequisition(models.Model):
    REQUISITION_STATUS_CHOICES = [
        ("Draft", "Draft"),
        ("Pending HOD Approval", "Pending HOD Approval"),
        ("Clarification Required", "Clarification Required"),
        ("HOD Rejected", "HOD Rejected"),
        ("HOD Approved", "HOD Approved (Pending Officer Assignment)"),
        ("Officer Assigned", "Officer Assigned (Ready for RFQ)"),
        ("RFQ Sent", "RFQ Sent to Vendors"),
        ("Quotations Received", "Quotations Received"),
        ("Technical Evaluation Pending", "Technical Evaluation Pending"),
        ("Technical Clarification", "Technical Clarification Required"),
        ("Commercial Evaluation Pending", "Commercial Evaluation Pending"),
        ("Commercial Clarification", "Commercial Clarification Required"),
        ("Comparative Statement Pending", "Comparative Statement Pending"),
        ("Procurement Approval Pending", "Procurement Head Approval Pending"),
        ("Procurement Rejected", "Procurement Approval Rejected"),
        ("Final HOD Approval Pending", "Final HOD Vendor Approval Pending"),
        ("Final HOD Rejected", "Final HOD Vendor Rejected"),
        ("Final HOD Clarification", "Final HOD Clarification Required"),
        ("Ready for PO", "Final HOD Approved (Ready for PO)"),
        ("PO Issued", "Purchase Order Issued"),
        ("Partially Received", "Partially Received"),
        ("Delivery Disputed", "Delivery Disputed / Inspection Hold"),
        ("Goods Received", "Goods Received & Stock Updated"),
        ("Invoice Exception", "Supplier Invoice Exception / On Hold"),
        ("Process Complete", "Procurement Process Complete"),
        ("Pending Budget Check", "Step 1: Requisition Raised (Pending Budget)"),
        ("Revision Required", "Budget Rejected (Revision Required)"),
        ("Pending Dept Approval", "Step 2: Budget Approved (Pending Dept Head)"),
        ("Dept Rejected", "Dept Head Rejected"),
        ("RFQ In Progress", "Step 3: Dept Approved (Requesting Quotes)"),
        ("Vendor Selected", "Step 5: Quotes Compared & Vendor Picked"),
        ("Vendor Vetting Failed", "Vendor Vetting Failed (Re-select Vendor)"),
        ("Vendor Vetted", "Step 6: Vendor Vetted & Verified"),
        ("Contract Signed", "Step 7: Contract Reviewed & Signed"),
        ("Delivery Pending", "Awaiting Delivery"),
        ("Delivery Accepted", "Step 9: Delivery Received & Accepted"),
        ("Invoice Query Raised", "Invoice Mismatch (Query Raised)"),
        ("3-Way Match Verified", "Step 10: 3-Way Match Verified"),
        ("Payment Approved", "Step 11: Payment Approved"),
        ("Paid", "Step 11: Invoice Paid"),
        ("Recorded in Books", "Step 12: Recorded in Books & Registers"),
        ("Completed", "Step 13: Completed (Performance Reviewed)"),
    ]

    requisition_id = models.CharField(max_length=30, unique=True, verbose_name="Requisition ID")
    title = models.CharField(max_length=200, verbose_name="Title / Item Name")
    requester_name = models.CharField(max_length=100, verbose_name="Requester Name")
    requester_user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="requisitions")
    department = models.CharField(max_length=60, default="Engineering", verbose_name="Department")
    cost_centre = models.CharField(max_length=40, default="CC-ENG-101", verbose_name="Cost Centre Code")
    requisition_date = models.DateField(null=True, blank=True, verbose_name="Requisition Date")
    reason_for_purchase = models.TextField(blank=True, default="", verbose_name="Reason for Purchase")
    business_justification = models.TextField(blank=True, default="", verbose_name="Business Justification")
    required_delivery_date = models.DateField(verbose_name="Required Delivery Date")
    estimated_total_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Estimated Cost (INR)")
    specification_notes = models.TextField(blank=True, verbose_name="Product / Service Specifications")
    current_step = models.PositiveSmallIntegerField(default=1, verbose_name="Current Step (1-14)")
    status = models.CharField(max_length=50, choices=REQUISITION_STATUS_CHOICES, default="Draft", verbose_name="Workflow Status")
    urgency = models.CharField(max_length=20, choices=[("Low", "Low"), ("Standard", "Standard"), ("High", "High"), ("Urgent", "Urgent"), ("Critical", "Critical")], default="Standard")
    is_emergency = models.BooleanField(default=False, verbose_name="Emergency Purchase")
    selected_vendor = models.ForeignKey(ProcurementVendor, on_delete=models.SET_NULL, null=True, blank=True, related_name="awarded_requisitions")
    assigned_officer = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_requisitions")
    assignment_status = models.CharField(max_length=30, default="Unassigned", choices=[("Unassigned", "Unassigned"), ("Assigned", "Assigned"), ("Reassigned", "Reassigned"), ("Completed", "Completed")])
    hod_approval_status = models.CharField(max_length=30, default="Pending", choices=[("Pending", "Pending"), ("Approved", "Approved"), ("Rejected", "Rejected"), ("Clarification", "Clarification Requested")])
    hod_decision_date = models.DateTimeField(null=True, blank=True)
    hod_remarks = models.TextField(blank=True)
    hod_user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="hod_approved_requisitions")
    procurement_approval_status = models.CharField(max_length=30, default="Pending", choices=[("Pending", "Pending"), ("Approved", "Approved"), ("Rejected", "Rejected"), ("Clarification", "Clarification Requested"), ("Revised CS Requested", "Revised CS Requested")])
    procurement_approval_date = models.DateTimeField(null=True, blank=True)
    procurement_head_remarks = models.TextField(blank=True)
    procurement_head_user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="proc_head_approved_requisitions")
    final_hod_approval_status = models.CharField(max_length=30, default="Pending", choices=[("Pending", "Pending"), ("Approved", "Approved"), ("Rejected", "Rejected"), ("Clarification", "Clarification Requested")])
    final_hod_decision_date = models.DateTimeField(null=True, blank=True)
    final_hod_remarks = models.TextField(blank=True)
    final_hod_user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="final_hod_approved_requisitions")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-id"]
        verbose_name = "Purchase Requisition"
        verbose_name_plural = "Purchase Requisitions"

    def __str__(self):
        return f"{self.requisition_id} - {self.title} (INR {self.estimated_total_cost})"


class RequisitionItem(models.Model):
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, related_name="items")
    item_name = models.CharField(max_length=180, verbose_name="Item / Service Name")
    category = models.CharField(max_length=80, default="Hardware", verbose_name="Category")
    quantity = models.PositiveIntegerField(default=1, verbose_name="Quantity")
    unit_measure = models.CharField(max_length=20, default="Units", verbose_name="Unit of Measure")
    estimated_unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Est. Unit Price ($)")
    estimated_total = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Est. Total ($)")
    specifications = models.TextField(blank=True, verbose_name="Technical Specs")

    class Meta:
        ordering = ["id"]


# STEP 2 (Legacy Compat): Check Budget
class BudgetVerification(models.Model):
    requisition = models.OneToOneField(PurchaseRequisition, on_delete=models.CASCADE, related_name="budget_verification")
    cost_centre = models.CharField(max_length=40, verbose_name="Cost Centre")
    allocated_budget = models.DecimalField(max_digits=12, decimal_places=2, default=50000.00, verbose_name="Allocated Budget ($)")
    committed_spend = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Committed Spend ($)")
    available_balance = models.DecimalField(max_digits=12, decimal_places=2, default=50000.00, verbose_name="Available Balance ($)")
    decision = models.CharField(max_length=30, choices=[("Approved", "Approved (Sufficient Budget)"), ("Rejected", "Rejected (Insufficient Budget)")], default="Approved")
    is_approved = models.BooleanField(default=True)
    rejection_reason = models.TextField(blank=True, verbose_name="Rejection / Revision Notes")
    verified_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    verification_date = models.DateField(auto_now_add=True)
    budget_report_ref = models.CharField(max_length=80, default="FIN-BUD-Q4-2026", verbose_name="Budget Report Ref")


# MODULE 2: Department Head (HOD) Approval
class DepartmentApproval(models.Model):
    requisition = models.OneToOneField(PurchaseRequisition, on_delete=models.CASCADE, related_name="dept_approval")
    department_head = models.CharField(max_length=100, verbose_name="Department Head Name")
    approval_limit = models.DecimalField(max_digits=12, decimal_places=2, default=100000.00, verbose_name="Delegated Approval Limit ($)")
    is_within_limit = models.BooleanField(default=True)
    decision = models.CharField(max_length=30, choices=[("Approved", "Approved"), ("Rejected", "Rejected (Terminate)")], default="Approved")
    is_approved = models.BooleanField(default=True)
    comments = models.TextField(blank=True, verbose_name="Approval Comments")
    signed_record_ref = models.CharField(max_length=80, default="DHA-APPRV-SIGN-001", verbose_name="Signed Approval Record Ref")
    approved_at = models.DateTimeField(auto_now_add=True)


# MODULE 4: Request Vendor Quotes (RFQ)
class RFQ(models.Model):
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, related_name="rfqs")
    rfq_number = models.CharField(max_length=30, unique=True, verbose_name="RFQ Number")
    solicitation_type = models.CharField(
        max_length=20,
        choices=[
            ("RFQ", "Request for Quotation (RFQ)"),
            ("RFP", "Request for Proposal (RFP)"),
            ("RFB", "Request for Bid (RFB)"),
            ("DIRECT", "Direct Approved Vendor"),
        ],
        default="RFQ",
        verbose_name="Solicitation Method",
    )
    title = models.CharField(max_length=200, verbose_name="RFQ Title")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_rfqs")
    specifications = models.TextField(verbose_name="Item Specifications & SOW")
    delivery_requirements = models.TextField(verbose_name="Delivery Location & Schedule Requirements")
    delivery_location = models.CharField(max_length=200, blank=True, default="Main Corporate Facility, Sector 12, Cyber City")
    warranty_requirements = models.CharField(max_length=150, blank=True, default="24 Months Comprehensive On-site Warranty")
    delivery_terms = models.CharField(max_length=150, blank=True, default="DDP Destination with unloading & inspection")
    payment_terms_requested = models.CharField(max_length=150, default="Net 30 Days", verbose_name="Requested Payment Terms")
    submission_deadline = models.DateField(verbose_name="Quotation Submission Deadline")
    required_delivery_date = models.DateField(null=True, blank=True, verbose_name="Required Delivery Date")
    allow_late_submission = models.BooleanField(default=False, verbose_name="Allow Late Quotation Submission")
    late_submission_approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="late_rfq_overrides")
    late_submission_reason = models.TextField(blank=True, default="")
    technical_requirements = models.TextField(blank=True, verbose_name="Technical Specifications & Compliance")
    additional_instructions = models.TextField(blank=True, verbose_name="Additional Instructions for Vendors")
    status = models.CharField(
        max_length=30,
        choices=[("Open", "Open / Accepting Quotes"), ("Closed", "Closed / Evaluating"), ("Awarded", "Awarded")],
        default="Open"
    )
    rfq_status = models.CharField(
        max_length=30,
        choices=[
            ("Draft", "Draft"),
            ("Ready for Dispatch", "Ready for Dispatch"),
            ("Sent", "Sent / Dispatched"),
            ("Awaiting Response", "Awaiting Response"),
            ("Partially Received", "Partially Received"),
            ("Responses Completed", "Responses Completed"),
            ("Closed", "Closed"),
            ("Cancelled", "Cancelled"),
        ],
        default="Draft",
        verbose_name="RFQ Dispatch Status"
    )
    dispatched_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Request For Quotation"
        verbose_name_plural = "Requests For Quotation"

    def __str__(self):
        return f"{self.rfq_number} - {self.title} ({self.rfq_status})"


class RFQVendor(models.Model):
    rfq = models.ForeignKey(RFQ, on_delete=models.CASCADE, related_name="invited_vendors")
    vendor = models.ForeignKey(ProcurementVendor, on_delete=models.CASCADE, related_name="rfq_invitations")
    invitation_status = models.CharField(
        max_length=30,
        default="Invited",
        choices=[
            ("Invited", "Invited"),
            ("Sent", "Sent / Dispatched"),
            ("Acknowledged", "Acknowledged"),
            ("Declined", "Declined"),
            ("Quoted", "Quotation Submitted"),
        ]
    )
    dispatched_at = models.DateTimeField(null=True, blank=True)
    response_status = models.CharField(max_length=40, default="Awaiting Response")
    invitation_notes = models.TextField(blank=True)

    class Meta:
        unique_together = ("rfq", "vendor")
        ordering = ["id"]

    def __str__(self):
        return f"RFQ {self.rfq.rfq_number} -> {self.vendor.name} ({self.invitation_status})"


# MODULE 4, 5, 6: Vendor Quotations
class VendorQuotation(models.Model):
    TECH_STATUS_CHOICES = [
        ("Pending", "Pending Technical Evaluation"),
        ("Technically Accepted", "Technically Accepted"),
        ("Technically Rejected", "Technically Rejected"),
        ("Clarification Required", "Clarification Required"),
    ]
    COMM_STATUS_CHOICES = [
        ("Pending", "Pending Commercial Evaluation"),
        ("Commercially Accepted", "Commercially Accepted"),
        ("Commercially Rejected", "Commercially Rejected"),
        ("Clarification Required", "Clarification Required"),
    ]
    rfq = models.ForeignKey(RFQ, on_delete=models.CASCADE, related_name="quotations")
    vendor = models.ForeignKey(ProcurementVendor, on_delete=models.CASCADE, related_name="quotations")
    quote_number = models.CharField(max_length=50, verbose_name="Vendor Quote #")
    quotation_date = models.DateField(null=True, blank=True, verbose_name="Quotation Date")
    quotation_file = models.FileField(upload_to="quotations/", null=True, blank=True, verbose_name="Quotation PDF File")
    offered_specifications = models.TextField(blank=True, default="", verbose_name="Offered Specifications")
    brand_model = models.CharField(max_length=150, blank=True, default="", verbose_name="Offered Brand / Model")
    certifications = models.CharField(max_length=180, blank=True, default="ISO 9001 / OEM Authorized", verbose_name="Certifications")
    quoted_quantity = models.PositiveIntegerField(default=1, verbose_name="Quoted Quantity")
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Unit Price (INR)")
    gross_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Gross Amount (INR)")
    total_quote_price = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Total Quoted Price (INR)")
    gst_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=18.00, verbose_name="GST (%)")
    gst_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="GST Amount (INR)")
    other_taxes = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Other Taxes (INR)")
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Discount Amount (INR)")
    delivery_charges = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Delivery / Freight Charges (INR)")
    installation_charges = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Installation Charges (INR)")
    other_charges = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Other Additional Charges (INR)")
    total_landed_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Total Landed Cost (INR)")
    valid_until = models.DateField(null=True, blank=True, verbose_name="Quotation Valid Until")
    delivery_lead_time_days = models.PositiveIntegerField(default=14, verbose_name="Delivery Lead Time (Days)")
    warranty_months = models.PositiveIntegerField(default=24, verbose_name="Warranty Period (Months)")
    payment_terms = models.CharField(max_length=100, default="Net 30 Days", verbose_name="Payment Terms")
    quality_compliance_rating = models.CharField(max_length=60, default="A (Fully Compliant)", verbose_name="Quality Grade")
    support_sla = models.CharField(max_length=120, default="24/7 Enterprise SLA with 4-hr response", verbose_name="Support SLA")
    quote_doc_name = models.CharField(max_length=200, blank=True, verbose_name="Uploaded Quote File")
    attached_pdf_name = models.CharField(max_length=200, blank=True, verbose_name="Quotation PDF Ref")
    technical_status = models.CharField(max_length=35, choices=TECH_STATUS_CHOICES, default="Pending")
    commercial_status = models.CharField(max_length=35, choices=COMM_STATUS_CHOICES, default="Pending")
    is_selected = models.BooleanField(default=False, verbose_name="Selected Vendor Offer")
    selection_justification = models.TextField(blank=True, verbose_name="Selection Justification")
    submitted_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="uploaded_quotations")
    submitted_date = models.DateField(auto_now_add=True)


class VendorQuotationItem(models.Model):
    quotation = models.ForeignKey(VendorQuotation, on_delete=models.CASCADE, related_name="line_items")
    requisition_item = models.ForeignKey(RequisitionItem, on_delete=models.SET_NULL, null=True, blank=True)
    item_name = models.CharField(max_length=180)
    offered_specifications = models.TextField(blank=True, default="")
    brand_model = models.CharField(max_length=120, blank=True, default="")
    quantity = models.PositiveIntegerField(default=1)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    tax_percent = models.DecimalField(max_digits=5, decimal_places=2, default=18.00)
    line_total = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)

    class Meta:
        ordering = ["id"]


class QuotationCorrectionHistory(models.Model):
    quotation = models.ForeignKey(VendorQuotation, on_delete=models.CASCADE, related_name="correction_history")
    field_changed = models.CharField(max_length=80)
    old_value = models.TextField()
    new_value = models.TextField()
    reason = models.TextField()
    corrected_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    corrected_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-corrected_at"]


# MODULE 5: Technical Evaluation (Requester)
class TechnicalEvaluation(models.Model):
    DECISION_CHOICES = [
        ("Technically Accepted", "Technically Accepted"),
        ("Technically Rejected", "Technically Rejected"),
        ("Clarification Required", "Clarification Required"),
    ]
    quotation = models.OneToOneField(VendorQuotation, on_delete=models.CASCADE, related_name="technical_evaluation")
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, related_name="technical_evaluations")
    evaluated_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="technical_evaluations")
    spec_compliance = models.CharField(max_length=40, default="Compliant")
    quality_rating = models.CharField(max_length=40, default="High / Meets Standard")
    brand_model_verified = models.BooleanField(default=True)
    performance_rating = models.CharField(max_length=40, default="Meets SLA")
    warranty_compliance = models.BooleanField(default=True)
    certifications_verified = models.BooleanField(default=True)
    other_requirements_met = models.BooleanField(default=True)
    decision = models.CharField(max_length=35, choices=DECISION_CHOICES, default="Technically Accepted")
    remarks = models.TextField(verbose_name="Technical Evaluation Remarks")
    is_reevaluation = models.BooleanField(default=False)
    evaluated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-evaluated_at"]


# MODULE 6: Commercial Evaluation (Accountant)
class CommercialEvaluation(models.Model):
    DECISION_CHOICES = [
        ("Commercially Accepted", "Commercially Accepted"),
        ("Commercially Rejected", "Commercially Rejected"),
        ("Clarification Required", "Clarification Required"),
    ]
    quotation = models.OneToOneField(VendorQuotation, on_delete=models.CASCADE, related_name="commercial_evaluation")
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, related_name="commercial_evaluations")
    evaluated_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="commercial_evaluations")
    basic_price = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    quantity = models.PositiveIntegerField(default=1)
    gross_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    gst_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    other_taxes = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    freight_charges = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    installation_charges = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    other_charges = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    final_landed_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    calculations_verified = models.BooleanField(default=True)
    payment_terms_acceptable = models.BooleanField(default=True)
    delivery_period_acceptable = models.BooleanField(default=True)
    warranty_terms_acceptable = models.BooleanField(default=True)
    decision = models.CharField(max_length=35, choices=DECISION_CHOICES, default="Commercially Accepted")
    remarks = models.TextField(verbose_name="Commercial Evaluation Remarks")
    evaluated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-evaluated_at"]


# MODULE 7, 8, 9: Comparative Statement (CS)
class ComparativeStatement(models.Model):
    APPROVAL_STATUS_CHOICES = [
        ("Pending", "Pending Approval"),
        ("Approved", "Approved"),
        ("Rejected", "Rejected"),
        ("Clarification", "Clarification Requested"),
        ("Revised Requested", "Revised Comparative Statement Requested"),
    ]
    cs_number = models.CharField(max_length=40, unique=True, verbose_name="CS Number")
    requisition = models.OneToOneField(PurchaseRequisition, on_delete=models.CASCADE, related_name="comparative_statement")
    rfq = models.ForeignKey(RFQ, on_delete=models.CASCADE, related_name="comparative_statements")
    recommended_vendor = models.ForeignKey(ProcurementVendor, on_delete=models.SET_NULL, null=True, blank=True, related_name="recommended_statements")
    recommended_quotation = models.ForeignKey(VendorQuotation, on_delete=models.SET_NULL, null=True, blank=True, related_name="recommended_statements")
    lowest_landed_vendor = models.ForeignKey(ProcurementVendor, on_delete=models.SET_NULL, null=True, blank=True, related_name="lowest_statements")
    lowest_landed_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    recommended_landed_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    selection_justification = models.TextField(verbose_name="Vendor Selection Justification")
    comparison_notes = models.TextField(blank=True, default="")
    prepared_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="prepared_cs")
    prepared_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    procurement_head_status = models.CharField(max_length=30, choices=APPROVAL_STATUS_CHOICES, default="Pending")
    procurement_head_user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="proc_head_cs_decisions")
    procurement_head_remarks = models.TextField(blank=True, default="")
    procurement_head_decided_at = models.DateTimeField(null=True, blank=True)
    final_hod_status = models.CharField(max_length=30, choices=APPROVAL_STATUS_CHOICES, default="Pending")
    final_hod_user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="final_hod_cs_decisions")
    final_hod_remarks = models.TextField(blank=True, default="")
    final_hod_decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-prepared_at"]

    def __str__(self):
        return f"{self.cs_number} ({self.requisition.requisition_id})"


# Legacy Compat: Quotation Comparison Summary
class QuotationComparison(models.Model):
    rfq = models.OneToOneField(RFQ, on_delete=models.CASCADE, related_name="comparison_summary")
    winning_vendor = models.ForeignKey(ProcurementVendor, on_delete=models.SET_NULL, null=True, blank=True)
    comparison_notes = models.TextField(verbose_name="Comparative Analysis Summary")
    vendor_selection_note = models.TextField(verbose_name="Vendor Selection Note (Best on Price, Quality, Delivery)")
    evaluated_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    evaluated_at = models.DateTimeField(auto_now_add=True)


# Legacy Compat: Vet the Vendor
class VendorVerification(models.Model):
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, related_name="vendor_verifications")
    vendor = models.ForeignKey(ProcurementVendor, on_delete=models.CASCADE, related_name="verifications")
    registration_verified = models.BooleanField(default=True, verbose_name="Legal Registration Verified")
    tax_compliance_verified = models.BooleanField(default=True, verbose_name="Tax / GST Registration Verified")
    financial_soundness_verified = models.BooleanField(default=True, verbose_name="Financial Solvency & Credit Verified")
    security_questionnaire_cleared = models.BooleanField(default=True, verbose_name="Security & Cyber Vetting Cleared")
    decision = models.CharField(max_length=30, choices=[("Approved", "Approved (Proceed to Contract)"), ("Failed", "Failed (Return to Step 4)")], default="Approved")
    is_cleared = models.BooleanField(default=True)
    verification_notes = models.TextField(blank=True, verbose_name="Audit Notes / Failure Reason")
    vetted_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    vetted_at = models.DateTimeField(auto_now_add=True)


# Legacy Compat: Review and Sign Contract
class VendorContract(models.Model):
    requisition = models.OneToOneField(PurchaseRequisition, on_delete=models.CASCADE, related_name="contract")
    vendor = models.ForeignKey(ProcurementVendor, on_delete=models.CASCADE, related_name="contracts")
    contract_number = models.CharField(max_length=50, unique=True, verbose_name="Contract Number")
    title = models.CharField(max_length=200, verbose_name="Contract Agreement Title")
    liability_terms_approved = models.BooleanField(default=True, verbose_name="Liability Terms Vetted")
    data_protection_approved = models.BooleanField(default=True, verbose_name="Data Protection & GDPR Safe")
    exit_clauses_approved = models.BooleanField(default=True, verbose_name="Termination & Exit Clauses Safe")
    nda_signed = models.BooleanField(default=True, verbose_name="NDA Executed")
    legal_officer_name = models.CharField(max_length=100, default="Sarah Jenkins, Senior Legal Counsel")
    authorized_signatory_name = models.CharField(max_length=100, default="David Vance, VP Procurement")
    contract_document_name = models.CharField(max_length=150, default="Master_Procurement_Agreement_Signed.pdf")
    nda_document_name = models.CharField(max_length=150, default="Mutual_NDA_Countersigned.pdf")
    legal_comments = models.TextField(blank=True, verbose_name="Legal Department Notes")
    signed_date = models.DateField(auto_now_add=True)


# MODULE 10: Issue Purchase Order (PO)
class ProcurementPO(models.Model):
    STATUS_CHOICES = [
        ("Draft", "Draft"),
        ("Approved", "Approved"),
        ("Issued", "Issued & Sent to Vendor"),
        ("Partially Fulfilled", "Partially Fulfilled"),
        ("Fulfilled", "Fulfilled"),
        ("Completed", "Completed & Paid"),
        ("Cancelled", "Cancelled"),
    ]
    requisition = models.OneToOneField(PurchaseRequisition, on_delete=models.CASCADE, related_name="procurement_po")
    po_number = models.CharField(max_length=40, unique=True, verbose_name="Procurement PO #")
    vendor = models.ForeignKey(ProcurementVendor, on_delete=models.CASCADE, related_name="procurement_pos")
    approved_quotation = models.ForeignKey(VendorQuotation, on_delete=models.SET_NULL, null=True, blank=True, related_name="generated_pos")
    issue_date = models.DateField(verbose_name="Issue Date")
    delivery_due_date = models.DateField(verbose_name="Agreed Delivery Date")
    delivery_schedule = models.CharField(max_length=160, blank=True, default="Within agreed lead time")
    payment_terms = models.CharField(max_length=100, default="Net 30 Days", verbose_name="Payment Terms")
    warranty_terms = models.CharField(max_length=150, blank=True, default="24 Months OEM Warranty")
    subtotal_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Subtotal (INR)")
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Discount (INR)")
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=18.00, verbose_name="GST Rate (%)")
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="GST Amount (INR)")
    additional_charges = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Freight & Additional Charges (INR)")
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, verbose_name="Total Net Amount (INR)")
    authorized_by = models.CharField(max_length=100, default="Authorised Signatory")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_proc_pos")
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_proc_pos")
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default="Draft")
    shipping_address = models.TextField(default="Adhoc Enterprise Corp, Receiving Dock A, Tech Park, Bengaluru 560066")
    billing_address = models.TextField(default="Adhoc Enterprise Corp Accounts Payable, Tech Park, Bengaluru 560066")
    terms_and_conditions = models.TextField(blank=True, default="1. Quote PO number on all delivery challans and invoices.\n2. Goods subject to quality inspection upon receipt.\n3. Payment processed only after 3-way matching.")
    notes = models.TextField(blank=True)
    supplier_confirmed = models.BooleanField(default=False)
    supplier_confirmed_at = models.DateTimeField(null=True, blank=True)
    supplier_confirmation_ref = models.CharField(max_length=120, blank=True, default="")
    supplier_confirmation_notes = models.TextField(blank=True, default="")
    amendment_notes = models.TextField(blank=True, default="")
    shipment_status = models.CharField(max_length=40, default="Awaiting Shipment")
    dispatch_tracking = models.CharField(max_length=140, blank=True, default="")
    fulfilled_at = models.DateTimeField(null=True, blank=True)
    issued_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ProcurementPOItem(models.Model):
    procurement_po = models.ForeignKey(ProcurementPO, on_delete=models.CASCADE, related_name="po_items")
    item_name = models.CharField(max_length=180)
    category = models.CharField(max_length=80, default="Hardware")
    specifications = models.TextField(blank=True, default="")
    quantity = models.PositiveIntegerField(default=1)
    unit_measure = models.CharField(max_length=30, default="Units")
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    gst_rate = models.DecimalField(max_digits=5, decimal_places=2, default=18.00)
    gst_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    line_total = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)

    class Meta:
        ordering = ["id"]


# MODULE 11: Receive and Check Delivery (GRN) + Automatic Stock Update
class ProcurementGRN(models.Model):
    INSPECTION_STATUS_CHOICES = [
        ("Pending Inspection", "Pending Inspection"),
        ("Confirmed", "Confirmed / Accepted"),
        ("Partially Accepted", "Partially Accepted"),
        ("Disputed", "Disputed / Rejected"),
    ]
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, related_name="procurement_grns")
    procurement_po = models.ForeignKey(ProcurementPO, on_delete=models.CASCADE, related_name="grns")
    grn_number = models.CharField(max_length=40, unique=True, verbose_name="GRN Number")
    delivery_note_ref = models.CharField(max_length=60, verbose_name="Supplier Delivery Note #")
    delivered_date = models.DateField(verbose_name="Delivery Date")
    ordered_quantity = models.PositiveIntegerField(default=1)
    received_quantity = models.PositiveIntegerField(default=1)
    accepted_quantity = models.PositiveIntegerField(default=1)
    rejected_quantity = models.PositiveIntegerField(default=0)
    damaged_quantity = models.PositiveIntegerField(default=0)
    batch_number = models.CharField(max_length=80, blank=True, default="")
    warehouse_location = models.CharField(max_length=120, default="Central Store Warehouse A")
    item_specification_verified = models.BooleanField(default=True, verbose_name="Specification Verified")
    product_condition_working = models.BooleanField(default=True, verbose_name="Condition Inspected & Working")
    inspection_status = models.CharField(max_length=35, choices=INSPECTION_STATUS_CHOICES, default="Confirmed")
    decision = models.CharField(max_length=30, choices=[("Accepted", "Accepted (Passed Inspection)"), ("Partial", "Partially Accepted"), ("Disputed", "Disputed (Return / Replace)")], default="Accepted")
    is_accepted = models.BooleanField(default=True)
    stock_updated = models.BooleanField(default=False, verbose_name="Inventory Stock Updated")
    dispute_reason = models.TextField(blank=True, verbose_name="Vendor Dispute / Return Notes")
    remarks = models.TextField(blank=True, default="")
    received_by = models.CharField(max_length=100, default="Store / Warehouse Officer")
    acceptance_signoff_ref = models.CharField(max_length=80, default="GRN-SIGN-OK-2026")
    received_by_user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="recorded_grns")
    confirmed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="confirmed_grns")
    confirmed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ProcurementGRNItem(models.Model):
    grn = models.ForeignKey(ProcurementGRN, on_delete=models.CASCADE, related_name="grn_items")
    po_item = models.ForeignKey(ProcurementPOItem, on_delete=models.SET_NULL, null=True, blank=True, related_name="grn_items")
    item_name = models.CharField(max_length=180)
    category = models.CharField(max_length=80, default="Hardware")
    unit_measure = models.CharField(max_length=30, default="Units")
    ordered_quantity = models.PositiveIntegerField(default=1)
    previously_received_quantity = models.PositiveIntegerField(default=0)
    received_quantity = models.PositiveIntegerField(default=1)
    accepted_quantity = models.PositiveIntegerField(default=1)
    rejected_quantity = models.PositiveIntegerField(default=0)
    damaged_quantity = models.PositiveIntegerField(default=0)
    batch_number = models.CharField(max_length=80, blank=True, default="")
    remarks = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        ordering = ["id"]


class StockItem(models.Model):
    item_code = models.CharField(max_length=40, unique=True)
    item_name = models.CharField(max_length=180, unique=True)
    category = models.CharField(max_length=80, default="Hardware")
    unit_measure = models.CharField(max_length=30, default="Units")
    available_quantity = models.PositiveIntegerField(default=0)
    reserved_quantity = models.PositiveIntegerField(default=0)
    last_unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    warehouse_location = models.CharField(max_length=120, default="Central Store Warehouse A")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["item_name"]


class StockTransaction(models.Model):
    TXN_TYPES = [
        ("IN_GR", "IN - Goods Receipt"),
        ("OUT_ISSUE", "OUT - Department Issue"),
        ("ADJUSTMENT", "Stock Adjustment"),
    ]
    transaction_number = models.CharField(max_length=40, unique=True)
    stock_item = models.ForeignKey(StockItem, on_delete=models.CASCADE, related_name="transactions")
    procurement_grn = models.ForeignKey(ProcurementGRN, on_delete=models.SET_NULL, null=True, blank=True, related_name="stock_transactions")
    procurement_po = models.ForeignKey(ProcurementPO, on_delete=models.SET_NULL, null=True, blank=True, related_name="stock_transactions")
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.SET_NULL, null=True, blank=True, related_name="stock_transactions")
    transaction_type = models.CharField(max_length=20, choices=TXN_TYPES, default="IN_GR")
    quantity_change = models.IntegerField(default=0)
    balance_after = models.PositiveIntegerField(default=0)
    batch_number = models.CharField(max_length=80, blank=True, default="")
    performed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    remarks = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


# MODULE 12: Supplier Invoice Entry & Three-Way Matching (Accountant)
class ProcurementInvoice(models.Model):
    MATCH_STATUS_CHOICES = [
        ("Pending", "Pending 3-Way Match"),
        ("Matched / Verified", "Matched / Verified"),
        ("Exception / On Hold", "Exception / On Hold"),
        ("Resolved", "Resolved & Verified"),
    ]
    invoice_number = models.CharField(max_length=50, unique=True)
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, related_name="procurement_invoices")
    procurement_po = models.ForeignKey(ProcurementPO, on_delete=models.CASCADE, related_name="procurement_invoices")
    procurement_grn = models.ForeignKey(ProcurementGRN, on_delete=models.SET_NULL, null=True, blank=True, related_name="procurement_invoices")
    vendor = models.ForeignKey(ProcurementVendor, on_delete=models.SET_NULL, null=True, blank=True)
    supplier_name = models.CharField(max_length=150)
    invoice_date = models.DateField()
    due_date = models.DateField()
    payment_terms = models.CharField(max_length=100, default="Net 30 Days")
    invoice_file = models.FileField(upload_to="proc_invoices/", null=True, blank=True)
    invoice_file_name = models.CharField(max_length=255, blank=True, default="")
    invoiced_quantity = models.PositiveIntegerField(default=1)
    basic_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    gst_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    additional_charges = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    total_invoice_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    match_status = models.CharField(max_length=35, choices=MATCH_STATUS_CHOICES, default="Pending")
    vendor_matches = models.BooleanField(default=False)
    item_matches = models.BooleanField(default=False)
    quantity_matches = models.BooleanField(default=False)
    unit_price_matches = models.BooleanField(default=False)
    tax_matches = models.BooleanField(default=False)
    total_matches = models.BooleanField(default=False)
    mismatch_reasons = models.TextField(blank=True, default="")
    investigation_notes = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_proc_invoices")
    verified_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="verified_proc_invoices")
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class ProcurementInvoiceItem(models.Model):
    invoice = models.ForeignKey(ProcurementInvoice, on_delete=models.CASCADE, related_name="items")
    item_name = models.CharField(max_length=180)
    quantity = models.PositiveIntegerField(default=1)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    line_total = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)

    class Meta:
        ordering = ["id"]


class ProcurementNotification(models.Model):
    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name="procurement_notifications")
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, null=True, blank=True, related_name="notifications")
    title = models.CharField(max_length=180)
    message = models.TextField()
    event_type = models.CharField(max_length=60, default="WORKFLOW")
    target_screen = models.CharField(max_length=60, default="dashboard")
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


# Legacy Compat: InvoiceMatching, PaymentApproval, AccountingEntry, AssetRegister, LicenceRegister, VendorPerformance
class InvoiceMatching(models.Model):
    requisition = models.OneToOneField(PurchaseRequisition, on_delete=models.CASCADE, related_name="invoice_matching")
    procurement_po = models.ForeignKey(ProcurementPO, on_delete=models.CASCADE, related_name="matchings")
    procurement_grn = models.ForeignKey(ProcurementGRN, on_delete=models.CASCADE, related_name="matchings")
    vendor_invoice_number = models.CharField(max_length=50, verbose_name="Vendor Invoice #")
    invoice_date = models.DateField(verbose_name="Invoice Date")
    invoice_subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    invoice_tax = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    invoice_total = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    item_description_matches = models.BooleanField(default=True, verbose_name="Item Description Matches")
    quantity_matches = models.BooleanField(default=True, verbose_name="Quantity Matches (PO == GRN == Invoice)")
    unit_price_matches = models.BooleanField(default=True, verbose_name="Unit Price Matches PO")
    tax_matches = models.BooleanField(default=True, verbose_name="Tax & Additional Charges Match")
    vendor_details_match = models.BooleanField(default=True, verbose_name="Vendor Details Match Contract")
    decision = models.CharField(max_length=30, choices=[("Verified", "Verified (All 3 Match)"), ("Mismatch", "Mismatch (Query Vendor)")], default="Verified")
    is_matched = models.BooleanField(default=True)
    discrepancy_details = models.TextField(blank=True, verbose_name="Discrepancy Query Notes")
    matched_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    verified_at = models.DateTimeField(auto_now_add=True)


class PaymentApproval(models.Model):
    requisition = models.OneToOneField(PurchaseRequisition, on_delete=models.CASCADE, related_name="payment_approval")
    invoice_matching = models.ForeignKey(InvoiceMatching, on_delete=models.CASCADE, related_name="payments")
    payment_voucher_number = models.CharField(max_length=40, unique=True, verbose_name="Payment Voucher #")
    payable_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    payment_due_date = models.DateField(verbose_name="Due Date")
    payment_terms_verified = models.BooleanField(default=True)
    status = models.CharField(
        max_length=30,
        choices=[
            ("Pending Approval", "Pending Approval"),
            ("Approved", "Approved for Payment"),
            ("Payment Scheduled", "Payment Scheduled"),
            ("Paid", "Paid & Verified"),
            ("On Hold", "On Hold"),
            ("Rejected", "Payment Rejected")
        ],
        default="Paid"
    )
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    approved_at = models.DateTimeField(auto_now_add=True)
    payment_method = models.CharField(max_length=40, default="Bank Wire / SWIFT")
    payment_reference = models.CharField(max_length=80, default="WIRE-TX-99042", verbose_name="Bank Reference / UTR")
    paid_date = models.DateField(null=True, blank=True)
    payment_proof_doc = models.CharField(max_length=150, default="Bank_Wire_Advice_Confirmed.pdf")
    finance_notes = models.TextField(blank=True)


class AccountingEntry(models.Model):
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, related_name="accounting_entries")
    journal_entry_number = models.CharField(max_length=40, unique=True, verbose_name="Journal Entry #")
    entry_date = models.DateField(verbose_name="Posting Date")
    classification = models.CharField(
        max_length=40,
        choices=[("CapEx", "Capital Asset (CapEx)"), ("OpEx", "Operational Expense (OpEx)")],
        default="CapEx",
        verbose_name="Accounting Classification"
    )
    debit_account = models.CharField(max_length=100, default="1510 - IT Computer Hardware & Compute Equipment")
    credit_account = models.CharField(max_length=100, default="2010 - Accounts Payable / Bank Clearing")
    amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    cost_centre = models.CharField(max_length=40, default="CC-ENG-101")
    narration = models.TextField(verbose_name="Journal Narration / Description")
    posted_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class AssetRegister(models.Model):
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.SET_NULL, null=True, blank=True, related_name="assets")
    asset_tag = models.CharField(max_length=40, unique=True, verbose_name="Asset Tag / ID")
    name = models.CharField(max_length=180, verbose_name="Asset Name")
    category = models.CharField(max_length=60, default="Hardware & Compute")
    serial_number = models.CharField(max_length=80, blank=True, verbose_name="Manufacturer Serial #")
    purchase_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    purchase_date = models.DateField()
    depreciation_method = models.CharField(max_length=40, default="Straight Line (36 Months)")
    useful_life_months = models.PositiveIntegerField(default=36)
    custodian = models.CharField(max_length=100, default="Elena Rostova (Engineering Lead)")
    location = models.CharField(max_length=100, default="San Jose Datacenter Rack 4B")
    status = models.CharField(max_length=30, choices=[("In Service", "In Service"), ("In Stock", "In Stock"), ("Under Maintenance", "Under Maintenance"), ("Retired", "Retired")], default="In Service")
    created_at = models.DateTimeField(auto_now_add=True)


class LicenceRegister(models.Model):
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.SET_NULL, null=True, blank=True, related_name="licences")
    license_id = models.CharField(max_length=40, unique=True, verbose_name="Licence ID")
    software_name = models.CharField(max_length=180, verbose_name="Software Name")
    publisher = models.CharField(max_length=100, default="Microsoft / GitHub")
    license_key = models.CharField(max_length=120, blank=True, verbose_name="License Key / SKU")
    license_type = models.CharField(max_length=50, default="Enterprise Cloud Subscription")
    seats_allocated = models.PositiveIntegerField(default=25)
    assigned_department = models.CharField(max_length=60, default="Engineering")
    expiry_date = models.DateField()
    annual_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    status = models.CharField(max_length=30, choices=[("Active", "Active"), ("Expiring Soon", "Expiring Soon"), ("Expired", "Expired")], default="Active")
    created_at = models.DateTimeField(auto_now_add=True)


class VendorPerformance(models.Model):
    requisition = models.OneToOneField(PurchaseRequisition, on_delete=models.CASCADE, related_name="vendor_performance")
    vendor = models.ForeignKey(ProcurementVendor, on_delete=models.CASCADE, related_name="evaluations")
    delivery_score = models.PositiveSmallIntegerField(default=5, help_text="Delivery Speed & Punctuality (1-5)")
    quality_score = models.PositiveSmallIntegerField(default=5, help_text="Product Quality & Specification Compliance (1-5)")
    reliability_score = models.PositiveSmallIntegerField(default=5, help_text="Vendor Reliability & SLA Adherence (1-5)")
    support_score = models.PositiveSmallIntegerField(default=5, help_text="Customer Support & Responsiveness (1-5)")
    overall_rating = models.DecimalField(max_digits=3, decimal_places=1, default=5.0)
    strengths = models.TextField(default="Fast delivery ahead of schedule, zero defect rate, full warranty compliance.")
    issues_reported = models.TextField(blank=True, default="None")
    future_recommendation = models.CharField(max_length=50, default="Highly Recommended for Preferred Tier")
    evaluated_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    evaluation_date = models.DateField(auto_now_add=True)


class ProcurementAuditLog(models.Model):
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, null=True, blank=True, related_name="audit_logs")
    step_number = models.PositiveSmallIntegerField(default=1)
    step_name = models.CharField(max_length=80)
    action = models.CharField(max_length=120)
    actor_name = models.CharField(max_length=100)
    actor_role = models.CharField(max_length=60)
    details = models.TextField(blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-timestamp"]


class WorkflowHistory(models.Model):
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, related_name="workflow_history")
    from_step = models.PositiveSmallIntegerField()
    to_step = models.PositiveSmallIntegerField()
    from_status = models.CharField(max_length=60)
    to_status = models.CharField(max_length=60)
    decision = models.CharField(max_length=40, default="Approved")
    comments = models.TextField(blank=True)
    actor = models.CharField(max_length=100)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-timestamp"]


class ProcurementAssignment(models.Model):
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.CASCADE, related_name="assignments")
    assigned_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_procurements")
    assigned_officer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="procurement_tasks")
    assigned_at = models.DateTimeField(auto_now_add=True)
    assignment_status = models.CharField(
        max_length=30,
        choices=[("Active", "Active"), ("Reassigned", "Reassigned"), ("Completed", "Completed")],
        default="Active"
    )
    priority = models.CharField(max_length=20, default="Standard")
    instructions = models.TextField(blank=True)
    expected_completion_date = models.DateField(null=True, blank=True)
    reassignment_reason = models.TextField(blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-assigned_at"]

    def __str__(self):
        return f"{self.requisition.requisition_id} -> {self.assigned_officer.username} ({self.assignment_status})"


class UserProfile(models.Model):
    ROLE_CHOICES = [
        ("ADMIN", "Admin"),
        ("ADMIN_LITE", "Admin Lite"),
        ("REQUESTER", "Requester"),
        ("HOD", "Head of Department (HOD)"),
        ("PROCUREMENT_HEAD", "Procurement Head"),
        ("PROCUREMENT_OFFICER", "Procurement Officer"),
        ("ACCOUNTANT", "Accountant"),
        ("STORE_USER", "Store / Goods Receipt User"),
        ("FINANCE", "Finance"),
        ("LEGAL", "Legal"),
    ]
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    role = models.CharField(max_length=40, choices=ROLE_CHOICES, default="ADMIN_LITE")
    department = models.CharField(max_length=80, blank=True, default="Administration")
    designation = models.CharField(max_length=100, blank=True, default="")
    phone = models.CharField(max_length=30, blank=True, default="")

    def __str__(self):
        return f"{self.user.username} ({self.role})"




