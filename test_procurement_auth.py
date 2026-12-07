import os
import sys
import django
import json

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "adhoc_site.settings")
django.setup()

from django.test import Client

def run_tests():
    c = Client()
    print("--- 1. Testing Anonymous Access to /api/procurement/dashboard/ ---")
    res = c.get("/api/procurement/dashboard/")
    print(f"Status Code: {res.status_code}")
    data = res.json()
    print(f"Response: {data}")
    assert res.status_code == 401, f"Expected 401, got {res.status_code}"
    assert data.get("code") == "UNAUTHENTICATED", f"Expected UNAUTHENTICATED, got {data.get('code')}"
    print("PASS: Anonymous user correctly rejected with 401.")

    print("\n--- 2. Testing Admin Lite (employee) Login & Restrictions ---")
    login_res = c.post("/api/auth/login/", data=json.dumps({"username": "employee", "password": "adhoc_owner_Admin_lite@123"}), content_type="application/json")
    print(f"Login Status: {login_res.status_code}")
    login_data = login_res.json()
    print(f"User Role: {login_data['user']['role']}")
    assert login_data["user"]["role"] == "admin_lite", f"Expected admin_lite, got {login_data['user']['role']}"

    # Test Admin Lite trying to access Procurement Dashboard
    proc_res = c.get("/api/procurement/dashboard/")
    print(f"Procurement Access Status Code: {proc_res.status_code}")
    proc_data = proc_res.json()
    print(f"Procurement Response: {proc_data}")
    assert proc_res.status_code == 403, f"Expected 403, got {proc_res.status_code}"
    assert proc_data.get("code") == "FORBIDDEN", f"Expected FORBIDDEN, got {proc_data.get('code')}"
    print("PASS: Admin Lite correctly blocked from Procurement with 403 Forbidden.")

    # Test Admin Lite still has full access to existing Purchase Orders
    po_res = c.get("/api/purchase-orders/")
    print(f"Purchase Order Access Status Code: {po_res.status_code}")
    assert po_res.status_code == 200, f"Expected 200, got {po_res.status_code}"
    print("PASS: Admin Lite retains full access to existing Purchase module.")

    print("\n--- 3. Testing Full Admin (admin) Login & Access ---")
    c.post("/api/auth/logout/")
    admin_login = c.post("/api/auth/login/", data=json.dumps({"username": "admin", "password": "adhoc_owner_Admin@123"}), content_type="application/json")
    print(f"Admin Login Status: {admin_login.status_code}")
    admin_user_data = admin_login.json()
    print(f"User Role: {admin_user_data['user']['role']}")
    assert admin_user_data["user"]["role"] == "admin", f"Expected admin, got {admin_user_data['user']['role']}"

    admin_proc_res = c.get("/api/procurement/dashboard/")
    print(f"Admin Procurement Access Status: {admin_proc_res.status_code}")
    admin_proc_data = admin_proc_res.json()
    assert admin_proc_res.status_code == 200, f"Expected 200, got {admin_proc_res.status_code}"
    print(f"KPIs returned: {admin_proc_data['kpis']}")
    print("PASS: Admin has full access to Procurement Management Module.")

    print("\n--- 4. Testing Flowchart & Requisitions APIs ---")
    fc_res = c.get("/api/procurement/flowchart-data/?req_id=REQ-2026-001")
    assert fc_res.status_code == 200, f"Expected 200, got {fc_res.status_code}"
    fc_data = fc_res.json()
    assert len(fc_data["steps"]) == 14, f"Expected 14 steps, got {len(fc_data['steps'])}"
    print(f"Flowchart Steps count: {len(fc_data['steps'])} steps verified.")
    print(f"Requisition REQ-2026-001 state: {fc_data['requisition']['status']}")

    print("\n--- 5. Testing PO PDF Generation ---")
    pdf_res = c.get("/api/procurement/requisitions/1/po-pdf/")
    assert pdf_res.status_code == 200, f"Expected 200, got {pdf_res.status_code}"
    assert pdf_res["Content-Type"] == "application/pdf", f"Expected application/pdf, got {pdf_res['Content-Type']}"
    assert len(pdf_res.content) > 1000, f"Expected valid PDF binary, got {len(pdf_res.content)} bytes"
    print(f"Generated PDF PO for REQ-2026-001 ({len(pdf_res.content)} bytes).")

    print("\nALL 5 TEST SUITES PASSED PERFECTLY!")

if __name__ == "__main__":
    run_tests()
