# Fix Modal Scroll and Background Bleed-Through

# 1. Update frontend/style.css
with open("frontend/style.css", "r", encoding="utf-8") as f:
    css = f.read()

old_modal_css = """/* MODAL STYLING */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(15, 23, 42, 0.65);
  backdrop-filter: blur(4px);
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.modal-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  width: 100%;
  max-width: 680px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35);
  animation: modalPop 0.25s ease-out;
}

@keyframes modalPop {
  from { transform: scale(0.95); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}

.modal-header {
  padding: 18px 24px;
  border-bottom: 1px solid var(--border-color);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-body {
  padding: 20px 24px;
  overflow-y: auto;
  flex: 1;
}

.modal-footer {
  padding: 14px 24px;
  border-top: 1px solid var(--border-color);
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}"""

new_modal_css = """/* MODAL STYLING - FULL RESPONSIVE SCROLL ISOLATION */
body.modal-open {
  overflow: hidden !important;
  touch-action: none;
}

.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(15, 23, 42, 0.65);
  backdrop-filter: blur(4px);
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}

.modal-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  width: 100%;
  max-width: 680px;
  max-height: calc(100vh - 36px);
  display: flex;
  flex-direction: column;
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35);
  animation: modalPop 0.25s ease-out;
  overflow: hidden;
  margin: auto;
  position: relative;
}

/* Ensure forms inside modal cards propagate vertical flex height to modal-body */
.modal-card form {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  margin: 0;
}

@keyframes modalPop {
  from { transform: scale(0.95); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}

.modal-header {
  padding: 16px 24px;
  border-bottom: 1px solid var(--border-color);
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
  background: var(--bg-card);
  z-index: 2;
}

.modal-body {
  padding: 20px 24px;
  overflow-y: auto !important;
  overflow-x: hidden;
  flex: 1 1 auto;
  min-height: 0;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}

.modal-body::-webkit-scrollbar {
  width: 7px;
}
.modal-body::-webkit-scrollbar-track {
  background: #f8fafc;
}
.modal-body::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 4px;
}
.modal-body::-webkit-scrollbar-thumb:hover {
  background: #94a3b8;
}

.modal-footer {
  padding: 14px 24px;
  border-top: 1px solid var(--border-color);
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  flex-shrink: 0;
  background: var(--bg-card);
  z-index: 2;
}"""

if old_modal_css in css:
    css = css.replace(old_modal_css, new_modal_css, 1)
    print("Updated modal CSS in frontend/style.css")
else:
    print("Warning: old_modal_css not found verbatim in frontend/style.css, attempting targeted replacement.")

old_proc_modal_wide = """.proc-modal-wide {
  max-width: 900px;
  width: 95%;
}"""

new_proc_modal_wide = """.proc-modal-wide {
  max-width: 920px;
  width: 95%;
  max-height: calc(100vh - 36px);
}"""

if old_proc_modal_wide in css:
    css = css.replace(old_proc_modal_wide, new_proc_modal_wide, 1)
    print("Updated proc-modal-wide in frontend/style.css")

with open("frontend/style.css", "w", encoding="utf-8") as f:
    f.write(css)

# 2. Update frontend/index.html: procNewReqModal body & INR labels
with open("frontend/index.html", "r", encoding="utf-8") as f:
    html = f.read()

# Replace procNewReqModal body inline style
old_req_body = '<form id="procNewReqForm">\n        <div class="modal-body" style="display:flex;flex-direction:column;gap:18px">'
new_req_body = '<form id="procNewReqForm">\n        <div class="modal-body" style="display:flex;flex-direction:column;gap:18px;max-height:72vh;overflow-y:auto">'

if old_req_body in html:
    html = html.replace(old_req_body, new_req_body, 1)
    print("Updated procNewReqForm modal-body in frontend/index.html")
else:
    print("Warning: old_req_body not found verbatim in frontend/index.html")

# Replace currency label in procNewReqModal
html = html.replace('Total Estimated Cost ($) *', 'Total Estimated Cost (INR ₹) *')
html = html.replace('Est. Unit Price ($)', 'Est. Unit Price (₹)')

# Also ensure assign, reassign, vendor modals have max-height and overflow-y:auto
html = html.replace(
    '<form id="procAssignOfficerForm">\n        <div class="modal-body" style="display:flex;flex-direction:column;gap:14px">',
    '<form id="procAssignOfficerForm">\n        <div class="modal-body" style="display:flex;flex-direction:column;gap:14px;max-height:72vh;overflow-y:auto">'
)
html = html.replace(
    '<form id="procReassignOfficerForm">\n        <div class="modal-body" style="display:flex;flex-direction:column;gap:14px">',
    '<form id="procReassignOfficerForm">\n        <div class="modal-body" style="display:flex;flex-direction:column;gap:14px;max-height:72vh;overflow-y:auto">'
)
html = html.replace(
    '<form id="procNewVendorForm">\n        <div class="modal-body" style="display:flex;flex-direction:column;gap:14px">',
    '<form id="procNewVendorForm">\n        <div class="modal-body" style="display:flex;flex-direction:column;gap:14px;max-height:72vh;overflow-y:auto">'
)

with open("frontend/index.html", "w", encoding="utf-8") as f:
    f.write(html)
print("Updated frontend/index.html with scrollable modal bodies and INR labels.")

# 3. Add Modal Scroll Isolation in frontend/app.js
with open("frontend/app.js", "r", encoding="utf-8") as f:
    app_js = f.read()

scroll_lock_snippet = """
// =========================================================================
// MODAL SCROLL LOCK & BACKGROUND WHEEL ISOLATION
// =========================================================================
function updateModalBodyLock() {
  const visibleModal = document.querySelector(".modal-overlay:not([style*='display: none'])");
  if (visibleModal && getComputedStyle(visibleModal).display !== "none") {
    document.body.classList.add("modal-open");
  } else {
    document.body.classList.remove("modal-open");
  }
}

document.querySelectorAll(".modal-overlay").forEach(overlay => {
  const observer = new MutationObserver(updateModalBodyLock);
  observer.observe(overlay, { attributes: true, attributeFilter: ["style", "class"] });
});

window.addEventListener("wheel", function (e) {
  const activeOverlay = document.querySelector(".modal-overlay:not([style*='display: none'])");
  if (!activeOverlay || getComputedStyle(activeOverlay).display === "none") return;

  const card = activeOverlay.querySelector(".modal-card");
  if (!card) return;

  if (!card.contains(e.target)) {
    // Wheel is on backdrop
    e.preventDefault();
  } else {
    // Inside modal card: prevent wheel bleeding into background when reaching scroll ends
    const body = card.querySelector(".modal-body");
    if (body && body.contains(e.target)) {
      const atTop = body.scrollTop <= 0 && e.deltaY < 0;
      const atBottom = (body.scrollTop + body.clientHeight >= body.scrollHeight - 1) && e.deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    }
  }
}, { passive: false });
"""

if "MODAL SCROLL LOCK & BACKGROUND WHEEL ISOLATION" not in app_js:
    app_js += "\n" + scroll_lock_snippet
    with open("frontend/app.js", "w", encoding="utf-8") as f:
        f.write(app_js)
    print("Added modal scroll lock and wheel isolation to frontend/app.js")
else:
    print("Scroll lock snippet already present in frontend/app.js")
