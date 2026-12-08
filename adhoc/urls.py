from django.urls import path
from . import views
from . import api_views
from . import procurement_api

app_name = "adhoc"

urlpatterns = [
    # Frontend SPA
    path("", views.serve_frontend_index, name="home"),
    path("employees/", views.serve_frontend_index, name="frontend_employees"),
    path("vendor-master/", views.serve_frontend_index, name="frontend_vendor_master"),
    path("purchase/", views.serve_frontend_index, name="frontend_purchase"),
    path("purchase-order/", views.serve_frontend_index, name="frontend_proc_po"),
    path("purchase-orders/", views.serve_frontend_index, name="frontend_purchase_orders"),
    path("accounting/", views.serve_frontend_index, name="frontend_accounting"),
    path("procurement/", views.serve_frontend_index, name="frontend_procurement"),
    path("assets/<path:asset_path>", views.serve_frontend_asset, name="frontend_asset"),
    path("style.css", views.serve_frontend_style, name="frontend_style"),
    path("app.js", views.serve_frontend_script, name="frontend_script"),
    path("procurement.js", views.serve_frontend_procurement_script, name="frontend_procurement_script"),

    # Legacy SSR templates
    path("legacy/employees/", views.employee_master, name="employee_master"),
    path("legacy/employees/<int:pk>/edit/", views.employee_edit, name="employee_edit"),
    path("legacy/employees/<int:pk>/delete/", views.employee_delete, name="employee_delete"),
    path("search/", views.search_view, name="search"),
    path("browser/", views.browser_view, name="browser"),
    path("login/", views.login_view, name="login"),
    path("register/", views.register_view, name="register"),
    path("logout/", views.logout_view, name="logout"),
    path("profile/", views.profile_view, name="profile"),

    # REST APIs: Auth
    path("api/auth/login/", api_views.api_login, name="api_login"),
    path("api/auth/logout/", api_views.api_logout, name="api_logout"),
    path("api/auth/user/", api_views.api_current_user, name="api_current_user"),

    # REST APIs: Employee Master (5 Fields)
    path("api/employees/", api_views.api_employees_list_create, name="api_employees"),
    path("api/employees/<int:pk>/", api_views.api_employee_detail_update_delete, name="api_employee_detail"),
    path("api/departments/", api_views.api_departments, name="api_departments"),

    # REST APIs: Vendor Master
    path("api/vendor-master/", api_views.api_vendor_master_list_create, name="api_vendor_master"),
    path("api/vendor-master/<int:pk>/", api_views.api_vendor_master_detail_update_delete, name="api_vendor_master_detail"),

    # REST APIs: Existing Purchase Module (Preserved for Admin & Admin Lite)
    path("api/purchase-orders/", api_views.api_po_list_create, name="api_po_list_create"),
    path("api/purchase-orders/<int:pk>/", api_views.api_po_detail_update_delete, name="api_po_detail"),
    path("api/purchase-orders/statuses/", api_views.api_po_statuses, name="api_po_statuses"),
    path("api/vendors/", api_views.api_vendors, name="api_vendors"),
    path("api/product-categories/", api_views.api_product_categories, name="api_product_categories"),
    path("api/goods-receipts/", api_views.api_goods_receipts_list_create, name="api_goods_receipts"),
    path("api/goods-receipts/<int:pk>/", api_views.api_goods_receipt_delete, name="api_goods_receipt_delete"),
    path("api/supplier-invoices/", api_views.api_supplier_invoices_list_create, name="api_supplier_invoices"),
    path("api/supplier-invoices/parse-invoice/", api_views.api_supplier_invoice_parse, name="api_supplier_invoice_parse"),
    path("api/supplier-invoices/<int:pk>/", api_views.api_supplier_invoice_delete, name="api_supplier_invoice_delete"),
    path("api/supplier-invoices/<int:pk>/download/", api_views.api_supplier_invoice_download, name="api_supplier_invoice_download"),
    path("api/accounting/", api_views.api_accounting_ledger, name="api_accounting_ledger"),
    path("api/payments/", api_views.api_payments_list_create, name="api_payments_list_create"),
    path("api/payments/<int:pk>/", api_views.api_payment_delete, name="api_payment_delete"),

    # REST APIs: Complete End-to-End Procurement Management System
    path("api/procurement/dashboard/", procurement_api.api_procurement_dashboard, name="api_procurement_dashboard"),
    path("api/procurement/reports/", procurement_api.api_procurement_reports, name="api_procurement_reports"),
    path("api/procurement/flowchart-data/", procurement_api.api_procurement_flowchart_data, name="api_procurement_flowchart_data"),
    path("api/procurement/workflow-overview/", procurement_api.api_workflow_overview, name="api_workflow_overview"),
    path("api/procurement/requisitions/<str:pk>/workflow-status/", procurement_api.api_requisition_workflow_status, name="api_requisition_workflow_status"),

    # Notifications & User Role Management
    path("api/procurement/notifications/", procurement_api.api_notifications, name="api_notifications"),
    path("api/procurement/notifications/mark-read/", procurement_api.api_notifications_mark_read, name="api_notifications_mark_read"),
    path("api/procurement/users/", procurement_api.api_admin_users, name="api_admin_users"),
    path("api/procurement/users/<int:pk>/", procurement_api.api_admin_user_update, name="api_admin_user_update"),

    # Module 1: Purchase Requisition (PR)
    path("api/procurement/requisitions/", procurement_api.api_procurement_requisitions, name="api_procurement_requisitions"),
    path("api/procurement/requisitions/<str:pk>/", procurement_api.api_procurement_requisition_detail, name="api_procurement_requisition_detail"),
    path("api/procurement/requisitions/<str:pk>/submit/", procurement_api.api_pr_submit, name="api_pr_submit"),
    path("api/procurement/requisitions/<str:pk>/pdf/", procurement_api.api_pr_pdf, name="api_pr_pdf"),

    # Module 2: HOD PR Approval
    path("api/procurement/hod/pending/", procurement_api.api_hod_pending, name="api_hod_pending"),
    path("api/procurement/hod/approved/", procurement_api.api_hod_approved, name="api_hod_approved"),
    path("api/procurement/hod/<str:pk>/approve/", procurement_api.api_hod_approve, name="api_hod_approve"),
    path("api/procurement/hod/<str:pk>/reject/", procurement_api.api_hod_reject, name="api_hod_reject"),
    path("api/procurement/hod/<str:pk>/clarify/", procurement_api.api_hod_clarify, name="api_hod_clarify"),

    # Module 3: Procurement Team & Officer Assignment
    path("api/procurement/head/approved-prs/", procurement_api.api_head_approved_prs, name="api_head_approved_prs"),
    path("api/procurement/head/assignments/", procurement_api.api_head_assignments, name="api_head_assignments"),
    path("api/procurement/officers/", procurement_api.api_officers_list, name="api_officers_list"),
    path("api/procurement/head/officers/", procurement_api.api_officers_list, name="api_head_officers_list"),
    path("api/procurement/head/assign/", procurement_api.api_assign_officer, name="api_head_assign_officer"),
    path("api/procurement/head/reassign/", procurement_api.api_reassign_officer, name="api_head_reassign_officer"),
    path("api/procurement/assign/", procurement_api.api_assign_officer, name="api_assign_officer"),
    path("api/procurement/reassign/", procurement_api.api_reassign_officer, name="api_reassign_officer"),
    path("api/procurement/officer/my-assignments/", procurement_api.api_officer_my_assignments, name="api_officer_my_assignments"),

    # Module 4: RFQ & Vendor Quotations
    path("api/procurement/rfqs/", procurement_api.api_rfqs_list_create, name="api_rfqs_list_create"),
    path("api/procurement/rfqs/<int:pk>/", procurement_api.api_rfq_detail, name="api_rfq_detail"),
    path("api/procurement/rfqs/<int:pk>/dispatch/", procurement_api.api_rfq_dispatch, name="api_rfq_dispatch"),
    path("api/procurement/rfqs/<int:pk>/allow-late/", procurement_api.api_rfq_allow_late_submission, name="api_rfq_allow_late"),
    path("api/procurement/rfqs/<int:pk>/pdf/", procurement_api.api_rfq_pdf, name="api_rfq_pdf"),
    path("api/procurement/rfqs/<int:pk>/quotations/", procurement_api.api_rfq_quotations, name="api_rfq_quotations"),
    path("api/procurement/rfqs/<int:pk>/comparison/", procurement_api.api_rfq_comparison, name="api_rfq_comparison"),
    path("api/procurement/rfqs/<int:pk>/submit-selection/", procurement_api.api_rfq_submit_selection, name="api_rfq_submit_selection"),
    path("api/procurement/quotations/<int:pk>/file/", procurement_api.api_quotation_file_download, name="api_quotation_file_download"),
    path("api/procurement/quotations/<int:pk>/correct/", procurement_api.api_quotation_correct, name="api_quotation_correct"),

    # Module 5: Technical Evaluation (Requester)
    path("api/procurement/technical-eval/", procurement_api.api_technical_eval_queue, name="api_technical_eval_queue"),
    path("api/procurement/requisitions/<str:pk>/technical-eval/", procurement_api.api_submit_technical_evaluation, name="api_submit_technical_evaluation"),

    # Module 6: Commercial Evaluation (Accountant)
    path("api/procurement/commercial-eval/", procurement_api.api_commercial_eval_queue, name="api_commercial_eval_queue"),
    path("api/procurement/requisitions/<str:pk>/commercial-eval/", procurement_api.api_submit_commercial_evaluation, name="api_submit_commercial_evaluation"),

    # Module 7: Comparative Statement (CS)
    path("api/procurement/comparative-statements/", procurement_api.api_comparative_statements_list, name="api_comparative_statements_list"),
    path("api/procurement/requisitions/<str:pk>/comparative-statement/", procurement_api.api_create_comparative_statement, name="api_create_comparative_statement"),
    path("api/procurement/comparative-statements/<int:pk>/pdf/", procurement_api.api_cs_pdf, name="api_cs_pdf"),

    # Module 8: Procurement Approval (Procurement Head)
    path("api/procurement/procurement-approval/", procurement_api.api_procurement_approval_queue, name="api_procurement_approval_queue"),
    path("api/procurement/comparative-statements/<int:pk>/procurement-decide/", procurement_api.api_procurement_head_decide, name="api_procurement_head_decide"),

    # Module 9: Final HOD Vendor Approval (HOD)
    path("api/procurement/final-hod-approval/", procurement_api.api_final_hod_approval_queue, name="api_final_hod_approval_queue"),
    path("api/procurement/comparative-statements/<int:pk>/final-hod-decide/", procurement_api.api_final_hod_decide, name="api_final_hod_decide"),

    # Module 10: Purchase Order (PO)
    path("api/procurement/purchase-orders/", procurement_api.api_proc_pos_list, name="api_proc_pos_list"),
    path("api/procurement/requisitions/<str:pk>/create-po/", procurement_api.api_create_proc_po, name="api_create_proc_po"),
    path("api/procurement/purchase-orders/<int:pk>/issue/", procurement_api.api_issue_proc_po, name="api_issue_proc_po"),
    path("api/procurement/purchase-orders/<int:pk>/confirm-supplier/", procurement_api.api_confirm_proc_po_supplier, name="api_confirm_proc_po_supplier"),
    path("api/procurement/purchase-orders/<int:pk>/fulfillment/", procurement_api.api_proc_po_fulfillment, name="api_proc_po_fulfillment"),
    path("api/procurement/purchase-orders/<int:pk>/pdf/", procurement_api.api_proc_po_pdf, name="api_proc_po_pdf"),

    # Module 11: Goods Receipt (GR) & Stock Management
    path("api/procurement/goods-receipts/", procurement_api.api_proc_grns_list_create, name="api_proc_grns_list_create"),
    path("api/procurement/goods-receipts/<int:pk>/confirm/", procurement_api.api_confirm_proc_grn, name="api_confirm_proc_grn"),
    path("api/procurement/stock/", procurement_api.api_stock_inventory, name="api_stock_inventory"),

    # Module 12: Supplier Invoice Entry & Three-Way Matching
    path("api/procurement/invoices/", procurement_api.api_proc_invoices_list_create, name="api_proc_invoices_list_create"),
    path("api/procurement/invoices/<int:pk>/match/", procurement_api.api_proc_invoice_match, name="api_proc_invoice_match"),
    path("api/procurement/invoices/<int:pk>/correct-rematch/", procurement_api.api_proc_invoice_correct_rematch, name="api_proc_invoice_correct_rematch"),
    path("api/procurement/invoices/<int:pk>/investigate/", procurement_api.api_proc_invoice_investigate, name="api_proc_invoice_investigate"),
    path("api/procurement/invoices/<int:pk>/file/", procurement_api.api_proc_invoice_file, name="api_proc_invoice_file"),

    # Vendors, Assets, Licences & Audit Logs
    path("api/procurement/vendors/", procurement_api.api_procurement_vendors, name="api_procurement_vendors"),
    path("api/procurement/vendors/<int:pk>/bank-details/", procurement_api.api_vendor_bank_update, name="api_vendor_bank_update"),
    path("api/procurement/assets/", procurement_api.api_procurement_assets, name="api_procurement_assets"),
    path("api/procurement/licences/", procurement_api.api_procurement_licences, name="api_procurement_licences"),
    path("api/procurement/audit-logs/", procurement_api.api_procurement_audit_logs, name="api_procurement_audit_logs"),

    # Legacy step compatibility endpoints
    path("api/procurement/requisitions/<str:pk>/budget-check/", procurement_api.api_procurement_step_2_budget, name="api_procurement_step_2_budget"),
    path("api/procurement/requisitions/<str:pk>/dept-approve/", procurement_api.api_procurement_step_3_dept_approval, name="api_procurement_step_3_dept_approval"),
    path("api/procurement/requisitions/<str:pk>/rfq/", procurement_api.api_procurement_step_4_rfq, name="api_procurement_step_4_rfq"),
    path("api/procurement/requisitions/<str:pk>/compare-quotes/", procurement_api.api_procurement_step_5_compare_and_pick, name="api_procurement_step_5_compare_and_pick"),
    path("api/procurement/requisitions/<str:pk>/vet-vendor/", procurement_api.api_procurement_step_6_vet_vendor, name="api_procurement_step_6_vet_vendor"),
    path("api/procurement/requisitions/<str:pk>/sign-contract/", procurement_api.api_procurement_step_7_sign_contract, name="api_procurement_step_7_sign_contract"),
    path("api/procurement/requisitions/<str:pk>/issue-po/", procurement_api.api_procurement_step_8_issue_po, name="api_procurement_step_8_issue_po"),
    path("api/procurement/requisitions/<str:pk>/po-pdf/", procurement_api.api_procurement_step_8_po_pdf, name="api_procurement_step_8_po_pdf"),
    path("api/procurement/requisitions/<str:pk>/receive-delivery/", procurement_api.api_procurement_step_9_receive_delivery, name="api_procurement_step_9_receive_delivery"),
    path("api/procurement/requisitions/<str:pk>/match-invoice/", procurement_api.api_procurement_step_10_match_invoice, name="api_procurement_step_10_match_invoice"),
    path("api/procurement/requisitions/<str:pk>/approve-pay/", procurement_api.api_procurement_step_11_approve_and_pay, name="api_procurement_step_11_approve_and_pay"),
    path("api/procurement/requisitions/<str:pk>/record-books/", procurement_api.api_procurement_step_12_record_in_books, name="api_procurement_step_12_record_in_books"),
    path("api/procurement/requisitions/<str:pk>/vendor-scorecard/", procurement_api.api_procurement_step_13_vendor_scorecard, name="api_procurement_step_13_vendor_scorecard"),

    # Legacy Search APIs
    path("api/suggest/", views.api_suggest, name="api_suggest"),
    path("api/search/", views.api_search, name="api_search"),
]
