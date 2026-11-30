from django.contrib import admin
from .models import Employee, PurchaseOrder, PurchaseOrderItem


@admin.register(Employee)
class EmployeeAdmin(admin.ModelAdmin):
    list_display = ("emp_id", "name", "email", "department", "designation", "created_at")
    search_fields = ("emp_id", "name", "email", "designation")
    list_filter = ("department",)
    ordering = ("emp_id",)


class PurchaseOrderItemInline(admin.TabularInline):
    model = PurchaseOrderItem
    extra = 1
    fields = ("product_name", "product_type", "quantity", "unit_price", "discount_percent", "line_total")


@admin.register(PurchaseOrder)
class PurchaseOrderAdmin(admin.ModelAdmin):
    list_display = ("po_number", "vendor_name", "order_date", "subtotal_amount", "discount_amount", "total_amount", "status", "created_at")
    search_fields = ("po_number", "vendor_name", "company_details", "description")
    list_filter = ("status", "order_date")
    ordering = ("-id",)
    inlines = [PurchaseOrderItemInline]


@admin.register(PurchaseOrderItem)
class PurchaseOrderItemAdmin(admin.ModelAdmin):
    list_display = ("id", "purchase_order", "product_name", "product_type", "quantity", "unit_price", "discount_percent", "line_total")
    search_fields = ("product_name", "product_type", "purchase_order__po_number")

