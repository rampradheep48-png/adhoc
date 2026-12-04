from datetime import date, timedelta


DEPARTMENTS = [
    ("ENG", "Engineering"),
    ("HR", "Human Resources"),
    ("FIN", "Finance"),
    ("MKT", "Marketing"),
    ("SAL", "Sales"),
    ("OPS", "Operations"),
    ("PRD", "Product"),
    ("PROC", "Procurement"),
]

DESIGNATIONS = {
    "Engineering": ["Software Engineer", "Senior Software Engineer", "Engineering Manager"],
    "Human Resources": ["HR Associate", "Talent Partner", "HR Manager"],
    "Finance": ["Finance Analyst", "Senior Accountant", "Finance Manager"],
    "Marketing": ["Marketing Associate", "Digital Marketing Manager", "Marketing Lead"],
    "Sales": ["Sales Executive", "Account Manager", "Regional Sales Manager"],
    "Operations": ["Operations Associate", "Operations Analyst", "Operations Manager"],
    "Product": ["Product Analyst", "Product Manager", "Senior Product Manager"],
    "Procurement": ["Procurement Analyst", "Procurement Officer", "Procurement Manager"],
}

BRANCHES = [
    ("BLR-HQ", "Bengaluru Headquarters", "Bengaluru", "Karnataka", "560099"),
    ("HYD", "Hyderabad Office", "Hyderabad", "Telangana", "500099"),
    ("CHE", "Chennai Office", "Chennai", "Tamil Nadu", "600099"),
    ("PUN", "Pune Office", "Pune", "Maharashtra", "411099"),
    ("MUM", "Mumbai Office", "Mumbai", "Maharashtra", "400099"),
    ("DEL", "New Delhi Office", "New Delhi", "Delhi", "110099"),
]

FIRST_NAMES = [
    ("Aarav", "Male"),
    ("Aditi", "Female"),
    ("Arjun", "Male"),
    ("Ananya", "Female"),
    ("Dev", "Male"),
    ("Diya", "Female"),
    ("Ishaan", "Male"),
    ("Kavya", "Female"),
    ("Kiran", "Prefer not to say"),
    ("Meera", "Female"),
    ("Neel", "Male"),
    ("Riya", "Female"),
    ("Siddharth", "Male"),
    ("Tara", "Non-binary"),
    ("Vikram", "Male"),
    ("Anil", "Male"),
    ("Bhavna", "Female"),
    ("Chirag", "Male"),
    ("Esha", "Female"),
    ("Farhan", "Male"),
]

SURNAMES = [
    "Bhat",
    "Chatterjee",
    "Desai",
    "Iyer",
    "Joshi",
    "Kulkarni",
    "Menon",
    "Nair",
    "Reddy",
    "Shah",
]


def generate_employee_demo_data(count=150):
    if not 100 <= count <= 200:
        raise ValueError("Employee demo count must be between 100 and 200.")

    records = []
    for index in range(count):
        first_name, gender = FIRST_NAMES[index // len(SURNAMES)]
        last_name = SURNAMES[index % len(SURNAMES)]
        emp_id = f"DEMO-EMP-{index + 1:04d}"
        department_index = index % len(DEPARTMENTS)
        department_code, department_name = DEPARTMENTS[department_index]
        designation_options = DESIGNATIONS[department_name]
        designation_name = designation_options[(index // len(DEPARTMENTS)) % len(designation_options)]
        branch = BRANCHES[(index * 5 + department_index) % len(BRANCHES)]

        date_of_birth = date(1980, 1, 1) + timedelta(days=(index * 173) % 6570)
        if index < len(DEPARTMENTS):
            date_joined = date(2013, 1, 1) + timedelta(days=department_index * 90)
            manager_index = None
        else:
            date_joined = date(2019, 1, 1) + timedelta(days=(index * 17) % 1825)
            manager_index = department_index

        if index and index % 37 == 0:
            employment_status = "Separated"
            date_left = date_joined + timedelta(days=350 + index % 250)
        elif index and index % 29 == 0:
            employment_status = "On Leave"
            date_left = None
        else:
            employment_status = "Active"
            date_left = None

        if index and index % 31 == 0:
            employment_type = "Consultant"
        elif index and index % 23 == 0:
            employment_type = "Intern"
        elif index and index % 17 == 0:
            employment_type = "Contract"
        else:
            employment_type = "Permanent"

        branch_code, branch_name, city, state, postal_code = branch
        email_local = f"{first_name}.{last_name}".lower()
        records.append({
            "employee": {
                "emp_id": emp_id,
                "name": f"{first_name} {last_name}",
                "email": f"{email_local}.{index + 1:04d}@employees.adhoc.invalid",
                "department": department_name,
                "designation": designation_name,
            },
            "department": {
                "code": department_code,
                "name": department_name,
            },
            "designation": designation_name,
            "branch": {
                "code": branch_code,
                "name": branch_name,
                "city": city,
                "state": state,
                "postal_code": postal_code,
            },
            "employment": {
                "date_of_birth": date_of_birth,
                "gender": gender,
                "date_joined": date_joined,
                "date_left": date_left,
                "employment_type": employment_type,
                "employment_status": employment_status,
                "reporting_manager_index": manager_index,
            },
            "contact": {
                "mobile": f"+91-90000-{10000 + index:05d}",
            },
            "address": {
                "address_line_1": f"Flat {index % 90 + 1}, Demo Residency {index % 12 + 1}",
                "address_line_2": f"Demo Business Park Road {index % 8 + 1}",
                "city": city,
                "state": state,
                "postal_code": postal_code,
                "country": "India",
            },
            "documents": [
                {
                    "document_type": "Offer Letter",
                    "document_name": "Fictional demo offer letter",
                    "file_reference": f"demo-only/employee-documents/{emp_id}/offer-letter.pdf",
                },
                {
                    "document_type": "Resume",
                    "document_name": "Fictional demo resume",
                    "file_reference": f"demo-only/employee-documents/{emp_id}/resume.pdf",
                },
            ],
        })

    return records
