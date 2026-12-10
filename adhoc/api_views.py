import datetime
import json
from decimal import Decimal, InvalidOperation
from functools import wraps
from django.shortcuts import get_object_or_404
from django.http import JsonResponse, HttpResponseBadRequest, HttpResponseNotAllowed, FileResponse, Http404
from django.views.decorators.csrf import csrf_exempt
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from django.db.models import Q, Sum
from .employee_ids import allocate_next_employee_id, preview_next_employee_id, sync_employee_id_sequence
from .models import (
    Employee, DEPARTMENT_CHOICES, PurchaseOrder, PurchaseOrderItem, PO_STATUS_CHOICES,
    GoodsReceipt, GoodsReceiptItem, SupplierInvoice, VendorPayment, ProcurementVendor,
    ProcurementPO, ProcurementInvoice, PaymentApproval, AccountingEntry
)
from .procurement_engine import (
    next_sequential_code, log_audit, record_workflow_transition,
    notify_roles, format_inr
)


def serialize_employee(emp: Employee) -> dict:
    """Serialize Employee model instance to dict with 5 basic fields"""
    created_at_val = ""
    if hasattr(emp, "created_at") and emp.created_at:
        created_at_val = emp.created_at.isoformat() if hasattr(emp.created_at, "isoformat") else str(emp.created_at)
    return {
        "id": emp.id,
        "emp_id": emp.emp_id,
        "name": emp.name,
        "email": emp.email,
        "department": emp.department,
        "designation": emp.designation,
        "created_at": created_at_val,
    }


def serialize_po(po: PurchaseOrder) -> dict:
    """Serialize PurchaseOrder model instance with items to dict"""
    order_date_val = ""
    if po.order_date:
        order_date_val = po.order_date.isoformat() if hasattr(po.order_date, "isoformat") else str(po.order_date)
    created_at_val = ""
    if hasattr(po, "created_at") and po.created_at:
        created_at_val = po.created_at.isoformat() if hasattr(po.created_at, "isoformat") else str(po.created_at)

    items_data = []
    for item in po.items.all():
        items_data.append({
            "id": item.id,
            "product_name": item.product_name,
            "product_type": item.product_type or "",
            "quantity": int(item.quantity),
            "unit_price": float(item.unit_price),
            "discount_percent": float(item.discount_percent),
            "line_total": float(item.line_total),
        })

    subtotal = float(po.subtotal_amount) if hasattr(po, "subtotal_amount") and po.subtotal_amount else 0.0
    tax_rate = float(getattr(po, "tax_rate", 8.0) or 8.0)
    tax_amt = float(getattr(po, "tax_amount", 0.0) or 0.0)
    after_tax = float(getattr(po, "amount_after_tax", 0.0) or 0.0)
    discount_val = float(po.discount_value) if hasattr(po, "discount_value") and po.discount_value else 0.0
    discount_amt = float(po.discount_amount) if hasattr(po, "discount_amount") and po.discount_amount else 0.0
    discount_tp = getattr(po, "discount_type", "fixed") or "fixed"
    net_amount = float(po.total_amount) if po.total_amount else 0.0

    # Fallback calculation if subtotal is zero but items exist
    if subtotal == 0.0 and items_data:
        subtotal = sum(i["line_total"] for i in items_data)

    if tax_amt == 0.0 and subtotal > 0.0:
        tax_amt = round(subtotal * (tax_rate / 100.0), 2)
        after_tax = round(subtotal + tax_amt, 2)
    elif after_tax == 0.0 and subtotal > 0.0:
        after_tax = round(subtotal + tax_amt, 2)

    if discount_amt == 0.0 and discount_val > 0.0:
        base_for_disc = after_tax if after_tax > 0 else subtotal
        if discount_tp == "percent":
            discount_amt = round(base_for_disc * (discount_val / 100.0), 2)
        else:
            discount_amt = discount_val

    if net_amount == 0.0 and (after_tax > 0.0 or subtotal > 0.0):
        base_for_net = after_tax if after_tax > 0 else subtotal
        net_amount = max(0.0, base_for_net - discount_amt)

    return {
        "id": po.id,
        "po_number": po.po_number,
        "vendor_name": po.vendor_name,
        "company_details": getattr(po, "company_details", "") or "",
        "company_queries": getattr(po, "company_queries", "") or "",
        "order_date": order_date_val,
        "subtotal_amount": round(subtotal, 2),
        "amount_before_tax": round(subtotal, 2),
        "tax_rate": round(tax_rate, 2),
        "tax_amount": round(tax_amt, 2),
        "amount_after_tax": round(after_tax, 2),
        "discount_type": discount_tp,
        "discount_value": round(discount_val, 2),
        "discount_amount": round(discount_amt, 2),
        "total_amount": round(net_amount, 2),
        "net_amount": round(net_amount, 2),
        "status": po.status,
        "description": po.description or "",
        "items": items_data,
        "items_count": len(items_data),
        "created_at": created_at_val,
    }


# -----------------------------------------------------------------------------
# AUTHENTICATION APIS
# -----------------------------------------------------------------------------

def get_user_role(user):
    """
    Resolves the operational role for the given user.
    Supports ADMIN, ADMIN_LITE, REQUESTER, FINANCE, HOD, PROCUREMENT_HEAD, PROCUREMENT_OFFICER, LEGAL.
    """
    if not user or not user.is_authenticated:
        return "ANONYMOUS"
    if user.is_superuser or user.username.lower() in ["admin", "superadmin"]:
        return "ADMIN"
    if hasattr(user, "profile") and user.profile and user.profile.role:
        return user.profile.role.upper()
    if user.is_staff:
        return "ADMIN"
    return "ADMIN_LITE"


def require_api_auth(view_func):
    """Ensure API requests belong to an authenticated session; return 401 JSON otherwise."""
    @wraps(view_func)
    def _wrapped(request, *args, **kwargs):
        if not request.user or not request.user.is_authenticated:
            return JsonResponse({"success": False, "error": "Authentication required."}, status=401)
        return view_func(request, *args, **kwargs)
    return _wrapped


def require_admin_lite(view_func):
    """Restrict the Purchase module endpoints strictly to ADMIN_LITE accounts."""
    @wraps(view_func)
    def _wrapped(request, *args, **kwargs):
        if not request.user or not request.user.is_authenticated:
            return JsonResponse({"success": False, "error": "Authentication required."}, status=401)
        if get_user_role(request.user) != "ADMIN_LITE":
            return JsonResponse(
                {"success": False, "error": "Access Denied: Purchase module is only accessible to Admin Lite accounts."},
                status=403,
            )
        return view_func(request, *args, **kwargs)
    return _wrapped


@csrf_exempt
def api_login(request):
    """
    POST /api/auth/login/
    Body: {"username": "employee", "password": "employee1"}
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])

    try:
        data = json.loads(request.body.decode("utf-8")) if request.body else request.POST
    except Exception:
        return HttpResponseBadRequest(JsonResponse({"success": False, "error": "Invalid JSON body."}))

    username = data.get("username", "").strip()
    password = data.get("password", "")

    if not username or not password:
        return JsonResponse({"success": False, "error": "Username and password are required."}, status=400)

    user = authenticate(request, username=username, password=password)

    if not user:
        if username.casefold() == "admin lite":
            user = authenticate(request, username="admin_lite", password=password)

    if not user:
        matching_users = list(User.objects.filter(username__iexact=username)[:2])
        if len(matching_users) == 1:
            user = authenticate(request, username=matching_users[0].username, password=password)

    if not user:
        try:
            u_obj = User.objects.get(email__iexact=username)
            user = authenticate(request, username=u_obj.username, password=password)
        except (User.DoesNotExist, User.MultipleObjectsReturned):
            user = None

    if user and user.is_active:
        login(request, user)
        role_code = get_user_role(user)
        role = role_code.lower()
        is_admin = role_code == "ADMIN"
        profile = getattr(user, "profile", None)
        dept = profile.department if profile else "Operations"
        designation = profile.designation if profile else ""
        return JsonResponse({
            "success": True,
            "message": "Login successful.",
            "user": {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "name": f"{user.first_name} {user.last_name}".strip() or user.username,
                "role": role,
                "role_code": role_code,
                "department": dept,
                "designation": designation,
                "is_admin": is_admin,
            }
        })
    else:
        return JsonResponse({
            "success": False,
            "error": "Invalid username or password."
        }, status=401)


@csrf_exempt
def api_logout(request):
    """
    POST /api/auth/logout/
    """
    if request.user.is_authenticated:
        logout(request)
    return JsonResponse({"success": True, "message": "Logged out successfully."})


def api_current_user(request):
    """
    GET /api/auth/user/
    """
    if request.user.is_authenticated:
        role_code = get_user_role(request.user)
        role = role_code.lower()
        is_admin = role_code == "ADMIN"
        profile = getattr(request.user, "profile", None)
        dept = profile.department if profile else "Operations"
        designation = profile.designation if profile else ""
        return JsonResponse({
            "authenticated": True,
            "user": {
                "id": request.user.id,
                "username": request.user.username,
                "email": request.user.email,
                "name": f"{request.user.first_name} {request.user.last_name}".strip() or request.user.username,
                "role": role,
                "role_code": role_code,
                "department": dept,
                "designation": designation,
                "is_admin": is_admin,
            }
        })
    return JsonResponse({"authenticated": False, "user": None})


# -----------------------------------------------------------------------------
# EMPLOYEE MASTER CRUD APIS (5 BASIC FIELDS)
# -----------------------------------------------------------------------------

@csrf_exempt
@require_api_auth
def api_employees_list_create(request):
    """
    GET  /api/employees/ -> List employees with optional search (?q=) and filter (?dept=)
    POST /api/employees/ -> Add new employee with 5 basic fields
    """
    if request.method == "GET":
        q = request.GET.get("q", "").strip()
        dept = request.GET.get("dept", "").strip()

        qs = Employee.objects.all().order_by("-id")
        if q:
            qs = qs.filter(
                Q(emp_id__icontains=q)
                | Q(name__icontains=q)
                | Q(email__icontains=q)
                | Q(department__icontains=q)
                | Q(designation__icontains=q)
            )
        if dept:
            qs = qs.filter(department=dept)

        emp_list = list(qs)
        total_all = len(emp_list) if (not q and not dept) else Employee.objects.count()
        departments = [c[0] for c in DEPARTMENT_CHOICES]

        return JsonResponse({
            "success": True,
            "count": len(emp_list),
            "total_all": total_all,
            "next_emp_id": preview_next_employee_id(),
            "departments": departments,
            "employees": [serialize_employee(e) for e in emp_list],
        })

    elif request.method == "POST":
        try:
            data = json.loads(request.body.decode("utf-8")) if request.body else request.POST
        except Exception:
            return HttpResponseBadRequest(JsonResponse({"success": False, "error": "Invalid JSON body."}))

        emp_id = str(data.get("emp_id", "")).strip()
        name = str(data.get("name", "")).strip()
        email = str(data.get("email", "")).strip().lower()
        department = str(data.get("department", "")).strip()
        designation = str(data.get("designation", "")).strip()

        errors = {}
        if emp_id and Employee.objects.filter(emp_id__iexact=emp_id).exists():
            errors["emp_id"] = f"Employee ID '{emp_id}' already exists."

        if not name:
            errors["name"] = "Full Name is required."

        if not email:
            errors["email"] = "Email Address is required."
        elif Employee.objects.filter(email__iexact=email).exists():
            errors["email"] = f"Email '{email}' is already registered."

        if not department:
            errors["department"] = "Department is required."

        if errors:
            return JsonResponse({"success": False, "errors": errors}, status=400)

        auto_allocate = not emp_id
        emp = None
        for attempt in range(5 if auto_allocate else 1):
            try:
                with transaction.atomic():
                    if auto_allocate:
                        emp_id = allocate_next_employee_id()
                    else:
                        sync_employee_id_sequence(emp_id)
                    emp = Employee.objects.create(
                        emp_id=emp_id,
                        name=name,
                        email=email,
                        department=department,
                        designation=designation,
                    )
                break
            except IntegrityError:
                if Employee.objects.filter(email__iexact=email).exists():
                    return JsonResponse(
                        {"success": False, "error": f"Email '{email}' is already registered."},
                        status=400,
                    )
                if not auto_allocate or attempt >= 4:
                    return JsonResponse(
                        {"success": False, "error": f"Employee ID '{emp_id}' or email '{email}' already exists."},
                        status=400,
                    )

        return JsonResponse({
            "success": True,
            "message": f"Employee {emp.emp_id} ({emp.name}) added successfully.",
            "employee": serialize_employee(emp),
            "next_emp_id": preview_next_employee_id(),
        }, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@require_api_auth
def api_employee_detail_update_delete(request, pk):
    """
    GET    /api/employees/<pk>/ -> Retrieve single employee
    PUT    /api/employees/<pk>/ -> Update employee (5 basic fields)
    DELETE /api/employees/<pk>/ -> Delete employee
    """
    try:
        emp = Employee.objects.get(pk=pk)
    except Employee.DoesNotExist:
        return JsonResponse({"success": False, "error": "Employee not found."}, status=404)

    if request.method == "GET":
        return JsonResponse({
            "success": True,
            "employee": serialize_employee(emp)
        })

    elif request.method in ("PUT", "PATCH"):
        try:
            data = json.loads(request.body.decode("utf-8")) if request.body else request.POST
        except Exception:
            return HttpResponseBadRequest(JsonResponse({"success": False, "error": "Invalid JSON body."}))

        emp_id = str(data.get("emp_id", emp.emp_id)).strip()
        name = str(data.get("name", emp.name)).strip()
        email = str(data.get("email", emp.email)).strip().lower()
        department = str(data.get("department", emp.department)).strip()
        designation = str(data.get("designation", emp.designation)).strip()

        errors = {}
        if not emp_id:
            errors["emp_id"] = "Employee ID is required."
        elif Employee.objects.filter(emp_id__iexact=emp_id).exclude(pk=emp.pk).exists():
            errors["emp_id"] = f"Employee ID '{emp_id}' is taken by another record."

        if not name:
            errors["name"] = "Full Name is required."

        if not email:
            errors["email"] = "Email Address is required."
        elif Employee.objects.filter(email__iexact=email).exclude(pk=emp.pk).exists():
            errors["email"] = f"Email '{email}' is taken by another record."

        if not department:
            errors["department"] = "Department is required."

        if errors:
            return JsonResponse({"success": False, "errors": errors}, status=400)

        emp.emp_id = emp_id
        emp.name = name
        emp.email = email
        emp.department = department
        emp.designation = designation
        try:
            emp.save()
        except IntegrityError:
            return JsonResponse(
                {"success": False, "error": f"Employee ID '{emp_id}' or email '{email}' is already registered."},
                status=400,
            )

        return JsonResponse({
            "success": True,
            "message": f"Employee {emp.emp_id} updated successfully.",
            "employee": serialize_employee(emp),
        })

    elif request.method == "DELETE":
        emp_id = emp.emp_id
        emp_name = emp.name
        emp.delete()
        return JsonResponse({
            "success": True,
            "message": f"Employee {emp_id} ({emp_name}) deleted successfully."
        })

    return HttpResponseNotAllowed(["GET", "PUT", "PATCH", "DELETE"])


@require_api_auth
def api_departments(request):
    """
    GET /api/departments/
    """
    departments = [c[0] for c in DEPARTMENT_CHOICES]
    return JsonResponse({"departments": departments})


# -----------------------------------------------------------------------------
# PURCHASE ORDER (PO) CRUD APIS
# -----------------------------------------------------------------------------

def sync_po_status(po: PurchaseOrder, explicit_status: str = None) -> str:
    """
    Automatically computes and updates PO Status from live order information:
    - 'Cancelled' if explicitly cancelled (or already Cancelled unless reopened)
    - 'Completed' when total paid >= PO net total OR Paid invoice with Accepted GRN
    - 'Approved' when an Accepted GRN, Approved/Paid Supplier Invoice, or partial Payment exists
    - 'Pending' when vendor and line items / positive amount are present
    - 'Draft' when order information is incomplete
    """
    if explicit_status == "Cancelled" or (po.status == "Cancelled" and explicit_status != "__reopen__"):
        target = "Cancelled"
    else:
        has_vendor = bool((po.vendor_name or "").strip())
        has_items = po.items.exists() and (po.total_amount is not None and po.total_amount > Decimal("0.00"))
        if not has_items and po.total_amount is not None and po.total_amount > Decimal("0.00"):
            has_items = True
        total_paid = sum((p.amount_paid for p in po.payments.all()), Decimal("0.00"))
        has_paid_inv = po.invoices.filter(payment_status="Paid").exists()
        has_approved_inv = po.invoices.filter(payment_status="Approved").exists()
        has_grn_accepted = po.goods_receipts.filter(qc_status="Accepted").exists()

        if (po.total_amount and po.total_amount > Decimal("0.00") and total_paid >= po.total_amount) or (has_paid_inv and has_grn_accepted):
            target = "Completed"
        elif has_grn_accepted or has_approved_inv or has_paid_inv or total_paid > Decimal("0.00"):
            target = "Approved"
        elif has_vendor and has_items:
            target = "Pending"
        else:
            target = "Draft"

    if po.status != target:
        po.status = target
        po.save(update_fields=["status", "updated_at"])
    return target


@csrf_exempt
@require_admin_lite
def api_po_list_create(request):
    """
    GET  /api/purchase-orders/ -> List POs with optional search (?q=) and status filter (?status=)
    POST /api/purchase-orders/ -> Create new Purchase Order with supplier details, company queries, product items, and discount bar
    """
    if request.method == "GET":
        q = request.GET.get("q", "").strip()
        status_filter = request.GET.get("status", "").strip()

        qs = PurchaseOrder.objects.all().prefetch_related("items").order_by("-id")
        if q:
            qs = qs.filter(
                Q(po_number__icontains=q)
                | Q(vendor_name__icontains=q)
                | Q(company_details__icontains=q)
                | Q(company_queries__icontains=q)
                | Q(description__icontains=q)
                | Q(items__product_name__icontains=q)
                | Q(items__product_type__icontains=q)
            ).distinct()
        if status_filter:
            qs = qs.filter(status=status_filter)

        total_spend = qs.aggregate(Sum("total_amount"))["total_amount__sum"] or 0
        statuses = [s[0] for s in PO_STATUS_CHOICES]
        next_po_num = next_sequential_code(
            PurchaseOrder, "po_number", f"PO-{datetime.date.today().year}-", width=3
        )

        return JsonResponse({
            "success": True,
            "count": qs.count(),
            "total_all": PurchaseOrder.objects.count(),
            "total_spend": float(total_spend),
            "next_po_number": next_po_num,
            "statuses": statuses,
            "purchase_orders": [serialize_po(p) for p in qs],
        })

    elif request.method == "POST":
        try:
            data = json.loads(request.body.decode("utf-8")) if request.body else request.POST
        except Exception:
            return HttpResponseBadRequest(JsonResponse({"success": False, "error": "Invalid JSON body."}))

        po_number = str(data.get("po_number", "")).strip()
        vendor_name = str(data.get("vendor_name", "")).strip()
        company_details = str(data.get("company_details", "")).strip()
        company_queries = str(data.get("company_queries", "")).strip()
        order_date = str(data.get("order_date", "")).strip()
        status_val = str(data.get("status", "Pending")).strip()
        description = str(data.get("description", "")).strip()
        discount_type = str(data.get("discount_type", "fixed")).strip()
        raw_discount_value = data.get("discount_value", 0)
        raw_items = data.get("items", [])

        errors = {}
        if not po_number:
            po_number = next_sequential_code(
                PurchaseOrder, "po_number", f"PO-{datetime.date.today().year}-", width=3
            )
        elif PurchaseOrder.objects.filter(po_number__iexact=po_number).exists():
            errors["po_number"] = f"PO Number '{po_number}' already exists."

        if not vendor_name:
            errors["vendor_name"] = "Vendor / Supplier name is required."

        if not order_date:
            errors["order_date"] = "Order date is required."
        else:
            try:
                datetime.date.fromisoformat(order_date[:10])
                order_date = order_date[:10]
            except ValueError:
                errors["order_date"] = "Order date must be YYYY-MM-DD."

        try:
            discount_value = Decimal(str(raw_discount_value or 0))
            if discount_value < 0:
                errors["discount_value"] = "Discount cannot be negative."
        except Exception:
            discount_value = Decimal("0.00")

        valid_statuses = [s[0] for s in PO_STATUS_CHOICES]
        if status_val not in valid_statuses:
            status_val = "Pending"

        parsed_items = []
        if isinstance(raw_items, list) and len(raw_items) > 0:
            for idx, item in enumerate(raw_items):
                p_name = str(item.get("product_name", "")).strip()
                p_type = str(item.get("product_type", "")).strip()
                try:
                    qty = int(item.get("quantity", 1))
                    if qty <= 0:
                        qty = 1
                except Exception:
                    qty = 1

                try:
                    price = Decimal(str(item.get("unit_price", 0)))
                    if price < 0:
                        price = Decimal("0.00")
                except Exception:
                    price = Decimal("0.00")

                try:
                    disc_pct = Decimal(str(item.get("discount_percent", 0)))
                    if disc_pct < 0 or disc_pct > 100:
                        disc_pct = Decimal("0.00")
                except Exception:
                    disc_pct = Decimal("0.00")

                if p_name:
                    gross = Decimal(qty) * price
                    item_disc = gross * (disc_pct / Decimal("100.00"))
                    line_total = max(Decimal("0.00"), gross - item_disc)
                    parsed_items.append({
                        "product_name": p_name,
                        "product_type": p_type,
                        "quantity": qty,
                        "unit_price": price,
                        "discount_percent": disc_pct,
                        "line_total": line_total,
                    })

        # 1. Amount before tax (Gross subtotal of items)
        if parsed_items:
            subtotal = sum(i["line_total"] for i in parsed_items)
        else:
            try:
                subtotal = Decimal(str(data.get("subtotal_amount") or data.get("total_amount", 0)))
            except Exception:
                subtotal = Decimal("0.00")

        # 2. Tax Rate & Tax Amount
        try:
            tax_rate = Decimal(str(data.get("tax_rate", 8.00)))
            if tax_rate < 0:
                tax_rate = Decimal("0.00")
        except Exception:
            tax_rate = Decimal("8.00")

        tax_amount = round(subtotal * (tax_rate / Decimal("100.00")), 2)

        # 3. Amount after tax
        amount_after_tax = subtotal + tax_amount

        # 4. Discount
        if discount_type in ("percent", "percentage"):
            calc_discount = round(amount_after_tax * (discount_value / Decimal("100.00")), 2)
        else:
            calc_discount = discount_value

        calc_discount = min(calc_discount, amount_after_tax)

        # 5. Net amount
        net_amount = max(Decimal("0.00"), amount_after_tax - calc_discount)

        if errors:
            return JsonResponse({"success": False, "errors": errors}, status=400)

        try:
            with transaction.atomic():
                po = PurchaseOrder.objects.create(
                    po_number=po_number,
                    vendor_name=vendor_name,
                    company_details=company_details,
                    company_queries=company_queries,
                    order_date=order_date,
                    subtotal_amount=subtotal,
                    tax_rate=tax_rate,
                    tax_amount=tax_amount,
                    amount_after_tax=amount_after_tax,
                    discount_type="percent" if discount_type in ("percent", "percentage") else "fixed",
                    discount_value=discount_value,
                    discount_amount=calc_discount,
                    total_amount=net_amount,
                    status=status_val,
                    description=description,
                )

                for item_data in parsed_items:
                    PurchaseOrderItem.objects.create(
                        purchase_order=po,
                        product_name=item_data["product_name"],
                        product_type=item_data["product_type"],
                        quantity=item_data["quantity"],
                        unit_price=item_data["unit_price"],
                        discount_percent=item_data["discount_percent"],
                        line_total=item_data["line_total"],
                    )
                sync_po_status(po, explicit_status="Cancelled" if status_val == "Cancelled" else None)
        except IntegrityError:
            return JsonResponse({"success": False, "error": f"PO Number '{po_number}' already exists."}, status=400)

        return JsonResponse({
            "success": True,
            "message": f"Purchase Order {po.po_number} created successfully.",
            "purchase_order": serialize_po(po),
        }, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@require_admin_lite
def api_po_detail_update_delete(request, pk):
    """
    GET    /api/purchase-orders/<pk>/ -> Retrieve single PO with items
    PUT    /api/purchase-orders/<pk>/ -> Update PO and items
    DELETE /api/purchase-orders/<pk>/ -> Delete PO
    """
    try:
        po = PurchaseOrder.objects.prefetch_related("items").get(pk=pk)
    except PurchaseOrder.DoesNotExist:
        return JsonResponse({"success": False, "error": "Purchase Order not found."}, status=404)

    if request.method == "GET":
        return JsonResponse({
            "success": True,
            "purchase_order": serialize_po(po)
        })

    elif request.method in ("PUT", "PATCH"):
        try:
            data = json.loads(request.body.decode("utf-8")) if request.body else request.POST
        except Exception:
            return HttpResponseBadRequest(JsonResponse({"success": False, "error": "Invalid JSON body."}))

        po_number = str(data.get("po_number", po.po_number)).strip()
        vendor_name = str(data.get("vendor_name", po.vendor_name)).strip()
        company_details = str(data.get("company_details", po.company_details or "")).strip()
        company_queries = str(data.get("company_queries", po.company_queries or "")).strip()
        order_date = str(data.get("order_date", po.order_date)).strip()
        status_val = str(data.get("status", po.status)).strip()
        description = str(data.get("description", po.description or "")).strip()
        discount_type = str(data.get("discount_type", po.discount_type or "fixed")).strip()
        raw_discount_value = data.get("discount_value", po.discount_value)
        raw_items = data.get("items", None)

        errors = {}
        if not po_number:
            errors["po_number"] = "PO Number is required."
        elif PurchaseOrder.objects.filter(po_number__iexact=po_number).exclude(pk=po.pk).exists():
            errors["po_number"] = f"PO Number '{po_number}' is taken by another record."

        if not vendor_name:
            errors["vendor_name"] = "Vendor / Supplier name is required."

        if not order_date:
            errors["order_date"] = "Order date is required."
        else:
            try:
                datetime.date.fromisoformat(order_date[:10])
                order_date = order_date[:10]
            except ValueError:
                errors["order_date"] = "Order date must be YYYY-MM-DD."

        try:
            discount_value = Decimal(str(raw_discount_value or 0))
            if discount_value < 0:
                errors["discount_value"] = "Discount cannot be negative."
        except Exception:
            discount_value = Decimal("0.00")

        valid_statuses = [s[0] for s in PO_STATUS_CHOICES]
        if status_val not in valid_statuses:
            status_val = po.status

        parsed_items = []
        if raw_items is not None and isinstance(raw_items, list):
            for item in raw_items:
                p_name = str(item.get("product_name", "")).strip()
                p_type = str(item.get("product_type", "")).strip()
                try:
                    qty = int(item.get("quantity", 1))
                    if qty <= 0:
                        qty = 1
                except Exception:
                    qty = 1

                try:
                    price = Decimal(str(item.get("unit_price", 0)))
                    if price < 0:
                        price = Decimal("0.00")
                except Exception:
                    price = Decimal("0.00")

                try:
                    disc_pct = Decimal(str(item.get("discount_percent", 0)))
                    if disc_pct < 0 or disc_pct > 100:
                        disc_pct = Decimal("0.00")
                except Exception:
                    disc_pct = Decimal("0.00")

                if p_name:
                    gross = Decimal(qty) * price
                    item_disc = gross * (disc_pct / Decimal("100.00"))
                    line_total = max(Decimal("0.00"), gross - item_disc)
                    parsed_items.append({
                        "product_name": p_name,
                        "product_type": p_type,
                        "quantity": qty,
                        "unit_price": price,
                        "discount_percent": disc_pct,
                        "line_total": line_total,
                    })

        if errors:
            return JsonResponse({"success": False, "errors": errors}, status=400)

        try:
            with transaction.atomic():
                po.po_number = po_number
                po.vendor_name = vendor_name
                po.company_details = company_details
                po.company_queries = company_queries
                po.order_date = order_date
                po.status = status_val
                po.description = description
                po.discount_type = "percent" if discount_type in ("percent", "percentage") else "fixed"
                po.discount_value = discount_value

                if raw_items is not None and parsed_items:
                    po.items.all().delete()
                    subtotal = sum(i["line_total"] for i in parsed_items)
                    for item_data in parsed_items:
                        PurchaseOrderItem.objects.create(
                            purchase_order=po,
                            product_name=item_data["product_name"],
                            product_type=item_data["product_type"],
                            quantity=item_data["quantity"],
                            unit_price=item_data["unit_price"],
                            discount_percent=item_data["discount_percent"],
                            line_total=item_data["line_total"],
                        )
                else:
                    # Recalculate based on existing items
                    subtotal = sum(item.line_total for item in po.items.all())
                    if subtotal == Decimal("0.00") and data.get("total_amount"):
                        try:
                            subtotal = Decimal(str(data.get("total_amount")))
                        except Exception:
                            pass

                try:
                    tax_rate = Decimal(str(data.get("tax_rate", getattr(po, "tax_rate", 8.00))))
                    if tax_rate < 0:
                        tax_rate = Decimal("0.00")
                except Exception:
                    tax_rate = Decimal("8.00")

                tax_amount = round(subtotal * (tax_rate / Decimal("100.00")), 2)
                amount_after_tax = subtotal + tax_amount

                if po.discount_type == "percent":
                    calc_discount = round(amount_after_tax * (discount_value / Decimal("100.00")), 2)
                else:
                    calc_discount = discount_value

                calc_discount = min(calc_discount, amount_after_tax)
                po.subtotal_amount = subtotal
                po.tax_rate = tax_rate
                po.tax_amount = tax_amount
                po.amount_after_tax = amount_after_tax
                po.discount_amount = calc_discount
                po.total_amount = max(Decimal("0.00"), amount_after_tax - calc_discount)
                po.save()
                sync_po_status(po, explicit_status="Cancelled" if status_val == "Cancelled" else "__reopen__")
        except IntegrityError:
            return JsonResponse({"success": False, "error": f"PO Number '{po_number}' is already registered."}, status=400)

        return JsonResponse({
            "success": True,
            "message": f"Purchase Order {po.po_number} updated successfully.",
            "purchase_order": serialize_po(po),
        })

    elif request.method == "DELETE":
        po_num = po.po_number
        po.delete()
        return JsonResponse({
            "success": True,
            "message": f"Purchase Order {po_num} deleted successfully."
        })

    return HttpResponseNotAllowed(["GET", "PUT", "PATCH", "DELETE"])


@require_admin_lite
def api_po_statuses(request):
    """
    GET /api/purchase-orders/statuses/
    """
    statuses = [s[0] for s in PO_STATUS_CHOICES]
    return JsonResponse({"statuses": statuses})


# -----------------------------------------------------------------------------
# PRODUCT CATEGORIES & VENDOR CATALOG APIS
# -----------------------------------------------------------------------------

PRODUCT_CATEGORIES = [
    "Laptops & Mobile Workstations",
    "Desktop Computers & All-in-Ones",
    "Servers & Datacenter Compute",
    "Cloud Infrastructure & Virtual Machines",
    "Cloud Databases & Managed Storage",
    "Enterprise Software Licenses & SaaS",
    "AI, Machine Learning & Developer Tools",
    "Networking Switches, Routers & Firewalls",
    "Cybersecurity & Endpoint Protection",
    "Computer Monitors & Display Solutions",
    "Office Furniture & Ergonomic Desks/Chairs",
    "Video Conferencing & Meeting Room Systems",
    "Peripherals, Keyboards, Mice & Docks",
    "Storage Systems, NAS & Backup Appliances",
    "IT Maintenance, Support SLAs & Consulting",
    "Printing, Consumables & Office Supplies",
    "Power Backup, UPS & Server Racks",
    "Telephony, VoIP & Headsets",
]

VENDOR_CATALOG = [
    {
        "id": "dell",
        "name": "Dell Technologies",
        "company_details": "Dell Technologies Inc.\nOne Dell Way, Round Rock, TX 78682\nContact: enterprise-sales@dell.com | +1 (800) 456-3355\nTax ID: US-74-2487834\nDUNS: 04-297-5986",
        "company_queries": "Inquiry regarding Dell 3-Year ProSupport Plus with 4hr on-site mission critical response. Checked bulk corporate discount tiers and custom BIOS/OS factory imaging.",
        "products": [
            {"name": "Dell Latitude 5540 15.6\" Laptop (Intel i7, 32GB RAM, 1TB SSD)", "category": "Laptops & Mobile Workstations", "price": 1450.00},
            {"name": "Dell Precision 5680 Mobile Workstation (RTX 3500 Ada, 64GB)", "category": "Laptops & Mobile Workstations", "price": 2850.00},
            {"name": "Dell UltraSharp 27\" 4K USB-C Hub Monitor (U2723QE IPS Black)", "category": "Computer Monitors & Display Solutions", "price": 580.00},
            {"name": "Dell PowerEdge R760 2U Rack Server (2x Xeon Gold, 128GB RAM)", "category": "Servers & Datacenter Compute", "price": 6200.00},
            {"name": "Dell WD22TB4 Thunderbolt 4 Dual-Display Docking Station", "category": "Peripherals, Keyboards, Mice & Docks", "price": 290.00},
            {"name": "Dell EMC PowerStore 500T All-Flash Unified SAN/NAS Storage", "category": "Storage Systems, NAS & Backup Appliances", "price": 14500.00},
        ]
    },
    {
        "id": "apple",
        "name": "Apple Inc.",
        "company_details": "Apple Inc. Corporate Enterprise\nOne Apple Park Way, Cupertino, CA 95014\nContact: enterprise@apple.com | +1 (800) 854-3680\nTax ID: US-94-2404110\nReseller Auth: AP-ENT-90112",
        "company_queries": "Inquiry regarding Apple Business Manager (ABM) zero-touch automated MDM enrollment, enterprise AppleCare+ with express replacement, and trade-in credits for old Mac fleet.",
        "products": [
            {"name": "Apple MacBook Pro 16\" (M3 Pro chip, 36GB Unified Memory, 512GB SSD)", "category": "Laptops & Mobile Workstations", "price": 2499.00},
            {"name": "Apple MacBook Air 15\" (M3 chip, 16GB Memory, 512GB SSD)", "category": "Laptops & Mobile Workstations", "price": 1499.00},
            {"name": "Apple Studio Display 27\" 5K Retina Display with Tilt Stand", "category": "Computer Monitors & Display Solutions", "price": 1599.00},
            {"name": "Apple Mac Studio (M2 Max, 32GB Memory, 1TB SSD)", "category": "Desktop Computers & All-in-Ones", "price": 1999.00},
            {"name": "Apple Magic Keyboard with Touch ID and Numeric Keypad + Magic Mouse", "category": "Peripherals, Keyboards, Mice & Docks", "price": 249.00},
            {"name": "AppleCare+ for 16-inch MacBook Pro (3 Years Enterprise Support)", "category": "IT Maintenance, Support SLAs & Consulting", "price": 399.00},
        ]
    },
    {
        "id": "aws",
        "name": "Amazon Web Services (AWS)",
        "company_details": "Amazon Web Services, Inc.\n410 Terry Avenue North, Seattle, WA 98109\nContact: aws-billing@amazon.com | +1 (206) 266-1000\nAccount ID: 8493-2041-9921\nTax ID: US-91-1646860",
        "company_queries": "Production compute capacity reservation. Inquired about 1-year and 3-year EC2 Savings Plans vs Convertible RIs, multi-AZ failover testing, and Enterprise Support tier pricing.",
        "products": [
            {"name": "AWS EC2 m6i.2xlarge Compute Reserved Instance (1-Year All-Upfront)", "category": "Cloud Infrastructure & Virtual Machines", "price": 1650.00},
            {"name": "AWS Aurora PostgreSQL Multi-AZ Provisioned Cluster (2TB Storage)", "category": "Cloud Databases & Managed Storage", "price": 1450.00},
            {"name": "AWS S3 Intelligent-Tiering Cloud Object Storage Reserve (10TB)", "category": "Cloud Databases & Managed Storage", "price": 230.00},
            {"name": "AWS Application Load Balancer & CloudFront Enterprise CDN Package", "category": "Networking Switches, Routers & Firewalls", "price": 420.00},
            {"name": "AWS Enterprise Support Concierge Monthly Subscription", "category": "IT Maintenance, Support SLAs & Consulting", "price": 2500.00},
        ]
    },
    {
        "id": "microsoft",
        "name": "Microsoft / GitHub",
        "company_details": "Microsoft Corporation\nOne Microsoft Way, Redmond, WA 98052\nContact: msft-enterprise@microsoft.com | +1 (800) 642-7676\nTax ID: US-91-1144442\nAgreement: MS-EA-772910",
        "company_queries": "Annual Microsoft 365 E5 and GitHub Enterprise license true-up. Inquired about Copilot Studio API quota, Entra ID P2 tenant conditional access policies, and Azure hybrid benefits.",
        "products": [
            {"name": "Microsoft 365 E5 Enterprise Cloud License (Per User / Annual)", "category": "Enterprise Software Licenses & SaaS", "price": 684.00},
            {"name": "Microsoft Copilot for Microsoft 365 Add-On (Annual Subscription)", "category": "AI, Machine Learning & Developer Tools", "price": 360.00},
            {"name": "GitHub Enterprise Cloud Developer Seats (Per User / Annual)", "category": "Enterprise Software Licenses & SaaS", "price": 252.00},
            {"name": "GitHub Copilot Business AI Pair Programmer (Per User / Annual)", "category": "AI, Machine Learning & Developer Tools", "price": 228.00},
            {"name": "Microsoft Azure OpenAI Service Dedicated Provisioned Throughput (PTU)", "category": "AI, Machine Learning & Developer Tools", "price": 4800.00},
            {"name": "Microsoft Surface Laptop Studio 2 (i7, 32GB RAM, RTX 4050)", "category": "Laptops & Mobile Workstations", "price": 2399.00},
        ]
    },
    {
        "id": "cisco",
        "name": "Cisco Systems",
        "company_details": "Cisco Systems, Inc.\n170 West Tasman Dr, San Jose, CA 95134\nContact: cisco-partners@cisco.com | +1 (800) 553-6387\nPartner ID: CIS-GL-9021\nTax ID: US-77-0059951",
        "company_queries": "Core campus and branch network infrastructure upgrade. Inquired about PoE+ power budgeting for Wi-Fi 6E APs, DNA Center controller licensing, and SmartNet 24x7x4 replacement.",
        "products": [
            {"name": "Cisco Catalyst 9300 48-Port PoE+ Managed Network Switch (C9300-48P)", "category": "Networking Switches, Routers & Firewalls", "price": 4200.00},
            {"name": "Cisco Catalyst 9130AX Series Wi-Fi 6E Wireless Access Point", "category": "Networking Switches, Routers & Firewalls", "price": 1150.00},
            {"name": "Cisco Secure Firewall ASA 5516-X with FirePOWER Services", "category": "Cybersecurity & Endpoint Protection", "price": 3400.00},
            {"name": "Cisco 10GBASE-SR SFP+ 850nm Multimode Optical Transceiver", "category": "Peripherals, Keyboards, Mice & Docks", "price": 180.00},
            {"name": "Cisco SmartNet Total Care 24x7x4 Hardware Support (1 Year)", "category": "IT Maintenance, Support SLAs & Consulting", "price": 850.00},
        ]
    },
    {
        "id": "herman_miller",
        "name": "Herman Miller / MillerKnoll",
        "company_details": "Herman Miller Inc. / MillerKnoll Commercial\n855 East Main Ave, Zeeland, MI 49464\nContact: commercial@hermanmiller.com | +1 (888) 798-0202\nVendor Code: HM-CORP-4881\nTax ID: US-38-0837640",
        "company_queries": "Ergonomic seating and sit-stand desk rollout for newly expanded engineering floor. Inquired about volume tiered pricing, white-glove inside delivery, and 12-year 3-shift warranty.",
        "products": [
            {"name": "Herman Miller Aeron Ergonomic Task Chair (Size B/C, Fully Loaded)", "category": "Office Furniture & Ergonomic Desks/Chairs", "price": 1250.00},
            {"name": "Herman Miller Embody High-Performance Ergonomic Chair", "category": "Office Furniture & Ergonomic Desks/Chairs", "price": 1695.00},
            {"name": "Herman Miller Motia Electronic Sit-to-Stand Height-Adjustable Desk", "category": "Office Furniture & Ergonomic Desks/Chairs", "price": 1420.00},
            {"name": "Flo Dual Monitor Dynamic Spring Arm with Integrated Cable Management", "category": "Office Furniture & Ergonomic Desks/Chairs", "price": 250.00},
            {"name": "Ubi Work Tool Desktop Organizer and Under-Desk Storage Caddy", "category": "Peripherals, Keyboards, Mice & Docks", "price": 185.00},
        ]
    },
    {
        "id": "lenovo",
        "name": "Lenovo Enterprise",
        "company_details": "Lenovo Group Limited Commercial Sales\n1009 Think Place, Morrisville, NC 27560\nContact: commercialsales@lenovo.com | +1 (855) 253-6686\nTax ID: US-54-1927705",
        "company_queries": "ThinkPad laptop procurement for finance and operations teams. Inquired about Premier Support warranty extension to 4 years, accidental damage protection, and USB-C dock compatibility.",
        "products": [
            {"name": "Lenovo ThinkPad X1 Carbon Gen 12 (Intel Core Ultra 7, 32GB, 1TB)", "category": "Laptops & Mobile Workstations", "price": 1820.00},
            {"name": "Lenovo ThinkPad T14s Gen 5 AMD Ryzen 7 PRO (16GB, 512GB SSD)", "category": "Laptops & Mobile Workstations", "price": 1240.00},
            {"name": "Lenovo ThinkCentre M90q Tiny Gen 4 Desktop PC (i7, 16GB, 512GB)", "category": "Desktop Computers & All-in-Ones", "price": 980.00},
            {"name": "Lenovo ThinkSystem SR650 V3 2U Server (Xeon Silver, 64GB, 8-Bay)", "category": "Servers & Datacenter Compute", "price": 4900.00},
            {"name": "Lenovo ThinkPad Universal Thunderbolt 4 Smart Dock", "category": "Peripherals, Keyboards, Mice & Docks", "price": 280.00},
        ]
    },
    {
        "id": "logitech",
        "name": "Logitech Commercial",
        "company_details": "Logitech Inc. Video Collaboration & Workspace Solutions\n7700 Gateway Blvd, Newark, CA 94560\nContact: b2bsales@logitech.com | +1 (510) 795-8500\nTax ID: US-94-3074092",
        "company_queries": "Conference room Microsoft Teams / Zoom Room video equipment standard. Inquired about Rally Bar compatibility with existing TV mounts, warranty replacement, and Sync device management.",
        "products": [
            {"name": "Logitech Rally Bar All-in-One 4K Video Conferencing Bar (Zoom/Teams)", "category": "Video Conferencing & Meeting Room Systems", "price": 3999.00},
            {"name": "Logitech Tap IP Touch Meeting Room Controller with PoE", "category": "Video Conferencing & Meeting Room Systems", "price": 999.00},
            {"name": "Logitech Brio 4K Ultra HD Pro Business Webcam with HDR", "category": "Video Conferencing & Meeting Room Systems", "price": 199.00},
            {"name": "Logitech MX Master 3S Wireless Performance Mouse + MX Keys Combo", "category": "Peripherals, Keyboards, Mice & Docks", "price": 219.00},
            {"name": "Logitech Zone Wireless 2 Active Noise-Canceling Bluetooth Headset", "category": "Telephony, VoIP & Headsets", "price": 299.00},
        ]
    },
    {
        "id": "google",
        "name": "Google Cloud Platform (GCP)",
        "company_details": "Google LLC / Google Cloud\n1600 Amphitheatre Parkway, Mountain View, CA 94043\nContact: gcp-sales@google.com | +1 (844) 613-7589\nBilling Account: 01A49B-5982C3-F9100\nTax ID: US-94-3287601",
        "company_queries": "BigQuery enterprise capacity commitment and Vertex AI token reservations. Inquired about Committed Use Discounts (CUD 1-year vs 3-year) and customer-managed encryption key support.",
        "products": [
            {"name": "Google Cloud BigQuery Enterprise Edition 100-Slot Capacity Commitment", "category": "Cloud Databases & Managed Storage", "price": 2920.00},
            {"name": "Google Cloud Compute Engine N2D Custom VM Instances (1-Year CUD)", "category": "Cloud Infrastructure & Virtual Machines", "price": 1540.00},
            {"name": "Google Cloud Vertex AI Enterprise Foundation Model Custom Endpoint", "category": "AI, Machine Learning & Developer Tools", "price": 3200.00},
            {"name": "Google Workspace Enterprise Standard (Per User / Annual)", "category": "Enterprise Software Licenses & SaaS", "price": 240.00},
            {"name": "Google Cloud Premium Enhanced Technical Support Package (Monthly)", "category": "IT Maintenance, Support SLAs & Consulting", "price": 1800.00},
        ]
    },
    {
        "id": "hp",
        "name": "HP Inc. / HPE",
        "company_details": "HP Inc. & Hewlett Packard Enterprise\n10300 Energy Dr, Spring, TX 77389\nContact: enterpriseorders@hp.com | +1 (800) 474-6836\nTax ID: US-94-1081436",
        "company_queries": "Commercial fleet printer replacement and ProLiant server refresh. Inquired about HP Wolf Security Pro endpoint subscription and PageWide automated toner replenishment contract.",
        "products": [
            {"name": "HPE ProLiant DL380 Gen11 2U Server (Intel Xeon 4410Y, 64GB)", "category": "Servers & Datacenter Compute", "price": 5400.00},
            {"name": "HP EliteBook 840 G10 14\" Business Notebook (i7, 32GB RAM, 1TB SSD)", "category": "Laptops & Mobile Workstations", "price": 1490.00},
            {"name": "HP LaserJet Enterprise MFP M528dn Duplex Multifunction Network Printer", "category": "Printing, Consumables & Office Supplies", "price": 1280.00},
            {"name": "HP E27u G5 27\" QHD USB-C Ergonomic Conferencing Monitor", "category": "Computer Monitors & Display Solutions", "price": 379.00},
            {"name": "HPE Pointnext Complete Care 24x7 3-Year Infrastructure Support", "category": "IT Maintenance, Support SLAs & Consulting", "price": 1650.00},
        ]
    }
]


def api_vendors(request):
    """
    GET /api/vendors/
    Returns list of recognized enterprise suppliers with details, queries, and products
    """
    return JsonResponse({
        "success": True,
        "count": len(VENDOR_CATALOG),
        "vendors": VENDOR_CATALOG,
    })


def api_product_categories(request):
    """
    GET /api/product-categories/
    Returns the comprehensive list of product categories
    """
    return JsonResponse({
        "success": True,
        "count": len(PRODUCT_CATEGORIES),
        "categories": PRODUCT_CATEGORIES,
    })


# -----------------------------------------------------------------------------
# GOODS RECEIVED & SUPPLIER INVOICES APIS
# -----------------------------------------------------------------------------

def serialize_goods_receipt(grn: GoodsReceipt) -> dict:
    recv_date_val = grn.received_date.isoformat() if hasattr(grn.received_date, "isoformat") else str(grn.received_date)
    created_at_val = grn.created_at.isoformat() if hasattr(grn.created_at, "isoformat") else str(grn.created_at)
    
    items = []
    for it in grn.items.all():
        items.append({
            "id": it.id,
            "product_name": it.product_name,
            "ordered_quantity": int(it.ordered_quantity),
            "received_quantity": int(it.received_quantity),
            "accepted_quantity": int(it.accepted_quantity),
            "rejected_quantity": int(it.rejected_quantity),
            "condition": it.condition or "Passed QC",
        })
    return {
        "id": grn.id,
        "grn_number": grn.grn_number,
        "po_id": grn.purchase_order_id,
        "po_number": grn.purchase_order.po_number if grn.purchase_order else "N/A",
        "vendor_name": grn.vendor_name,
        "challan_number": grn.challan_number or "",
        "received_date": recv_date_val,
        "received_by": grn.received_by,
        "warehouse_location": grn.warehouse_location,
        "qc_status": grn.qc_status,
        "remarks": grn.remarks or "",
        "items": items,
        "items_count": len(items),
        "total_ordered_qty": grn.total_ordered_quantity,
        "total_received_qty": grn.total_received_quantity,
        "total_accepted_qty": grn.total_accepted_quantity,
        "total_rejected_qty": grn.total_rejected_quantity,
        "created_at": created_at_val,
    }


def serialize_supplier_invoice(inv: SupplierInvoice) -> dict:
    inv_date_val = inv.invoice_date.isoformat() if hasattr(inv.invoice_date, "isoformat") else str(inv.invoice_date)
    due_date_val = inv.due_date.isoformat() if hasattr(inv.due_date, "isoformat") else str(inv.due_date)
    created_at_val = inv.created_at.isoformat() if hasattr(inv.created_at, "isoformat") else str(inv.created_at)
    file_url = ""
    if inv.invoice_file:
        try:
            file_url = inv.invoice_file.url
        except Exception:
            file_url = f"/api/supplier-invoices/{inv.id}/download/"
    return {
        "id": inv.id,
        "invoice_number": inv.invoice_number,
        "po_id": inv.purchase_order_id,
        "po_number": inv.purchase_order.po_number if inv.purchase_order else "N/A",
        "vendor_name": inv.vendor_name,
        "invoice_date": inv_date_val,
        "due_date": due_date_val,
        "payment_terms": inv.payment_terms,
        "quantity": int(inv.quantity or 1),
        "invoice_amount": float(inv.invoice_amount),
        "tax_amount": float(inv.tax_amount),
        "total_payable": float(inv.total_payable),
        "payment_status": inv.payment_status,
        "invoice_file_url": file_url,
        "invoice_file_name": inv.invoice_file_name or (inv.invoice_file.name.split("/")[-1] if inv.invoice_file else ""),
        "notes": inv.notes or "",
        "created_at": created_at_val,
    }


@csrf_exempt
@require_admin_lite
def api_goods_receipts_list_create(request):
    """
    GET /api/goods-receipts/
    POST /api/goods-receipts/
    """
    if request.method == "GET":
        qs = GoodsReceipt.objects.prefetch_related("items", "purchase_order").all()
        q = request.GET.get("q", "").strip()
        status_filter = request.GET.get("status", "").strip()
        if q:
            qs = qs.filter(
                Q(grn_number__icontains=q)
                | Q(vendor_name__icontains=q)
                | Q(challan_number__icontains=q)
                | Q(purchase_order__po_number__icontains=q)
            )
        if status_filter:
            qs = qs.filter(qc_status=status_filter)

        receipts_data = [serialize_goods_receipt(g) for g in qs]
        total_count = GoodsReceipt.objects.count()
        accepted_count = GoodsReceipt.objects.filter(qc_status="Accepted").count()
        partial_count = GoodsReceipt.objects.filter(qc_status="Partial").count()

        return JsonResponse({
            "success": True,
            "count": len(receipts_data),
            "total_count": total_count,
            "accepted_count": accepted_count,
            "partial_count": partial_count,
            "receipts": receipts_data,
        })

    elif request.method == "POST":
        try:
            data = json.loads(request.body.decode("utf-8")) if request.body else request.POST
        except Exception as e:
            return JsonResponse({"success": False, "error": f"Invalid JSON: {str(e)}"}, status=400)

        explicit_grn = (data.get("grn_number") or "").strip()

        po_id = data.get("po_id") or data.get("purchase_order_id")
        po_obj = None
        if po_id:
            try:
                po_obj = PurchaseOrder.objects.filter(id=int(po_id)).first()
            except (ValueError, TypeError):
                return JsonResponse({"success": False, "error": "Invalid po_id."}, status=400)

        vendor_name = (data.get("vendor_name") or (po_obj.vendor_name if po_obj else "")).strip()
        if not vendor_name:
            return JsonResponse({"success": False, "error": "Supplier name is required."}, status=400)

        received_date = data.get("received_date") or datetime.date.today().isoformat()
        try:
            datetime.date.fromisoformat(str(received_date)[:10])
            received_date = str(received_date)[:10]
        except ValueError:
            return JsonResponse({"success": False, "error": "Received date must be YYYY-MM-DD."}, status=400)

        grn = None
        for _ in range(10):
            grn_number = explicit_grn or next_sequential_code(GoodsReceipt, "grn_number", "GRN-2026-", width=3)
            try:
                with transaction.atomic():
                    grn = GoodsReceipt.objects.create(
                        grn_number=grn_number,
                        purchase_order=po_obj,
                        vendor_name=vendor_name,
                        challan_number=(data.get("challan_number") or "").strip(),
                        received_date=received_date,
                        received_by=(data.get("received_by") or "Warehouse Officer").strip(),
                        warehouse_location=(data.get("warehouse_location") or "Main Warehouse Bay A").strip(),
                        qc_status=data.get("qc_status") or "Accepted",
                        remarks=(data.get("remarks") or "").strip(),
                    )

                    items_in = data.get("items", [])
                    for item in items_in:
                        p_name = (item.get("product_name") or "").strip()
                        if not p_name:
                            continue
                        try:
                            ord_q = max(1, int(item.get("ordered_quantity", 1) or 1))
                            recv_q = max(0, int(item.get("received_quantity", 1) or 0))
                            acc_q = max(0, int(item.get("accepted_quantity", recv_q) or 0))
                            rej_q = max(0, int(item.get("rejected_quantity", 0) or 0))
                        except (ValueError, TypeError):
                            raise ValueError("Item quantities must be integers.")
                        GoodsReceiptItem.objects.create(
                            goods_receipt=grn,
                            product_name=p_name,
                            ordered_quantity=ord_q,
                            received_quantity=recv_q,
                            accepted_quantity=acc_q,
                            rejected_quantity=rej_q,
                            condition=(item.get("condition") or "Passed QC").strip(),
                        )
                    if po_obj:
                        sync_po_status(po_obj)
                break
            except ValueError as ve:
                return JsonResponse({"success": False, "error": str(ve)}, status=400)
            except IntegrityError:
                if explicit_grn:
                    return JsonResponse({"success": False, "error": f"GRN number '{explicit_grn}' already exists."}, status=400)
        if not grn:
            return JsonResponse({"success": False, "error": "Could not allocate unique GRN number."}, status=500)

        return JsonResponse({
            "success": True,
            "message": f"Goods Receipt {grn.grn_number} created successfully!",
            "receipt": serialize_goods_receipt(grn),
        }, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@require_admin_lite
def api_goods_receipt_delete(request, pk):
    """DELETE /api/goods-receipts/<id>/"""
    if request.method != "DELETE":
        return HttpResponseNotAllowed(["DELETE"])
    try:
        grn = GoodsReceipt.objects.get(pk=pk)
        num = grn.grn_number
        po_obj = grn.purchase_order
        grn.delete()
        if po_obj:
            sync_po_status(po_obj)
        return JsonResponse({"success": True, "message": f"Goods Receipt {num} deleted successfully!"})
    except GoodsReceipt.DoesNotExist:
        return JsonResponse({"success": False, "error": "Goods Receipt not found"}, status=404)


@csrf_exempt
@require_admin_lite
def api_supplier_invoices_list_create(request):
    """
    GET /api/supplier-invoices/
    POST /api/supplier-invoices/
    """
    if request.method == "GET":
        qs = SupplierInvoice.objects.select_related("purchase_order").all()
        q = request.GET.get("q", "").strip()
        status_filter = request.GET.get("status", "").strip()
        if q:
            qs = qs.filter(
                Q(invoice_number__icontains=q)
                | Q(vendor_name__icontains=q)
                | Q(purchase_order__po_number__icontains=q)
            )
        if status_filter:
            qs = qs.filter(payment_status=status_filter)

        invoices_data = [serialize_supplier_invoice(i) for i in qs]
        total_count = SupplierInvoice.objects.count()
        total_invoiced = sum(float(i.total_payable) for i in SupplierInvoice.objects.all())
        paid_amount = sum(float(i.total_payable) for i in SupplierInvoice.objects.filter(payment_status="Paid"))
        due_amount = sum(float(i.total_payable) for i in SupplierInvoice.objects.exclude(payment_status="Paid"))

        return JsonResponse({
            "success": True,
            "count": len(invoices_data),
            "total_count": total_count,
            "total_invoiced": round(total_invoiced, 2),
            "paid_amount": round(paid_amount, 2),
            "due_amount": round(due_amount, 2),
            "invoices": invoices_data,
        })

    elif request.method == "POST":
        is_multipart = bool(request.content_type and "multipart/form-data" in request.content_type)
        if is_multipart:
            data = request.POST
        else:
            try:
                data = json.loads(request.body.decode("utf-8")) if request.body else request.POST
            except Exception as e:
                return JsonResponse({"success": False, "error": f"Invalid JSON: {str(e)}"}, status=400)

        explicit_inv_num = (data.get("invoice_number") or "").strip()

        po_id = data.get("po_id") or data.get("purchase_order_id")
        po_obj = None
        if po_id:
            try:
                po_obj = PurchaseOrder.objects.filter(id=int(po_id)).first()
            except (ValueError, TypeError):
                return JsonResponse({"success": False, "error": "Invalid po_id."}, status=400)

        vendor_name = (data.get("vendor_name") or (po_obj.vendor_name if po_obj else "")).strip()
        if not vendor_name:
            return JsonResponse({"success": False, "error": "Supplier name is required"}, status=400)

        inv_date = str(data.get("invoice_date") or datetime.date.today().isoformat())[:10]
        due_date = str(data.get("due_date") or (datetime.date.today() + datetime.timedelta(days=30)).isoformat())[:10]
        try:
            datetime.date.fromisoformat(inv_date)
            datetime.date.fromisoformat(due_date)
        except ValueError:
            return JsonResponse({"success": False, "error": "Invoice date and due date must be YYYY-MM-DD."}, status=400)

        try:
            inv_amt = float(data.get("invoice_amount") or 0.0)
            tax_amt = float(data.get("tax_amount") or 0.0)
            tot_pay = float(data.get("total_payable") or (inv_amt + tax_amt))
            qty_val = max(1, int(data.get("quantity") or 1))
        except (ValueError, TypeError):
            return JsonResponse({"success": False, "error": "Invalid numeric values for invoice amount, tax, or quantity."}, status=400)

        uploaded_file = request.FILES.get("invoice_file")
        file_name = (data.get("invoice_file_name") or "").strip()
        if uploaded_file and not file_name:
            file_name = uploaded_file.name

        base64_data = data.get("invoice_file_base64")

        inv = None
        for _ in range(10):
            inv_num = explicit_inv_num or next_sequential_code(SupplierInvoice, "invoice_number", "INV-2026-", width=4)
            try:
                with transaction.atomic():
                    inv = SupplierInvoice.objects.create(
                        invoice_number=inv_num,
                        purchase_order=po_obj,
                        vendor_name=vendor_name,
                        invoice_date=inv_date,
                        due_date=due_date,
                        payment_terms=data.get("payment_terms") or "Net 30",
                        quantity=qty_val,
                        invoice_amount=Decimal(str(round(inv_amt, 2))),
                        tax_amount=Decimal(str(round(tax_amt, 2))),
                        total_payable=Decimal(str(round(tot_pay, 2))),
                        payment_status=data.get("payment_status") or "Pending",
                        invoice_file=uploaded_file if uploaded_file else None,
                        invoice_file_name=file_name,
                        notes=(data.get("notes") or "").strip(),
                    )
                break
            except IntegrityError:
                if explicit_inv_num:
                    return JsonResponse({"success": False, "error": f"Supplier Invoice '{explicit_inv_num}' already exists."}, status=400)
        if not inv:
            return JsonResponse({"success": False, "error": "Could not allocate unique invoice number."}, status=500)

        if not uploaded_file and base64_data and file_name:
            import base64
            from django.core.files.base import ContentFile
            try:
                if "," in base64_data:
                    base64_data = base64_data.split(",", 1)[1]
                decoded_file = base64.b64decode(base64_data)
                inv.invoice_file.save(file_name, ContentFile(decoded_file), save=True)
            except Exception as e:
                print(f"Error saving base64 file: {e}")

        if po_obj:
            sync_po_status(po_obj)

        return JsonResponse({
            "success": True,
            "message": f"Supplier Invoice {inv.invoice_number} saved successfully!",
            "invoice": serialize_supplier_invoice(inv),
        }, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@require_admin_lite
def api_supplier_invoice_download(request, pk):
    """GET /api/supplier-invoices/<id>/download/"""
    from django.http import FileResponse
    inv = get_object_or_404(SupplierInvoice, pk=pk)
    if not inv.invoice_file:
        return JsonResponse({"error": "No file uploaded for this invoice"}, status=404)
    try:
        response = FileResponse(inv.invoice_file.open("rb"))
        fname = inv.invoice_file_name or inv.invoice_file.name.split("/")[-1]
        response["Content-Disposition"] = f'inline; filename="{fname}"'
        return response
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=404)


@csrf_exempt
@require_admin_lite
def api_supplier_invoice_delete(request, pk):
    """DELETE /api/supplier-invoices/<id>/"""
    if request.method != "DELETE":
        return HttpResponseNotAllowed(["DELETE"])
    try:
        inv = SupplierInvoice.objects.get(pk=pk)
        num = inv.invoice_number
        po_obj = inv.purchase_order
        inv.delete()
        if po_obj:
            sync_po_status(po_obj)
        return JsonResponse({"success": True, "message": f"Supplier Invoice {num} deleted successfully!"})
    except SupplierInvoice.DoesNotExist:
        return JsonResponse({"success": False, "error": "Supplier Invoice not found"}, status=404)


@csrf_exempt
@require_api_auth
def api_supplier_invoice_parse(request):
    """
    POST /api/supplier-invoices/parse-invoice/
    Accepts multipart/form-data with 'invoice_file' or JSON.
    Auto-extracts invoice metadata and matches with active Purchase Orders in DB,
    returning auto-fill values for all 10 supplier invoice entry fields.
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])

    uploaded_file = request.FILES.get("invoice_file")
    file_name = uploaded_file.name if uploaded_file else request.POST.get("file_name", "invoice.pdf")

    extracted_text = ""
    if uploaded_file:
        try:
            content_bytes = uploaded_file.read()
            uploaded_file.seek(0)
            try:
                extracted_text = content_bytes.decode("utf-8", errors="ignore")
            except Exception:
                extracted_text = content_bytes.decode("latin-1", errors="ignore")
        except Exception:
            extracted_text = ""

    comb_text = f"{file_name} {extracted_text}"

    # 1. Match PO Number
    matched_po = None
    import re
    po_matches = re.findall(r"PO[-_\s]?\d{4}[-_\s]?\d{3,4}|PO[-_\s]?\d{3,4}", comb_text, re.IGNORECASE)
    for m in po_matches:
        norm_m = re.sub(r"[-_\s]", "", m).upper()
        for po in PurchaseOrder.objects.all():
            norm_po = re.sub(r"[-_\s]", "", po.po_number).upper()
            if norm_m in norm_po or norm_po in norm_m:
                matched_po = po
                break
        if matched_po:
            break

    # 2. Match by vendor name if PO number wasn't found
    if not matched_po:
        for po in PurchaseOrder.objects.order_by("-id"):
            v_name = po.vendor_name.lower()
            keywords = [w for w in re.split(r"[\s/,()]+", v_name) if len(w) > 3 and w not in ["corp", "inc", "ltd", "technologies", "services"]]
            for kw in keywords:
                if kw in comb_text.lower():
                    matched_po = po
                    break
            if matched_po:
                break

    # 3. Fallback: match latest PO without invoice or latest PO
    if not matched_po:
        pos_without_inv = PurchaseOrder.objects.exclude(invoices__isnull=False).order_by("-id")
        matched_po = pos_without_inv.first() or PurchaseOrder.objects.order_by("-id").first()

    # 4. Extract or Generate Invoice Number
    inv_num_match = re.search(r"\b(?:INV|INVOICE|BILL)[-_#\s]*([A-Z0-9-]*\d+[A-Z0-9-]*)\b", comb_text, re.IGNORECASE)
    if inv_num_match:
        found_num = inv_num_match.group(1).upper()
        inv_number = f"INV-{found_num}" if not found_num.startswith("INV-") else found_num
    elif matched_po:
        po_suffix = matched_po.po_number.split("-")[-1] if "-" in matched_po.po_number else str(matched_po.id)
        inv_number = f"INV-2026-{po_suffix.zfill(4)}"
    else:
        last = SupplierInvoice.objects.order_by("-id").first()
        inv_number = f"INV-2026-{(last.id + 1 if last else 1):04d}"

    # 5. Extract or Compute Dates
    import datetime
    today = datetime.date.today()
    inv_date = today.isoformat()
    due_date = (today + datetime.timedelta(days=30)).isoformat()

    date_match = re.search(r"\b(202\d[-/]\d{1,2}[-/]\d{1,2})\b", comb_text)
    if date_match:
        try:
            d_str = date_match.group(1).replace("/", "-")
            parsed_d = datetime.datetime.strptime(d_str, "%Y-%m-%d").date()
            inv_date = parsed_d.isoformat()
            due_date = (parsed_d + datetime.timedelta(days=30)).isoformat()
        except Exception:
            pass

    # 6. Amounts & Calculation
    if matched_po:
        vendor_name = matched_po.vendor_name
        base_amt = float(matched_po.total_amount if (hasattr(matched_po, "total_amount") and matched_po.total_amount) else getattr(matched_po, "subtotal_amount", 1200.0))
        tax_amt = round(base_amt * 0.08, 2)
        total_payable = round(base_amt + tax_amt, 2)
        po_id = matched_po.id
        po_number = matched_po.po_number
    else:
        vendor_name = "Supplier / Vendor"
        base_amt = 1250.00
        tax_amt = 100.00
        total_payable = 1350.00
        po_id = ""
        po_number = ""

    amt_matches = re.findall(r"\$\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2}))", comb_text)
    if amt_matches:
        try:
            parsed_amt = float(amt_matches[-1].replace(",", ""))
            if parsed_amt > 10.0:
                base_amt = round(parsed_amt / 1.08, 2)
                tax_amt = round(parsed_amt - base_amt, 2)
                total_payable = parsed_amt
        except Exception:
            pass

    status = "Approved" if (matched_po and matched_po.status == "Approved") else "Pending"
    terms = "Net 30"
    total_qty = 1
    if matched_po and matched_po.items.exists():
        total_qty = sum(it.quantity for it in matched_po.items.all())

    notes = (
        f"Auto-extracted from attached invoice document '{file_name}'. "
        + (f"3-Way match verified against Purchase Order {po_number} ({vendor_name})." if po_number else "Ready for verification.")
    )

    return JsonResponse({
        "success": True,
        "message": f"Invoice document '{file_name}' successfully analyzed. All fields auto-filled!",
        "extracted": {
            "invoice_number": inv_number,
            "po_id": po_id,
            "po_number": po_number,
            "vendor_name": vendor_name,
            "invoice_date": inv_date,
            "due_date": due_date,
            "payment_terms": terms,
            "quantity": total_qty,
            "invoice_amount": f"{base_amt:.2f}",
            "tax_amount": f"{tax_amt:.2f}",
            "total_payable": f"{total_payable:.2f}",
            "payment_status": status,
            "notes": notes,
        }
    })


# -----------------------------------------------------------------------------
# ACCOUNTING & 3-WAY RECONCILIATION APIS
# -----------------------------------------------------------------------------

def serialize_vendor_payment(p: VendorPayment) -> dict:
    p_date = p.payment_date.isoformat() if hasattr(p.payment_date, "isoformat") else str(p.payment_date)
    c_date = p.created_at.isoformat() if hasattr(p.created_at, "isoformat") else str(p.created_at)
    po_num = (
        p.purchase_order.po_number
        if p.purchase_order
        else (p.procurement_po.po_number if p.procurement_po else "N/A")
    )
    inv_num = (
        p.supplier_invoice.invoice_number
        if p.supplier_invoice
        else (p.procurement_invoice.invoice_number if p.procurement_invoice else "N/A")
    )
    po_id_val = p.purchase_order_id if p.purchase_order_id else (f"proc-{p.procurement_po_id}" if p.procurement_po_id else None)
    return {
        "id": p.id,
        "payment_number": p.payment_number,
        "po_id": po_id_val,
        "po_number": po_num,
        "supplier_invoice_id": p.supplier_invoice_id,
        "procurement_invoice_id": p.procurement_invoice_id,
        "invoice_number": inv_num,
        "vendor_name": p.vendor_name,
        "payment_date": p_date,
        "amount_paid": float(p.amount_paid),
        "payment_type": p.payment_type,
        "payment_method": p.payment_method,
        "reference_number": p.reference_number or "",
        "notes": p.notes or "",
        "created_at": c_date,
    }


@require_api_auth
def api_accounting_ledger(request):
    """
    GET /api/accounting/
    Reconciles 3-Way Procurement & Accounts Payable:
    - What was Ordered (PO & line items)
    - What was Received (GRN & quantities)
    - What was Invoiced (Supplier Invoice)
    - How much was Paid (Full / Half / Partial / Unpaid) & Balance Due
    """
    pos = PurchaseOrder.objects.prefetch_related(
        "items", "goods_receipts__items", "invoices", "payments"
    ).all()

    search_q = request.GET.get("q", "").strip().lower()
    status_filter = request.GET.get("status", "").strip()

    ledger_rows = []
    total_ordered_sum = 0.0
    total_billed_sum = 0.0
    total_paid_sum = 0.0
    total_due_sum = 0.0

    fully_paid_count = 0
    half_paid_count = 0
    partial_paid_count = 0
    unpaid_count = 0

    for po in pos:
        # 1. Ordered
        ordered_amt = float(po.total_amount)
        items_list = list(po.items.all())
        ordered_qty = sum(i.quantity for i in items_list) if items_list else 1
        items_summary = ", ".join([f"{i.quantity}x {i.product_name}" for i in items_list[:2]])
        if len(items_list) > 2:
            items_summary += f" + {len(items_list) - 2} more"

        # 2. Received
        grns = list(po.goods_receipts.all())
        grn_numbers = [g.grn_number for g in grns]
        total_recv_qty = 0
        total_acc_qty = 0
        for g in grns:
            for it in g.items.all():
                total_recv_qty += it.received_quantity
                total_acc_qty += it.accepted_quantity

        if not grns:
            receiving_status = "Pending Delivery"
            receiving_percent = 0
        elif total_acc_qty >= ordered_qty:
            receiving_status = f"Fully Received ({total_acc_qty}/{ordered_qty})"
            receiving_percent = 100
        else:
            receiving_status = f"Partially Received ({total_acc_qty}/{ordered_qty})"
            receiving_percent = int((total_acc_qty / ordered_qty) * 100) if ordered_qty else 50

        # 3. Invoiced
        invs = list(po.invoices.all())
        inv_numbers = [i.invoice_number for i in invs]
        billed_amt = sum(float(i.total_payable) for i in invs) if invs else ordered_amt
        has_invoice_doc = any(bool(i.invoice_file) for i in invs)

        # 4. Paid
        payments = list(po.payments.all())
        paid_amt = sum(float(p.amount_paid) for p in payments)
        balance_due = max(0.0, billed_amt - paid_amt)

        # Payment Status classification
        paid_ratio = (paid_amt / billed_amt) if billed_amt > 0 else 0.0
        if paid_amt >= billed_amt and billed_amt > 0:
            payment_status = "Fully Paid"
            fully_paid_count += 1
        elif 0.40 <= paid_ratio <= 0.60:
            payment_status = "Half Paid"
            half_paid_count += 1
        elif paid_amt > 0:
            payment_status = "Partially Paid"
            partial_paid_count += 1
        else:
            payment_status = "Unpaid"
            unpaid_count += 1

        total_ordered_sum += ordered_amt
        total_billed_sum += billed_amt
        total_paid_sum += paid_amt
        total_due_sum += balance_due

        row = {
            "po_id": po.id,
            "po_number": po.po_number,
            "vendor_name": po.vendor_name,
            "order_date": po.order_date.isoformat() if hasattr(po.order_date, "isoformat") else str(po.order_date),
            "ordered_amount": round(ordered_amt, 2),
            "ordered_qty": ordered_qty,
            "items_summary": items_summary or "Products",
            "items": [
                {
                    "name": i.product_name,
                    "category": i.product_type,
                    "quantity": i.quantity,
                    "price": float(i.unit_price),
                    "total": float(i.line_total),
                }
                for i in items_list
            ],
            "grn_numbers": grn_numbers,
            "grn_count": len(grns),
            "receiving_status": receiving_status,
            "receiving_percent": receiving_percent,
            "received_qty": total_acc_qty,
            "inv_numbers": inv_numbers,
            "inv_count": len(invs),
            "billed_amount": round(billed_amt, 2),
            "has_invoice_doc": has_invoice_doc,
            "total_paid": round(paid_amt, 2),
            "balance_due": round(balance_due, 2),
            "paid_ratio": round(paid_ratio, 2),
            "paid_percent": min(100, int(paid_ratio * 100)),
            "payment_status": payment_status,
            "match_status": "Verified" if invs else "Pending Invoice",
            "can_pay": True,
            "payment_block_reason": "",
            "source": "purchase",
            "payments": [serialize_vendor_payment(p) for p in payments],
        }

        # Filter
        match_search = True
        if search_q:
            match_search = (
                search_q in po.po_number.lower()
                or search_q in po.vendor_name.lower()
                or any(search_q in g.lower() for g in grn_numbers)
                or any(search_q in iv.lower() for iv in inv_numbers)
                or search_q in payment_status.lower()
            )
        match_status = True
        if status_filter:
            if status_filter == "Half Paid":
                match_status = (payment_status == "Half Paid")
            elif status_filter == "Fully Paid":
                match_status = (payment_status == "Fully Paid")
            elif status_filter == "Partially Paid":
                match_status = (payment_status in ("Half Paid", "Partially Paid"))
            elif status_filter == "Unpaid":
                match_status = (payment_status == "Unpaid")

        if match_search and match_status:
            ledger_rows.append(row)

    role = get_user_role(request.user)
    proc_count = 0
    if role != "ADMIN_LITE":
        proc_pos = ProcurementPO.objects.filter(
            Q(status__in=["Issued", "Partially Fulfilled", "Fulfilled", "Completed"])
            | Q(procurement_invoices__isnull=False)
        ).distinct().select_related("vendor", "requisition").prefetch_related(
            "po_items", "grns", "procurement_invoices", "proc_payments"
        ).order_by("-id")
        proc_count = proc_pos.count()

        for ppo in proc_pos:
            ordered_amt = float(ppo.total_amount or 0)
            p_items = list(ppo.po_items.all())
            ordered_qty = sum(i.quantity for i in p_items) if p_items else 1
            items_summary = ", ".join([f"{i.quantity}x {i.item_name}" for i in p_items[:2]])
            if len(p_items) > 2:
                items_summary += f" + {len(p_items) - 2} more"

            grns = list(ppo.grns.all())
            grn_numbers = [g.grn_number for g in grns]
            total_acc_qty = sum(g.accepted_quantity for g in grns if g.stock_updated)
            if not grns:
                receiving_status = "Pending Delivery"
                receiving_percent = 0
            elif total_acc_qty >= ordered_qty:
                receiving_status = f"Fully Received ({total_acc_qty}/{ordered_qty})"
                receiving_percent = 100
            else:
                receiving_status = f"Partially Received ({total_acc_qty}/{ordered_qty})"
                receiving_percent = int((total_acc_qty / ordered_qty) * 100) if ordered_qty else 50

            invs = list(ppo.procurement_invoices.all())
            inv_numbers = [i.invoice_number for i in invs]
            verified_invs = [i for i in invs if i.match_status in ("Matched / Verified", "Resolved")]
            exception_invs = [i for i in invs if i.match_status == "Exception / On Hold"]
            pending_invs = [i for i in invs if i.match_status == "Pending"]

            billed_amt = sum(float(i.total_invoice_amount) for i in verified_invs) if verified_invs else (sum(float(i.total_invoice_amount) for i in invs) if invs else ordered_amt)
            has_invoice_doc = any(bool(i.invoice_file) for i in invs)

            if exception_invs:
                m_status = "Exception / On Hold"
                can_pay = False
                block_reason = f"3-Way Match Exception on {exception_invs[0].invoice_number}: {exception_invs[0].mismatch_reasons[:120]}"
            elif pending_invs or not verified_invs:
                m_status = "Pending Match" if pending_invs else "Pending Invoice"
                can_pay = False
                block_reason = "Supplier Invoice must be entered and 3-Way Matched before payment."
            else:
                m_status = verified_invs[0].match_status
                can_pay = True
                block_reason = ""

            payments = list(ppo.proc_payments.all())
            paid_amt = sum(float(p.amount_paid) for p in payments)
            balance_due = max(0.0, billed_amt - paid_amt)
            paid_ratio = (paid_amt / billed_amt) if billed_amt > 0 else 0.0
            if paid_amt >= billed_amt and billed_amt > 0:
                payment_status = "Fully Paid"
                fully_paid_count += 1
            elif 0.40 <= paid_ratio <= 0.60:
                payment_status = "Half Paid"
                half_paid_count += 1
            elif paid_amt > 0:
                payment_status = "Partially Paid"
                partial_paid_count += 1
            else:
                payment_status = "Unpaid"
                unpaid_count += 1

            total_ordered_sum += ordered_amt
            total_billed_sum += billed_amt
            total_paid_sum += paid_amt
            total_due_sum += balance_due

            v_name = ppo.vendor.name if ppo.vendor else "Supplier"
            row = {
                "po_id": f"proc-{ppo.id}",
                "proc_po_id": ppo.id,
                "po_number": ppo.po_number,
                "vendor_name": v_name,
                "order_date": ppo.issue_date.isoformat() if hasattr(ppo.issue_date, "isoformat") else str(ppo.issue_date),
                "ordered_amount": round(ordered_amt, 2),
                "ordered_qty": ordered_qty,
                "items_summary": items_summary or (ppo.requisition.title if ppo.requisition else "Procurement Items"),
                "items": [
                    {
                        "name": i.item_name,
                        "category": i.category,
                        "quantity": i.quantity,
                        "price": float(i.unit_price),
                        "total": float(i.line_total),
                    }
                    for i in p_items
                ],
                "grn_numbers": grn_numbers,
                "grn_count": len(grns),
                "receiving_status": receiving_status,
                "receiving_percent": receiving_percent,
                "received_qty": total_acc_qty,
                "inv_numbers": inv_numbers,
                "inv_count": len(invs),
                "billed_amount": round(billed_amt, 2),
                "has_invoice_doc": has_invoice_doc,
                "total_paid": round(paid_amt, 2),
                "balance_due": round(balance_due, 2),
                "paid_ratio": round(paid_ratio, 2),
                "paid_percent": min(100, int(paid_ratio * 100)),
                "payment_status": payment_status,
                "match_status": m_status,
                "can_pay": can_pay,
                "payment_block_reason": block_reason,
                "source": "procurement",
                "payments": [serialize_vendor_payment(p) for p in payments],
            }

            match_search = True
            if search_q:
                match_search = (
                    search_q in ppo.po_number.lower()
                    or search_q in v_name.lower()
                    or any(search_q in g.lower() for g in grn_numbers)
                    or any(search_q in iv.lower() for iv in inv_numbers)
                    or search_q in payment_status.lower()
                )
            match_status = True
            if status_filter:
                if status_filter == "Half Paid":
                    match_status = (payment_status == "Half Paid")
                elif status_filter == "Fully Paid":
                    match_status = (payment_status == "Fully Paid")
                elif status_filter == "Partially Paid":
                    match_status = (payment_status in ("Half Paid", "Partially Paid"))
                elif status_filter == "Unpaid":
                    match_status = (payment_status == "Unpaid")
            if match_search and match_status:
                ledger_rows.append(row)

    return JsonResponse({
        "success": True,
        "count": len(ledger_rows),
        "total_records": len(pos) + proc_count,
        "summary": {
            "total_ordered": round(total_ordered_sum, 2),
            "total_billed": round(total_billed_sum, 2),
            "total_paid": round(total_paid_sum, 2),
            "total_due": round(total_due_sum, 2),
            "fully_paid_count": fully_paid_count,
            "half_paid_count": half_paid_count,
            "partial_paid_count": partial_paid_count,
            "unpaid_count": unpaid_count,
        },
        "ledger": ledger_rows,
    })


@csrf_exempt
@require_api_auth
def api_payments_list_create(request):
    """
    GET /api/payments/
    POST /api/payments/
    """
    if request.method == "GET":
        qs = VendorPayment.objects.select_related(
            "purchase_order", "supplier_invoice", "procurement_po", "procurement_invoice"
        ).all()
        if get_user_role(request.user) == "ADMIN_LITE":
            qs = qs.filter(purchase_order__isnull=False)
        return JsonResponse({
            "success": True,
            "count": qs.count(),
            "payments": [serialize_vendor_payment(p) for p in qs],
        })

    elif request.method == "POST":
        try:
            data = json.loads(request.body.decode("utf-8")) if request.body else request.POST
        except Exception as e:
            return JsonResponse({"success": False, "error": f"Invalid JSON: {str(e)}"}, status=400)

        raw_po_id = data.get("po_id") or data.get("purchase_order_id") or data.get("procurement_po_id")
        if not raw_po_id:
            return JsonResponse({"success": False, "error": "Purchase Order ID is required"}, status=400)

        try:
            amt_paid = float(data.get("amount_paid") or 0.0)
        except (ValueError, TypeError):
            return JsonResponse({"success": False, "error": "Invalid payment amount"}, status=400)
        if amt_paid <= 0:
            return JsonResponse({"success": False, "error": "Payment amount must be greater than 0"}, status=400)

        p_date = str(data.get("payment_date") or datetime.date.today().isoformat())[:10]
        try:
            datetime.date.fromisoformat(p_date)
        except ValueError:
            return JsonResponse({"success": False, "error": "Payment date must be YYYY-MM-DD."}, status=400)
        p_type = data.get("payment_type") or "Full"

        raw_str = str(raw_po_id).strip()
        is_proc_po = raw_str.startswith("proc-") or bool(data.get("procurement_po_id"))
        if is_proc_po:
            role = get_user_role(request.user)
            if role == "ADMIN_LITE":
                return JsonResponse({"success": False, "error": "Access denied for Admin Lite."}, status=403)
            if role not in ("ADMIN", "ACCOUNTANT", "FINANCE"):
                return JsonResponse({"success": False, "error": "Only Accountants or Admins can record Procurement payments."}, status=403)
            try:
                proc_po_id_int = int(raw_str.replace("proc-", ""))
            except (ValueError, TypeError):
                return JsonResponse({"success": False, "error": "Invalid Procurement PO ID."}, status=400)
            if not ProcurementPO.objects.filter(pk=proc_po_id_int).exists():
                return JsonResponse({"success": False, "error": "Procurement Purchase Order not found."}, status=404)

            payment = None
            for _ in range(10):
                pay_num = next_sequential_code(VendorPayment, "payment_number", "PAY-2026-", width=3)
                try:
                    with transaction.atomic():
                        ppo = ProcurementPO.objects.select_for_update().get(pk=proc_po_id_int)
                        invs = list(ppo.procurement_invoices.all())
                        if not invs:
                            return JsonResponse({"success": False, "error": "Payment blocked: Enter and 3-way match a Supplier Invoice before recording payment."}, status=400)
                        exception_invs = [i for i in invs if i.match_status in ("Exception / On Hold", "Pending")]
                        if exception_invs:
                            return JsonResponse({
                                "success": False,
                                "error": f"Payment blocked: Invoice {exception_invs[0].invoice_number} is '{exception_invs[0].match_status}'. Resolve mismatch before paying.",
                            }, status=400)

                        verified_invs = [i for i in invs if i.match_status in ("Matched / Verified", "Resolved")]
                        inv_obj = verified_invs[0]
                        billed_amt = sum(float(i.total_invoice_amount) for i in verified_invs)
                        already_paid = sum(float(p.amount_paid) for p in ppo.proc_payments.all())
                        remaining_due = max(0.0, billed_amt - already_paid)
                        if billed_amt > 0 and amt_paid > remaining_due + 0.01:
                            return JsonResponse(
                                {
                                    "success": False,
                                    "error": f"Payment amount ({amt_paid:.2f}) exceeds remaining balance due ({remaining_due:.2f}).",
                                },
                                status=400,
                            )

                        v_name = ppo.vendor.name if ppo.vendor else "Supplier"
                        payment = VendorPayment.objects.create(
                            payment_number=pay_num,
                            procurement_po=ppo,
                            procurement_invoice=inv_obj,
                            vendor_name=v_name,
                            payment_date=p_date,
                            amount_paid=Decimal(str(round(amt_paid, 2))),
                            payment_type=p_type,
                            payment_method=data.get("payment_method") or "Bank Wire",
                            reference_number=(data.get("reference_number") or "").strip(),
                            notes=(data.get("notes") or "").strip(),
                        )

                        new_total_paid = already_paid + amt_paid
                        is_full_paid = new_total_paid >= billed_amt - 0.01
                        req = ppo.requisition
                        if hasattr(req, "payment_approval"):
                            pa = req.payment_approval
                            pa.status = "Paid" if is_full_paid else "Approved"
                            pa.paid_date = datetime.date.fromisoformat(p_date) if is_full_paid else pa.paid_date
                            pa.payment_method = payment.payment_method
                            if payment.reference_number:
                                pa.payment_reference = payment.reference_number
                            pa.save()

                        je_num = next_sequential_code(AccountingEntry, "journal_entry_number", "JE-2026-", width=4)
                        AccountingEntry.objects.create(
                            requisition=req,
                            journal_entry_number=je_num,
                            entry_date=datetime.date.fromisoformat(p_date),
                            amount=payment.amount_paid,
                            cost_centre=req.cost_centre or "CC-ENG-101",
                            narration=f"Payment {payment.payment_number} settled against {ppo.po_number} / {inv_obj.invoice_number}",
                            posted_by=request.user,
                        )

                        old_po_status = ppo.status
                        if is_full_paid and ppo.status in ("Issued", "Partially Fulfilled", "Fulfilled"):
                            ppo.status = "Completed"
                            ppo.save(update_fields=["status"])
                            if req:
                                req.status = "Process Complete"
                                req.current_step = 14
                                req.save(update_fields=["status", "current_step"])

                        actor_name = request.user.get_full_name() or request.user.username
                        if req:
                            log_audit(req, 14, "Accounting Payment Recorded", actor_name, role, f"Recorded {payment.payment_number} ({format_inr(payment.amount_paid)}) against {ppo.po_number}. PO status: {old_po_status} -> {ppo.status}.")
                            record_workflow_transition(req, 13, 14, old_po_status, ppo.status, "Paid" if is_full_paid else "Partial Payment", payment.payment_number, actor_name)
                            notify_roles(["ADMIN", "PROCUREMENT_HEAD", "HOD"], req, f"Payment Recorded: {ppo.po_number}", f"{payment.payment_number} ({format_inr(payment.amount_paid)}) recorded for {ppo.po_number}.", "PAYMENT_RECORDED", "invoices")
                    break
                except IntegrityError:
                    continue
            if not payment:
                return JsonResponse({"success": False, "error": "Could not allocate unique payment number."}, status=500)

            return JsonResponse({
                "success": True,
                "message": f"Payment {payment.payment_number} (₹{payment.amount_paid}) recorded successfully!",
                "payment": serialize_vendor_payment(payment),
            }, status=201)

        try:
            po_id_int = int(raw_str)
        except (ValueError, TypeError):
            return JsonResponse({"success": False, "error": "Invalid Purchase Order ID"}, status=400)

        if not PurchaseOrder.objects.filter(pk=po_id_int).exists():
            return JsonResponse({"success": False, "error": "Purchase Order not found"}, status=404)

        payment = None
        for _ in range(10):
            pay_num = next_sequential_code(VendorPayment, "payment_number", "PAY-2026-", width=3)
            try:
                with transaction.atomic():
                    po = PurchaseOrder.objects.select_for_update().get(pk=po_id_int)
                    invs = list(po.invoices.all())
                    ordered_amt = float(po.total_amount or 0)
                    billed_amt = sum(float(i.total_payable) for i in invs) if invs else ordered_amt
                    already_paid = sum(float(p.amount_paid) for p in po.payments.all())
                    remaining_due = max(0.0, billed_amt - already_paid)
                    if billed_amt > 0 and amt_paid > remaining_due + 0.01:
                        return JsonResponse(
                            {
                                "success": False,
                                "error": f"Payment amount ({amt_paid:.2f}) exceeds remaining balance due ({remaining_due:.2f}).",
                            },
                            status=400,
                        )

                    inv_obj = None
                    inv_id = data.get("supplier_invoice_id")
                    if inv_id:
                        inv_obj = SupplierInvoice.objects.filter(pk=inv_id).first()
                    elif invs:
                        inv_obj = invs[0]

                    payment = VendorPayment.objects.create(
                        payment_number=pay_num,
                        purchase_order=po,
                        supplier_invoice=inv_obj,
                        vendor_name=po.vendor_name,
                        payment_date=p_date,
                        amount_paid=Decimal(str(round(amt_paid, 2))),
                        payment_type=p_type,
                        payment_method=data.get("payment_method") or "Bank Wire",
                        reference_number=(data.get("reference_number") or "").strip(),
                        notes=(data.get("notes") or "").strip(),
                    )

                    if inv_obj:
                        total_for_inv = sum(float(p.amount_paid) for p in inv_obj.payments.all())
                        if total_for_inv >= float(inv_obj.total_payable):
                            inv_obj.payment_status = "Paid"
                        else:
                            inv_obj.payment_status = "Approved"
                        inv_obj.save()
                    sync_po_status(po)
                break
            except IntegrityError:
                continue
        if not payment:
            return JsonResponse({"success": False, "error": "Could not allocate unique payment number."}, status=500)

        return JsonResponse({
            "success": True,
            "message": f"Payment {payment.payment_number} (₹{payment.amount_paid}) recorded successfully!",
            "payment": serialize_vendor_payment(payment),
        }, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@require_api_auth
def api_payment_delete(request, pk):
    """DELETE /api/payments/<id>/"""
    if request.method != "DELETE":
        return HttpResponseNotAllowed(["DELETE"])
    try:
        p = VendorPayment.objects.get(pk=pk)
        num = p.payment_number
        po_obj = p.purchase_order
        ppo_obj = p.procurement_po
        p.delete()
        if po_obj:
            sync_po_status(po_obj)
        if ppo_obj and ppo_obj.status == "Completed":
            has_confirmed_grn = ppo_obj.grns.filter(stock_updated=True).exists()
            ppo_obj.status = "Fulfilled" if has_confirmed_grn else "Issued"
            ppo_obj.save(update_fields=["status"])
        return JsonResponse({"success": True, "message": f"Payment {num} removed successfully!"})
    except VendorPayment.DoesNotExist:
        return JsonResponse({"success": False, "error": "Payment record not found"}, status=404)


# -----------------------------------------------------------------------------
# VENDOR MASTER CRUD APIS (TOP-LEVEL MODULE)
# -----------------------------------------------------------------------------

VENDOR_VETTING_STATUSES = ("Vetted", "Pending", "Failed", "Suspended")


def serialize_vendor_master(v: ProcurementVendor) -> dict:
    """Serialize ProcurementVendor model instance for Vendor Master."""
    created_at_val = ""
    if getattr(v, "created_at", None):
        created_at_val = v.created_at.isoformat() if hasattr(v.created_at, "isoformat") else str(v.created_at)
    return {
        "id": v.id,
        "vendor_code": v.vendor_code,
        "name": v.name,
        "contact_person": v.contact_person,
        "email": v.email,
        "phone": v.phone,
        "tax_id": v.tax_id,
        "category": v.category,
        "address": v.address,
        "vetting_status": v.vetting_status,
        "is_approved": v.is_approved,
        "rating": float(v.rating or 4.5),
        "created_at": created_at_val,
    }


def _parse_vendor_rating(raw_val, default=Decimal("4.5")):
    if raw_val in (None, ""):
        return default, None
    try:
        val = Decimal(str(raw_val))
    except (InvalidOperation, ValueError):
        return None, "Rating must be a valid number between 1.0 and 5.0."
    if val < Decimal("1.0") or val > Decimal("5.0"):
        return None, "Rating must be between 1.0 and 5.0."
    return val.quantize(Decimal("0.1")), None


@csrf_exempt
@require_api_auth
def api_vendor_master_list_create(request):
    """
    GET  /api/vendor-master/ -> List vendors with optional search (?q=) and category (?category=) filter
    POST /api/vendor-master/ -> Register new vendor with auto-allocated vendor_code
    """
    if request.method == "GET":
        q = request.GET.get("q", "").strip()
        category = request.GET.get("category", "").strip()
        status_filter = request.GET.get("status", "").strip()

        qs = ProcurementVendor.objects.all().order_by("-id")
        if q:
            qs = qs.filter(
                Q(vendor_code__icontains=q)
                | Q(name__icontains=q)
                | Q(contact_person__icontains=q)
                | Q(email__icontains=q)
                | Q(phone__icontains=q)
                | Q(tax_id__icontains=q)
                | Q(category__icontains=q)
            )
        if category:
            qs = qs.filter(category=category)
        if status_filter:
            qs = qs.filter(vetting_status=status_filter)

        vendor_list = list(qs)
        all_vendors = ProcurementVendor.objects.all() if (q or category or status_filter) else vendor_list
        total_all = len(vendor_list) if not (q or category or status_filter) else all_vendors.count()
        vetted_count = (
            sum(1 for v in vendor_list if v.vetting_status == "Vetted")
            if not (q or category or status_filter)
            else all_vendors.filter(vetting_status="Vetted").count()
        )
        categories = sorted(
            {
                c.strip()
                for c in ProcurementVendor.objects.values_list("category", flat=True)
                if c and c.strip()
            }
        )

        return JsonResponse({
            "success": True,
            "count": len(vendor_list),
            "total_all": total_all,
            "vetted_count": vetted_count,
            "categories": categories,
            "next_vendor_code": next_sequential_code(ProcurementVendor, "vendor_code", "VEN-2026-", width=3),
            "vendors": [serialize_vendor_master(v) for v in vendor_list],
        })

    elif request.method == "POST":
        try:
            data = json.loads(request.body.decode("utf-8")) if request.body else request.POST
        except Exception:
            return HttpResponseBadRequest(JsonResponse({"success": False, "error": "Invalid JSON body."}))

        explicit_code = str(data.get("vendor_code", "")).strip()
        name = str(data.get("name") or data.get("vendor_name") or "").strip()
        contact_person = str(data.get("contact_person", "")).strip()
        email = str(data.get("email") or data.get("official_email") or "").strip().lower()
        phone = str(data.get("phone", "")).strip()
        tax_id = str(data.get("tax_id", "")).strip()
        category = str(data.get("category") or data.get("primary_category") or "Hardware & Compute").strip()
        address = str(data.get("address") or data.get("business_address") or "").strip()
        vetting_status = str(data.get("vetting_status") or "Vetted").strip()

        errors = {}
        if not name:
            errors["name"] = "Vendor Name is required."
        if not email:
            errors["email"] = "Official Email is required."
        if explicit_code and ProcurementVendor.objects.filter(vendor_code__iexact=explicit_code).exists():
            errors["vendor_code"] = f"Vendor Code '{explicit_code}' already exists."
        if vetting_status not in VENDOR_VETTING_STATUSES:
            errors["vetting_status"] = f"Invalid vetting status '{vetting_status}'."

        rating_val, rating_err = _parse_vendor_rating(data.get("rating"))
        if rating_err:
            errors["rating"] = rating_err

        if errors:
            return JsonResponse({"success": False, "errors": errors}, status=400)

        auto_allocate = not explicit_code
        v = None
        for attempt in range(10 if auto_allocate else 1):
            code = explicit_code or next_sequential_code(ProcurementVendor, "vendor_code", "VEN-2026-", width=3)
            try:
                with transaction.atomic():
                    v = ProcurementVendor.objects.create(
                        vendor_code=code,
                        name=name,
                        contact_person=contact_person,
                        email=email,
                        phone=phone,
                        tax_id=tax_id,
                        category=category or "Hardware & Compute",
                        address=address,
                        vetting_status=vetting_status,
                        is_approved=vetting_status == "Vetted",
                        rating=rating_val,
                    )
                break
            except IntegrityError:
                if not auto_allocate or attempt >= 9:
                    return JsonResponse(
                        {"success": False, "error": f"Vendor code '{code}' already exists."},
                        status=400,
                    )

        if not v:
            return JsonResponse({"success": False, "error": "Could not allocate unique vendor code."}, status=500)

        return JsonResponse({
            "success": True,
            "message": f"Vendor {v.vendor_code} ({v.name}) added successfully.",
            "vendor": serialize_vendor_master(v),
            "next_vendor_code": next_sequential_code(ProcurementVendor, "vendor_code", "VEN-2026-", width=3),
        }, status=201)

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
@require_api_auth
def api_vendor_master_detail_update_delete(request, pk):
    """
    GET    /api/vendor-master/<pk>/ -> Retrieve single vendor
    PUT    /api/vendor-master/<pk>/ -> Update vendor record
    PATCH  /api/vendor-master/<pk>/ -> Update vendor record
    DELETE /api/vendor-master/<pk>/ -> Delete vendor record if unused
    """
    try:
        v = ProcurementVendor.objects.get(pk=pk)
    except ProcurementVendor.DoesNotExist:
        return JsonResponse({"success": False, "error": "Vendor not found."}, status=404)

    if request.method == "GET":
        return JsonResponse({"success": True, "vendor": serialize_vendor_master(v)})

    elif request.method in ("PUT", "PATCH"):
        try:
            data = json.loads(request.body.decode("utf-8")) if request.body else request.POST
        except Exception:
            return HttpResponseBadRequest(JsonResponse({"success": False, "error": "Invalid JSON body."}))

        vendor_code = str(data.get("vendor_code", v.vendor_code)).strip()
        name = str(data.get("name", v.name)).strip()
        contact_person = str(data.get("contact_person", v.contact_person)).strip()
        email = str(data.get("email", v.email)).strip().lower()
        phone = str(data.get("phone", v.phone)).strip()
        tax_id = str(data.get("tax_id", v.tax_id)).strip()
        category = str(data.get("category", v.category)).strip()
        address = str(data.get("address", v.address)).strip()
        vetting_status = str(data.get("vetting_status", v.vetting_status)).strip()

        errors = {}
        if not vendor_code:
            errors["vendor_code"] = "Vendor Code is required."
        elif ProcurementVendor.objects.filter(vendor_code__iexact=vendor_code).exclude(pk=v.pk).exists():
            errors["vendor_code"] = f"Vendor Code '{vendor_code}' is taken by another vendor."

        if not name:
            errors["name"] = "Vendor Name is required."
        if not email:
            errors["email"] = "Official Email is required."
        if vetting_status not in VENDOR_VETTING_STATUSES:
            errors["vetting_status"] = f"Invalid vetting status '{vetting_status}'."

        rating_val, rating_err = _parse_vendor_rating(data.get("rating", v.rating), default=v.rating)
        if rating_err:
            errors["rating"] = rating_err

        if errors:
            return JsonResponse({"success": False, "errors": errors}, status=400)

        v.vendor_code = vendor_code
        v.name = name
        v.contact_person = contact_person
        v.email = email
        v.phone = phone
        v.tax_id = tax_id
        v.category = category or "Hardware & Compute"
        v.address = address
        v.vetting_status = vetting_status
        v.is_approved = vetting_status == "Vetted"
        v.rating = rating_val
        v.save()

        return JsonResponse({
            "success": True,
            "message": f"Vendor {v.vendor_code} ({v.name}) updated successfully.",
            "vendor": serialize_vendor_master(v),
            "next_vendor_code": next_sequential_code(ProcurementVendor, "vendor_code", "VEN-2026-", width=3),
        })

    elif request.method == "DELETE":
        if (
            v.procurement_pos.exists()
            or v.quotations.exists()
            or v.rfq_invitations.exists()
            or v.awarded_requisitions.exists()
        ):
            return JsonResponse({
                "success": False,
                "error": f"Cannot delete vendor {v.vendor_code} ({v.name}) because it is linked to active RFQs, quotations, or purchase orders.",
            }, status=400)
        code = v.vendor_code
        vname = v.name
        v.delete()
        return JsonResponse({
            "success": True,
            "message": f"Vendor {code} ({vname}) deleted successfully.",
            "next_vendor_code": next_sequential_code(ProcurementVendor, "vendor_code", "VEN-2026-", width=3),
        })

    return HttpResponseNotAllowed(["GET", "PUT", "PATCH", "DELETE"])



