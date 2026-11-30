import re

with open("frontend/index.html", "r", encoding="utf-8") as f:
    text = f.read()

for m in re.finditer(r'<div class="modal-body"[^>]*>', text):
    print(m.group(0))
