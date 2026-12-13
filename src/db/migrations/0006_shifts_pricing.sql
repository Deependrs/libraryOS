-- LIBRARYOS INDIA — Study Shifts Pricing (Full Time, Half Time, Morning, Evening, Night)

ALTER TABLE branches
  ADD COLUMN IF NOT EXISTS shift_pricing JSONB NOT NULL DEFAULT '{
    "FULL_TIME": { "enabled": true, "label": "Full Time", "feePaise": 100000 },
    "HALF_TIME": { "enabled": true, "label": "Half Time", "feePaise": 60000 },
    "MORNING": { "enabled": true, "label": "Morning", "feePaise": 55000 },
    "EVENING": { "enabled": true, "label": "Evening", "feePaise": 55000 },
    "NIGHT": { "enabled": true, "label": "Night", "feePaise": 65000 }
  }'::jsonb;

ALTER TABLE memberships
  ADD COLUMN IF NOT EXISTS selected_shift TEXT NOT NULL DEFAULT 'FULL_TIME';
