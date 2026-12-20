-- Add UnipolMove as an expense origin and create its configuration/invoice tables.
--
-- SQLite cannot alter a CHECK constraint in place, so the expenses table is rebuilt
-- using the standard create-copy-drop-rename procedure. Foreign key enforcement is
-- temporarily disabled so the drop does not cascade into expense_shares and the
-- integration tables; the migration runner validates foreign keys afterwards.
PRAGMA foreign_keys = OFF;

CREATE TABLE expenses_new (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('one_time','recurring','mortgage_installment')),
  origin TEXT NOT NULL DEFAULT 'manual'
    CHECK (origin IN ('manual', 'enipenitude', 'coopalleanza', 'unipolmove')),
  description TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL,
  expense_date TEXT NOT NULL,
  payer_membership_id TEXT NOT NULL REFERENCES memberships(id),
  recurring_group_id TEXT REFERENCES recurring_groups(id) ON DELETE CASCADE,
  mortgage_id TEXT REFERENCES mortgages(id) ON DELETE CASCADE,
  installment_index INTEGER,
  principal_part_minor INTEGER,
  interest_part_minor INTEGER,
  payer_outlay_minor INTEGER,
  created_by_membership_id TEXT REFERENCES memberships(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (kind <> 'recurring' OR recurring_group_id IS NOT NULL),
  CHECK (kind <> 'mortgage_installment' OR (mortgage_id IS NOT NULL AND installment_index IS NOT NULL))
);

INSERT INTO expenses_new (
  id,
  family_id,
  kind,
  origin,
  description,
  amount_minor,
  currency,
  expense_date,
  payer_membership_id,
  recurring_group_id,
  mortgage_id,
  installment_index,
  principal_part_minor,
  interest_part_minor,
  payer_outlay_minor,
  created_by_membership_id,
  created_at,
  updated_at
)
SELECT
  id,
  family_id,
  kind,
  origin,
  description,
  amount_minor,
  currency,
  expense_date,
  payer_membership_id,
  recurring_group_id,
  mortgage_id,
  installment_index,
  principal_part_minor,
  interest_part_minor,
  payer_outlay_minor,
  created_by_membership_id,
  created_at,
  updated_at
FROM expenses;

DROP TABLE expenses;
ALTER TABLE expenses_new RENAME TO expenses;

CREATE INDEX IF NOT EXISTS expenses_family_date_idx ON expenses(family_id, expense_date);
CREATE INDEX IF NOT EXISTS expenses_family_kind_date_idx ON expenses(family_id, kind, expense_date);
CREATE INDEX IF NOT EXISTS expenses_payer_idx ON expenses(payer_membership_id);
CREATE UNIQUE INDEX IF NOT EXISTS expenses_recurring_date_unique ON expenses(recurring_group_id, expense_date);
CREATE UNIQUE INDEX IF NOT EXISTS expenses_mortgage_installment_unique ON expenses(mortgage_id, installment_index);

CREATE TABLE unipolmove_configs (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL UNIQUE REFERENCES families(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  password_encrypted TEXT NOT NULL,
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

CREATE TABLE unipolmove_invoices (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  contract_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  id_documento TEXT,
  invoice_status TEXT,
  issue_date TEXT,
  pdf_generated_date TEXT,
  billing_period TEXT,
  description TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency TEXT NOT NULL,
  expense_id TEXT REFERENCES expenses(id) ON DELETE SET NULL,
  pdf_filename TEXT,
  pdf_bytes BLOB,
  created_at TEXT NOT NULL,
  UNIQUE (family_id, invoice_number)
);
CREATE INDEX unipolmove_invoices_expense_idx ON unipolmove_invoices(expense_id);

PRAGMA foreign_keys = ON;
