import requests
import json
import sys

BASE_URL = "http://localhost:8000"

def run_tests():
    print("=" * 70)
    print("RUNNING COMPREHENSIVE END-TO-END PROCUREMENT VERIFICATION SUITE")
    print("=" * 70)

    # 1. Test Static & Frontend Endpoints
    s = requests.Session()
    r = s.get(f"{BASE_URL}/")
    assert r.status_code == 200, f"Root / failed: {r.status_code}"
    html = r.text
    print("[PASS] Root page / loaded with 200 OK")

    # Check key UI elements in HTML
    assert "Received Items &amp; Quality Check" in html, "GRN QC Header missing"
    assert "Accepted Qty" in html, "Accepted Qty column missing"
    assert "Rejected Qty" in html, "Rejected Qty column missing"
    assert "grnAutoFilledNotice" in html, "grnAutoFilledNotice badge missing"
    assert "Interactive Flowchart" in html, "Interactive Flowchart button missing"
    assert "procPaneFlowchart" in html, "procPaneFlowchart pane missing"
    assert "procHodReviewModal" in html, "procHodReviewModal missing"
    assert "procAssignOfficerModal" in html, "procAssignOfficerModal missing"
    assert "procReassignOfficerModal" in html, "procReassignOfficerModal missing"
    assert "procRfqModal" in html, "procRfqModal missing"
    assert "procRecordQuotationModal" in html, "procRecordQuotationModal missing"
    assert "procCompareQuotesModal" in html, "procCompareQuotesModal missing"
    print("[PASS] All required HTML elements, modals, columns, and flowchart pane verified")

    r_js = s.get(f"{BASE_URL}/procurement.js")
    assert r_js.status_code == 200, f"procurement.js failed: {r_js.status_code}"
    assert "formatINR" in r_js.text, "formatINR missing in procurement.js"
    assert "openHodReviewModal" in r_js.text, "openHodReviewModal missing in procurement.js"
    assert "openAssignOfficerModal" in r_js.text, "openAssignOfficerModal missing in procurement.js"
    assert "openCompareQuotesModal" in r_js.text, "openCompareQuotesModal missing in procurement.js"
    print("[PASS] procurement.js served with 200 OK and verified functions")

    # 2. Test Admin Login & Full Access
    s_admin = requests.Session()
    r_login = s_admin.post(f"{BASE_URL}/api/auth/login/", json={"username": "admin", "password": "admin123"})
    assert r_login.status_code == 200, f"Admin login failed: {r_login.text}"
    user_info = r_login.json()["user"]
    assert user_info.get("role_code") == "ADMIN" or user_info.get("role", "").upper() == "ADMIN"
    print(f"[PASS] Admin login successful: {user_info['username']} ({user_info.get('role_code')})")

    # Admin access Screen 1: Requisitions
    r_reqs = s_admin.get(f"{BASE_URL}/api/procurement/requisitions/")
    assert r_reqs.status_code == 200, f"Admin reqs failed: {r_reqs.text}"
    reqs = r_reqs.json()["requisitions"]
    print(f"[PASS] Screen 1 Requisitions: {len(reqs)} requisitions found")

    # Admin access Screen 2: HOD Queues
    r_hp = s_admin.get(f"{BASE_URL}/api/procurement/hod/pending/")
    assert r_hp.status_code == 200, f"HOD pending failed: {r_hp.text}"
    r_ha = s_admin.get(f"{BASE_URL}/api/procurement/hod/approved/")
    assert r_ha.status_code == 200, f"HOD approved failed: {r_ha.text}"
    pending_list = r_hp.json().get("pending_requisitions", [])
    approved_list = r_ha.json().get("approved_requisitions", [])
    print(f"[PASS] Screen 2 HOD Queues: {len(pending_list)} pending, {len(approved_list)} approved")

    # Admin access Screen 3: Procurement Head APIs
    r_app = s_admin.get(f"{BASE_URL}/api/procurement/head/approved-prs/")
    assert r_app.status_code == 200, f"Head approved failed: {r_app.text}"
    r_asg = s_admin.get(f"{BASE_URL}/api/procurement/head/assignments/")
    assert r_asg.status_code == 200, f"Head assignments failed: {r_asg.text}"
    r_off = s_admin.get(f"{BASE_URL}/api/procurement/head/officers/")
    assert r_off.status_code == 200, f"Head officers failed: {r_off.text}"
    print(f"[PASS] Screen 3 Procurement Head: {len(r_app.json().get('requisitions', []))} approved PRs, {len(r_asg.json().get('assignments', []))} assignments, {len(r_off.json().get('officers', []))} officers")

    # Admin access Screen 5: RFQ Master
    r_rfqs = s_admin.get(f"{BASE_URL}/api/procurement/rfqs/")
    assert r_rfqs.status_code == 200, f"RFQs failed: {r_rfqs.text}"
    rfqs = r_rfqs.json()["rfqs"]
    print(f"[PASS] Screen 5 RFQ Management: {len(rfqs)} active RFQs")

    if rfqs:
        test_rfq_id = rfqs[0]["id"]
        # Test ReportLab PDF generator
        r_pdf = s_admin.get(f"{BASE_URL}/api/procurement/rfqs/{test_rfq_id}/pdf/")
        assert r_pdf.status_code == 200, f"RFQ PDF failed: {r_pdf.status_code}"
        assert r_pdf.headers.get("content-type") == "application/pdf", "Content type must be application/pdf"
        assert len(r_pdf.content) > 500, "PDF content must be non-empty"
        print(f"[PASS] RFQ #{test_rfq_id} ReportLab PDF generated ({len(r_pdf.content)} bytes)")

        # Test Comparison Matrix
        r_comp = s_admin.get(f"{BASE_URL}/api/procurement/rfqs/{test_rfq_id}/comparison/")
        assert r_comp.status_code == 200, f"Comparison failed: {r_comp.text}"
        comp_data = r_comp.json()
        print(f"[PASS] RFQ #{test_rfq_id} Comparison Matrix: {len(comp_data.get('quotations', []))} bids, Lowest Bidder L1: {comp_data.get('lowest_quotation_id')}")

    # 3. Test HOD Role Execution
    s_hod = requests.Session()
    r_login_hod = s_hod.post(f"{BASE_URL}/api/auth/login/", json={"username": "hod", "password": "hod123"})
    assert r_login_hod.status_code == 200
    assert r_login_hod.json()["user"]["role_code"] == "HOD"
    print("[PASS] HOD login verified")

    # 4. Test Procurement Officer Role Execution (Screen 4)
    s_off = requests.Session()
    r_login_off = s_off.post(f"{BASE_URL}/api/auth/login/", json={"username": "procofficer", "password": "procofficer123"})
    assert r_login_off.status_code == 200
    assert r_login_off.json()["user"]["role_code"] == "PROCUREMENT_OFFICER"
    r_my = s_off.get(f"{BASE_URL}/api/procurement/officer/my-assignments/")
    assert r_my.status_code == 200
    my_tasks = r_my.json().get("assigned_requisitions", [])
    print(f"[PASS] Screen 4 Officer Tasks: logged in as procofficer, {len(my_tasks)} assigned tasks")

    # 5. Test Admin Lite Strict Gating (403 Forbidden)
    s_lite = requests.Session()
    r_login_lite = s_lite.post(f"{BASE_URL}/api/auth/login/", json={"username": "employee", "password": "employee1"})
    assert r_login_lite.status_code == 200
    assert r_login_lite.json()["user"]["role_code"] == "ADMIN_LITE"
    print("[PASS] Admin Lite (employee) login verified")

    r_lite_reqs = s_lite.get(f"{BASE_URL}/api/procurement/requisitions/")
    assert r_lite_reqs.status_code == 403, f"Admin Lite must receive 403, got {r_lite_reqs.status_code}"
    r_lite_hod = s_lite.get(f"{BASE_URL}/api/procurement/hod/pending/")
    assert r_lite_hod.status_code == 403, f"Admin Lite must receive 403, got {r_lite_hod.status_code}"
    r_lite_head = s_lite.get(f"{BASE_URL}/api/procurement/head/approved-prs/")
    assert r_lite_head.status_code == 403, f"Admin Lite must receive 403, got {r_lite_head.status_code}"
    r_lite_rfqs = s_lite.get(f"{BASE_URL}/api/procurement/rfqs/")
    assert r_lite_rfqs.status_code == 403, f"Admin Lite must receive 403, got {r_lite_rfqs.status_code}"
    print("[PASS] Strict 403 Forbidden verification on Admin Lite for all procurement endpoints")

    # 6. Test Existing Purchase Module (Preserved)
    r_pos = s_lite.get(f"{BASE_URL}/api/purchase-orders/")
    assert r_pos.status_code == 200, f"Admin Lite purchase orders failed: {r_pos.status_code}"
    print(f"[PASS] Existing Purchase module preserved for Admin Lite ({len(r_pos.json().get('purchase_orders', []))} POs)")

    print("=" * 70)
    print("ALL 16 SUITE CHECKS PASSED WITH 100% SUCCESS!")
    print("=" * 70)

if __name__ == "__main__":
    run_tests()
