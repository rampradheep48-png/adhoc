import shutil
import filecmp
from pathlib import Path

# 1. Sync frontend/index.html to template locations
tmpl1 = Path("adhoc/templates/adhoc/index.html")
tmpl2 = Path("backend/adhoc/templates/adhoc/index.html")
src_html = Path("frontend/index.html")

if tmpl1.parent.exists():
    shutil.copy2(src_html, tmpl1)
    print("Copied to adhoc/templates/adhoc/index.html")
if tmpl2.parent.exists():
    shutil.copy2(src_html, tmpl2)
    print("Copied to backend/adhoc/templates/adhoc/index.html")

# Sync static CSS & JS
src_css = Path("frontend/style.css")
src_app = Path("frontend/app.js")
src_proc = Path("frontend/procurement.js")
for dst_dir in [Path("adhoc/static/adhoc"), Path("backend/adhoc/static/adhoc")]:
    if dst_dir.exists():
        shutil.copy2(src_css, dst_dir / "style.css")
        shutil.copy2(src_app, dst_dir / "app.js")
        shutil.copy2(src_proc, dst_dir / "procurement.js")
        print(f"Copied static assets to {dst_dir}")

# 2. Sync backend adhoc/ to backend/adhoc/
src_adhoc = Path("adhoc")
dst_adhoc = Path("backend/adhoc")

files_to_sync = [
    "models.py",
    "views.py",
    "api_views.py",
    "procurement_api.py",
    "procurement_engine.py",
    "procurement_pdf.py",
    "urls.py",
]

for fname in files_to_sync:
    f1 = src_adhoc / fname
    f2 = dst_adhoc / fname
    if f1.exists():
        shutil.copy2(f1, f2)
        print(f"Synced {fname} to backend/adhoc/")

# Sync migrations
mig_src = src_adhoc / "migrations"
mig_dst = dst_adhoc / "migrations"
if mig_src.exists() and mig_dst.exists():
    for mf in mig_src.glob("*.py"):
        shutil.copy2(mf, mig_dst / mf.name)
    print("Synced migrations.")

print("All files synchronized successfully.")
