# Adhoc Enterprise — Complete End-to-End Procurement Management System

An enterprise-grade Django 6 + PostgreSQL + Vanilla JavaScript application combining **Employee Master**, **Purchase & Accounting** (preserved for Admin & Admin Lite), and a complete **14-Stage End-to-End Procurement Management System**.

## Key Architecture & Features
- **Strict Light Mode UI & Clean Typography**: White/light-grey enterprise workspace with zero emojis and crisp SVG iconography.
- **Indian Rupee (`₹`) Native Formatting**: All monetary amounts across UI, backend calculations, 3-way matching, stock valuation, and ReportLab PDFs use `₹` with Indian numbering format (`₹1,25,000.00`).
- **Role-Based Access Control (Enforced in Django Backend)**:
  - **ADMIN**: Full access across all modules, approvals, reports, audit trail, and User/Role Administration.
  - **ADMIN_LITE**: Preserved Employee Master, Purchase (`Order`, `Goods Received`, `Supplier Invoice Entry`), and Accounting access; blocked (`403 Forbidden`) from the Procurement module.
  - **REQUESTER**: Create/edit Draft PRs, submit PRs for HOD approval, perform 7-criteria Technical Evaluation of vendor quotations.
  - **HOD**: Department PR Approval (Approve/Reject/Clarify) + Final HOD Vendor Approval before PO unlock.
  - **PROCUREMENT_HEAD**: View HOD-approved PRs, assign/reassign Procurement Officers (audit-logged), approve Comparative Statements, permit late RFQ submissions.
  - **PROCUREMENT_OFFICER**: Strictly scoped to assigned PRs only (`403` on unassigned PRs); create/dispatch RFQs, upload vendor quotations, prepare Comparative Statements (manual selection with mandatory justification), create & issue Purchase Orders.
  - **ACCOUNTANT**: Commercial Evaluation of technically accepted quotations (with immutable quotation correction history), Supplier Invoice Entry, and automated 3-Way Matching (PO vs Confirmed GRN vs Invoice).
  - **STORE_USER**: Record partial/full Goods Receipts with accepted/rejected/damaged quantities and automatically update item-wise Stock Inventory & Stock Transaction Ledger.

## 14-Stage Procurement Lifecycle
1. **Purchase Requisition (PR)** -> Draft / Submit + PR PDF (`ReportLab`) + search/filter/pagination
2. **HOD PR Approval** -> Approve / Reject (mandatory reason) / Clarification
3. **Procurement Team Queue** -> HOD-approved PRs
4. **Officer Assignment** -> Assign & Reassign with instructions & audit history
5. **Request For Quotation (RFQ)** -> Multi-vendor invites, deadline gate, RFQ PDF, Vendor Quotation + PDF upload
6. **Technical Evaluation (Requester)** -> 7 technical criteria; only Accepted quotes advance
7. **Commercial Evaluation (Accountant)** -> Landed cost calculation & correction history
8. **Comparative Statement (CS)** -> 12-column vendor comparison highlighting L1 without auto-picking + CS PDF
9. **Procurement Approval (Proc Head)** -> Approve / Reject / Clarify / Request Revised CS
10. **Final HOD Vendor Approval (HOD)** -> Mandatory sign-off unlocking PO creation
11. **Purchase Order Creation (PO)** -> Auto-populated PO, PO PDF (`ReportLab`), Issue to vendor
12. **Goods Receipt & Stock Update (Store)** -> Partial/full deliveries, item stock & ledger updates
13. **Supplier Invoice & 3-Way Match (Accountant)** -> Automated match check with Exception / Investigation workflow
14. **Process Complete** -> Live 14-stage BPM Flowchart, Reports, Audit History & In-App Notifications

## Seeded Local Accounts (`seed_roles_and_data.py`)
| Role | Username | Password |
| :--- | :--- | :--- |
| Admin | `admin` | `admin123` |
| Admin Lite (Purchase Only) | `employee` | `employee1` |
| Admin Lite (Secondary) | `admin_lite` | `adminlite1` |
| Requester | `requester` | `requester123` |
| HOD | `hod` | `hod123` |
| Procurement Head | `prochead` | `prochead123` |
| Procurement Officer | `procofficer` | `procofficer123` |
| Procurement Officer 2 | `officer2` | `officer123` |
| Accountant | `accountant` | `accountant123` |
| Store / GR User | `store` | `store123` |

## Render Deployment
The root `render.yaml` defines a free Render web service. Set `DATABASE_URL` in the Render Dashboard to the connection string for a PostgreSQL database; the value is intentionally not stored in the Blueprint. The backend is configured to use Neon Free, which is a permanent free plan rather than a 30-day trial. Neon Free currently includes 1 GB of storage per project and scales compute to zero after inactivity, so the first connection after idle may be delayed.

The deployment installs Gunicorn, collects static files, runs database migrations, and generates a Django `SECRET_KEY`. Render's free web service can spin down when idle. Uploaded invoice and quotation files use the web service's temporary filesystem and can be lost on restarts or redeploys; use persistent object storage if those files must be retained.

## Local Setup & Run Instructions
1. Ensure PostgreSQL is running with database `adhoc_db` configured via `.env` or environment variables (`DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`).
2. Activate `.venv` and run migrations + seed:
   ```powershell
   .venv\Scripts\python.exe backend\manage.py migrate
   .venv\Scripts\python.exe seed_roles_and_data.py
   ```
3. Start backend server (port 8000):
   ```powershell
   .\run_backend.ps1
   ```
4. Optionally start standalone frontend server (port 3000):
   ```powershell
   .\run_frontend.ps1
   ```
5. Access the app at `http://127.0.0.1:8000/` or `http://127.0.0.1:3000/`.
6. Run the complete automated test suite:
   ```powershell
   .venv\Scripts\python.exe test_e2e_procurement_complete.py
   ```
