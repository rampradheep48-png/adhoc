import re

with open("frontend/index.html", "r", encoding="utf-8") as f:
    text = f.read()

# Find all modal-overlay and modal-card lines
for m in re.finditer(r'<div class="modal-(overlay|card)[^"]*"[^>]*>', text):
    print(m.group(0))
