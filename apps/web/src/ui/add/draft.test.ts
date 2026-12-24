import {
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  type PendingTransfer,
  type PotWithBalance,
  type Transaction,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { ownMonthWorld } from "@pocket/shared/fixtures/own-month";
import { describe, expect, it } from "vitest";
import {
  type AddContext,
  applyWhat,
  countsForChoices,
  countsForOf,
  countsForShown,
  draftChanged,
  draftFromTransaction,
  editLimits,
  newDraft,
  pickAccount,
  potChoices,
  potLine,
  potLocked,
  selectLine,
  setAmountText,
  setCountsFor,
  setDate,
  setDescription,
  setEmoji,
  setFrom,
  setName,
  setPaidFromPot,
  setRefund,
  setTo,
  setType,
  turnSides,
  validateDraft,
} from "./draft";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const L = exampleIds.lines;

/** The seed's pots on 10 December (Phase 4 plan, Seed figures). */
const BALANCES: Record<string, { balance: number; owedBack: number }> = {
  [P.voyage]: { balance: 180000, owedBack: 18000 },
  [P.epargneGenerale]: { balance: 408000, owedBack: 0 },
  [P.provision]: { balance: 11668, owedBack: 0 },
};
const potsWithBalance: PotWithBalance[] = exampleWorld.pots.map((p) => ({
  ...p,
  ...(BALANCES[p.id] ?? { balance: 0, owedBack: 0 }),
}));

const ctx: AddContext = {
  today: "2026-12-10" as IsoDate,
  rules: exampleWorld.rules,
  lines: exampleWorld.lines,
  accounts: exampleWorld.accounts,
  pots: potsWithBalance,
  pendingTransfers: exampleWorld.pendingTransfers,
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

  it("an account that starts later: the month before is offered, and a pick of it stays", () => {
    // The card on the 10th: on 7 January Courses is still in décembre.
    const c: AddContext = {
      ...ctx,
      today: "2027-01-07" as IsoDate,
      accounts: ownMonthWorld(10).accounts,
    };
    const three = ["2026-12", "2027-01", "2027-02"];
    let d = selectLine(newDraft(c), L.courses, c);
    expect(countsForOf(d, c)).toBe("2026-12");
    expect(countsForChoices(d, c)).toEqual(three);
    // Another month by hand: the suggestion is still there to go back to.
    d = setCountsFor(d, "2027-01" as MonthKey);
    expect(countsForChoices(d, c)).toEqual(three);
    d = setCountsFor(d, "2026-12" as MonthKey);
    d = setDate(d, "2027-01-06" as IsoDate, c);
    expect(d.countsFor).toBe("2026-12");
    // A line of the budget's own month: its two, as ever.
    expect(countsForChoices(selectLine(newDraft(c), L.sorties, c), c)).toEqual([
      "2027-01",
      "2027-02",
    ]);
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
        name: null,
        emoji: null,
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

  it("De and Vers turn round, the amount kept, a pot's line with it (LG-28)", () => {
    const open = setAmountText(newDraft(ctx, { type: "transfer" }), "50");
    expect(turnSides(open, ctx)).toBe(open);
    const d = setTo(open, { pot: P.provision }, ctx);
    const turned = turnSides(d, ctx);
    expect(turned).toMatchObject({
      amountText: d.amountText,
      accountId: A.livretA,
      fromPotId: P.provision,
      toAccountId: A.compteCourant,
      toPotId: null,
      lineId: null,
    });
    expect(turnSides(turned, ctx)).toMatchObject({
      accountId: A.compteCourant,
      fromPotId: null,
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

  it("a name and an emoji: trimmed, each on its own, none by default", () => {
    const d = setAmountText(newDraft(ctx), "7,4");
    expect(d).toMatchObject({ name: "", emoji: null });
    const plain = validateDraft(d, ctx);
    expect(plain.ok && plain.body).toMatchObject({ name: null, emoji: null });
    const named = validateDraft(
      setEmoji(setName(d, "  Pharmacie  "), "💊"),
      ctx,
    );
    expect(named.ok && named.body).toMatchObject({
      type: "expense",
      lineId: null,
      name: "Pharmacie",
      emoji: "💊",
    });
    const nameOnly = validateDraft(setName(d, "Boulangerie"), ctx);
    expect(nameOnly.ok && nameOnly.body).toMatchObject({
      name: "Boulangerie",
      emoji: null,
    });
    const emojiOnly = validateDraft(setEmoji(d, "🥖"), ctx);
    expect(emojiOnly.ok && emojiOnly.body).toMatchObject({
      name: null,
      emoji: "🥖",
    });
    // A name of spaces is no name.
    const spaces = validateDraft(setName(d, "   "), ctx);
    expect(spaces.ok && spaces.body.name).toBeNull();
  });

  it("a refund and an income keep them; transfers save neither", () => {
    const d = setEmoji(
      setName(setAmountText(newDraft(ctx), "5"), "Pharmacie"),
      "💊",
    );
    const refund = validateDraft(setRefund(d, true, ctx), ctx);
    expect(refund.ok && refund.body).toMatchObject({
      type: "refund",
      name: "Pharmacie",
      emoji: "💊",
    });
    // Quick add (spec § Data): an income may carry a name and an emoji.
    const income = validateDraft(setType(d, "income", ctx), ctx);
    expect(income.ok && income.body).toMatchObject({
      type: "income",
      name: "Pharmacie",
      emoji: "💊",
    });
    const transfer = setTo(
      setType(d, "transfer", ctx),
      { account: A.especes },
      ctx,
    );
    const t = validateDraft(transfer, ctx);
    expect(t.ok && t.body).toMatchObject({ name: null, emoji: null });
  });

  it("choosing a line keeps what was typed, and saves it", () => {
    let d = setEmoji(
      setName(setAmountText(newDraft(ctx), "7,4"), "Pharmacie"),
      "💊",
    );
    d = selectLine(d, L.courses, ctx);
    expect(d).toMatchObject({ name: "Pharmacie", emoji: "💊" });
    const r = validateDraft(d, ctx);
    expect(r.ok && r.body).toMatchObject({
      lineId: L.courses,
      name: "Pharmacie",
      emoji: "💊",
    });
    d = selectLine(d, null, ctx);
    expect(d).toMatchObject({ name: "Pharmacie", emoji: "💊" });
  });

  it("a name of 61 characters: _60 caractères au maximum_ on _Nom_", () => {
    const d = setName(setAmountText(newDraft(ctx), "7,4"), "a".repeat(61));
    expect(validateDraft(d, ctx)).toEqual({
      ok: false,
      errors: { name: "60 caractères au maximum" },
    });
    const sixty = validateDraft(setName(d, ` ${"a".repeat(60)} `), ctx);
    expect(sixty.ok).toBe(true);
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
  name: null,
  emoji: null,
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

  it("pre-fills the name and the emoji; a change of either is a change", () => {
    const named = tx({ lineId: null, name: "Pharmacie", emoji: "💊" });
    const start = draftFromTransaction(named, ctx);
    expect(start).toMatchObject({ name: "Pharmacie", emoji: "💊" });
    expect(draftChanged(start, start)).toBe(false);
    expect(draftChanged(start, setName(start, "Pharmacie de garde"))).toBe(
      true,
    );
    expect(draftChanged(start, setEmoji(start, "🩺"))).toBe(true);
    expect(draftChanged(start, setEmoji(start, null))).toBe(true);
    // Spaces around the name are no change (they are trimmed on save).
    expect(draftChanged(start, setName(start, "Pharmacie "))).toBe(false);
    const plain = draftFromTransaction(tx({}), ctx);
    expect(plain).toMatchObject({ name: "", emoji: null });
    const r = validateDraft(setAmountText(start, "8"), ctx, {
      original: named,
    });
    expect(r.ok && r.body).toMatchObject({ name: "Pharmacie", emoji: "💊" });
  });

  it("a refund opens as an expense with the switch on", () => {
    const d = draftFromTransaction(tx({ type: "refund" }), ctx);
    expect(d).toMatchObject({ type: "expense", refund: true });
  });

  it("type limits: plain, transfer, before-Pocket", () => {
    expect(editLimits(tx({}), ctx)).toEqual({
      types: ["expense", "income"],
      fields: "all",
    });
    expect(
      editLimits(
        tx({ type: "transfer", toAccountId: A.livretA, lineId: null }),
        ctx,
      ),
    ).toEqual({ types: ["transfer"], fields: "all" });
    expect(editLimits(tx({ beforePocket: true }), ctx)).toEqual({
      types: ["expense"],
      fields: "amountAndLine",
    });
    expect(
      editLimits(tx({ type: "adjustment", lineId: null }), ctx),
    ).toBeNull();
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

  it("before-Pocket: the original's name and emoji are kept", () => {
    const entry = tx({
      beforePocket: true,
      date: "2026-12-10" as IsoDate,
      lineId: null,
      accountId: A.compteCourant,
      description: null,
      name: "Pharmacie",
      emoji: "💊",
      tags: [],
      amount: 740,
    });
    let d = draftFromTransaction(entry, ctx);
    d = setName(setEmoji(setAmountText(d, "8"), null), "");
    const r = validateDraft(d, ctx, { original: entry });
    expect(r.ok && r.body).toMatchObject({
      amount: 800,
      name: "Pharmacie",
      emoji: "💊",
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

describe("paying from a pot (patterns § Paid from a pot)", () => {
  it("the pots with what each can still cover; an empty one is disabled", () => {
    const choices = potChoices(ctx);
    const voyage = choices.find((c) => c.pot.id === P.voyage);
    expect(voyage).toMatchObject({ available: 162000, empty: false });
    expect(voyage?.label).toBe("Voyage, 1\u202f620,00\u00a0€");
    const empty = { ...ctx, pots: ctx.pots.map((p) => ({ ...p, balance: 0 })) };
    expect(potChoices(empty).every((c) => c.empty)).toBe(true);
    expect(potChoices(empty)[0]?.label).toMatch(/La poche est vide$/);
  });

  it("archived pots aren't offered", () => {
    const archived = {
      ...ctx,
      pots: ctx.pots.map((p) =>
        p.id === P.voyage
          ? { ...p, archivedAt: "2026-12-01T00:00:00.000Z" }
          : p,
      ),
    };
    expect(potChoices(archived).some((c) => c.pot.id === P.voyage)).toBe(false);
  });

  it("a pot set on an expense saves with its pending transfer id", () => {
    const d = setAmountText(setPaidFromPot(newDraft(ctx), P.voyage), "250");
    const r = validateDraft(d, ctx, { pendingTransferId: "p1" as Id });
    expect(r.ok && r.body).toMatchObject({
      type: "expense",
      amount: 25000,
      accountId: A.compteCourant,
      paidFromPotId: P.voyage,
      pendingTransferId: "p1",
    });
  });

  it("no pot: neither field", () => {
    const r = validateDraft(setAmountText(newDraft(ctx), "12"), ctx, {
      pendingTransferId: "p1" as Id,
    });
    expect(r.ok && r.body.paidFromPotId).toBe(null);
    expect(r.ok && "pendingTransferId" in r.body).toBe(false);
  });

  it("/add?pot=<id> starts with the pot (an empty or unknown one is ignored)", () => {
    expect(newDraft(ctx, { pot: P.voyage }).paidFromPotId).toBe(P.voyage);
    const empty = { ...ctx, pots: ctx.pots.map((p) => ({ ...p, balance: 0 })) };
    expect(newDraft(empty, { pot: P.voyage }).paidFromPotId).toBe(null);
    expect(newDraft(ctx, { pot: L.courses }).paidFromPotId).toBe(null);
    expect(newDraft(ctx, { type: "income", pot: P.voyage }).paidFromPotId).toBe(
      null,
    );
  });

  it("an income, a transfer or a refund drops the pot", () => {
    const d = setPaidFromPot(newDraft(ctx), P.voyage);
    expect(setType(d, "income", ctx).paidFromPotId).toBe(null);
    expect(setType(d, "transfer", ctx).paidFromPotId).toBe(null);
    expect(setRefund(d, true, ctx).paidFromPotId).toBe(null);
  });

  it("the pot stays when the account changes (a pot pays any account)", () => {
    const d = pickAccount(setPaidFromPot(newDraft(ctx), P.voyage), A.especes);
    const r = validateDraft(setAmountText(d, "20"), ctx, {
      pendingTransferId: "p1" as Id,
    });
    expect(r.ok && r.body).toMatchObject({
      accountId: A.especes,
      paidFromPotId: P.voyage,
    });
  });

  it("the pencil line follows the amount; above the pot, the shortfall", () => {
    const voyage = setPaidFromPot(newDraft(ctx), P.voyage);
    expect(potLine(setAmountText(voyage, "250"), ctx)?.text).toBe(
      "250\u00a0€ à reprendre de la poche Voyage",
    );
    expect(potLine(voyage, ctx)).toBe(null);
    const provision = setAmountText(
      setPaidFromPot(newDraft(ctx), P.provision),
      "150",
    );
    expect(potLine(provision, ctx)).toMatchObject({
      tone: "info",
      text: "La poche Provision assurance auto contient 116,68\u00a0€. Les 33,32\u00a0€ restants comptent dans ce mois.",
    });
    expect(potLine(newDraft(ctx), ctx)).toBe(null);
  });
});

describe("edit mode with a pot (Phase 4 Decisions)", () => {
  const billets = tx({
    id: exampleIds.transactions.billetsDeTrain,
    amount: 18000,
    accountId: A.compteCourant,
    lineId: null,
    paidFromPotId: P.voyage,
  });

  it("starts with the pot; its own repay counts as available", () => {
    const start = draftFromTransaction(billets, ctx);
    expect(start.paidFromPotId).toBe(P.voyage);
    const voyage = potChoices(ctx, billets).find((c) => c.pot.id === P.voyage);
    expect(voyage?.available).toBe(180000);
    // Edited up to 1 900 €: the pot covers its 1 800 €, 100 € in the month.
    expect(
      potLine(setAmountText(start, "1900"), ctx, { original: billets })?.text,
    ).toMatch(/^La poche Voyage contient 1\u202f800,00\u00a0€\. Les 100,00/);
  });

  it("an edit keeps the stored repay's id", () => {
    const d = setAmountText(draftFromTransaction(billets, ctx), "150");
    const r = validateDraft(d, ctx, {
      original: billets,
      pendingTransferId: "new" as Id,
    });
    expect(r.ok && r.body).toMatchObject({
      amount: 15000,
      paidFromPotId: P.voyage,
      pendingTransferId: exampleIds.pendingTransfers.voyageBilletsDeTrain,
    });
  });

  it("clearing the pot saves without it", () => {
    const d = setPaidFromPot(draftFromTransaction(billets, ctx), null);
    const r = validateDraft(d, ctx, { original: billets });
    expect(r.ok && r.body.paidFromPotId).toBe(null);
  });

  it("once its transfer is done, the pot is locked", () => {
    expect(potLocked(ctx, billets)).toBe(false);
    const done: PendingTransfer[] = (ctx.pendingTransfers ?? []).map((p) =>
      p.sourceTransactionId === billets.id
        ? { ...p, doneAt: "2026-12-10T10:00:00.000Z" }
        : p,
    );
    expect(potLocked({ ...ctx, pendingTransfers: done }, billets)).toBe(true);
    expect(potLocked(ctx)).toBe(false);
  });

  // The money has moved: nothing is left to take back, and the server keeps
  // the done repay whatever the amount becomes (the budget sees
  // min(amount, repay)). No _à reprendre_ or shortfall line.
  it("once its transfer is done, no pot line under the amount", () => {
    const done: PendingTransfer[] = (ctx.pendingTransfers ?? []).map((p) =>
      p.sourceTransactionId === billets.id
        ? { ...p, doneAt: "2026-12-10T10:00:00.000Z" }
        : p,
    );
    // After _C'est fait_: Voyage holds 1 620 €, owes nothing back.
    const after = {
      ...ctx,
      pendingTransfers: done,
      pots: ctx.pots.map((p) =>
        p.id === P.voyage
          ? { ...p, balance: 162000 as Cents, owedBack: 0 as Cents }
          : p,
      ),
    };
    const start = draftFromTransaction(billets, after);
    const opts = { original: billets };
    expect(potLine(start, after, opts)).toBe(null);
    expect(potLine(setAmountText(start, "180"), after, opts)).toBe(null);
    expect(potLine(setAmountText(start, "200"), after, opts)).toBe(null);
    expect(potLine(setAmountText(start, "5000"), after, opts)).toBe(null);
  });
});

describe("applyWhat (quick add § Screen 2: a row's pick)", () => {
  const start = setAmountText(newDraft(ctx), "4,2");

  it("a remembered name brings its line, emoji and account", () => {
    const d = applyWhat(
      start,
      {
        kind: "name",
        name: "Carrefour",
        memory: {
          lineId: L.courses,
          emoji: "🛒",
          accountId: A.especes,
        },
      },
      ctx,
    );
    expect(d).toMatchObject({
      name: "Carrefour",
      emoji: "🛒",
      lineId: L.courses,
      accountId: A.especes,
      accountByHand: false,
      amountText: "4,2",
    });
  });

  it("a name whose account is gone takes its line's default, or the global one", () => {
    const onLine = applyWhat(
      start,
      {
        kind: "name",
        name: "Carrefour",
        memory: { lineId: L.courses, emoji: null, accountId: null },
      },
      ctx,
    );
    expect(onLine.accountId).toBe(A.carteTitresRestaurant);
    const off = applyWhat(
      start,
      {
        kind: "name",
        name: "Boulangerie",
        memory: { lineId: null, emoji: "🥐", accountId: null },
      },
      ctx,
    );
    expect(off).toMatchObject({
      lineId: null,
      emoji: "🥐",
      accountId: A.compteCourant,
    });
  });

  it("an account or a date picked by hand wins over the memory", () => {
    let d = pickAccount(start, A.livretA);
    d = setDate(d, "2026-12-08" as IsoDate, ctx);
    const after = applyWhat(
      d,
      {
        kind: "name",
        name: "Carrefour",
        memory: { lineId: L.courses, emoji: "🛒", accountId: A.especes },
      },
      ctx,
    );
    expect(after).toMatchObject({
      accountId: A.livretA,
      accountByHand: true,
      date: "2026-12-08",
      lineId: L.courses,
    });
    const line = applyWhat(
      d,
      { kind: "line", lineId: L.courses, due: false, planned: 15500 },
      ctx,
    );
    expect(line.accountId).toBe(A.livretA);
  });

  it("a bare line: no name, no emoji, the line's default account", () => {
    const named = { ...start, name: "Pharmacie", emoji: "💊" };
    const d = applyWhat(
      named,
      { kind: "line", lineId: L.courses, due: false, planned: 15500 },
      ctx,
    );
    expect(d).toMatchObject({
      lineId: L.courses,
      name: "",
      emoji: null,
      accountId: A.carteTitresRestaurant,
      amountText: "4,2",
    });
  });

  it("a due line with no amount yet takes its planned amount", () => {
    const empty = newDraft(ctx);
    const due = applyWhat(
      empty,
      { kind: "line", lineId: L.electricite, due: true, planned: 6800 },
      ctx,
    );
    expect(due.amountText).toBe("68");
    const typed = applyWhat(
      start,
      { kind: "line", lineId: L.electricite, due: true, planned: 6800 },
      ctx,
    );
    expect(typed.amountText).toBe("4,2");
  });

  it("create: the name trimmed to 60 characters, its guessed emoji, its line if any", () => {
    const d = applyWhat(
      start,
      { kind: "create", name: "  Pressing  ", emoji: "👔", lineId: null },
      ctx,
    );
    expect(d).toMatchObject({
      name: "Pressing",
      emoji: "👔",
      lineId: null,
      accountId: A.compteCourant,
    });
    const long = applyWhat(
      start,
      { kind: "create", name: "a".repeat(70), emoji: null, lineId: L.courses },
      ctx,
    );
    expect(long.name).toHaveLength(60);
    expect(long).toMatchObject({
      lineId: L.courses,
      accountId: A.carteTitresRestaurant,
    });
    const r = validateDraft(d, ctx);
    expect(r.ok && r.body).toMatchObject({
      name: "Pressing",
      emoji: "👔",
      lineId: null,
    });
  });

  it("none: Sans nom, hors plan", () => {
    const named = applyWhat(
      start,
      {
        kind: "name",
        name: "Carrefour",
        memory: { lineId: L.courses, emoji: "🛒", accountId: A.especes },
      },
      ctx,
    );
    const d = applyWhat(named, { kind: "none" }, ctx);
    expect(d).toMatchObject({
      lineId: null,
      name: "",
      emoji: null,
      accountId: A.compteCourant,
    });
  });

  it("a remembered account that can't pay (a loan, archived) is not taken", () => {
    const loan = exampleWorld.accounts.find((a) => a.kind === "loan");
    if (!loan) throw new Error("no loan in the example world");
    const d = applyWhat(
      start,
      {
        kind: "name",
        name: "Crédit",
        memory: { lineId: null, emoji: null, accountId: loan.id },
      },
      ctx,
    );
    expect(d.accountId).toBe(A.compteCourant);
  });

  it("a transfer is not named: unchanged", () => {
    const t = setType(start, "transfer", ctx);
    expect(applyWhat(t, { kind: "none" }, ctx)).toBe(t);
  });
});

it("validates the planned prefill against the transaction cap", () => {
  const draft = selectLine(newDraft(ctx), L.electricite, ctx);
  expect(validateDraft(draft, ctx, { prefill: 9999999 }).ok).toBe(true);
  expect(validateDraft(draft, ctx, { prefill: 10000000 })).toMatchObject({
    ok: false,
    errors: { amount: "Montant trop élevé" },
  });
});

describe("newDraft on a given account (AC-45)", () => {
  it("an expense or an income opened from an account is on it, and a line keeps it", () => {
    for (const type of ["expense", "income"] as const) {
      const d = newDraft(ctx, { type, from: A.livretA });
      expect(d.accountId).toBe(A.livretA);
      expect(d.accountByHand).toBe(true);
    }
    const d = newDraft(ctx, { from: A.livretA, lineId: L.courses });
    expect(d.accountId).toBe(A.livretA);
    expect(selectLine(d, L.sorties, ctx).accountId).toBe(A.livretA);
  });
  it("an account that can't pay is ignored", () => {
    const d = newDraft(ctx, { from: "gone" as Id });
    expect(d.accountId).toBe(A.compteCourant);
    expect(d.accountByHand).toBe(false);
  });
});

it("newDraft opens on a past month's last day (LG-42, LG-45)", () => {
  expect(newDraft(ctx, { date: "2026-11-30" }).date).toBe("2026-11-30");
  expect(newDraft(ctx, { date: "2027-01-02" }).date).toBe(ctx.today);
});

describe("newDraft as a refund (LG-57)", () => {
  const start = {
    amount: 4590,
    name: "Carrefour",
    emoji: "🛒",
    lineId: L.courses,
    accountId: A.livretA,
  };
  it("takes the purchase's amount, name, emoji, line and account, dated today", () => {
    const d = newDraft(ctx, {}, start);
    expect(d).toMatchObject({
      type: "expense",
      refund: true,
      amountText: "45,90",
      date: ctx.today,
      lineId: L.courses,
      accountId: A.livretA,
      accountByHand: true,
      name: "Carrefour",
      emoji: "🛒",
      paidFromPotId: null,
      tags: [],
    });
    const saved = validateDraft(d, ctx);
    expect(saved.ok && saved.body.type).toBe("refund");
    expect(saved.ok && saved.body.amount).toBe(4590);
  });
  it("without an account or a line, the default account and Hors plan", () => {
    const d = newDraft(ctx, {}, { ...start, lineId: null, accountId: null });
    expect(d.lineId).toBeNull();
    expect(d.accountId).toBe(A.compteCourant);
    expect(d.accountByHand).toBe(false);
  });
});

describe("Compte pour in an edit: any month (LG-58)", () => {
  const editing = { ...ctx, storedCountsFor: null, anyMonth: true };
  it("offers every month from the first, the closed ones too", () => {
    const d = newDraft(ctx);
    const first = [...ctx.rules].map((r) => r.fromMonth).sort()[0];
    const months = countsForChoices(d, editing);
    expect(months[0]).toBe(first);
    expect(months).toContain("2026-11");
    expect(months.at(-1)).toBe("2027-01");
    // Adding keeps the short list.
    expect(countsForChoices(d, ctx)).toEqual(["2026-12", "2027-01"]);
  });
  it("a month picked by hand stays when the date changes", () => {
    const d = setCountsFor(newDraft(ctx), "2026-11" as MonthKey);
    expect(setDate(d, "2026-12-01" as IsoDate, editing).countsFor).toBe(
      "2026-11",
    );
  });
});
