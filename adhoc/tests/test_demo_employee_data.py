import unittest

from adhoc.demo_employee_data import DEPARTMENTS, generate_employee_demo_data


class EmployeeDemoDataTests(unittest.TestCase):
    def test_default_dataset_is_unique_and_repeatable(self):
        first_run = generate_employee_demo_data()
        second_run = generate_employee_demo_data()

        self.assertEqual(first_run, second_run)
        self.assertEqual(len(first_run), 150)
        self.assertEqual(len({record["employee"]["emp_id"] for record in first_run}), 150)
        self.assertEqual(len({record["employee"]["email"] for record in first_run}), 150)
        self.assertEqual(len({record["contact"]["mobile"] for record in first_run}), 150)
        self.assertEqual(len({record["department"]["name"] for record in first_run}), len(DEPARTMENTS))

    def test_manager_and_date_relationships_are_valid(self):
        records = generate_employee_demo_data(200)

        for index, record in enumerate(records):
            employment = record["employment"]
            self.assertLess(employment["date_of_birth"], employment["date_joined"])
            manager_index = employment["reporting_manager_index"]
            if manager_index is not None:
                self.assertLess(manager_index, index)
                self.assertEqual(
                    records[manager_index]["department"]["name"],
                    record["department"]["name"],
                )
            if employment["employment_status"] == "Separated":
                self.assertGreaterEqual(employment["date_left"], employment["date_joined"])
            else:
                self.assertIsNone(employment["date_left"])

    def test_count_outside_supported_range_is_rejected(self):
        with self.assertRaises(ValueError):
            generate_employee_demo_data(99)
        with self.assertRaises(ValueError):
            generate_employee_demo_data(201)


if __name__ == "__main__":
    unittest.main()
