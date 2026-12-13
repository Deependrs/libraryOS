-- Update Subscription Plans to ₹999 (1 branch, 80 students) & ₹1,899 (2 branches, 180 students)

UPDATE subscription_plans
SET
  description = 'Single-branch plan for 1 library branch and up to 80 active students.',
  monthly_price_paise = 99900,
  annual_price_paise = 999000,
  trial_days = 7
WHERE code = 'STARTER';

UPDATE subscription_plans
SET
  description = 'Dual-branch plan for 2 library branches and up to 180 active students.',
  monthly_price_paise = 189900,
  annual_price_paise = 1899000,
  trial_days = 0
WHERE code = 'PROFESSIONAL';

UPDATE subscription_plans
SET
  monthly_price_paise = 349900,
  annual_price_paise = 3499000
WHERE code = 'BUSINESS';

-- Update plan_features for STARTER (1 branch, 80 active students)
UPDATE plan_features pf
SET int_value = 1
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'STARTER' AND pf.feature_key = 'max_branches';

UPDATE plan_features pf
SET int_value = 80
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'STARTER' AND pf.feature_key = 'max_active_students';

UPDATE plan_features pf
SET int_value = 100
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'STARTER' AND pf.feature_key = 'max_seats';

UPDATE plan_features pf
SET bool_value = true
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'STARTER' AND pf.feature_key IN ('whatsapp_automation', 'attendance_management');

UPDATE plan_features pf
SET int_value = 300
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'STARTER' AND pf.feature_key = 'max_whatsapp_monthly';

-- Update plan_features for PROFESSIONAL (2 branches, 180 active students)
UPDATE plan_features pf
SET int_value = 2
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'PROFESSIONAL' AND pf.feature_key = 'max_branches';

UPDATE plan_features pf
SET int_value = 180
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'PROFESSIONAL' AND pf.feature_key = 'max_active_students';

UPDATE plan_features pf
SET int_value = 200
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'PROFESSIONAL' AND pf.feature_key = 'max_seats';

UPDATE plan_features pf
SET int_value = 1000
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'PROFESSIONAL' AND pf.feature_key = 'max_whatsapp_monthly';

-- Update plan_features for BUSINESS
UPDATE plan_features pf
SET int_value = 500
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'BUSINESS' AND pf.feature_key = 'max_active_students';

UPDATE plan_features pf
SET int_value = 600
FROM subscription_plans sp
WHERE pf.plan_id = sp.id AND sp.code = 'BUSINESS' AND pf.feature_key = 'max_seats';
