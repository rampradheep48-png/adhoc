from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, connection, transaction

from adhoc.demo_employee_data import DEPARTMENTS, DESIGNATIONS, BRANCHES, generate_employee_demo_data
from adhoc.models import (
    Branch,
    Department,
    Designation,
    Employee,
    EmployeeAddress,
    EmployeeContact,
    EmployeeDocument,
    EmployeeEmployment,
)


MODEL_COUNTS = {
    "Department": Department,
    "Designation": Designation,
    "Branch": Branch,
    "Employee": Employee,
    "EmployeeEmployment": EmployeeEmployment,
    "EmployeeContact": EmployeeContact,
    "EmployeeAddress": EmployeeAddress,
    "EmployeeDocument": EmployeeDocument,
}


def ensure_unchanged(model, lookup, defaults):
    instance, created = model.objects.get_or_create(defaults=defaults, **lookup)
    if not created:
        for field, expected in defaults.items():
            if getattr(instance, field) != expected:
                raise CommandError(
                    f"Existing {model.__name__} row conflicts with demo data; no existing data was changed."
                )
    return instance, created


class Command(BaseCommand):
    help = "Insert deterministic fictional Employee Master demo records without overwriting existing rows."

    def add_arguments(self, parser):
        parser.add_argument("--count", type=int, default=150, help="Number of fictional employees (100-200).")
        parser.add_argument(
            "--confirm-neon-write",
            action="store_true",
            help="Explicitly allow writes only when Django is configured for a Neon PostgreSQL host.",
        )
        parser.add_argument("--dry-run", action="store_true", help="Show planned counts without opening a DB connection.")

    def handle(self, *args, **options):
        count = options["count"]
        if not 100 <= count <= 200:
            raise CommandError("--count must be between 100 and 200.")

        dataset = generate_employee_demo_data(count)
        planned_counts = {
            "Department": len(DEPARTMENTS),
            "Designation": sum(len(titles) for titles in DESIGNATIONS.values()),
            "Branch": len(BRANCHES),
            "Employee": count,
            "EmployeeEmployment": count,
            "EmployeeContact": count,
            "EmployeeAddress": count,
            "EmployeeDocument": count * 2,
        }

        if options["dry_run"]:
            self.stdout.write("Dry run only; no database connection or writes performed.")
            for name, planned in planned_counts.items():
                self.stdout.write(f"{name}: {planned} records planned")
            return

        host = str(connection.settings_dict.get("HOST", "")).lower()
        is_neon = connection.vendor == "postgresql" and host.endswith(".neon.tech")
        if is_neon and not options["confirm_neon_write"]:
            raise CommandError(
                "Refusing to write to Neon without --confirm-neon-write and explicit operator approval."
            )
        if options["confirm_neon_write"] and not is_neon:
            raise CommandError("--confirm-neon-write requires a PostgreSQL connection hosted at *.neon.tech.")

        created_counts = {name: 0 for name in MODEL_COUNTS}
        try:
            connection.ensure_connection()
            with transaction.atomic():
                departments = {}
                for code, name in DEPARTMENTS:
                    departments[name], created = ensure_unchanged(
                        Department,
                        {"code": code},
                        {"name": name, "is_active": True},
                    )
                    created_counts["Department"] += int(created)

                designations = {}
                for department_name, titles in DESIGNATIONS.items():
                    for title in titles:
                        designation, created = ensure_unchanged(
                            Designation,
                            {"department": departments[department_name], "name": title},
                            {"is_active": True},
                        )
                        designations[(department_name, title)] = designation
                        created_counts["Designation"] += int(created)

                branches = {}
                for code, name, city, state, _postal_code in BRANCHES:
                    branches[code], created = ensure_unchanged(
                        Branch,
                        {"code": code},
                        {"name": name, "city": city, "state": state, "is_active": True},
                    )
                    created_counts["Branch"] += int(created)

                employees = []
                for record in dataset:
                    employee, created = ensure_unchanged(
                        Employee,
                        {"emp_id": record["employee"]["emp_id"]},
                        record["employee"],
                    )
                    employees.append(employee)
                    created_counts["Employee"] += int(created)

                for index, record in enumerate(dataset):
                    employment_data = record["employment"]
                    manager_index = employment_data["reporting_manager_index"]
                    manager = employees[manager_index] if manager_index is not None else None
                    _employment, created = ensure_unchanged(
                        EmployeeEmployment,
                        {"employee": employees[index]},
                        {
                            "date_of_birth": employment_data["date_of_birth"],
                            "gender": employment_data["gender"],
                            "department": departments[record["department"]["name"]],
                            "designation": designations[
                                (record["department"]["name"], record["designation"])
                            ],
                            "branch": branches[record["branch"]["code"]],
                            "date_joined": employment_data["date_joined"],
                            "date_left": employment_data["date_left"],
                            "employment_type": employment_data["employment_type"],
                            "employment_status": employment_data["employment_status"],
                            "reporting_manager": manager,
                        },
                    )
                    created_counts["EmployeeEmployment"] += int(created)

                    _contact, created = ensure_unchanged(
                        EmployeeContact,
                        {"employee": employees[index]},
                        record["contact"],
                    )
                    created_counts["EmployeeContact"] += int(created)

                    _address, created = ensure_unchanged(
                        EmployeeAddress,
                        {"employee": employees[index]},
                        record["address"],
                    )
                    created_counts["EmployeeAddress"] += int(created)

                    for document_data in record["documents"]:
                        _document, created = ensure_unchanged(
                            EmployeeDocument,
                            {"file_reference": document_data["file_reference"]},
                            {
                                "employee": employees[index],
                                "document_type": document_data["document_type"],
                                "document_name": document_data["document_name"],
                            },
                        )
                        created_counts["EmployeeDocument"] += int(created)

                totals = {name: model.objects.count() for name, model in MODEL_COUNTS.items()}
        except IntegrityError as exc:
            raise CommandError(
                "Seed transaction rolled back due to a database integrity conflict; no partial seed was committed."
            ) from exc

        self.stdout.write("Database connection: OK (connection details hidden)")
        self.stdout.write("Seed committed. Records inserted in this run:")
        for name, inserted in created_counts.items():
            self.stdout.write(f"{name}: {inserted}")
        self.stdout.write("Total records present after seeding:")
        for name, total in totals.items():
            self.stdout.write(f"{name}: {total}")
