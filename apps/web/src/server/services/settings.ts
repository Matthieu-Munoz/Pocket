// Settings (the singleton row) and the month start rules
// (roadmap §2.2 `settings`, `month_start_rules`; phase 1 plan, Decisions:
// settings row, start day).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  addMonths,
  budgetMonthOf,
  CONFLICT_MESSAGES,
  changeStartDay,
  DEFAULT_REMINDERS,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type MonthStartRule,
  monthOf,
  type Reminders,
  remindersSchema,
  type Settings,
  type SettingsResponse,
  settingsPatchSchema,
  startDayRequestSchema,
} from "@pocket/shared";
import type { z } from "zod";
import {
  conflict,
  type DbOrTx,
  invalid,
  isForeignKeyViolation,
  notFound,
  validate,
} from "@/server/api";

const { accounts, monthStartRules, settings } = schema;

/**
 * The settings row, created on first read (no migration inserts it): setup at
 * its first step, default reminders, no default account. Concurrent first
 * reads are safe: the singleton index makes the second insert a no-op.
 */
export async function ensureSettings(db: DbOrTx): Promise<Settings> {
  const existing = await db.query.settings.findFirst();
  if (existing) return existing;
  await db
    .insert(settings)
    .values({
      reminders: DEFAULT_REMINDERS,
      setupStep: "start-day",
      defaultAccountId: null,
    })
    .onConflictDoNothing();
  const row = await db.query.settings.findFirst();
  if (!row) throw new Error("The settings row is missing after insert");
  return row;
}

/**
 * The rules, for a write or read that needs a budget month. Before setup's
 * start day there are none: 409 `setupNotStarted` (hardening plan, Decisions).
 */
export async function requireRules(db: DbOrTx): Promise<MonthStartRule[]> {
  const rules = await listRules(db);
  if (rules.length === 0) throw conflict(CONFLICT_MESSAGES.setupNotStarted);
  return rules;
}

/** Every month start rule, oldest first. */
export async function listRules(db: DbOrTx): Promise<MonthStartRule[]> {
  return db
    .select({
      fromMonth: monthStartRules.fromMonth,
      startDay: monthStartRules.startDay,
    })
    .from(monthStartRules)
    .orderBy(monthStartRules.fromMonth);
}

export async function getSettingsResponse(db: Db): Promise<SettingsResponse> {
  return { settings: await ensureSettings(db), rules: await listRules(db) };
}

/** A partial `reminders` is merged into the stored one. */
export async function patchSettings(
  db: Db,
  input: z.input<typeof settingsPatchSchema>,
): Promise<SettingsResponse> {
  const patch = validate(settingsPatchSchema, input);
  try {
    await db.transaction(async (tx) => {
      const current = await ensureSettings(tx);
      const accountId = patch.defaultAccountId;
      if (accountId !== undefined) {
        // For share: a concurrent PATCH accounts making it a loan waits, or
        // is waited for and seen.
        const [account] = await tx
          .select({ id: accounts.id, kind: accounts.kind })
          .from(accounts)
          .where(sql`${accounts.id} = ${accountId}`)
          .for("share");
        if (!account) throw notFound();
        // Add's default account is never a loan (hardening plan, Decisions).
        if (account.kind === "loan") throw invalid(ERROR_MESSAGES.invalid);
      }
      const set: Partial<typeof settings.$inferInsert> = {};
      if (patch.defaultAccountId !== undefined) {
        set.defaultAccountId = patch.defaultAccountId;
      }
      if (patch.reminders) {
        set.reminders = { ...current.reminders, ...patch.reminders };
      }
      if (Object.keys(set).length === 0) return;
      await tx
        .update(settings)
        .set(set)
        .where(sql`${settings.id} = ${current.id}`);
    });
  } catch (error) {
    // The account was deleted between the check and the write.
    if (isForeignKeyViolation(error)) throw notFound();
    throw error;
  }
  return getSettingsResponse(db);
}

/**
 * Sync kind `settings.reminders` (Phase 6): the fields given replace the
 * stored ones, the rest stay; the settings row is locked, so queued changes
 * land in the order they arrive (last write wins).
 */
export async function patchReminders(
  db: DbOrTx,
  input: Partial<Reminders>,
): Promise<Reminders> {
  const patch = validate(remindersSchema.partial(), input);
  const current = await ensureSettings(db);
  const [locked] = await db
    .select({ reminders: settings.reminders })
    .from(settings)
    .where(sql`${settings.id} = ${current.id}`)
    .for("update");
  const reminders = { ...(locked?.reminders ?? current.reminders), ...patch };
  await db
    .update(settings)
    .set({ reminders })
    .where(sql`${settings.id} = ${current.id}`);
  return reminders;
}

/**
 * The rules without one that repeats the day of the rule before it (a change
 * back to the current day before it applies): the first rule always stays.
 */
function withoutRepeats(rules: MonthStartRule[]): MonthStartRule[] {
  return rules.filter(
    (rule, i) => i === 0 || rules[i - 1]?.startDay !== rule.startDay,
  );
}

/**
 * Sets the day budget months start on. During setup, replaces every rule with
 * one starting at the budget month `today` falls in under the new day (step 1
 * can be redone). After setup, the change takes effect from the month after
 * next (`changeStartDay`). `today` is read once by the caller
 * (`serverToday()`, which honours `POCKET_TODAY` outside production).
 */
export async function setStartDay(
  db: Db,
  startDay: number,
  today: IsoDate,
): Promise<MonthStartRule[]> {
  const day = validate(startDayRequestSchema, { startDay }).startDay;
  return db.transaction(async (tx) => {
    const current = await ensureSettings(tx);
    // One start-day change at a time.
    await tx.execute(
      sql`select 1 from ${settings} where ${settings.id} = ${current.id} for update`,
    );
    const stored = await listRules(tx);
    const inSetup = current.setupDoneAt === null || stored.length === 0;
    const rules: MonthStartRule[] = inSetup
      ? [
          {
            fromMonth: budgetMonthOf(today, [
              { fromMonth: addMonths(monthOf(today), -1), startDay: day },
            ]),
            startDay: day,
          },
        ]
      : withoutRepeats(changeStartDay(stored, today, day));

    const keep = rules.map((r) => r.fromMonth);
    await tx.delete(monthStartRules).where(
      sql`${monthStartRules.fromMonth} not in (${sql.join(
        keep.map((m) => sql`${m}`),
        sql`, `,
      )})`,
    );
    for (const rule of rules) {
      await tx
        .insert(monthStartRules)
        .values(rule)
        .onConflictDoUpdate({
          target: monthStartRules.fromMonth,
          set: { startDay: rule.startDay },
        });
    }
    return listRules(tx);
  });
}

/** Sets `settings.defaultAccountId` when it is still null (the first non-loan account). */
export async function claimDefaultAccount(
  db: DbOrTx,
  accountId: Id,
): Promise<void> {
  const current = await ensureSettings(db);
  await db
    .update(settings)
    .set({ defaultAccountId: accountId })
    .where(
      sql`${settings.id} = ${current.id} and ${settings.defaultAccountId} is null`,
    );
}
