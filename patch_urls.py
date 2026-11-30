with open("adhoc/urls.py", "r", encoding="utf-8") as f:
    text = f.read()

target = '    path("api/procurement/officers/", procurement_api.api_officers_list, name="api_officers_list"),'
replacement = '''    path("api/procurement/officers/", procurement_api.api_officers_list, name="api_officers_list"),
    path("api/procurement/head/officers/", procurement_api.api_officers_list, name="api_head_officers_list"),
    path("api/procurement/head/assign/", procurement_api.api_assign_officer, name="api_head_assign_officer"),
    path("api/procurement/head/reassign/", procurement_api.api_reassign_officer, name="api_head_reassign_officer"),'''

if target in text:
    text = text.replace(target, replacement, 1)
    with open("adhoc/urls.py", "w", encoding="utf-8") as f:
        f.write(text)
    with open("backend/adhoc/urls.py", "w", encoding="utf-8") as f:
        f.write(text)
    print("Successfully added route aliases to urls.py and backend/adhoc/urls.py")
else:
    print("Warning: target not found in adhoc/urls.py")

# Also update procurement_api.py to accept both pr_id and requisition_id
with open("adhoc/procurement_api.py", "r", encoding="utf-8") as f:
    api_text = f.read()

old_assign = 'req_id = body.get("requisition_id")\n    officer_id = body.get("officer_id")'
new_assign = 'req_id = body.get("requisition_id") or body.get("pr_id")\n    officer_id = body.get("officer_id")'

if old_assign in api_text:
    api_text = api_text.replace(old_assign, new_assign)
    with open("adhoc/procurement_api.py", "w", encoding="utf-8") as f:
        f.write(api_text)
    with open("backend/adhoc/procurement_api.py", "w", encoding="utf-8") as f:
        f.write(api_text)
    print("Successfully updated req_id in adhoc/procurement_api.py")
