import re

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
    sequence = EmployeeIdSequence.objects.get(sequence_name="employee")
    next_number = max(sequence.last_value, _highest_existing_employee_number()) + 1
    return f"EMP-{next_number}"


def allocate_next_employee_id():
    sequence = EmployeeIdSequence.objects.select_for_update().get(sequence_name="employee")
    next_number = max(sequence.last_value, _highest_existing_employee_number()) + 1
    sequence.last_value = next_number
    sequence.save(update_fields=["last_value"])
    return f"EMP-{next_number}"
