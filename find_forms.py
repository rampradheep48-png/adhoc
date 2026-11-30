import re

with open("frontend/index.html", "r", encoding="utf-8") as f:
    text = f.read()

forms = re.findall(r'<form\s+id="([^"]+)"', text)
print("Forms found:")
for fm in forms:
    print(" -", fm)
