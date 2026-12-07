import {
  bigint,
  date,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// Starting point only: the real data model gets designed with the features.
// Amounts are integer cents (see @pocket/shared money helpers).

export const categoryKind = pgEnum("category_kind", ["income", "expense"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
};

export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  currency: text("currency").notNull().default("EUR"),
  ...timestamps,
});

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  kind: categoryKind("kind").notNull().default("expense"),
  color: text("color"),
  ...timestamps,
});

export const transactions = pgTable("transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  categoryId: uuid("category_id").references(() => categories.id, {
    onDelete: "set null",
  }),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  occurredOn: date("occurred_on").notNull(),
  note: text("note"),
  ...timestamps,
});
