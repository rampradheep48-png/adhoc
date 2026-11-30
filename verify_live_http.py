import urllib.request
import json
import http.cookiejar

cj = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))

# 1. Test Static & HTML
res_html = opener.open('http://127.0.0.1:8000/')
assert res_html.status == 200, f'HTML status {res_html.status}'
content = res_html.read().decode('utf-8')
assert 'procurement.js' in content, 'procurement.js not found in HTML'
assert 'id="viewProcurement"' in content, 'viewProcurement not found in HTML'
assert 'id="navProcurementBtn"' in content, 'navProcurementBtn not found in HTML'
print('1. GET / - 200 OK (HTML contains viewProcurement and procurement.js)')

res_js = opener.open('http://127.0.0.1:8000/procurement.js')
assert res_js.status == 200, f'JS status {res_js.status}'
print('2. GET /procurement.js - 200 OK')

# 2. Test Admin Login
login_data = json.dumps({'username': 'admin', 'password': 'admin123'}).encode('utf-8')
req = urllib.request.Request('http://127.0.0.1:8000/api/auth/login/', data=login_data, headers={'Content-Type': 'application/json'})
res_login = opener.open(req)
assert res_login.status == 200
login_json = json.loads(res_login.read().decode('utf-8'))
assert login_json['user']['role'] == 'admin'
print(f"3. POST /api/auth/login/ - 200 OK, Logged in as Admin: {login_json['user']['name']}")

# 3. Test Procurement Dashboard
res_dash = opener.open('http://127.0.0.1:8000/api/procurement/dashboard/')
assert res_dash.status == 200
dash_json = json.loads(res_dash.read().decode('utf-8'))
print(f"4. GET /api/procurement/dashboard/ - 200 OK, Total Requisitions: {dash_json['kpis']['total_requisitions']}")

# 4. Test Flowchart Data
res_fc = opener.open('http://127.0.0.1:8000/api/procurement/flowchart-data/?req_id=REQ-2026-001')
assert res_fc.status == 200
fc_json = json.loads(res_fc.read().decode('utf-8'))
print(f"5. GET /api/procurement/flowchart-data/ - 200 OK, Steps returned: {len(fc_json['steps'])}")

# 5. Test PO PDF download
res_pdf = opener.open('http://127.0.0.1:8000/api/procurement/requisitions/1/po-pdf/')
assert res_pdf.status == 200
assert res_pdf.headers.get('Content-Type') == 'application/pdf'
pdf_bytes = res_pdf.read()
print(f"6. GET /api/procurement/requisitions/1/po-pdf/ - 200 OK, PDF Bytes: {len(pdf_bytes)}")

# 6. Test Admin Lite Login & Restrictions
cj2 = http.cookiejar.CookieJar()
opener2 = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj2))
login_lite_data = json.dumps({'username': 'employee', 'password': 'employee1'}).encode('utf-8')
req2 = urllib.request.Request('http://127.0.0.1:8000/api/auth/login/', data=login_lite_data, headers={'Content-Type': 'application/json'})
res_lite_login = opener2.open(req2)
assert res_lite_login.status == 200
lite_json = json.loads(res_lite_login.read().decode('utf-8'))
assert lite_json['user']['role'] == 'admin_lite'
print(f"7. POST /api/auth/login/ - 200 OK, Logged in as Admin Lite: {lite_json['user']['name']} (role: {lite_json['user']['role']})")

try:
    opener2.open('http://127.0.0.1:8000/api/procurement/dashboard/')
    assert False, "Admin Lite should have received 403 Forbidden"
except urllib.error.HTTPError as e:
    assert e.code == 403
    print(f"8. GET /api/procurement/dashboard/ as Admin Lite - Correctly rejected with HTTP {e.code} Forbidden!")

# Verify Admin Lite can still access existing Purchase Orders
res_po = opener2.open('http://127.0.0.1:8000/api/purchase-orders/')
assert res_po.status == 200
po_json = json.loads(res_po.read().decode('utf-8'))
print(f"9. GET /api/purchase-orders/ as Admin Lite - 200 OK, Access intact: {po_json['count']} POs")

print("\n=== ALL 9 LIVE HTTP ENDPOINTS & ACCESS CONTROL TESTS PASSED 100% ===")
