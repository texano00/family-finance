ALTER TABLE expenses
  ADD COLUMN source TEXT NOT NULL DEFAULT 'manual'
  CHECK (source IN ('manual', 'enipenitude'));

CREATE TABLE income_sources (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL,
  receiver_membership_id TEXT NOT NULL REFERENCES memberships(id),
  split_mode TEXT NOT NULL DEFAULT 'equal'
    CHECK (split_mode IN ('equal', 'amounts', 'percentages')),
  split_values_json TEXT,
  frequency TEXT NOT NULL CHECK (frequency IN ('weekly', 'monthly', 'yearly')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  created_by_membership_id TEXT NOT NULL REFERENCES memberships(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  canceled_at TEXT,
  CHECK (end_date >= start_date)
);
CREATE INDEX income_sources_family_idx ON income_sources(family_id);

CREATE TABLE income_occurrences (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES income_sources(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  occurrence_date TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL,
  receiver_membership_id TEXT NOT NULL REFERENCES memberships(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX income_occurrences_source_date_unique
  ON income_occurrences(source_id, occurrence_date);
CREATE INDEX income_occurrences_family_date_idx
  ON income_occurrences(family_id, occurrence_date);

CREATE TABLE income_shares (
  id TEXT PRIMARY KEY,
  occurrence_id TEXT NOT NULL REFERENCES income_occurrences(id) ON DELETE CASCADE,
  membership_id TEXT NOT NULL REFERENCES memberships(id),
  share_minor INTEGER NOT NULL CHECK (share_minor >= 0)
);
CREATE UNIQUE INDEX income_shares_occurrence_member_unique
  ON income_shares(occurrence_id, membership_id);
CREATE INDEX income_shares_member_idx ON income_shares(membership_id);

CREATE TABLE eniplenitude_configs (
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

CREATE TABLE eniplenitude_bills (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  bill_number TEXT NOT NULL,
  invoice_id TEXT,
  issue_date TEXT,
  due_date TEXT,
  billing_period TEXT,
  description TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency TEXT NOT NULL,
  expense_id TEXT REFERENCES expenses(id) ON DELETE SET NULL,
  pdf_filename TEXT,
  pdf_bytes BLOB,
  created_at TEXT NOT NULL,
  UNIQUE (family_id, bill_number)
);
CREATE INDEX eniplenitude_bills_expense_idx ON eniplenitude_bills(expense_id);
