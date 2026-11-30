import re

with open("frontend/index.html", "r", encoding="utf-8") as f:
    text = f.read()

ids = re.findall(r'id="([^"]+)"', text)
for i in ids:
    low = i.lower()
    if any(k in low for k in ['hod', 'head', 'officer', 'rfq', 'kpi', 'quote']):
        print(i)
