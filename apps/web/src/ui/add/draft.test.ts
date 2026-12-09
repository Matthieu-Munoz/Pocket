import {
  type Id,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  type Transaction,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  type AddContext,
  countsForChoices,
  countsForOf,
  countsForShown,
  draftChanged,
  draftFromTransaction,
  editLimits,
  newDraft,
  pickAccount,
  selectLine,
  setAmountText,
  setCountsFor,
  setDate,
  setDescription,
  setFrom,
  setRefund,
  setTo,
  setType,
  validateDraft,
} from "./draft";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const L = exampleIds.lines;

const ctx: AddContext = {
  today: "2026-12-10" as IsoDate,
  rules: exampleWorld.rules,
  lines: exampleWorld.lines,
  accounts: exampleWorld.accounts,
  pots: exampleWorld.pots,
  defaultAccountId: A.compteCourant,
};

/** The salary case of the counts-for rule (spec 02-concepts § Transaction). */
const salaryCtx = (today: string): AddContext => ({
  ...ctx,
  today: today as IsoDate,
});

describe("newDraft (patterns § Defaults)", () => {
  it("an expense today on the global default account, no line", () => {
    const d = newDraft(ctx);
    expect(d).toMatchObject({
      type: "expense",
      refund: false,
      amountText: "",
      date: "2026-12-10",
      lineId: null,
      accountId: A.compteCourant,
      accountByHand: false,
    });
  });

  it("query parameters pre-fill it: type, line, transfer source", () => {
    expect(newDraft(ctx, { type: "income" }).type).toBe("income");
    const courses = newDraft(ctx, { lineId: L.courses });
    expect(courses.lineId).toBe(L.courses);
    expect(courses.accountId).toBe(A.carteTitresRestaurant);
    const transfer = newDraft(ctx, { type: "transfer", from: A.livretA });
    expect(transfer).toMatchObject({ type: "transfer", accountId: A.livretA });
  });

  it("a line that doesn't fit the type is dropped", () => {
    expect(newDraft(ctx, { type: "income", lineId: L.courses }).lineId).toBe(
      null,
    );
  });
});

describe("switching type (patterns § Switching type)", () => {
  it("keeps the amount and the date, resets a line that doesn't fit", () => {
    let d = newDraft(ctx);
    d = setAmountText(d, "42,5");
    d = setDate(d, "2026-12-08" as IsoDate, ctx);
    d = selectLine(d, L.courses, ctx);
    const income = setType(d, "income", ctx);
    expect(income).toMatchObject({
      type: "income",
      amountText: "42,5",
      date: "2026-12-08",
      lineId: null,
    });
  });

  it("keeps a line that still fits (spending line, expense to refund)", () => {
    let d = selectLine(newDraft(ctx), L.courses, ctx);
    d = setRefund(d, true, ctx);
    expect(d.lineId).toBe(L.courses);
    expect(d.refund).toBe(true);
  });

  it("a refund drops a bill (refunds offer spending lines only)", () => {
    let d = selectLine(newDraft(ctx), L.electricite, ctx);
    d = setRefund(d, true, ctx);
    expect(d.lineId).toBeNull();
  });

  it("leaving the expense turns the refund off", () => {
    const d = setRefund(newDraft(ctx), true, ctx);
    expect(setType(d, "income", ctx).refund).toBe(false);
  });
});

describe("the account follows the line (patterns § Defaults)", () => {
  it("a line's own default account replaces the global default", () => {
    const d = selectLine(newDraft(ctx), L.courses, ctx);
    expect(d.accountId).toBe(A.carteTitresRestaurant);
  });

  it("deselecting the line restores the global default", () => {
    let d = selectLine(newDraft(ctx), L.courses, ctx);
    d = selectLine(d, null, ctx);
    expect(d.accountId).toBe(A.compteCourant);
  });

  it("an account picked by hand wins over the line", () => {
    let d = pickAccount(newDraft(ctx), A.especes);
    d = selectLine(d, L.courses, ctx);
    expect(d.accountId).toBe(A.especes);
    d = selectLine(d, null, ctx);
    expect(d.accountId).toBe(A.especes);
  });
});

describe("counts for (patterns § Counts-for suggestion)", () => {
  it("salary paid on 4 December counts for décembre: the chip shows", () => {
    const c = salaryCtx("2026-12-04");
    let d = newDraft(c, { type: "income" });
    d = selectLine(d, L.salaire, c);
    expect(countsForOf(d, c)).toBe("2026-12");
    expect(countsForShown(d, c)).toBe(true);
  });

  it("8 days before the due date it doesn't move", () => {
    const c = salaryCtx("2026-11-27");
    const d = selectLine(newDraft(c, { type: "income" }), L.salaire, c);
    expect(countsForOf(d, c)).toBe("2026-11");
    expect(countsForShown(d, c)).toBe(false);
  });

  it("the suggestion goes away with the line or the date", () => {
    const c = salaryCtx("2026-12-04");
    let d = selectLine(newDraft(c, { type: "income" }), L.salaire, c);
    d = setDate(d, "2026-11-20" as IsoDate, c);
    expect(countsForOf(d, c)).toBe("2026-11");
    d = setDate(d, "2026-12-04" as IsoDate, c);
    d = selectLine(d, null, c);
    expect(countsForOf(d, c)).toBe("2026-11");
  });

  it("a manual choice stays through later edits of other fields", () => {
    const c = salaryCtx("2026-12-04");
    let d = selectLine(newDraft(c, { type: "income" }), L.salaire, c);
    d = setCountsFor(d, "2026-11" as MonthKey);
    d = setDescription(d, "Paie");
    d = setAmountText(d, "2400");
    d = setDate(d, "2026-12-03" as IsoDate, c);
    expect(countsForOf(d, c)).toBe("2026-11");
    expect(countsForShown(d, c)).toBe(false);
  });

  it("a manual month the new date no longer offers goes: shown is saved", () => {
    // The reviewer's case: start day 1, Janvier by hand, then 20 November.
    const rules: MonthStartRule[] = [
      { fromMonth: "2026-01" as MonthKey, startDay: 1 },
    ];
    const c = { ...salaryCtx("2026-12-15"), rules };
    let d = setAmountText(newDraft(c), "10");
    expect(countsForChoices(d, c)).toEqual(["2026-12", "2027-01"]);
    d = setCountsFor(d, "2027-01" as MonthKey);
    d = setDate(d, "2026-11-20" as IsoDate, c);
    expect(countsForChoices(d, c)).toEqual(["2026-11", "2026-12"]);
    expect(countsForChoices(d, c)).toContain(countsForOf(d, c));
    expect(countsForOf(d, c)).toBe("2026-11");
    const r = validateDraft(d, c);
    expect(r.ok && r.body).toMatchObject({
      date: "2026-11-20",
      countsFor: "2026-11",
    });
  });

  it("a manual month the new date still offers stays", () => {
    const rules: MonthStartRule[] = [
      { fromMonth: "2026-01" as MonthKey, startDay: 1 },
    ];
    const c = { ...salaryCtx("2026-12-15"), rules };
    let d = setCountsFor(newDraft(c), "2027-01" as MonthKey);
    d = setDate(d, "2026-12-02" as IsoDate, c);
    expect(countsForOf(d, c)).toBe("2027-01");
  });

  it("start day 1: 2027-06-04 counts for juin, 2027-05-28 for mai", () => {
    const rules: MonthStartRule[] = [
      { fromMonth: "2026-01" as MonthKey, startDay: 1 },
    ];
    const june = { ...salaryCtx("2027-06-04"), rules };
    expect(
      countsForOf(
        selectLine(newDraft(june, { type: "income" }), L.salaire, june),
        june,
      ),
    ).toBe("2027-06");
    const may = { ...salaryCtx("2027-05-28"), rules };
    expect(
      countsForOf(
        selectLine(newDraft(may, { type: "income" }), L.salaire, may),
        may,
      ),
    ).toBe("2027-05");
  });
});

describe("validateDraft", () => {
  it("no amount: _Indique un montant_; zero: _supérieur à 0_", () => {
    const empty = validateDraft(newDraft(ctx), ctx);
    expect(empty).toMatchObject({
      ok: false,
      errors: { amount: "Indique un montant" },
    });
    expect(validateDraft(setAmountText(newDraft(ctx), "0"), ctx)).toMatchObject(
      {
        ok: false,
        errors: { amount: "Le montant doit être supérieur à 0" },
      },
    );
  });

  it("an empty amount saves the prefilled planned amount", () => {
    const d = selectLine(newDraft(ctx), L.electricite, ctx);
    const result = validateDraft(d, ctx, { prefill: 6800 });
    expect(result.ok && result.body.amount).toBe(6800);
  });

  it("refuses a future date", () => {
    const d = setDate(
      setAmountText(newDraft(ctx), "12"),
      "2026-12-11" as IsoDate,
      ctx,
    );
    expect(validateDraft(d, ctx)).toMatchObject({
      ok: false,
      errors: { date: VALIDATION_MESSAGES.futureDate },
    });
  });

  it("refuses more than 99 999,99 € (R28)", () => {
    const d = setAmountText(newDraft(ctx), "100000");
    expect(validateDraft(d, ctx)).toMatchObject({
      ok: false,
      errors: { amount: "Montant trop élevé" },
    });
  });

  it("builds an expense", () => {
    let d = setAmountText(newDraft(ctx), "12,9");
    d = selectLine(d, L.courses, ctx);
    d = setDescription(d, "  Marché ");
    d = { ...d, tags: ["Anniv. Léa"] };
    const result = validateDraft(d, ctx);
    expect(result).toEqual({
      ok: true,
      body: {
        type: "expense",
        amount: 1290,
        date: "2026-12-10",
        countsFor: "2026-12",
        accountId: A.carteTitresRestaurant,
        potId: null,
        toAccountId: null,
        toPotId: null,
        lineId: L.courses,
        description: "Marché",
        paidFromPotId: null,
        tags: ["Anniv. Léa"],
      },
    });
  });

  it("builds a refund and an income", () => {
    let refund = setRefund(setAmountText(newDraft(ctx), "5"), true, ctx);
    refund = selectLine(refund, L.sorties, ctx);
    const r = validateDraft(refund, ctx);
    expect(r.ok && r.body).toMatchObject({
      type: "refund",
      amount: 500,
      lineId: L.sorties,
    });
    const c = salaryCtx("2026-12-04");
    let income = setAmountText(newDraft(c, { type: "income" }), "2400");
    income = selectLine(income, L.salaire, c);
    const i = validateDraft(income, c);
    expect(i.ok && i.body).toMatchObject({
      type: "income",
      amount: 240000,
      countsFor: "2026-12",
      accountId: A.compteCourant,
    });
  });

  it("builds a transfer into a pot, settling its savings line", () => {
    let d = setAmountText(newDraft(ctx, { type: "transfer" }), "29,17");
    d = setTo(d, { pot: P.provision }, ctx);
    expect(d.lineId).toBe(L.provision);
    const result = validateDraft(d, ctx);
    expect(result.ok && result.body).toMatchObject({
      type: "transfer",
      amount: 2917,
      accountId: A.compteCourant,
      potId: null,
      toAccountId: A.livretA,
      toPotId: P.provision,
      lineId: L.provision,
    });
  });

  it("builds a transfer between accounts, and out of a pot", () => {
    let d = setAmountText(newDraft(ctx, { type: "transfer" }), "50");
    d = setTo(d, { account: A.especes }, ctx);
    expect(d.lineId).toBeNull();
    const plain = validateDraft(d, ctx);
    expect(plain.ok && plain.body).toMatchObject({
      accountId: A.compteCourant,
      toAccountId: A.especes,
      toPotId: null,
    });
    d = setFrom(d, { pot: P.voyage }, ctx);
    const fromPot = validateDraft(d, ctx);
    expect(fromPot.ok && fromPot.body).toMatchObject({
      accountId: A.livretA,
      potId: P.voyage,
      toAccountId: A.especes,
    });
  });

  it("a transfer needs a destination, and two different sides", () => {
    const d = setAmountText(newDraft(ctx, { type: "transfer" }), "50");
    expect(validateDraft(d, ctx)).toMatchObject({
      ok: false,
      errors: { to: "Choisis le compte de destination" },
    });
    const same = setTo(d, { account: A.compteCourant }, ctx);
    expect(validateDraft(same, ctx)).toMatchObject({
      ok: false,
      errors: { to: "Choisis deux comptes différents" },
    });
  });
});

const tx = (over: Partial<Transaction>): Transaction => ({
  id: "00000000-0000-4000-8000-00000000f001" as Id,
  createdAt: "2026-12-08T10:00:00.000Z",
  updatedAt: "2026-12-08T10:00:00.000Z",
  type: "expense",
  amount: 1290,
  date: "2026-12-08" as IsoDate,
  countsFor: "2026-12" as MonthKey,
  accountId: A.carteTitresRestaurant,
  potId: null,
  toAccountId: null,
  toPotId: null,
  lineId: L.courses,
  description: "Marché",
  paidFromPotId: null,
  tags: ["Anniv. Léa"],
  beforePocket: false,
  source: "manual",
  occurrenceMonth: null,
  deletedAt: null,
  clientOpId: null,
  ...over,
});

describe("edit mode (add.md § Edit mode)", () => {
  it("pre-fills from the transaction, unchanged until edited", () => {
    const start = draftFromTransaction(tx({}), ctx);
    expect(start).toMatchObject({
      type: "expense",
      amountText: "12,90",
      date: "2026-12-08",
      lineId: L.courses,
      accountId: A.carteTitresRestaurant,
      accountByHand: true,
      description: "Marché",
      tags: ["Anniv. Léa"],
    });
    expect(draftChanged(start, start)).toBe(false);
    expect(draftChanged(start, setDescription(start, "Marché bio"))).toBe(true);
    // Typing back the original is no change (patterns § Rules).
    expect(
      draftChanged(start, setAmountText(setAmountText(start, "13"), "12,9")),
    ).toBe(false);
  });

  it("a refund opens as an expense with the switch on", () => {
    const d = draftFromTransaction(tx({ type: "refund" }), ctx);
    expect(d).toMatchObject({ type: "expense", refund: true });
  });

  it("type limits: plain, transfer, before-Pocket", () => {
    expect(editLimits(tx({}))).toEqual({
      types: ["expense", "income"],
      fields: "all",
    });
    expect(
      editLimits(
        tx({ type: "transfer", toAccountId: A.livretA, lineId: null }),
      ),
    ).toEqual({ types: ["transfer"], fields: "all" });
    expect(editLimits(tx({ beforePocket: true }))).toEqual({
      types: ["expense"],
      fields: "amountAndLine",
    });
    expect(editLimits(tx({ type: "adjustment", lineId: null }))).toBeNull();
  });

  it("a stored counts-for set back to the date's month stays there (manual)", () => {
    const c = salaryCtx("2026-12-10");
    const salary = tx({
      type: "income",
      amount: 240000,
      date: "2026-12-04" as IsoDate,
      countsFor: "2026-11" as MonthKey,
      lineId: L.salaire,
      accountId: A.compteCourant,
      tags: [],
      description: null,
    });
    let d = draftFromTransaction(salary, c);
    d = setDescription(d, "Paie");
    expect(countsForOf(d, c)).toBe("2026-11");
    const r = validateDraft(d, c);
    expect(r.ok && r.body.countsFor).toBe("2026-11");
  });

  it("a stored month outside the two offered is offered too, and kept", () => {
    // patterns 782: dated 7 December, counts for November (start day 1).
    const rules: MonthStartRule[] = [
      { fromMonth: "2026-01" as MonthKey, startDay: 1 },
    ];
    const late = tx({
      type: "income",
      amount: 30000,
      date: "2026-12-07" as IsoDate,
      countsFor: "2026-11" as MonthKey,
      lineId: null,
      accountId: A.compteCourant,
      tags: [],
      description: null,
    });
    const c = {
      ...salaryCtx("2026-12-10"),
      rules,
      storedCountsFor: late.countsFor,
    };
    const start = draftFromTransaction(late, c);
    expect(countsForChoices(start, c)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
    ]);
    expect(countsForOf(start, c)).toBe("2026-11");
    // Décembre can be picked, and Novembre back again.
    let d = setCountsFor(start, "2026-12" as MonthKey);
    expect(validateDraft(d, c)).toMatchObject({
      ok: true,
      body: { countsFor: "2026-12" },
    });
    d = setCountsFor(d, "2026-11" as MonthKey);
    expect(draftChanged(start, d)).toBe(false);
    // A new date keeps the stored month on offer and chosen.
    d = setDate(d, "2026-12-06" as IsoDate, c);
    expect(countsForChoices(d, c)).toContain("2026-11");
    expect(countsForOf(d, c)).toBe("2026-11");
  });

  it("a stored counts-for equal to the suggestion follows the rule", () => {
    const c = salaryCtx("2026-12-10");
    const salary = tx({
      type: "income",
      amount: 240000,
      date: "2026-12-04" as IsoDate,
      countsFor: "2026-12" as MonthKey,
      lineId: L.salaire,
      accountId: A.compteCourant,
    });
    let d = draftFromTransaction(salary, c);
    d = setDate(d, "2026-11-20" as IsoDate, c);
    expect(countsForOf(d, c)).toBe("2026-11");
  });

  it("before-Pocket: the body keeps everything but amount and line", () => {
    const entry = tx({
      beforePocket: true,
      date: "2026-12-10" as IsoDate,
      lineId: null,
      accountId: A.compteCourant,
      description: null,
      tags: [],
      amount: 27670,
    });
    let d = draftFromTransaction(entry, ctx);
    d = setAmountText(d, "250");
    d = selectLine(d, L.sorties, ctx);
    const r = validateDraft(d, ctx, { original: entry });
    expect(r.ok && r.body).toMatchObject({
      type: "expense",
      amount: 25000,
      lineId: L.sorties,
      accountId: A.compteCourant,
      date: "2026-12-10",
      countsFor: "2026-12",
    });
  });
});

describe("the account when the default can't pay (hardening Decisions)", () => {
  const archived = {
    ...ctx,
    accounts: ctx.accounts.map((a) =>
      a.id === A.compteCourant
        ? { ...a, archivedAt: "2026-12-01T00:00:00.000Z" }
        : a,
    ),
  };
  it.each([
    ["archived", archived, A.livretA],
    ["a loan", { ...ctx, defaultAccountId: A.pretAuto }, A.compteCourant],
    ["null", { ...ctx, defaultAccountId: null }, A.compteCourant],
  ] as const)("default %s: the first open non-loan account", (_, c, want) => {
    expect(newDraft(c as AddContext).accountId).toBe(want);
  });
});

describe("edit mode keeps an expense paid from a pot", () => {
  const fromPot = tx({
    accountId: A.livretA,
    lineId: null,
    paidFromPotId: P.provision,
  });

  it("an edited amount keeps paidFromPotId", () => {
    const d = setAmountText(draftFromTransaction(fromPot, ctx), "20");
    const r = validateDraft(d, ctx, { original: fromPot });
    expect(r.ok && r.body).toMatchObject({
      amount: 2000,
      accountId: A.livretA,
      paidFromPotId: P.provision,
    });
  });

  it("another account, or an income, drops it (the pot is the account's)", () => {
    const start = draftFromTransaction(fromPot, ctx);
    const moved = validateDraft(pickAccount(start, A.compteCourant), ctx, {
      original: fromPot,
    });
    expect(moved.ok && moved.body.paidFromPotId).toBe(null);
    const income = validateDraft(setType(start, "income", ctx), ctx, {
      original: fromPot,
    });
    expect(income.ok && income.body.paidFromPotId).toBe(null);
  });
});
