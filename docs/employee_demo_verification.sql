-- Run against the configured PostgreSQL database after the demo seed command.
-- These queries are read-only and do not require or expose connection credentials.

-- Total rows in each Employee Master table.
SELECT 'adhoc_employee' AS table_name, COUNT(*) AS row_count FROM adhoc_employee
UNION ALL
SELECT 'adhoc_department', COUNT(*) FROM adhoc_department
UNION ALL
SELECT 'adhoc_designation', COUNT(*) FROM adhoc_designation
UNION ALL
SELECT 'adhoc_branch', COUNT(*) FROM adhoc_branch
UNION ALL
SELECT 'adhoc_employeeemployment', COUNT(*) FROM adhoc_employeeemployment
UNION ALL
SELECT 'adhoc_employeecontact', COUNT(*) FROM adhoc_employeecontact
UNION ALL
SELECT 'adhoc_employeeaddress', COUNT(*) FROM adhoc_employeeaddress
UNION ALL
SELECT 'adhoc_employeedocument', COUNT(*) FROM adhoc_employeedocument
ORDER BY table_name;

-- Demo employee row count, unique employee IDs, and unique email addresses.
SELECT COUNT(*) AS demo_employees
FROM adhoc_employee
WHERE emp_id LIKE 'DEMO-EMP-%';

SELECT emp_id, COUNT(*) AS duplicate_count
FROM adhoc_employee
GROUP BY emp_id
HAVING COUNT(*) > 1;

SELECT lower(email) AS normalized_email, COUNT(*) AS duplicate_count
FROM adhoc_employee
GROUP BY lower(email)
HAVING COUNT(*) > 1;

-- One employment, contact, and address record per seeded employee.
SELECT e.emp_id
FROM adhoc_employee AS e
LEFT JOIN adhoc_employeeemployment AS em ON em.employee_id = e.id
LEFT JOIN adhoc_employeecontact AS c ON c.employee_id = e.id
LEFT JOIN adhoc_employeeaddress AS a ON a.employee_id = e.id
WHERE e.emp_id LIKE 'DEMO-EMP-%'
  AND (em.id IS NULL OR c.id IS NULL OR a.id IS NULL);

-- Check employment foreign keys, self-reporting, department/designation labels,
-- and date consistency. Foreign keys should make the first three orphan checks empty.
SELECT em.employee_id
FROM adhoc_employeeemployment AS em
LEFT JOIN adhoc_department AS d ON d.id = em.department_id
LEFT JOIN adhoc_designation AS g ON g.id = em.designation_id
LEFT JOIN adhoc_branch AS b ON b.id = em.branch_id
LEFT JOIN adhoc_employee AS manager ON manager.id = em.reporting_manager_id
WHERE d.id IS NULL
   OR g.id IS NULL
   OR b.id IS NULL
   OR (em.reporting_manager_id IS NOT NULL AND manager.id IS NULL)
   OR em.employee_id = em.reporting_manager_id
   OR em.date_of_birth >= em.date_joined
   OR (em.date_left IS NOT NULL AND em.date_left < em.date_joined);

SELECT e.emp_id, e.department, d.name AS department_master, e.designation, g.name AS designation_master
FROM adhoc_employee AS e
JOIN adhoc_employeeemployment AS em ON em.employee_id = e.id
JOIN adhoc_department AS d ON d.id = em.department_id
JOIN adhoc_designation AS g ON g.id = em.designation_id
WHERE e.emp_id LIKE 'DEMO-EMP-%'
  AND (e.department <> d.name OR e.designation <> g.name);

-- Representative Employee -> Employment -> Department/Designation/Branch/Manager join.
SELECT e.emp_id,
       e.name,
       e.email,
       d.name AS department,
       g.name AS designation,
       b.name AS branch,
       em.date_joined,
       em.employment_type,
       em.employment_status,
       manager.emp_id AS reporting_manager_id,
       manager.name AS reporting_manager_name
FROM adhoc_employee AS e
JOIN adhoc_employeeemployment AS em ON em.employee_id = e.id
JOIN adhoc_department AS d ON d.id = em.department_id
JOIN adhoc_designation AS g ON g.id = em.designation_id
JOIN adhoc_branch AS b ON b.id = em.branch_id
LEFT JOIN adhoc_employee AS manager ON manager.id = em.reporting_manager_id
WHERE e.emp_id LIKE 'DEMO-EMP-%'
ORDER BY e.emp_id
LIMIT 20;
