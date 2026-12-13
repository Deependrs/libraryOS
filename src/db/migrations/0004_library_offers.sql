-- LIBRARYOS INDIA — Library Offers, Promotions & Bulk Student Broadcasts

CREATE TABLE IF NOT EXISTS library_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  promo_code TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENTAGE', 'FLAT_PAISE')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  audience TEXT NOT NULL DEFAULT 'ALL' CHECK (audience IN ('NEW_STUDENTS', 'EXISTING_STUDENTS', 'ALL')),
  valid_from DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (valid_until >= valid_from)
);

CREATE INDEX IF NOT EXISTS idx_library_offers_org_active
  ON library_offers (organization_id, is_active, valid_from, valid_until);

CREATE TABLE IF NOT EXISTS offer_broadcasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id) ON DELETE CASCADE,
  offer_id UUID NOT NULL REFERENCES library_offers(id) ON DELETE CASCADE,
  target_segment TEXT NOT NULL CHECK (target_segment IN ('ALL', 'ACTIVE', 'EXPIRED')),
  send_whatsapp BOOLEAN NOT NULL DEFAULT FALSE,
  total_targeted INTEGER NOT NULL DEFAULT 0,
  in_app_delivered INTEGER NOT NULL DEFAULT 0,
  whatsapp_dispatched INTEGER NOT NULL DEFAULT 0,
  whatsapp_skipped INTEGER NOT NULL DEFAULT 0,
  sent_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_offer_inbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  offer_id UUID NOT NULL REFERENCES library_offers(id) ON DELETE CASCADE,
  broadcast_id UUID REFERENCES offer_broadcasts(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (offer_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_student_offer_inbox_student
  ON student_offer_inbox (organization_id, student_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON library_offers, offer_broadcasts, student_offer_inbox TO libraryos_app;

DO $$
DECLARE
  tbl TEXT;
  offer_tables TEXT[] := ARRAY['library_offers', 'offer_broadcasts', 'student_offer_inbox'];
BEGIN
  FOREACH tbl IN ARRAY offer_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I USING (app_is_platform_admin() OR organization_id = app_current_org_id()) WITH CHECK (app_is_platform_admin() OR organization_id = app_current_org_id())',
      tbl, tbl
    );
  END LOOP;
END
$$;
