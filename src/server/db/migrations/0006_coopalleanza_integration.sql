-- Generalized origin column so more integrations can be added without rebuilding the
-- expenses table CHECK constraint. Existing source values are backfilled.
ALTER TABLE expenses
  ADD COLUMN origin TEXT NOT NULL DEFAULT 'manual'
  CHECK (origin IN ('manual', 'enipenitude', 'coopalleanza'));

UPDATE expenses SET origin = source;

CREATE TABLE coopalleanza_configs (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL UNIQUE REFERENCES families(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  password_encrypted TEXT NOT NULL,
  session_encrypted TEXT,
  session_updated_at TEXT,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  frequency TEXT NOT NULL DEFAULT 'daily'
    CHECK (frequency IN ('hourly', 'daily', 'weekly', 'monthly')),
  payer_membership_id TEXT NOT NULL REFERENCES memberships(id),
  participant_ids_json TEXT NOT NULL,
  last_run_at TEXT,
  last_status TEXT,
  last_error TEXT,
  last_imported_count INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by_membership_id TEXT REFERENCES memberships(id)
);

CREATE TABLE coopalleanza_receipts (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  receipt_id TEXT NOT NULL,
  transaction_id TEXT NOT NULL,
  user_id TEXT,
  receipt_datetime TEXT,
  receipt_date TEXT,
  store_name TEXT,
  description TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency TEXT NOT NULL,
  expense_id TEXT REFERENCES expenses(id) ON DELETE SET NULL,
  pdf_filename TEXT,
  pdf_bytes BLOB,
  created_at TEXT NOT NULL,
  UNIQUE (family_id, receipt_id, transaction_id)
);
CREATE INDEX coopalleanza_receipts_expense_idx ON coopalleanza_receipts(expense_id);
