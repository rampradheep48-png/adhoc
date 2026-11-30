import re

with open("frontend/index.html", "r", encoding="utf-8") as f:
    text = f.read()

matches = re.findall(r'<tbody id="([^"]+)"', text)
for m in matches:
    print(m)
