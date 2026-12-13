-- LIBRARYOS INDIA — Library Photo Gallery (Exterior, Reading Hall, Study Room, Lunch Space) with Captions

CREATE TABLE IF NOT EXISTS branch_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('EXTERIOR', 'READING_HALL', 'STUDY_ROOM', 'LUNCH_SPACE', 'OTHER')),
  caption TEXT NOT NULL,
  object_key TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_branch_photos_branch ON branch_photos (organization_id, branch_id, sort_order, created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON branch_photos TO libraryos_app;

ALTER TABLE branch_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE branch_photos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_branch_photos ON branch_photos;
CREATE POLICY tenant_isolation_branch_photos ON branch_photos
  USING (app_is_platform_admin() OR organization_id = app_current_org_id())
  WITH CHECK (app_is_platform_admin() OR organization_id = app_current_org_id());
