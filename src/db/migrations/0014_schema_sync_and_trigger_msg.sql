-- Sync missing schema columns (enquiries.gender, demo_bookings.gender) & restore expected trigger message

ALTER TABLE enquiries
  ADD COLUMN IF NOT EXISTS gender TEXT;

ALTER TABLE demo_bookings
  ADD COLUMN IF NOT EXISTS gender TEXT;

CREATE OR REPLACE FUNCTION prevent_financial_mutation() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Immutable financial record cannot be deleted from %', TG_TABLE_NAME;
  END IF;
  IF TG_TABLE_NAME IN ('payment_transactions', 'payment_allocations', 'refunds', 'receipts', 'audit_logs') AND TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION '% ledger entries are strictly append-only', TG_TABLE_NAME;
  END IF;
  IF TG_TABLE_NAME = 'payments' AND TG_OP = 'UPDATE' THEN
    IF NEW.organization_id <> OLD.organization_id
       OR NEW.branch_id <> OLD.branch_id
       OR NEW.amount_paise <> OLD.amount_paise
       OR NEW.payment_method <> OLD.payment_method
       OR NEW.verification_source <> OLD.verification_source
       OR NEW.student_id <> OLD.student_id
       OR COALESCE(NEW.external_reference, '') <> COALESCE(OLD.external_reference, '')
       OR NEW.gateway_fee_paise <> OLD.gateway_fee_paise
       OR NEW.gateway_gst_paise <> OLD.gateway_gst_paise
       OR NEW.net_settlement_paise <> OLD.net_settlement_paise
       OR NEW.paid_at <> OLD.paid_at THEN
      RAISE EXCEPTION 'Core payment fields are immutable; issue a refund or reversal instead';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
