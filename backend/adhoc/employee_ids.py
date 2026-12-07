import re

from django.db import transaction
from django.db.utils import OperationalError, ProgrammingError

from .models import Employee, EmployeeIdSequence


_EMPLOYEE_ID_PATTERN = re.compile(r"^EMP-(\d+)$", re.IGNORECASE)


def _highest_existing_employee_number():
    highest = 1000
    for emp_id in Employee.objects.values_list("emp_id", flat=True).iterator():
        match = _EMPLOYEE_ID_PATTERN.fullmatch(emp_id or "")
        if match:
            highest = max(highest, int(match.group(1)))
    return highest


def preview_next_employee_id():
    highest = _highest_existing_employee_number()
    try:
        with transaction.atomic():
            sequence, _ = EmployeeIdSequence.objects.get_or_create(
                sequence_name="employee",
                defaults={"last_value": highest},
            )
            next_number = max(sequence.last_value, highest) + 1
    except (OperationalError, ProgrammingError):
        next_number = highest + 1
    return f"EMP-{next_number}"


def _ensure_sequence_row(default_value):
    try:
        with transaction.atomic():
            EmployeeIdSequence.objects.get_or_create(
                sequence_name="employee",
                defaults={"last_value": default_value},
            )
    except Exception:
        # Row was already created concurrently; caller will lock and read it.
        pass


def allocate_next_employee_id():
    highest = _highest_existing_employee_number()
    try:
        _ensure_sequence_row(highest)
        with transaction.atomic():
            sequence = EmployeeIdSequence.objects.select_for_update().get(sequence_name="employee")
            highest = max(highest, _highest_existing_employee_number())
            next_number = max(sequence.last_value, highest) + 1
            sequence.last_value = next_number
            sequence.save(update_fields=["last_value"])
    except (OperationalError, ProgrammingError):
        next_number = highest + 1
    return f"EMP-{next_number}"


def sync_employee_id_sequence(emp_id):
    match = _EMPLOYEE_ID_PATTERN.fullmatch((emp_id or "").strip())
    if not match:
        return
    num = int(match.group(1))
    try:
        _ensure_sequence_row(1000)
        with transaction.atomic():
            sequence = EmployeeIdSequence.objects.select_for_update().get(sequence_name="employee")
            if num > sequence.last_value:
                sequence.last_value = num
                sequence.save(update_fields=["last_value"])
    except (OperationalError, ProgrammingError):
        pass
