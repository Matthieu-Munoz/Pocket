// Lines, month overrides and deleting a line with history (plan Task A5).
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type Account,
  type Group,
  type IsoDate,
  type MonthKey,
  newId,
  type Pot,
} from "@pocket/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAccount } from "./accounts";
import { createGroup } from "./groups";
import {
  archiveLine,
  countLineTransactions,
  createInstalment,
  createLine,
  createLineOnce,
  createSetAside,
  deleteLine,
  deleteOverride,
  listLines,
  patchLine,
  putOverride,
  unarchiveLine,
} from "./lines";
import { createPot } from "./pots";

const WEEKLY_MESSAGE =
  "Seule une dépense au fil du mois peut se prévoir par semaine";
const JAN = "2027-01" as MonthKey;

let t: TestDb;
let courant: Account;
let vacances: Pot;
let quotidien: Group;
let logement: Group;

beforeAll(async () => {
  t = await createTestDb();
  courant = await createAccount(t.db, {
    name: "Compte courant",
    kind: "current",
    startingBalance: 0,
    startingDate: "2026-12-10",
  });
  const livret = await createAccount(t.db, {
    name: "Livret A",
    kind: "savings",
    startingBalance: 0,
    startingDate: "2026-12-10",
  });
  vacances = await createPot(t.db, {
    accountId: livret.id,
    name: "Vacances",
    icon: "beach_access",
    startingBalance: 0,
  });
  quotidien = await createGroup(t.db, {
    name: "Quotidien",
    icon: "shopping_cart",
    color: "menthe",
  });
  logement = await createGroup(t.db, {
    name: "Logement",
    icon: "cottage",
    color: "ardoise",
  });
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await t.db.execute(sql`delete from ${schema.transactions}`);
  await t.db.execute(sql`delete from ${schema.lines}`);
});

const courses = () => ({
  groupId: quotidien.id,
  name: "Courses",
  kind: "spending" as const,
  amount: 3500,
  frequency: "weekly" as const,
  startMonth: "2026-07",
});
const loyer = () => ({
  groupId: logement.id,
  name: "Loyer",
  kind: "bill" as const,
  amount: 80_000,
  frequency: "monthly" as const,
  dueDay: 5,
  startMonth: "2026-01",
  automatic: true,
});

describe("createLine", () => {
  it("creates with defaults, last in its group", async () => {
    const a = await createLine(t.db, courses());
    expect(a).toMatchObject({
      ...courses(),
      anchorMonth: null,
      dueDay: null,
      endMonth: null,
      automatic: false,
      subscription: false,
      rollover: false,
      potId: null,
      sortOrder: 0,
      archivedAt: null,
    });
    const b = await createLine(t.db, { ...courses(), name: "Pharmacie" });
    const c = await createLine(t.db, loyer());
    expect(b.sortOrder).toBe(1);
    expect(c.sortOrder).toBe(0);
  });

  it("a weekly bill: 400 with the weekly message", async () => {
    await expect(
      createLine(t.db, { ...loyer(), frequency: "weekly" }),
    ).rejects.toMatchObject({
      status: 400,
      code: "invalid",
      message: WEEKLY_MESSAGE,
    });
  });

  it("a savings line without potId: 400 Choisis la poche", async () => {
    await expect(
      createLine(t.db, {
        ...loyer(),
        name: "Vacances",
        kind: "savings",
        amount: 10_000,
      }),
    ).rejects.toMatchObject({ status: 400, message: "Choisis la poche" });
    const ok = await createLine(t.db, {
      ...loyer(),
      name: "Vacances",
      kind: "savings",
      amount: 10_000,
      potId: vacances.id,
    });
    expect(ok.potId).toBe(vacances.id);
  });

  it("a groupId or pot that doesn't exist: 404", async () => {
    await expect(
      createLine(t.db, { ...courses(), groupId: newId() }),
    ).rejects.toMatchObject({ status: 404, code: "not_found" });
    await expect(
      createLine(t.db, {
        ...loyer(),
        kind: "savings",
        potId: newId(),
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("patchLine", () => {
  it("merges the patch into the stored line", async () => {
    const line = await createLine(t.db, loyer());
    const patched = await patchLine(t.db, line.id, { amount: 82_000 });
    expect(patched).toEqual({
      ...line,
      amount: 82_000,
      updatedAt: patched.updatedAt,
    });
  });

  it("re-checks the merged line: weekly spending → bill is 400 with the weekly message", async () => {
    const line = await createLine(t.db, courses());
    await expect(
      patchLine(t.db, line.id, { kind: "bill", dueDay: 5 }),
    ).rejects.toMatchObject({ status: 400, message: WEEKLY_MESSAGE });
  });

  it("moving to another group puts it last there", async () => {
    await createLine(t.db, loyer());
    const line = await createLine(t.db, { ...courses(), frequency: "monthly" });
    const moved = await patchLine(t.db, line.id, { groupId: logement.id });
    expect(moved).toMatchObject({ groupId: logement.id, sortOrder: 1 });
  });

  it("unknown line or group: 404", async () => {
    await expect(patchLine(t.db, newId(), { amount: 1 })).rejects.toMatchObject(
      { status: 404 },
    );
    const line = await createLine(t.db, loyer());
    await expect(
      patchLine(t.db, line.id, { groupId: newId() }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("archive, unarchive and the list", () => {
  it("archive sets archivedAt and drops it from the default list; unarchive clears it", async () => {
    const line = await createLine(t.db, loyer());
    const other = await createLine(t.db, courses());
    await putOverride(t.db, line.id, JAN, 0);
    await putOverride(t.db, other.id, JAN, 500);

    const archived = await archiveLine(t.db, line.id);
    expect(archived.archivedAt).toEqual(expect.any(String));
    const active = await listLines(t.db, {});
    expect(active.lines.map((l) => l.id)).toEqual([other.id]);
    expect(active.overrides.map((o) => o.lineId)).toEqual([other.id]);
    const onlyArchived = await listLines(t.db, { archived: true });
    expect(onlyArchived.lines.map((l) => l.id)).toEqual([line.id]);
    expect(onlyArchived.overrides).toMatchObject([
      { lineId: line.id, month: JAN, amount: 0 },
    ]);

    const back = await unarchiveLine(t.db, line.id);
    expect(back.archivedAt).toBeNull();
    expect((await listLines(t.db, {})).lines).toHaveLength(2);
  });

  it("unknown id: 404", async () => {
    await expect(archiveLine(t.db, newId())).rejects.toMatchObject({
      status: 404,
    });
    await expect(unarchiveLine(t.db, newId())).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("overrides", () => {
  it("a second put on the same month replaces the first; delete removes it", async () => {
    const line = await createLine(t.db, loyer());
    const skip = await putOverride(t.db, line.id, JAN, 0);
    expect(skip).toMatchObject({ lineId: line.id, month: JAN, amount: 0 });
    const more = await putOverride(t.db, line.id, JAN, 5000);
    expect(more).toMatchObject({ id: skip.id, amount: 5000 });
    expect((await listLines(t.db, {})).overrides).toEqual([more]);

    await deleteOverride(t.db, line.id, JAN);
    expect((await listLines(t.db, {})).overrides).toEqual([]);
    // Deleting again is a no-op.
    await deleteOverride(t.db, line.id, JAN);
  });

  it("an override on an unknown line: 404", async () => {
    await expect(putOverride(t.db, newId(), JAN, 100)).rejects.toMatchObject({
      status: 404,
      code: "not_found",
    });
    await expect(deleteOverride(t.db, newId(), JAN)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("a bad month or amount: 400", async () => {
    const line = await createLine(t.db, loyer());
    await expect(
      putOverride(t.db, line.id, "2027-13" as MonthKey, 100),
    ).rejects.toMatchObject({ status: 400 });
    await expect(putOverride(t.db, line.id, JAN, 1.5)).rejects.toMatchObject({
      status: 400,
    });
  });

  it("a negative override replaces the amount, so only a weekly line (an extra) takes one", async () => {
    const bill = await createLine(t.db, loyer());
    await expect(putOverride(t.db, bill.id, JAN, -5000)).rejects.toMatchObject({
      status: 400,
      code: "invalid",
      message: "Le montant ne peut pas être négatif",
    });
    expect((await listLines(t.db, {})).overrides).toEqual([]);

    const weekly = await createLine(t.db, courses());
    const less = await putOverride(t.db, weekly.id, JAN, -5500);
    expect(less).toMatchObject({ lineId: weekly.id, amount: -5500 });
  });
});

describe("switching to or from weekly", () => {
  it("drops the line's overrides, whose meaning would change", async () => {
    const weekly = await createLine(t.db, courses());
    await putOverride(t.db, weekly.id, JAN, -5500);
    await patchLine(t.db, weekly.id, { frequency: "monthly", amount: 60000 });
    expect((await listLines(t.db, {})).overrides).toEqual([]);

    const bill = await createLine(t.db, loyer());
    await putOverride(t.db, bill.id, JAN, 0);
    await patchLine(t.db, bill.id, { amount: 81000 });
    await patchLine(t.db, bill.id, { frequency: "every2" });
    expect((await listLines(t.db, {})).overrides).toHaveLength(1);
  });
});

describe("a weekly line's day (owner round, Task A1)", () => {
  const DAY_MESSAGE = "Seule une ligne prévue par semaine peut avoir un jour";

  it("a weekly spending line with weekDay 3: created (201) and stored", async () => {
    const { row, created } = await createLineOnce(t.db, {
      ...courses(),
      weekDay: 3,
    });
    expect(created).toBe(true);
    expect(row).toMatchObject({ ...courses(), weekDay: 3 });
    const { lines } = await listLines(t.db, {});
    expect(lines).toMatchObject([{ id: row.id, weekDay: 3 }]);
  });

  it("a line created without a day stores weekDay null", async () => {
    const line = await createLine(t.db, courses());
    expect(line.weekDay).toBeNull();
  });

  it("a monthly line with weekDay 3: 400 with the message on weekDay", async () => {
    await expect(
      createLine(t.db, { ...loyer(), weekDay: 3 }),
    ).rejects.toMatchObject({
      status: 400,
      code: "invalid",
      message: DAY_MESSAGE,
    });
    expect((await listLines(t.db, {})).lines).toEqual([]);
  });

  it("patching only the day keeps the line's overrides (an extra is still an extra)", async () => {
    const line = await createLine(t.db, { ...courses(), weekDay: 3 });
    const extra = await putOverride(t.db, line.id, JAN, 2000);
    const patched = await patchLine(t.db, line.id, { weekDay: 5 });
    expect(patched.weekDay).toBe(5);
    expect((await listLines(t.db, {})).overrides).toEqual([extra]);
    const cleared = await patchLine(t.db, line.id, { weekDay: null });
    expect(cleared.weekDay).toBeNull();
    expect((await listLines(t.db, {})).overrides).toEqual([extra]);
  });

  it("moving a weekly line with a day to monthly: 200, the day cleared, overrides dropped", async () => {
    const line = await createLine(t.db, { ...courses(), weekDay: 3 });
    await putOverride(t.db, line.id, JAN, 2000);
    const patched = await patchLine(t.db, line.id, {
      frequency: "monthly",
      amount: 60000,
    });
    expect(patched).toMatchObject({
      frequency: "monthly",
      amount: 60000,
      weekDay: null,
    });
    expect((await listLines(t.db, {})).lines).toMatchObject([
      { id: line.id, weekDay: null },
    ]);
    expect((await listLines(t.db, {})).overrides).toEqual([]);
  });

  it("moving to monthly and naming a day: 400 on weekDay, nothing changed", async () => {
    const line = await createLine(t.db, { ...courses(), weekDay: 3 });
    const extra = await putOverride(t.db, line.id, JAN, 2000);
    await expect(
      patchLine(t.db, line.id, { frequency: "monthly", weekDay: 3 }),
    ).rejects.toMatchObject({
      status: 400,
      message: DAY_MESSAGE,
    });
    expect((await listLines(t.db, {})).lines).toMatchObject([
      { id: line.id, frequency: "weekly", weekDay: 3 },
    ]);
    expect((await listLines(t.db, {})).overrides).toEqual([extra]);
  });

  it("giving a day to a monthly line: 400 on weekDay", async () => {
    const line = await createLine(t.db, loyer());
    await expect(
      patchLine(t.db, line.id, { weekDay: 2 }),
    ).rejects.toMatchObject({ status: 400, message: DAY_MESSAGE });
  });

  it("a day out of 1…7: 400", async () => {
    await expect(
      createLine(t.db, { ...courses(), weekDay: 0 }),
    ).rejects.toMatchObject({ status: 400 });
    const line = await createLine(t.db, courses());
    await expect(
      patchLine(t.db, line.id, { weekDay: 8 }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("an instalment's bill line and a set-aside's two lines have no day", async () => {
    const res = await createInstalment(t.db, {
      name: "Canapé",
      groupId: logement.id,
      total: 89999,
      count: 4,
      firstMonth: "2027-01" as MonthKey,
      dueDay: 8,
      accountId: courant.id,
    });
    expect(res.line.weekDay).toBeNull();

    const aside = await createSetAside(t.db, {
      billName: "Assurance habitation",
      billAmount: 35000,
      frequency: "yearly",
      billMonth: "2027-07" as MonthKey,
      billDueDay: 30,
      billGroupId: logement.id,
      savingsGroupId: quotidien.id,
      accountId: courant.id,
      pot: { potId: vacances.id },
      monthlyAmount: 2917,
      fromMonth: "2026-08" as MonthKey,
      savingsDueDay: 28,
    });
    expect(aside.bill.weekDay).toBeNull();
    expect(aside.savings.weekDay).toBeNull();
  });
});

describe("default place in the group", () => {
  it("orders new lines income, bills, savings, spending, then due day, then name", async () => {
    const mk = (
      name: string,
      kind: "income" | "bill" | "spending",
      dueDay: number | null,
    ) =>
      createLine(t.db, {
        groupId: logement.id,
        name,
        kind,
        amount: 1000,
        frequency: "monthly",
        dueDay,
        startMonth: "2026-07",
      });
    await mk("Courses", "spending", null);
    await mk("Loyer", "bill", 5);
    await mk("Salaire", "income", 5);
    await mk("Eau", "bill", 20);
    await mk("Assurance", "bill", 5);
    const { lines } = await listLines(t.db, {});
    expect(lines.map((l) => l.name)).toEqual([
      "Salaire",
      "Assurance",
      "Loyer",
      "Eau",
      "Courses",
    ]);
    expect(lines.map((l) => l.sortOrder)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("deleteLine", () => {
  it("keeps its transactions, hors plan; overrides go with the line", async () => {
    const line = await createLine(t.db, courses());
    await putOverride(t.db, line.id, JAN, 1000);
    const tx = (date: string, deleted = false) => ({
      type: "expense" as const,
      amount: 2200,
      date: date as IsoDate,
      accountId: courant.id,
      lineId: line.id,
      deletedAt: deleted ? new Date().toISOString() : null,
    });
    const rows = await t.db
      .insert(schema.transactions)
      .values([tx("2026-12-08"), tx("2026-12-09"), tx("2026-12-09", true)])
      .returning({ id: schema.transactions.id });

    expect(await countLineTransactions(t.db, line.id)).toBe(2);
    await deleteLine(t.db, line.id);

    expect((await listLines(t.db, {})).lines).toEqual([]);
    expect(await t.db.select().from(schema.lineOverrides)).toEqual([]);
    const kept = await t.db.select().from(schema.transactions);
    expect(kept.map((r) => r.id).sort()).toEqual(rows.map((r) => r.id).sort());
    for (const r of kept) expect(r.lineId).toBeNull();
    expect(await countLineTransactions(t.db, line.id)).toBe(0);
  });

  it("unknown id: 404", async () => {
    await expect(deleteLine(t.db, newId())).rejects.toMatchObject({
      status: 404,
    });
  });
});
