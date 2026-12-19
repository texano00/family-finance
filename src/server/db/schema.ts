import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey();

export const users = sqliteTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    displayName: text("display_name").notNull(),
    passwordHash: text("password_hash").notNull(),
    language: text("language"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)]
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: text("expires_at").notNull(),
    lastUsedAt: text("last_used_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("sessions_user_idx").on(table.userId),
    index("sessions_expires_idx").on(table.expiresAt),
  ]
);

export const families = sqliteTable("families", {
  id: id(),
  name: text("name").notNull(),
  currency: text("currency").notNull(),
  createdByUserId: text("created_by_user_id")
    .notNull()
    .references(() => users.id),
  createdAt: text("created_at").notNull(),
});

export const memberships = sqliteTable(
  "memberships",
  {
    id: id(),
    familyId: text("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    role: text("role").notNull(),
    status: text("status").notNull(),
    joinedAt: text("joined_at").notNull(),
    removedAt: text("removed_at"),
  },
  (table) => [
    uniqueIndex("memberships_family_user_unique").on(table.familyId, table.userId),
    index("memberships_family_status_idx").on(table.familyId, table.status),
  ]
);

export const invitations = sqliteTable(
  "invitations",
  {
    id: id(),
    familyId: text("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    tokenHash: text("token_hash").notNull(),
    invitedByMembershipId: text("invited_by_membership_id")
      .notNull()
      .references(() => memberships.id),
    expiresAt: text("expires_at").notNull(),
    acceptedAt: text("accepted_at"),
    revokedAt: text("revoked_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("invitations_token_unique").on(table.tokenHash),
    index("invitations_family_email_idx").on(table.familyId, table.email),
  ]
);

export const recurringGroups = sqliteTable("recurring_groups", {
  id: id(),
  familyId: text("family_id")
    .notNull()
    .references(() => families.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  amountMinor: integer("amount_minor").notNull(),
  currency: text("currency").notNull(),
  payerMembershipId: text("payer_membership_id")
    .notNull()
    .references(() => memberships.id),
  frequency: text("frequency").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  createdByMembershipId: text("created_by_membership_id")
    .notNull()
    .references(() => memberships.id),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  canceledAt: text("canceled_at"),
});

export const mortgages = sqliteTable("mortgages", {
  id: id(),
  familyId: text("family_id")
    .notNull()
    .references(() => families.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  principalMinor: integer("principal_minor").notNull(),
  taegBp: integer("taeg_bp").notNull(),
  termMonths: integer("term_months").notNull(),
  firstDueDate: text("first_due_date").notNull(),
  amortizationPlan: text("amortization_plan").notNull(),
  contributionBasis: text("contribution_basis").notNull(),
  interestShareBp: integer("interest_share_bp").notNull().default(10000),
  payerMembershipId: text("payer_membership_id")
    .notNull()
    .references(() => memberships.id),
  computedInterestMinor: integer("computed_interest_minor").notNull(),
  computedTotalMinor: integer("computed_total_minor").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  canceledAt: text("canceled_at"),
});

export const expenses = sqliteTable(
  "expenses",
  {
    id: id(),
    familyId: text("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    description: text("description").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    expenseDate: text("expense_date").notNull(),
    payerMembershipId: text("payer_membership_id")
      .notNull()
      .references(() => memberships.id),
    recurringGroupId: text("recurring_group_id").references(() => recurringGroups.id, {
      onDelete: "cascade",
    }),
    mortgageId: text("mortgage_id").references(() => mortgages.id, { onDelete: "cascade" }),
    installmentIndex: integer("installment_index"),
    principalPartMinor: integer("principal_part_minor"),
    interestPartMinor: integer("interest_part_minor"),
    payerOutlayMinor: integer("payer_outlay_minor"),
    createdByMembershipId: text("created_by_membership_id").references(() => memberships.id),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("expenses_family_date_idx").on(table.familyId, table.expenseDate),
    index("expenses_family_kind_date_idx").on(table.familyId, table.kind, table.expenseDate),
    index("expenses_payer_idx").on(table.payerMembershipId),
    uniqueIndex("expenses_recurring_date_unique").on(table.recurringGroupId, table.expenseDate),
    uniqueIndex("expenses_mortgage_installment_unique").on(
      table.mortgageId,
      table.installmentIndex
    ),
  ]
);

export const expenseShares = sqliteTable(
  "expense_shares",
  {
    id: id(),
    expenseId: text("expense_id")
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    membershipId: text("membership_id")
      .notNull()
      .references(() => memberships.id),
    shareMinor: integer("share_minor").notNull(),
  },
  (table) => [
    uniqueIndex("expense_shares_expense_member_unique").on(table.expenseId, table.membershipId),
    index("expense_shares_member_idx").on(table.membershipId),
  ]
);
