import os
import sys
import time
import random
import threading
from datetime import date, timedelta
from urllib.parse import urlparse
import requests
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE_URL = os.environ.get("BASE_URL", "http://localhost:8000")


def clone_session(source):
    session = requests.Session()
    session.cookies.update(source.cookies)
    return session


def run_stress_test():
    print("=" * 70)
    print("STARTING PROCUREMENT STRESS TEST SUITE")
    print("=" * 70)

    parsed_base_url = urlparse(BASE_URL)
    hostname = (parsed_base_url.hostname or "").lower()
    print(f"Target Server: {hostname or 'invalid URL'}")
    if hostname not in ("localhost", "127.0.0.1", "::1") and os.environ.get("ALLOW_REMOTE_STRESS_TEST") != "1":
        print("[FAIL] Refusing to send write traffic to a remote host without ALLOW_REMOTE_STRESS_TEST=1.")
        return False

    # Step 1: Health check
    session = requests.Session()
    try:
        r = session.get(f"{BASE_URL}/", timeout=5)
        if r.status_code != 200:
            print(f"[FAIL] Server root returned {r.status_code}")
            return False
        print(f"[PASS] Root application reachable (HTTP 200)")
    except Exception as e:
        print(f"[FAIL] Server connection error: {type(e).__name__}")
        return False

    # Step 2: Multi-Role Authentication Stress Test
    print("\n--- PHASE 1: MULTI-ROLE CONCURRENT AUTHENTICATION ---")
    roles = [
        ("admin", "adhoc_owner_Admin@123", "ADMIN"),
        ("Admin lite", "adhoc_owner_Admin_lite@123", "ADMIN_LITE"),
        ("requester", "adhoc_owner _req@123", "REQUESTER"),
        ("hod", "adhoc_owner _hod@123", "HOD"),
        ("prochead", "adhoc_owner _pro_head@123", "PROCUREMENT_HEAD"),
        ("procofficer", "adhoc_owner _pro_officer@123", "PROCUREMENT_OFFICER"),
    ]

    auth_success = 0
    sessions = {}

    def test_login(username, password, expected_role):
        s = requests.Session()
        try:
            res = s.post(
                f"{BASE_URL}/api/auth/login/",
                json={"username": username, "password": password},
                timeout=15
            )
            if res.status_code == 200:
                data = res.json()
                user_data = data.get("user", {})
                actual_role = str(user_data.get("role_code") or user_data.get("role") or "").upper()
                if actual_role == expected_role:
                    return username, s, actual_role
                print(f"[FAIL] {username} received unexpected role {actual_role!r}.")
            else:
                print(f"[FAIL] Login failed for {username} with HTTP {res.status_code}.")
        except Exception as e:
            print(f"Login attempt error for {username}: {type(e).__name__}")
        return username, None, None

    with ThreadPoolExecutor(max_workers=5) as executor:
        futures = [executor.submit(test_login, u, p, r) for u, p, r in roles * 2]
        for f in as_completed(futures):
            u, s, role = f.result()
            if s:
                auth_success += 1
                if u not in sessions:
                    sessions[u] = s

    expected_logins = len(roles) * 2
    print(f"[{'PASS' if auth_success == expected_logins else 'FAIL'}] Concurrent role logins: {auth_success}/{expected_logins}")
    if auth_success != expected_logins:
        return False

    admin_session = sessions.get("admin")
    lite_session = sessions.get("Admin lite")
    requester_session = sessions.get("requester")
    hod_session = sessions.get("hod")
    head_session = sessions.get("prochead")
    officer_session = sessions.get("procofficer")

    if not admin_session:
        print("[FAIL] Admin session could not be established")
        return False
    if not all((lite_session, requester_session, hod_session, head_session, officer_session)):
        print("[FAIL] One or more required role sessions are missing.")
        return False

    # Step 3: Strict RBAC Security Stress Test
    print("\n--- PHASE 2: STRICT RBAC CONCURRENCY SECURITY CHECK ---")
    rbac_pass = True
    if lite_session:
        endpoints = [
            "/api/procurement/requisitions/",
            "/api/procurement/hod/pending/",
            "/api/procurement/hod/approved/",
            "/api/procurement/head/approved-prs/",
            "/api/procurement/head/assignments/",
            "/api/procurement/head/officers/",
            "/api/procurement/officer/my-assignments/",
            "/api/procurement/rfqs/",
            "/api/procurement/audit-logs/",
        ]
        def check_lite_403(ep):
            resp = clone_session(lite_session).get(f"{BASE_URL}{ep}", timeout=5)
            return ep, resp.status_code

        with ThreadPoolExecutor(max_workers=9) as executor:
            futs = [executor.submit(check_lite_403, ep) for ep in endpoints]
            for f in as_completed(futs):
                ep, code = f.result()
                if code != 403:
                    print(f"[FAIL] Security breach! Admin Lite accessed {ep} with HTTP {code}")
                    rbac_pass = False
        if rbac_pass:
            print("[PASS] Strict 403 Forbidden verified for Admin Lite across all procurement endpoints under concurrency")
        else:
            return False

    # Step 4: High-Volume Concurrent Requisition Creation (Step 1)
    print("\n--- PHASE 3: CONCURRENT REQUISITION GENERATION (25 PRs) ---")
    created_prs = []
    pr_lock = threading.Lock()

    def create_single_pr(i):
        payload = {
            "title": f"Stress Test Requisition #{i:03d} - High Performance Node",
            "department": "Engineering",
            "cost_centre": "CC-ENG-STRESS",
            "required_delivery_date": (date.today() + timedelta(days=20)).isoformat(),
            "urgency": random.choice(["Standard", "High", "Critical"]),
            "business_justification": f"Automated stress testing load verification batch item {i}",
            "specification_notes": "Server hardware for isolated load testing.",
            "items": [
                {"item_name": "Server Blade", "category": "Hardware", "quantity": 2, "unit_measure": "Units", "estimated_unit_price": 2500.00},
                {"item_name": "Rack Mount Rail Kit", "category": "Hardware", "quantity": 2, "unit_measure": "Units", "estimated_unit_price": 150.00}
            ]
        }
        res = clone_session(requester_session).post(f"{BASE_URL}/api/procurement/requisitions/", json=payload, timeout=30)
        if res.status_code in (200, 201):
            pr_data = res.json().get("requisition", {})
            with pr_lock:
                created_prs.append(pr_data)
            return True
        print(f"[FAIL] PR creation {i} returned HTTP {res.status_code}: {res.text[:250]}")
        return False

    t0 = time.time()
    with ThreadPoolExecutor(max_workers=10) as executor:
        results = list(executor.map(create_single_pr, range(1, 26)))
    pr_elapsed = time.time() - t0
    success_count = sum(1 for r in results if r)
    print(f"[{'PASS' if success_count == 25 else 'FAIL'}] Created {success_count}/25 Purchase Requisitions concurrently in {pr_elapsed:.2f}s ({success_count/max(0.01, pr_elapsed):.1f} req/s)")
    if success_count != 25:
        return False

    # Step 5: Concurrent HOD Approval
    print("\n--- PHASE 4: CONCURRENT DEPARTMENT HEAD (HOD) APPROVAL ---")
    hod_approved = 0
    def approve_hod(pr):
        pr_id = pr.get("id")
        if not pr_id: return False
        h_session = clone_session(hod_session)
        res = h_session.post(
            f"{BASE_URL}/api/procurement/hod/{pr_id}/approve/",
            json={"comments": "Approved by Department Head for isolated stress testing."},
            timeout=30
        )
        return res.status_code == 200

    with ThreadPoolExecutor(max_workers=8) as executor:
        hod_results = list(executor.map(approve_hod, created_prs[:10]))
    hod_approved = sum(1 for r in hod_results if r)
    print(f"[{'PASS' if hod_approved == 10 else 'FAIL'}] HOD approvals: {hod_approved}/10")
    if hod_approved != 10:
        return False

    # Step 6: Procurement Head Officer Assignment
    print("\n--- PHASE 5: CONCURRENT OFFICER TASK ASSIGNMENT ---")
    officers_res = clone_session(head_session).get(f"{BASE_URL}/api/procurement/head/officers/", timeout=10)
    officers_list = officers_res.json().get("officers", []) if officers_res.status_code == 200 else []
    target_officer = next((o for o in officers_list if o.get("username") == "procofficer"), None)
    if not target_officer:
        print("[FAIL] The seeded Procurement Officer account was not returned by the officers API.")
        return False
    target_officer_id = target_officer["id"]

    assigned_count = 0
    def assign_officer(pr):
        pr_id = pr.get("id")
        if not pr_id: return False
        res = clone_session(head_session).post(
            f"{BASE_URL}/api/procurement/head/assign/",
            json={"requisition_id": pr_id, "officer_id": target_officer_id, "priority": "High", "expected_completion_date": (date.today() + timedelta(days=10)).isoformat(), "instructions": "Isolated stress test sourcing mandate"},
            timeout=30
        )
        return res.status_code == 200

    with ThreadPoolExecutor(max_workers=6) as executor:
        assign_results = list(executor.map(assign_officer, created_prs[:6]))
    assigned_count = sum(1 for r in assign_results if r)
    print(f"[{'PASS' if assigned_count == 6 else 'FAIL'}] Officer assignments: {assigned_count}/6")
    if assigned_count != 6:
        return False

    # Step 7: Concurrent RFQ Creation
    print("\n--- PHASE 6: CONCURRENT RFQ CREATION ---")
    rfq_ids = []
    vendors_res = clone_session(admin_session).get(f"{BASE_URL}/api/procurement/vendors/", timeout=10)
    vendor_ids = [v["id"] for v in vendors_res.json().get("vendors", [])[:3]] if vendors_res.status_code == 200 else []
    if len(vendor_ids) < 2:
        print("[FAIL] At least two seeded vendors are required for RFQ stress tests.")
        return False
    deadline = (date.today() + timedelta(days=10)).isoformat()

    def create_rfq(pr):
        pr_id = pr.get("id")
        if not pr_id: return None
        res = clone_session(officer_session).post(
            f"{BASE_URL}/api/procurement/rfqs/",
            json={
                "requisition_id": pr_id,
                "title": f"RFQ for {pr.get('requisition_id')}",
                "delivery_location": "Main Campus Data Center Building B",
                "submission_deadline": deadline,
                "vendor_ids": vendor_ids
            },
            timeout=30
        )
        if res.status_code in (200, 201):
            return res.json().get("rfq", {}).get("id")
        print(f"[FAIL] RFQ creation for PR {pr_id} returned HTTP {res.status_code}: {res.text[:250]}")
        return None

    with ThreadPoolExecutor(max_workers=4) as executor:
        rfq_futures = [executor.submit(create_rfq, pr) for pr in created_prs[:4]]
        for f in as_completed(rfq_futures):
            rid = f.result()
            if rid:
                rfq_ids.append(rid)
    print(f"[{'PASS' if len(rfq_ids) == 4 else 'FAIL'}] RFQs created: {len(rfq_ids)}/4")
    if len(rfq_ids) != 4:
        return False

    # Step 8: PDF Generation Load Test
    print("\n--- PHASE 7: CONCURRENT REPORTLAB PDF GENERATION ---")
    pdf_success = 0
    def download_pdf(rid):
        res = clone_session(admin_session).get(f"{BASE_URL}/api/procurement/rfqs/{rid}/pdf/", timeout=30)
        return res.status_code == 200 and res.content.startswith(b"%PDF-") and len(res.content) > 500

    with ThreadPoolExecutor(max_workers=4) as executor:
        pdf_results = list(executor.map(download_pdf, rfq_ids))
    pdf_success = sum(1 for r in pdf_results if r)
    print(f"[{'PASS' if pdf_success == 4 else 'FAIL'}] RFQ PDFs generated: {pdf_success}/4")
    if pdf_success != 4:
        return False

    # Step 9: Audit Log Integrity Verification
    print("\n--- PHASE 8: AUDIT LOG INTEGRITY & QUERY PERFORMANCE ---")
    t0 = time.time()
    audit_res = clone_session(admin_session).get(f"{BASE_URL}/api/procurement/audit-logs/", timeout=10)
    audit_elapsed = time.time() - t0
    if audit_res.status_code == 200:
        logs = audit_res.json().get("audit_logs", [])
        if not logs:
            print("[FAIL] Audit trail returned no records after approvals and assignments.")
            return False
        print(f"[PASS] Retrieved {len(logs)} audit trail records in {audit_elapsed:.3f}s")
    else:
        print(f"[FAIL] Audit trail query failed with {audit_res.status_code}")
        return False

    print("\n" + "=" * 70)
    print("ALL 8 CURRENT-WORKFLOW STRESS PHASES PASSED ON THE CONFIGURED TEST TARGET.")
    print("=" * 70)
    return True

if __name__ == "__main__":
    success = run_stress_test()
    sys.exit(0 if success else 1)
