import json

from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse

from adhoc.models import Employee, EmployeeIdSequence


class EmployeeIdApiTests(TestCase):
    def setUp(self):
        self.client.force_login(User.objects.create_user(username="employee-test"))

    def test_create_without_id_allocates_next_sequence_value(self):
        EmployeeIdSequence.objects.update_or_create(
            sequence_name="employee",
            defaults={"last_value": 1000},
        )

        response = self.client.post(
            reverse("adhoc:api_employees"),
            data=json.dumps({
                "emp_id": "",
                "name": "Fictional Employee",
                "email": "fictional.employee@example.test",
                "department": "Engineering",
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["employee"]["emp_id"], "EMP-1001")
        self.assertEqual(Employee.objects.get().designation, "")

    def test_allocator_advances_past_existing_employee_ids(self):
        EmployeeIdSequence.objects.update_or_create(
            sequence_name="employee",
            defaults={"last_value": 1000},
        )
        Employee.objects.create(
            emp_id="EMP-1042",
            name="Existing Employee",
            email="existing.employee@example.test",
            department="Engineering",
            designation="",
        )

        response = self.client.post(
            reverse("adhoc:api_employees"),
            data=json.dumps({
                "emp_id": "",
                "name": "Next Fictional Employee",
                "email": "next.employee@example.test",
                "department": "Engineering",
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["employee"]["emp_id"], "EMP-1043")

    def test_update_without_designation_preserves_existing_value(self):
        employee = Employee.objects.create(
            emp_id="EMP-1001",
            name="Fictional Employee",
            email="fictional.employee@example.test",
            department="Engineering",
            designation="Engineering Lead",
        )

        response = self.client.put(
            reverse("adhoc:api_employee_detail", args=[employee.pk]),
            data=json.dumps({
                "emp_id": employee.emp_id,
                "name": employee.name,
                "email": employee.email,
                "department": employee.department,
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        employee.refresh_from_db()
        self.assertEqual(employee.designation, "Engineering Lead")

    def test_update_allows_blank_designation(self):
        employee = Employee.objects.create(
            emp_id="EMP-1002",
            name="Fictional Employee",
            email="blank.designation@example.test",
            department="Engineering",
            designation="",
        )

        response = self.client.put(
            reverse("adhoc:api_employee_detail", args=[employee.pk]),
            data=json.dumps({
                "emp_id": employee.emp_id,
                "name": employee.name,
                "email": employee.email,
                "department": employee.department,
            }),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        employee.refresh_from_db()
        self.assertEqual(employee.designation, "")

    def test_legacy_employee_form_uses_generated_id_without_designation(self):
        page = self.client.get(reverse("adhoc:employee_master"))
        self.assertContains(page, "EMP-1001")
        self.assertNotContains(page, "Designation")

        response = self.client.post(
            reverse("adhoc:employee_master"),
            data={
                "emp_id": "",
                "name": "Legacy Fictional Employee",
                "email": "legacy.employee@example.test",
                "department": "Engineering",
            },
        )

        self.assertEqual(response.status_code, 302)
        self.assertEqual(Employee.objects.get().emp_id, "EMP-1001")
