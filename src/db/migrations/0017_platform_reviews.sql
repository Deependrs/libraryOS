-- Student & Library Owner Reviews for Landing Showcase

CREATE TABLE IF NOT EXISTS platform_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reviewer_type TEXT NOT NULL CHECK (reviewer_type IN ('STUDENT', 'OWNER')),
  reviewer_name TEXT NOT NULL,
  library_name TEXT,
  city TEXT,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT,
  comment TEXT NOT NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_reviews_published
  ON platform_reviews (is_published, reviewer_type, created_at DESC);

GRANT SELECT, INSERT ON platform_reviews TO libraryos_app;
