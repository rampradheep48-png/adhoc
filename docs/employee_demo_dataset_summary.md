# Employee Master Demo Dataset

## Dataset profile

The deterministic generator creates fictional Indian employee records for an
Adhoc ERP demo. All demo employee IDs start with `DEMO-EMP-`; work email
addresses use the reserved `.invalid` top-level domain; document references are
metadata only and do not point to real files. The seed contains no salary or
government-ID data.

| Table | Planned records |
| --- | ---: |
| `adhoc_department` | 8 |
| `adhoc_designation` | 24 |
| `adhoc_branch` | 6 |
| `adhoc_employee` | 150 |
| `adhoc_employeeemployment` | 150 |
| `adhoc_employeecontact` | 150 |
| `adhoc_employeeaddress` | 150 |
| `adhoc_employeedocument` | 300 |
| **Total records added on a clean seed** | **938** |

These are planned insertions, not a claim that the Neon database has been
modified. Existing employee and procurement records are preserved. Re-running
the command inserts no duplicate demo rows; conflicting records cause the
transaction to fail and roll back.

## Relationships

- Each designation belongs to one department; names are unique within a department.
- Every seeded employee has one employment record, one contact record, and one address.
- Employment references a department, designation, branch, and (except department
  leads) an existing employee as reporting manager.
- Each seeded employee has two document metadata records with fictional file references.
- The legacy employee `department` and `designation` text fields are kept in sync
  with the related master records by the seed data, preserving existing API output.

## Database verification

Run the read-only queries in [`employee_demo_verification.sql`](./employee_demo_verification.sql)
after seeding. Expected on an initially empty Employee Master schema: 150 demo
employees, 150 employment rows, 150 contacts, 150 addresses, 300 document
metadata records, 8 departments, 24 designations, and 6 branches. Duplicate,
orphan, self-reporting, and label-mismatch queries should return no rows.
