import os
import sys
import subprocess
import pymysql

def link_mysql(password, user='root', host='localhost', port=3306, dbname='adhoc_db'):
    print(f"Connecting to MySQL ({user}@{host}:{port})...")
    try:
        conn = pymysql.connect(
            host=host,
            port=int(port),
            user=user,
            password=password,
            connect_timeout=3
        )
        print("[SUCCESS] MySQL authentication successful!")
        
        with conn.cursor() as cur:
            cur.execute(f"CREATE DATABASE IF NOT EXISTS `{dbname}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;")
            print(f"[SUCCESS] Database '{dbname}' verified/created in MySQL.")
        conn.close()
    except pymysql.err.OperationalError as e:
        code, msg = e.args
        print(f"[ERROR] MySQL Connection Failed (Code {code}): {msg}")
        return False
    except Exception as e:
        print(f"[ERROR] Unexpected error connecting to MySQL: {e}")
        return False

    # Update .env
    env_content = f"""DB_ENGINE=mysql
DB_NAME={dbname}
DB_USER={user}
DB_PASSWORD={password}
DB_HOST={host}
DB_PORT={port}
"""
    with open(".env", "w", encoding="utf-8") as f:
        f.write(env_content)
    print("[SUCCESS] Updated .env file with active MySQL credentials.")

    python_exe = sys.executable

    # Run migrations
    print("\nRunning Django migrations on MySQL...")
    res = subprocess.run([python_exe, "manage.py", "migrate"], capture_output=True, text=True)
    print(res.stdout)
    if res.stderr:
        print(res.stderr)
    if res.returncode != 0:
        print("[ERROR] Migration failed.")
        return False

    # Seed users and data
    print("\nSeeding required roles, users, and base master data in MySQL...")
    seed_script = """
import os
import django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'adhoc_site.settings')
django.setup()

from django.contrib.auth.models import User
from adhoc.models import UserProfile, Department, CostCentre, Vendor

# Roles & Users
users = [
    ('admin', 'admin123', 'ADMIN', 'System Administrator', 'admin@adhoc.corp', 'Administration'),
    ('employee', 'emp123', 'ADMIN_LITE', 'Alex Hayes', 'alex@adhoc.corp', 'Engineering'),
    ('hod', 'hod123', 'HOD', 'Dr. Sarah Connor', 'hod.eng@adhoc.corp', 'Engineering'),
    ('prochead', 'head123', 'PROCUREMENT_HEAD', 'Marcus Vance', 'proc.head@adhoc.corp', 'Procurement'),
    ('procofficer', 'officer123', 'PROCUREMENT_OFFICER', 'Elena Rostova', 'elena.r@adhoc.corp', 'Procurement'),
    ('legal', 'legal123', 'LEGAL', 'Rachel Zane', 'legal@adhoc.corp', 'Legal'),
    ('finance', 'finance123', 'FINANCE', 'Harvey Specter', 'finance@adhoc.corp', 'Finance'),
]

for uname, pwd, role, full_name, email, dept in users:
    u, created = User.objects.get_or_create(username=uname, defaults={'email': email, 'first_name': full_name})
    u.set_password(pwd)
    u.is_staff = (role == 'ADMIN')
    u.is_superuser = (role == 'ADMIN')
    u.save()
    profile, _ = UserProfile.objects.get_or_create(user=u, defaults={'role': role, 'department': dept, 'approval_limit': 100000.00})
    profile.role = role
    profile.department = dept
    profile.save()
    print(f"Verified user: {uname} ({role})")

# Departments
depts = ['Engineering', 'Information Technology', 'Operations', 'Finance', 'Procurement', 'Legal', 'Research']
for d in depts:
    Department.objects.get_or_create(name=d, defaults={'code': d[:3].upper()})

# Cost Centres
ccs = [
    ('CC-ENG-101', 'Engineering Core R&D', 'Engineering', 250000.00, 45000.00),
    ('CC-IT-201', 'IT Infrastructure & Cloud', 'Information Technology', 500000.00, 120000.00),
    ('CC-OPS-104', 'Corporate Operations', 'Operations', 150000.00, 30000.00),
    ('CC-FIN-301', 'Financial Operations', 'Finance', 100000.00, 15000.00),
    ('CC-RND-401', 'Advanced AI & Systems', 'Research', 350000.00, 80000.00),
]
for code, name, dept, alloc, spent in ccs:
    CostCentre.objects.get_or_create(code=code, defaults={'name': name, 'department': dept, 'allocated_budget': alloc, 'spent_budget': spent})

# Sample Approved Vendors
vendors = [
    ('VEND-001', 'Dell Technologies Global', 'Hardware & IT Infrastructure', 'Michael Chang', 'enterprise.sales@dell.corp', 'GST-DELL-998811', 'Approved', 4.9),
    ('VEND-002', 'Herman Miller Commercial', 'Ergonomic Furniture & Facilities', 'Sarah Jenkins', 'orders@hermanmiller.corp', 'GST-HM-554433', 'Approved', 4.8),
    ('VEND-003', 'Cisco Systems Networks', 'Enterprise Networking & Security', 'Rajesh Patel', 'cisco.direct@cisco.corp', 'GST-CISCO-112233', 'Approved', 4.7),
]
for code, name, cat, contact, email, tax_id, status, rating in vendors:
    Vendor.objects.get_or_create(vendor_code=code, defaults={
        'name': name, 'category': cat, 'contact_person': contact, 'email': email, 'tax_id': tax_id, 'vetting_status': status, 'rating': rating
    })

print('[SUCCESS] Database seeding complete.')
"""
    res2 = subprocess.run([python_exe, "-c", seed_script], capture_output=True, text=True)
    print(res2.stdout)
    if res2.stderr:
        print(res2.stderr)

    return True

if __name__ == "__main__":
    if len(sys.argv) > 1:
        pwd = sys.argv[1]
    else:
        pwd = input("Enter MySQL root password: ").strip()
    link_mysql(pwd)
