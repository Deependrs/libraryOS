-- Grant dashboard view permissions to staff roles and remove reports:export from non-owner staff roles

DELETE FROM role_permissions rp
USING roles r, permissions p
WHERE rp.role_id = r.id
  AND rp.permission_id = p.id
  AND r.code IN ('BRANCH_MANAGER', 'ACCOUNTANT', 'RECEPTIONIST', 'STAFF')
  AND p.code = 'reports:export';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code IN ('BRANCH_MANAGER', 'ACCOUNTANT', 'RECEPTIONIST', 'STAFF')
  AND p.code IN (
    'billing:read',
    'branches:read',
    'students:read',
    'seats:read',
    'memberships:read',
    'payments:read',
    'reports:branch',
    'whatsapp:read'
  )
ON CONFLICT DO NOTHING;
