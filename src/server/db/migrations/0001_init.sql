CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  last_used_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  currency TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memberships (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('admin','member')),
  status TEXT NOT NULL CHECK (status IN ('active','removed')),
  joined_at TEXT NOT NULL,
  removed_at TEXT,
  CHECK (status <> 'removed' OR removed_at IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS memberships_family_user_unique ON memberships(family_id, user_id);
CREATE INDEX IF NOT EXISTS memberships_family_status_idx ON memberships(family_id, status);

CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  invited_by_membership_id TEXT NOT NULL REFERENCES memberships(id),
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS invitations_token_unique ON invitations(token_hash);
CREATE INDEX IF NOT EXISTS invitations_family_email_idx ON invitations(family_id, email);
CREATE UNIQUE INDEX IF NOT EXISTS invitations_pending_unique
  ON invitations(family_id, email) WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS recurring_groups (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL,
  payer_membership_id TEXT NOT NULL REFERENCES memberships(id),
  frequency TEXT NOT NULL CHECK (frequency IN ('weekly','monthly','yearly')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  created_by_membership_id TEXT NOT NULL REFERENCES memberships(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  canceled_at TEXT,
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS mortgages (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  principal_minor INTEGER NOT NULL CHECK (principal_minor > 0),
  taeg_bp INTEGER NOT NULL CHECK (taeg_bp >= 0),
  term_months INTEGER NOT NULL CHECK (term_months BETWEEN 1 AND 600),
  first_due_date TEXT NOT NULL,
  amortization_plan TEXT NOT NULL CHECK (amortization_plan IN ('french','italian')),
  contribution_basis TEXT NOT NULL CHECK (contribution_basis IN ('principal_only','total_cost')),
  payer_membership_id TEXT NOT NULL REFERENCES memberships(id),
  computed_interest_minor INTEGER NOT NULL,
  computed_total_minor INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  canceled_at TEXT
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('one_time','recurring','mortgage_installment')),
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
CREATE INDEX IF NOT EXISTS expenses_family_date_idx ON expenses(family_id, expense_date);
CREATE INDEX IF NOT EXISTS expenses_family_kind_date_idx ON expenses(family_id, kind, expense_date);
CREATE INDEX IF NOT EXISTS expenses_payer_idx ON expenses(payer_membership_id);
CREATE UNIQUE INDEX IF NOT EXISTS expenses_recurring_date_unique ON expenses(recurring_group_id, expense_date);
CREATE UNIQUE INDEX IF NOT EXISTS expenses_mortgage_installment_unique ON expenses(mortgage_id, installment_index);

CREATE TABLE IF NOT EXISTS expense_shares (
  id TEXT PRIMARY KEY,
  expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  membership_id TEXT NOT NULL REFERENCES memberships(id),
  share_minor INTEGER NOT NULL CHECK (share_minor >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS expense_shares_expense_member_unique ON expense_shares(expense_id, membership_id);
CREATE INDEX IF NOT EXISTS expense_shares_member_idx ON expense_shares(membership_id);
