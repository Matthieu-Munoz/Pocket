import {
  DESCRIPTION_MAX,
  EXPENSE_NAME_MAX,
  type Id,
  type IsoDate,
  type MonthKey,
  SCHEMA_MESSAGES,
  type Transaction,
  tooLong,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { ownMonthWorld } from "@pocket/shared/fixtures/own-month";
import { describe, expect, it } from "vitest";
import {
  addNeedsSetup,
  amountError,
  applyWhat,
  buildSave,
  canEditInAdd,
  closeAsks,
  countsForChoices,
  type Draft,
  type DraftContext,
  dateChoice,
  draftCents,
  draftFromTransaction,
  editTarget,
  editTypes,
  effectiveCountsFor,
  firstStep,
  isDirty,
  keyPress,
  monthRules,
  newDraft,
  pickDate,
  selectLine,
  setAccount,
  setCountsFor,
  setDate,
  setDescription,
  setEmoji,
  setName,
  setPot,
  setRefund,
  setTags,
  setTransferEnd,
  setType,
  showCountsForChip,
  tallKey,
  turnTransferEnds,
  withSaveDay,
  withShared,
} from "./draft";
import { accountOptions } from "./lines";

const d = (s: string) => s as IsoDate;
const m = (s: string) => s as MonthKey;
const L = X.lines;
const A = X.accounts;
const P = X.pots;

const ctx: DraftContext = {
  lines: W.lines,
  accounts: W.accounts,
  pots: W.pots,
  rules: W.rules,
  defaultAccountId: A.compteCourant,
};

const TODAY = d("2026-12-10");
const fresh = (over: Partial<Parameters<typeof newDraft>[0]> = {}) =>
  newDraft({ today: TODAY, ctx, ...over });

function typeAmount(draft: Draft, ...keys: Parameters<typeof keyPress>[1][]) {
  return keys.reduce((acc, k) => keyPress(acc, k).draft, draft);
}

describe("newDraft (patterns § Defaults)", () => {
  it("an expense today on the default account, no line", () => {
    const draft = fresh();
    expect(draft.type).toBe("expense");
    expect(draft.date).toBe(TODAY);
    expect(draft.accountId).toBe(A.compteCourant);
    expect(draft.lineId).toBeNull();
    expect(draft.amount).toBe("");
  });

  it("takes the query parameters: type, from, line", () => {
    expect(fresh({ type: "income" }).type).toBe("income");
    const t = fresh({ type: "transfer", from: A.livretA });
    expect(t.type).toBe("transfer");
    expect(t.accountId).toBe(A.livretA);
    const withLine = fresh({ lineId: L.courses });
    expect(withLine.lineId).toBe(L.courses);
    expect(withLine.accountId).toBe(A.carteTitresRestaurant);
  });

  it("opens on a given account, which a line no longer moves (AC-45)", () => {
    for (const type of ["expense", "income"] as const) {
      const on = fresh({ type, from: A.livretA });
      expect(on.accountId).toBe(A.livretA);
      expect(on.accountByHand).toBe(true);
    }
    const lined = fresh({ from: A.livretA, lineId: L.courses });
    expect(lined.accountId).toBe(A.livretA);
    // One that can't pay any more: the default, still following lines.
    const archived = {
      ...ctx,
      accounts: W.accounts.map((a) =>
        a.id === A.livretA
          ? { ...a, archivedAt: "2026-11-01T00:00:00.000Z" }
          : a,
      ),
    };
    const gone = newDraft({ today: TODAY, ctx: archived, from: A.livretA });
    expect(gone.accountId).toBe(A.compteCourant);
    expect(gone.accountByHand).toBe(false);
  });

  it("opens on a past month's last day (LG-42, LG-45)", () => {
    expect(fresh({ date: "2026-11-30" })).toMatchObject({
      date: "2026-11-30",
      dateByHand: true,
    });
    expect(fresh({ date: "2027-01-02" })).toMatchObject({
      date: TODAY,
      dateByHand: false,
    });
  });

  it("opens as a purchase's refund, dated today (LG-57)", () => {
    const refund = {
      amount: 4590,
      name: "Carrefour",
      emoji: "🛒",
      lineId: L.courses,
      accountId: A.livretA,
    };
    expect(fresh({ refund })).toMatchObject({
      type: "expense",
      refund: true,
      amount: "45,90",
      name: "Carrefour",
      emoji: "🛒",
      lineId: L.courses,
      accountId: A.livretA,
      date: TODAY,
      paidFromPotId: null,
    });
    // Its account gone: the default one.
    expect(fresh({ refund: { ...refund, accountId: null } }).accountId).toBe(
      A.compteCourant,
    );
  });
});

describe("setType (patterns § Switching type)", () => {
  it("keeps the amount and the date", () => {
    let draft = typeAmount(fresh(), "4", "2");
    draft = setDate(draft, d("2026-12-08"), TODAY).draft;
    const income = setType(draft, "income", ctx);
    expect(income.amount).toBe("42");
    expect(income.date).toBe(d("2026-12-08"));
  });

  it("resets a line that doesn't fit the new type, keeps one that does", () => {
    const courses = selectLine(fresh(), L.courses, ctx, {
      due: false,
      planned: 3500,
    });
    expect(setType(courses, "income", ctx).lineId).toBeNull();
    // The account followed the line: it goes back to the default.
    expect(setType(courses, "income", ctx).accountId).toBe(A.compteCourant);
    const refund = setRefund(courses, true, ctx);
    expect(refund.lineId).toBe(L.courses);
    const salaire = selectLine(fresh({ type: "income" }), L.salaire, ctx, {
      due: false,
      planned: 240000,
    });
    expect(setType(salaire, "income", ctx).lineId).toBe(L.salaire);
    expect(setType(salaire, "expense", ctx).lineId).toBeNull();
  });

  it("refund goes off when leaving the expense", () => {
    const refund = setRefund(fresh(), true, ctx);
    expect(setType(refund, "income", ctx).refund).toBe(false);
  });
});

describe("account follows the line (patterns § Defaults)", () => {
  it("a selected line's default account, back to the default on deselect", () => {
    const courses = selectLine(fresh(), L.courses, ctx, {
      due: false,
      planned: 3500,
    });
    expect(courses.accountId).toBe(A.carteTitresRestaurant);
    const none = selectLine(courses, null, ctx, { due: false, planned: 0 });
    expect(none.accountId).toBe(A.compteCourant);
  });

  it("an account picked by hand wins over the line", () => {
    const byHand = setAccount(fresh(), A.especes);
    const courses = selectLine(byHand, L.courses, ctx, {
      due: false,
      planned: 3500,
    });
    expect(courses.accountId).toBe(A.especes);
    expect(
      selectLine(courses, null, ctx, { due: false, planned: 0 }).accountId,
    ).toBe(A.especes);
  });
});

describe("planned prefill (pocket-components § Amount entry)", () => {
  it("a due line with no amount prefills its planned amount in pencil", () => {
    const draft = selectLine(fresh(), L.electricite, ctx, {
      due: true,
      planned: 6800,
    });
    expect(draft.prefill).toBe(6800);
    expect(draft.amount).toBe("");
    expect(draftCents(draft)).toBe(6800);
  });

  it("the first key replaces it; backspace clears it", () => {
    const draft = selectLine(fresh(), L.electricite, ctx, {
      due: true,
      planned: 6800,
    });
    const typed = keyPress(draft, "7").draft;
    expect(typed.prefill).toBeNull();
    expect(typed.amount).toBe("7");
    const erased = keyPress(draft, "back");
    expect(erased.outcome).toBe("ok");
    expect(erased.draft.prefill).toBeNull();
    expect(draftCents(erased.draft)).toBeNull();
  });

  it("no prefill when an amount is typed or the line isn't due", () => {
    const typed = typeAmount(fresh(), "1", "2");
    expect(
      selectLine(typed, L.electricite, ctx, { due: true, planned: 6800 })
        .prefill,
    ).toBeNull();
    expect(
      selectLine(fresh(), L.courses, ctx, { due: false, planned: 3500 })
        .prefill,
    ).toBeNull();
  });

  it("an income line prefills its planned amount", () => {
    const draft = selectLine(fresh({ type: "income" }), L.salaire, ctx, {
      due: false,
      planned: 240000,
    });
    expect(draft.prefill).toBe(240000);
  });
});

describe("counts-for (patterns § Counts-for suggestion)", () => {
  const jan2 = d("2027-01-02");
  const salary = () =>
    selectLine(newDraft({ today: jan2, ctx, type: "income" }), L.salaire, ctx, {
      due: false,
      planned: 240000,
    });

  it("salary paid 3 days before its due date counts for the next month", () => {
    const draft = salary();
    expect(effectiveCountsFor(draft, ctx)).toBe(m("2027-01"));
    expect(showCountsForChip(draft, ctx)).toBe(true);
  });

  it("the suggestion leaves with the line or a date out of the window", () => {
    const draft = salary();
    expect(
      showCountsForChip(
        selectLine(draft, null, ctx, { due: false, planned: 0 }),
        ctx,
      ),
    ).toBe(false);
    const early = setDate(draft, d("2026-12-20"), jan2).draft;
    expect(effectiveCountsFor(early, ctx)).toBe(m("2026-12"));
    expect(showCountsForChip(early, ctx)).toBe(false);
  });

  it("a manual choice stays through later edits of other fields", () => {
    const manual = setCountsFor(salary(), m("2026-12"));
    expect(effectiveCountsFor(manual, ctx)).toBe(m("2026-12"));
    const later = setDescription(typeAmount(manual, "1", "0"), "Prime");
    expect(effectiveCountsFor(later, ctx)).toBe(m("2026-12"));
    const otherDay = setDate(later, d("2027-01-01"), jan2).draft;
    expect(effectiveCountsFor(otherDay, ctx)).toBe(m("2026-12"));
    // Shown, so it is never set silently… only when it differs from the date's month.
    expect(showCountsForChip(otherDay, ctx)).toBe(false);
    const other = setCountsFor(otherDay, m("2027-01"));
    expect(showCountsForChip(other, ctx)).toBe(true);
  });
});

describe("dates", () => {
  it("refuses a future date", () => {
    const r = setDate(fresh(), d("2026-12-11"), TODAY);
    expect(r.error).toBe(VALIDATION_MESSAGES.futureDate);
    expect(r.draft.date).toBe(TODAY);
  });

  it("quick choices: Aujourd’hui, Hier, otherwise the short date", () => {
    expect(dateChoice(TODAY, TODAY)).toEqual({
      label: "Aujourd’hui",
      spoken: "aujourd’hui",
    });
    expect(dateChoice(d("2026-12-09"), TODAY)).toEqual({
      label: "Hier",
      spoken: "hier",
    });
    expect(dateChoice(d("2026-12-08"), TODAY).label).toBe("8 déc.");
    expect(dateChoice(d("2026-12-01"), TODAY).label).toBe("1er déc.");
  });
});

describe("buildSave (patterns § Validation)", () => {
  it("no amount: Indique un montant; zero: supérieur à 0", () => {
    expect(buildSave(fresh(), ctx)).toEqual({
      ok: false,
      field: "amount",
      message: SCHEMA_MESSAGES.amountMissing,
    });
    const zero = typeAmount(fresh(), ",");
    expect(buildSave(zero, ctx)).toEqual({
      ok: false,
      field: "amount",
      message: SCHEMA_MESSAGES.amountNotPositive,
    });
  });

  it("an expense with a line", () => {
    const draft = selectLine(
      typeAmount(fresh(), "4", "2", ",", "5"),
      L.courses,
      ctx,
      {
        due: false,
        planned: 3500,
      },
    );
    const r = buildSave(setDescription(draft, "  Marché  "), ctx);
    expect(r).toEqual({
      ok: true,
      body: {
        type: "expense",
        amount: 4250,
        date: TODAY,
        countsFor: m("2026-12"),
        accountId: A.carteTitresRestaurant,
        potId: null,
        toAccountId: null,
        toPotId: null,
        lineId: L.courses,
        description: "Marché",
        name: null,
        emoji: null,
        paidFromPotId: null,
        tags: [],
      },
    });
  });

  it("no line saves as Hors plan", () => {
    const r = buildSave(typeAmount(fresh(), "9"), ctx);
    expect(r.ok && r.body.lineId).toBeNull();
  });

  it("a refund", () => {
    const draft = setRefund(typeAmount(fresh(), "1", "2"), true, ctx);
    const r = buildSave(draft, ctx);
    expect(r.ok && r.body.type).toBe("refund");
  });

  it("income: the planned prefill confirmed by saving with no key", () => {
    const draft = selectLine(fresh({ type: "income" }), L.salaire, ctx, {
      due: false,
      planned: 240000,
    });
    const r = buildSave(draft, ctx);
    expect(r.ok && r.body).toMatchObject({
      type: "income",
      amount: 240000,
      lineId: L.salaire,
      accountId: A.compteCourant,
    });
  });

  it("a transfer to a pot, with its savings line", () => {
    let draft = typeAmount(
      fresh({ type: "transfer" }),
      "2",
      "9",
      ",",
      "1",
      "7",
    );
    draft = setTransferEnd(draft, "to", {
      accountId: A.livretA,
      potId: P.provision,
    });
    draft = selectLine(draft, L.provision, ctx, { due: false, planned: 2917 });
    const r = buildSave(draft, ctx);
    expect(r.ok && r.body).toMatchObject({
      type: "transfer",
      amount: 2917,
      accountId: A.compteCourant,
      potId: null,
      toAccountId: A.livretA,
      toPotId: P.provision,
      lineId: L.provision,
    });
  });

  it("De and Vers turn round, the amount kept (LG-28)", () => {
    const open = typeAmount(fresh({ type: "transfer" }), "5");
    expect(turnTransferEnds(open)).toBe(open);
    const pot = { accountId: A.livretA, potId: P.provision };
    const draft = {
      ...setTransferEnd(open, "to", pot),
      lineId: L.provision,
    };
    const turned = turnTransferEnds(draft);
    expect(turned).toMatchObject({
      amount: draft.amount,
      accountId: A.livretA,
      fromPotId: P.provision,
      toAccountId: A.compteCourant,
      toPotId: null,
      lineId: null,
    });
    expect(turnTransferEnds(turned)).toMatchObject({
      accountId: A.compteCourant,
      fromPotId: null,
      toPotId: P.provision,
    });
  });

  it("a transfer out of a pot", () => {
    let draft = typeAmount(fresh({ type: "transfer" }), "5");
    draft = setTransferEnd(draft, "from", {
      accountId: A.livretA,
      potId: P.voyage,
    });
    draft = setTransferEnd(draft, "to", {
      accountId: A.compteCourant,
      potId: null,
    });
    const r = buildSave(draft, ctx);
    expect(r.ok && r.body).toMatchObject({
      accountId: A.livretA,
      potId: P.voyage,
      toAccountId: A.compteCourant,
      toPotId: null,
    });
  });

  it("a transfer needs a destination, and two different ends", () => {
    const draft = typeAmount(fresh({ type: "transfer" }), "5");
    expect(buildSave(draft, ctx)).toEqual({
      ok: false,
      field: "to",
      message: SCHEMA_MESSAGES.transferWithoutDestination,
    });
    const same = setTransferEnd(draft, "to", {
      accountId: A.compteCourant,
      potId: null,
    });
    expect(buildSave(same, ctx)).toEqual({
      ok: false,
      field: "to",
      message: SCHEMA_MESSAGES.transferSameAccount,
    });
  });
});

describe("isDirty (patterns § Leaving unsaved changes)", () => {
  it("defaults are no change; typing then erasing is no change", () => {
    const start = fresh();
    expect(isDirty(start, start)).toBe(false);
    const typed = typeAmount(start, "1");
    expect(isDirty(typed, start)).toBe(true);
    expect(isDirty(keyPress(typed, "back").draft, start)).toBe(false);
  });

  it("any changed option counts; a prefill alone doesn't", () => {
    const start = fresh();
    expect(isDirty(setDescription(start, "x"), start)).toBe(true);
    expect(isDirty(setType(start, "income", ctx), start)).toBe(true);
    expect(
      isDirty(
        selectLine(start, L.electricite, ctx, { due: true, planned: 6800 }),
        start,
      ),
    ).toBe(true);
  });
});

describe("edit mode (add.md § Edit mode, R29)", () => {
  const tx = (over: Partial<Transaction>): Transaction => {
    const base = W.transactions.find(
      (t) => t.id === X.transactions.coursesMardi,
    );
    if (!base) throw new Error("fixture");
    return { ...base, ...over };
  };

  it("pre-fills from the transaction", () => {
    const t = tx({ amount: 1240, description: "Marché", tags: ["bio"] });
    const draft = draftFromTransaction(t, ctx);
    expect(draft.amount).toBe("12,40");
    expect(draft.lineId).toBe(t.lineId);
    expect(draft.accountId).toBe(t.accountId);
    expect(draft.accountByHand).toBe(true);
    expect(draft.description).toBe("Marché");
    expect(draft.tags).toEqual(["bio"]);
    expect(isDirty(draft, draft)).toBe(false);
    const whole = draftFromTransaction(tx({ amount: 1200 }), ctx);
    expect(whole.amount).toBe("12");
  });

  it("a refund comes back as an expense with the switch on", () => {
    const draft = draftFromTransaction(tx({ type: "refund" }), ctx);
    expect(draft.type).toBe("expense");
    expect(draft.refund).toBe(true);
  });

  it("type limits", () => {
    expect(editTypes(tx({ type: "expense" }))).toEqual(["expense", "income"]);
    expect(editTypes(tx({ type: "refund" }))).toEqual(["expense", "income"]);
    expect(editTypes(tx({ type: "income", lineId: L.salaire }))).toEqual([
      "expense",
      "income",
    ]);
    expect(
      editTypes(
        tx({
          type: "transfer",
          lineId: null,
          toAccountId: A.livretA,
          toPotId: P.voyage,
        }),
      ),
    ).toEqual(["transfer"]);
    expect(editTypes(tx({ beforePocket: true }))).toEqual(["expense"]);
    expect(editTypes(tx({ type: "adjustment", lineId: null }))).toEqual([]);
  });

  it("an adjustment isn't edited in Add: refused, never saved as an expense", () => {
    const adjustment = tx({ type: "adjustment", lineId: null, amount: -1240 });
    expect(canEditInAdd(adjustment)).toBe(false);
    const draft = draftFromTransaction(adjustment, ctx);
    const r = buildSave(draft, ctx, adjustment);
    expect(r.ok).toBe(false);
    expect(!r.ok && r).toMatchObject({
      field: "type",
      message: SCHEMA_MESSAGES.invalidRequest,
    });
  });

  it("edits open in Add only on a transaction there is", () => {
    expect(canEditInAdd(tx({ type: "expense" }))).toBe(true);
    expect(canEditInAdd(tx({ type: "refund" }))).toBe(true);
    expect(canEditInAdd(tx({ beforePocket: true }))).toBe(true);
    expect(canEditInAdd(undefined)).toBe(false);
  });

  it("a stored counts-for that the rule would give stays automatic", () => {
    const auto = draftFromTransaction(tx({ countsFor: m("2026-12") }), ctx);
    expect(auto.countsFor).toBeNull();
    const manual = draftFromTransaction(tx({ countsFor: m("2027-01") }), ctx);
    expect(manual.countsFor).toBe(m("2027-01"));
  });

  it("saves the same id's fields; a before-Pocket entry changes only amount and line", () => {
    const t = tx({
      beforePocket: true,
      date: d("2026-12-10"),
      description: "Avant",
    });
    const draft = typeAmount(draftFromTransaction(t, ctx), "clear", "9");
    const r = buildSave(
      selectLine(draft, null, ctx, { due: false, planned: 0 }),
      ctx,
      t,
    );
    expect(r.ok && r.body).toMatchObject({
      type: t.type,
      amount: 900,
      lineId: null,
      accountId: t.accountId,
      date: t.date,
      description: "Avant",
      countsFor: t.countsFor,
    });
  });
});

describe("an expense's name and emoji (add.md § Name and emoji)", () => {
  const tx = (over: Partial<Transaction>): Transaction => {
    const base = W.transactions.find(
      (t) => t.id === X.transactions.coursesMardi,
    );
    if (!base) throw new Error("fixture");
    return { ...base, ...over };
  };
  const named = (draft: Draft) =>
    setEmoji(setName(draft, "  Pharmacie  "), "💊");

  it("a fresh draft has neither", () => {
    const draft = fresh();
    expect(draft.name).toBe("");
    expect(draft.emoji).toBeNull();
  });

  it("an expense with no line saves the trimmed name and the emoji", () => {
    const r = buildSave(named(typeAmount(fresh(), "7", ",", "4")), ctx);
    expect(r.ok && r.body).toMatchObject({
      type: "expense",
      amount: 740,
      lineId: null,
      name: "Pharmacie",
      emoji: "💊",
    });
  });

  it("each on its own; a name of spaces is no name", () => {
    const amount = typeAmount(fresh(), "9");
    const onlyName = buildSave(setName(amount, "Boulangerie"), ctx);
    expect(onlyName.ok && onlyName.body).toMatchObject({
      name: "Boulangerie",
      emoji: null,
    });
    const onlyEmoji = buildSave(setEmoji(amount, "🥖"), ctx);
    expect(onlyEmoji.ok && onlyEmoji.body).toMatchObject({
      name: null,
      emoji: "🥖",
    });
    const spaces = buildSave(setName(amount, "   "), ctx);
    expect(spaces.ok && spaces.body).toMatchObject({ name: null, emoji: null });
  });

  it("a refund carries them too", () => {
    const r = buildSave(
      setRefund(named(typeAmount(fresh(), "5")), true, ctx),
      ctx,
    );
    expect(r.ok && r.body).toMatchObject({
      type: "refund",
      name: "Pharmacie",
      emoji: "💊",
    });
  });

  it("an income carries them too (quick add § Types); a transfer saves neither", () => {
    const income = setType(named(typeAmount(fresh(), "5")), "income", ctx);
    const r = buildSave(income, ctx);
    expect(r.ok && r.body).toMatchObject({
      type: "income",
      name: "Pharmacie",
      emoji: "💊",
    });
    let transfer = setType(named(typeAmount(fresh(), "5")), "transfer", ctx);
    transfer = setTransferEnd(transfer, "to", {
      accountId: A.livretA,
      potId: null,
    });
    const t = buildSave(transfer, ctx);
    expect(t.ok && t.body).toMatchObject({ name: null, emoji: null });
  });

  it("a 61-character name is an error on the name: 60 caractères au maximum", () => {
    const draft = setName(typeAmount(fresh(), "5"), "a".repeat(61));
    expect(buildSave(draft, ctx)).toEqual({
      ok: false,
      field: "name",
      message: tooLong(EXPENSE_NAME_MAX),
    });
    expect(tooLong(EXPENSE_NAME_MAX)).toBe("60 caractères au maximum");
    const sixty = setName(typeAmount(fresh(), "5"), ` ${"a".repeat(60)} `);
    expect(buildSave(sixty, ctx).ok).toBe(true);
  });

  it("selecting a line keeps what was typed, and saves it with the line", () => {
    const draft = named(typeAmount(fresh(), "5"));
    const withLine = selectLine(draft, L.courses, ctx, {
      due: false,
      planned: 3500,
    });
    expect(withLine.name).toBe("  Pharmacie  ");
    expect(withLine.emoji).toBe("💊");
    const back = selectLine(withLine, null, ctx, { due: false, planned: 0 });
    expect(back.name).toBe("  Pharmacie  ");
    expect(back.emoji).toBe("💊");
    const r = buildSave(withLine, ctx);
    expect(r.ok && r.body).toMatchObject({
      lineId: L.courses,
      name: "Pharmacie",
      emoji: "💊",
    });
  });

  it("isDirty sees a change of either; spaces around the name are no change", () => {
    const start = fresh();
    expect(isDirty(setName(start, "Pharmacie"), start)).toBe(true);
    expect(isDirty(setEmoji(start, "💊"), start)).toBe(true);
    expect(isDirty(setName(start, "   "), start)).toBe(false);
    const both = named(start);
    expect(isDirty(setEmoji(both, "💊"), both)).toBe(false);
    expect(isDirty(setEmoji(both, null), both)).toBe(true);
  });

  it("an edit pre-fills both; a change of either counts", () => {
    const t = tx({ lineId: null, name: "Pharmacie", emoji: "💊" });
    const draft = draftFromTransaction(t, ctx);
    expect(draft.name).toBe("Pharmacie");
    expect(draft.emoji).toBe("💊");
    expect(isDirty(draft, draft)).toBe(false);
    expect(isDirty(setName(draft, "Pharmacie de garde"), draft)).toBe(true);
    const bare = draftFromTransaction(tx({ name: null, emoji: null }), ctx);
    expect(bare.name).toBe("");
    expect(bare.emoji).toBeNull();
  });

  it("an expense with a line keeps its name and emoji on save", () => {
    const t = tx({ name: "Pharmacie", emoji: "💊" });
    const r = buildSave(draftFromTransaction(t, ctx), ctx, t);
    expect(r.ok && r.body).toMatchObject({
      lineId: t.lineId,
      name: "Pharmacie",
      emoji: "💊",
    });
  });

  it("a before-Pocket edit keeps the original's", () => {
    const t = tx({ beforePocket: true, name: "Avant", emoji: "🛒" });
    const draft = setEmoji(
      setName(draftFromTransaction(t, ctx), "Autre"),
      null,
    );
    const r = buildSave(draft, ctx, t);
    expect(r.ok && r.body).toMatchObject({ name: "Avant", emoji: "🛒" });
  });
});

describe("before setup sets a start day (no month start rule)", () => {
  it("months start on the 1st, so Add opens instead of throwing", () => {
    expect(monthRules([], TODAY)).toEqual([
      { fromMonth: m("2026-12"), startDay: 1 },
    ]);
    expect(monthRules(W.rules, TODAY)).toBe(W.rules);
    const bare: DraftContext = {
      ...ctx,
      lines: [],
      rules: monthRules([], TODAY),
    };
    const draft = newDraft({ today: TODAY, ctx: bare });
    expect(showCountsForChip(draft, bare)).toBe(false);
    expect(countsForChoices(draft, bare)).toEqual([m("2026-12"), m("2027-01")]);
  });
});

describe("the account is always there (U3, Decisions: no usable account in Add)", () => {
  const usable = (c: DraftContext) =>
    accountOptions(c.accounts).map((a) => a.id);
  const first = (c: DraftContext) => usable(c)[0];
  const archived: DraftContext = {
    ...ctx,
    accounts: W.accounts.map((a) =>
      a.id === A.compteCourant
        ? { ...a, archivedAt: "2026-11-01T10:00:00.000Z" }
        : a,
    ),
  };
  const loan: DraftContext = { ...ctx, defaultAccountId: A.pretAuto };
  const none: DraftContext = { ...ctx, defaultAccountId: null };

  it.each([
    ["archived", archived],
    ["a loan", loan],
    ["null", none],
  ])(
    "a default account %s: the first open non-loan account, so the Compte chip shows",
    (_, c) => {
      const draft = newDraft({ today: TODAY, ctx: c });
      expect(draft.accountId).toBe(first(c));
      expect(usable(c)).toContain(draft.accountId);
      // Switching type or dropping the line comes back to it too.
      const income = setType(draft, "income", c);
      expect(income.accountId).toBe(first(c));
      const back = selectLine(draft, null, c, { due: false, planned: 0 });
      expect(back.accountId).toBe(first(c));
    },
  );

  it("a line whose own account is archived falls back the same way", () => {
    const c: DraftContext = {
      ...archived,
      lines: W.lines.map((l) =>
        l.id === L.animaux ? { ...l, defaultAccountId: A.compteCourant } : l,
      ),
      defaultAccountId: A.compteCourant,
    };
    const draft = newDraft({ today: TODAY, ctx: c, lineId: L.animaux });
    expect(usable(c)).toContain(draft.accountId);
  });
});

describe("a hand-picked Compte pour follows the date (U3)", () => {
  it("an account that starts later: the month before is offered, and a pick of it stays", () => {
    // The card on the 10th: on 7 January Courses is still in décembre.
    const today = d("2027-01-07");
    const c: DraftContext = { ...ctx, accounts: ownMonthWorld(10).accounts };
    const three = [m("2026-12"), m("2027-01"), m("2027-02")];
    const none = { due: false, planned: 0 };
    const draft = selectLine(newDraft({ today, ctx: c }), L.courses, c, none);
    expect(effectiveCountsFor(draft, c)).toBe(m("2026-12"));
    expect(countsForChoices(draft, c)).toEqual(three);
    // Another month by hand: the suggestion is still there to go back to.
    const january = setCountsFor(draft, m("2027-01"));
    expect(countsForChoices(january, c)).toEqual(three);
    const picked = setCountsFor(draft, m("2026-12"));
    const moved = setDate(picked, d("2027-01-06"), today, c).draft;
    expect(moved.countsFor).toBe(m("2026-12"));
    // A line of the budget's own month: its two, as ever.
    expect(countsForChoices(selectLine(draft, L.sorties, c, none), c)).toEqual([
      m("2027-01"),
      m("2027-02"),
    ]);
  });

  it("resets to the suggestion when a date change takes it out of the choices", () => {
    const picked = setCountsFor(fresh(), m("2027-01"));
    expect(countsForChoices(picked, ctx)).toContain(m("2027-01"));
    // 3 December: November's budget month (it starts on the 5th) → nov, déc.
    const moved = setDate(picked, d("2026-12-03"), TODAY, ctx).draft;
    expect(moved.countsFor).toBeNull();
    expect(effectiveCountsFor(moved, ctx)).toBe(m("2026-11"));
  });

  it("keeps it while it is still offered", () => {
    const picked = setCountsFor(fresh(), m("2027-01"));
    const moved = setDate(picked, d("2026-12-08"), TODAY, ctx).draft;
    expect(moved.countsFor).toBe(m("2027-01"));
  });
});

describe("today is read when saving (U3)", () => {
  const opened = d("2026-12-10");
  const now = d("2026-12-11");

  it("Aujourd’hui opened before midnight and saved after is dated the new day", () => {
    const saved = withSaveDay(fresh(), opened, now, ctx);
    expect(saved.date).toBe(now);
  });

  it("a date picked by hand stays", () => {
    const yesterday = pickDate(fresh(), d("2026-12-09"), opened, ctx).draft;
    expect(withSaveDay(yesterday, opened, now, ctx).date).toBe(d("2026-12-09"));
  });

  it("Aujourd’hui picked by hand stays too (fix round)", () => {
    const draft = fresh();
    expect(draft.dateByHand).toBe(false);
    const picked = pickDate(draft, opened, opened, ctx).draft;
    expect(picked.dateByHand).toBe(true);
    expect(withSaveDay(picked, opened, now, ctx).date).toBe(opened);
  });

  it("the app back in the foreground on a new day moves the default date", () => {
    // AddScreen re-reads today on foreground and focus; the draft follows.
    const moved = withSaveDay(fresh(), opened, now, ctx);
    expect(moved.date).toBe(now);
    expect(moved.dateByHand).toBe(false);
  });

  it("the same day changes nothing", () => {
    const draft = fresh();
    expect(withSaveDay(draft, opened, opened, ctx)).toBe(draft);
  });
});

describe("editTarget (an edit whose original disappeared, U6)", () => {
  const tx = { id: X.transactions.croquettes, deletedAt: null } as Transaction;
  it("a new operation gets a new id", () => {
    expect(editTarget(undefined, undefined)).toEqual({ ok: true, id: null });
  });
  it("an edit saves on its original's id", () => {
    expect(editTarget(tx.id, tx)).toEqual({ ok: true, id: tx.id });
  });
  it("refused with Cet élément n’existe plus when the original is gone or deleted", () => {
    const gone = { ok: false, message: "Cet élément n’existe plus" };
    expect(editTarget(tx.id, undefined)).toEqual(gone);
    expect(
      editTarget(tx.id, { ...tx, deletedAt: "2026-12-10T10:00:00.000Z" }),
    ).toEqual(gone);
  });
});

describe("paid from a pot (add.md § Entry options, patterns § Paid from a pot)", () => {
  it("off by default; `?pot=` turns it on for an expense", () => {
    expect(fresh().paidFromPotId).toBeNull();
    expect(fresh({ pot: P.voyage }).paidFromPotId).toBe(P.voyage);
    // Only an expense, and only a live pot.
    expect(fresh({ type: "income", pot: P.voyage }).paidFromPotId).toBeNull();
    expect(fresh({ pot: "nope" as never }).paidFromPotId).toBeNull();
  });

  it("is saved with the expense, and counts as a change", () => {
    const start = fresh();
    const draft = setPot(typeAmount(start, "2", "5", "0"), P.voyage);
    expect(isDirty(setPot(start, P.voyage), start)).toBe(true);
    const r = buildSave(draft, ctx);
    expect(r.ok && r.body.paidFromPotId).toBe(P.voyage);
    expect(r.ok && r.body.lineId).toBeNull();
    expect(buildSave(setPot(draft, null), ctx)).toMatchObject({
      ok: true,
      body: { paidFromPotId: null },
    });
  });

  it("goes with the expense: a refund, income or a transfer has none", () => {
    const draft = setPot(typeAmount(fresh(), "9"), P.voyage);
    expect(setType(draft, "income", ctx).paidFromPotId).toBeNull();
    expect(setType(draft, "transfer", ctx).paidFromPotId).toBeNull();
    expect(setRefund(draft, true, ctx).paidFromPotId).toBeNull();
    expect(
      setPot(setType(draft, "income", ctx), P.voyage).paidFromPotId,
    ).toBeNull();
  });

  it("an edit starts from the stored pot and keeps it", () => {
    const billets = W.transactions.find((t) => t.paidFromPotId === P.voyage);
    if (!billets) throw new Error("fixture");
    const draft = draftFromTransaction(billets, ctx);
    expect(draft.paidFromPotId).toBe(P.voyage);
    const r = buildSave(draft, ctx, billets);
    expect(r.ok && r.body.paidFromPotId).toBe(P.voyage);
  });
});

// Quick add, Task M2: two steps, the amount then _C’était quoi ?_ (add.md
// § Screen 1, § Screen 2, § Edit mode).
describe("the two steps (add.md § Screen 1, § Edit mode)", () => {
  it("a new operation opens on the amount, an edit on screen 2", () => {
    expect(firstStep({ editing: false })).toBe("amount");
    expect(firstStep({ editing: true })).toBe("what");
    expect(firstStep({ editing: false, refund: true })).toBe("what");
  });

  it("the tall key: Suivant; Enregistrer when the line or the pot is known; ✓ back in an edit", () => {
    expect(tallKey({ editing: false, line: false, pot: false })).toBe("next");
    expect(tallKey({ editing: false, line: true, pot: false })).toBe("save");
    expect(tallKey({ editing: false, line: false, pot: true })).toBe("save");
    expect(tallKey({ editing: true, line: true, pot: false })).toBe("done");
  });

  it("Suivant with no amount: Indique un montant; zero: supérieur à 0; else on", () => {
    expect(amountError(fresh())).toBe(SCHEMA_MESSAGES.amountMissing);
    expect(amountError(typeAmount(fresh(), ",", "back"))).toBe(
      SCHEMA_MESSAGES.amountNotPositive,
    );
    expect(amountError(typeAmount(fresh(), "4", ",", "2"))).toBeNull();
    expect(SCHEMA_MESSAGES.amountMissing).toBe("Indique un montant");
  });

  it("asks for a note or tags typed with no amount, too (LG-34)", () => {
    const start = fresh();
    expect(closeAsks(setDescription(start, "Marché"), start, false)).toBe(true);
    expect(closeAsks(setDescription(start, "  "), start, false)).toBe(false);
    expect(closeAsks(setTags(start, ["vacances"]), start, false)).toBe(true);
  });

  it("a refund as it opened is nothing to lose", () => {
    const start = fresh({
      refund: {
        amount: 4590,
        name: "",
        emoji: null,
        lineId: null,
        accountId: null,
      },
    });
    expect(closeAsks(start, start, false)).toBe(false);
    expect(closeAsks(typeAmount(start, "clear"), start, false)).toBe(true);
  });

  it("close on screen 1 asks only when an amount is typed", () => {
    const start = fresh({ lineId: L.courses });
    // 0 € and a line chosen (`?line=`, or picked then back): no question.
    const lined = selectLine(start, L.sorties, ctx, {
      due: false,
      planned: 6000,
    });
    expect(closeAsks(lined, start, false)).toBe(false);
    expect(closeAsks(typeAmount(start, ",", "back"), start, false)).toBe(false);
    expect(closeAsks(typeAmount(start, "4"), start, false)).toBe(true);
    // An edit asks on any change, as before.
    const t = W.transactions.find((x) => x.id === X.transactions.coursesMardi);
    if (!t) throw new Error("fixture");
    const edit = draftFromTransaction(t, ctx);
    expect(closeAsks(edit, edit, true)).toBe(false);
    expect(closeAsks(setDescription(edit, "Marché"), edit, true)).toBe(true);
  });
});

describe("applyWhat: a screen 2 row on the draft (quick add § Screen 2)", () => {
  const four = () => typeAmount(fresh(), "4", ",", "2");

  it("a remembered name brings its line, emoji and account", () => {
    const draft = applyWhat(
      four(),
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
    expect(draft).toMatchObject({
      name: "Carrefour",
      emoji: "🛒",
      lineId: L.courses,
      accountId: A.especes,
      amount: "4,2",
      prefill: null,
    });
  });

  it("a name with no remembered account: its line's default, else the default", () => {
    const onLine = applyWhat(
      four(),
      {
        kind: "name",
        name: "Carrefour",
        memory: { lineId: L.courses, emoji: null, accountId: null },
      },
      ctx,
    );
    expect(onLine.accountId).toBe(A.carteTitresRestaurant);
    const bare = applyWhat(
      four(),
      {
        kind: "name",
        name: "Boulangerie",
        memory: { lineId: null, emoji: "🥐", accountId: null },
      },
      ctx,
    );
    expect(bare).toMatchObject({ lineId: null, accountId: A.compteCourant });
  });

  it("an account picked by hand wins over the memory; so does the date", () => {
    let draft = setAccount(four(), A.compteCourant);
    draft = pickDate(draft, d("2026-12-08"), TODAY, ctx).draft;
    const named = applyWhat(
      draft,
      {
        kind: "name",
        name: "Carrefour",
        memory: { lineId: L.courses, emoji: "🛒", accountId: A.especes },
      },
      ctx,
    );
    expect(named.accountId).toBe(A.compteCourant);
    expect(named.date).toBe(d("2026-12-08"));
  });

  it("a line: the line and its account, no name, no emoji", () => {
    const named = setEmoji(setName(four(), "Pharmacie"), "💊");
    const draft = applyWhat(
      named,
      { kind: "line", lineId: L.courses, due: false, planned: 3500 },
      ctx,
    );
    expect(draft).toMatchObject({
      lineId: L.courses,
      accountId: A.carteTitresRestaurant,
      name: "",
      emoji: null,
    });
  });

  it("create: the name trimmed to 60, the emoji given, the line given or none", () => {
    const draft = applyWhat(
      four(),
      { kind: "create", name: "  Pressing  ", emoji: "👔", lineId: null },
      ctx,
    );
    expect(draft).toMatchObject({
      name: "Pressing",
      emoji: "👔",
      lineId: null,
      accountId: A.compteCourant,
    });
    const long = applyWhat(
      four(),
      { kind: "create", name: "a".repeat(70), emoji: null, lineId: L.courses },
      ctx,
    );
    expect(long.name).toBe("a".repeat(EXPENSE_NAME_MAX));
    expect(long.lineId).toBe(L.courses);
    expect(long.accountId).toBe(A.carteTitresRestaurant);
    const r = buildSave(draft, ctx);
    expect(r.ok && r.body).toMatchObject({
      name: "Pressing",
      emoji: "👔",
      lineId: null,
    });
  });

  it("none: no line, no name, no emoji, the default account", () => {
    const lined = applyWhat(
      setEmoji(setName(four(), "Pharmacie"), "💊"),
      { kind: "line", lineId: L.courses, due: false, planned: 3500 },
      ctx,
    );
    const draft = applyWhat(lined, { kind: "none" }, ctx);
    expect(draft).toMatchObject({
      lineId: null,
      name: "",
      emoji: null,
      accountId: A.compteCourant,
    });
  });

  it("a transfer's draft is left alone (no names on transfers)", () => {
    const transfer = setType(four(), "transfer", ctx);
    expect(applyWhat(transfer, { kind: "none" }, ctx)).toBe(transfer);
  });
});

describe("addNeedsSetup (R8: Add before setup has no account to save on)", () => {
  it("not while the data loads", () => {
    expect(addNeedsSetup(null)).toBe(false);
  });

  it("with an open account that takes operations: Add opens", () => {
    expect(addNeedsSetup({ accounts: W.accounts })).toBe(false);
  });

  it("no account yet (setup not done), or only loans and archived ones: Add leaves for Home", () => {
    expect(addNeedsSetup({ accounts: [] })).toBe(true);
    const onlyLoans = W.accounts.map((a) =>
      a.kind === "loan" ? a : { ...a, archivedAt: "2026-12-01T00:00:00.000Z" },
    );
    expect(addNeedsSetup({ accounts: onlyLoans })).toBe(true);
  });
});

it("validates the planned prefill before both steps", () => {
  const draft = selectLine(fresh({ type: "income" }), L.salaire, ctx, {
    due: false,
    planned: 10000000,
  });
  expect(buildSave({ ...draft, prefill: 9999999 }, ctx).ok).toBe(true);
  expect(buildSave(draft, ctx)).toMatchObject({
    ok: false,
    field: "amount",
    message: "Montant trop élevé",
  });
  expect(amountError(draft)).toBe("Montant trop élevé");
});

describe("what an edit can always keep (actions round)", () => {
  it("Compte pour offers every month, the stored one with them (LG-58)", () => {
    const edit = {
      ...ctx,
      edit: { today: TODAY, stored: m("2026-07") },
    };
    const months = countsForChoices(fresh(), edit);
    expect(months).toContain(m("2026-07"));
    expect(months).toContain(m("2027-01"));
    // By hand, a month a new operation wouldn't offer stays through a date.
    const picked = setCountsFor(fresh(), m("2026-07"));
    expect(setDate(picked, d("2026-12-08"), TODAY, edit).draft.countsFor).toBe(
      m("2026-07"),
    );
    expect(
      setDate(picked, d("2026-12-08"), TODAY, ctx).draft.countsFor,
    ).toBeNull();
  });

  it("a refund leaves a bill's line, and keeps an everyday one", () => {
    const on = (lineId: Id) =>
      setRefund({ ...fresh(), lineId }, true, ctx).lineId;
    expect(on(L.loyer)).toBeNull();
    expect(on(L.courses)).toBe(L.courses);
    // Off, nothing moves.
    expect(setRefund({ ...fresh(), lineId: L.loyer }, false, ctx).lineId).toBe(
      L.loyer,
    );
  });
});

describe("a text shared to Pocket (SY-76)", () => {
  const start = newDraft({
    today: d("2026-12-10"),
    ctx: { ...W, defaultAccountId: null } as never,
  });

  it("its one amount and its words, for the person to check", () => {
    const shared = withShared(start, "CB 12,90 EUR Boulangerie");
    expect(draftCents(shared)).toBe(1290);
    expect(shared.description).toBe("CB 12,90 EUR Boulangerie");
    expect(shared).toMatchObject({ type: "expense", name: "", lineId: null });
    // Leaving it asks, as for anything typed.
    expect(isDirty(shared, start)).toBe(true);
  });

  it("no sure amount: the keypad stays empty; never more than Add takes", () => {
    expect(withShared(start, "12 € puis 500 €").amount).toBe("");
    expect(withShared(start, "Facture 100 000,00 €").amount).toBe("");
    // Shared alone, it is still said.
    expect(withShared(start, "100 000,00 €")).toMatchObject({
      amount: "",
      description: "100 000,00 €",
    });
  });

  it("a long message is cut to what a description holds", () => {
    const { description } = withShared(start, "a".repeat(900));
    expect(description).toHaveLength(DESCRIPTION_MAX);
  });
});

describe("choosing a purchase with no date", () => {
  const barber = {
    ...(W.lines.find((l) => l.id === X.lines.coiffeur) as (typeof W.lines)[0]),
    undated: true,
  };
  const lined: DraftContext = {
    lines: W.lines.map((l) => (l.id === barber.id ? barber : l)),
    accounts: W.accounts,
    pots: W.pots,
    rules: W.rules,
    defaultAccountId: X.accounts.compteCourant,
    undatedPlan: (line) => (line.id === barber.id ? 2500 : null),
  };
  const none = { due: false, planned: 0 };
  const start = newDraft({ today: d("2026-12-10"), ctx: lined });

  it("fills the amount while it is empty, and takes only that back", () => {
    const on = selectLine(start, barber.id, lined, none);
    expect(draftCents(on)).toBe(2500);
    expect(draftCents(selectLine(on, X.lines.sorties, lined, none))).toBeNull();
    const typed = selectLine(
      { ...start, amount: "22" },
      barber.id,
      lined,
      none,
    );
    expect(draftCents(typed)).toBe(2200);
    expect(draftCents(selectLine(typed, X.lines.sorties, lined, none))).toBe(
      2200,
    );
  });

  it("made already, or a refund: nothing is filled", () => {
    const made = { ...lined, undatedPlan: () => null };
    const due = { due: true, planned: 2500 };
    expect(selectLine(start, barber.id, made, due).prefill).toBeNull();
    expect(
      selectLine({ ...start, refund: true }, barber.id, lined, none).prefill,
    ).toBeNull();
  });
});
