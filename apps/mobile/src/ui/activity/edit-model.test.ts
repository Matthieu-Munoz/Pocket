import { describe, expect, it } from "vitest";
import { bootstrapFixture, ids } from "@/data/test-fixtures";
import { isDirty } from "../add/draft";
import { editorBody, editorStart, openingEntry } from "./edit-model";

const data = bootstrapFixture();
const ctx = { ...data, defaultAccountId: data.settings.defaultAccountId };
const found = data.transactions.find(
  (t) => t.id === ids.transactions.croquettes,
);
if (!found) throw new Error("Missing fixture");
const tx = { ...found, name: null, description: "Croquettes" };
const start = editorStart(tx, ctx);

describe("Activity’s direct editor", () => {
  it("exposes a description-only purchase in Nom and preserves it when correcting the amount", () => {
    expect(start).toMatchObject({ name: "Croquettes", description: "" });
    const edit = { ...start, amount: "23,06" };
    expect(isDirty(edit, start)).toBe(true);
    expect(editorBody(edit, ctx, tx).body).toMatchObject({
      name: null,
      description: "Croquettes",
      amount: 2306,
      lineId: tx.lineId,
      accountId: tx.accountId,
    });
    expect(isDirty({ ...edit, amount: start.amount }, start)).toBe(false);
  });
  it("keeps a new name separate from the note and preserves a real note", () => {
    expect(
      editorBody({ ...start, name: "Repas", description: "Félix" }, ctx, tx)
        .body,
    ).toMatchObject({ name: "Repas", description: "Félix" });
    expect(editorStart({ ...tx, name: "Repas" }, ctx)).toMatchObject({
      name: "Repas",
      description: "Croquettes",
    });
  });
  it.each(["", "0", "-1", "12,300", "abc"])(
    "refuses an invalid amount %s",
    (amount) => {
      expect(editorBody({ ...start, amount }, ctx, tx).body).toBeUndefined();
    },
  );
  it("retains a historical before-Pocket entry’s date and account", () => {
    const old = { ...tx, beforePocket: true };
    expect(
      editorBody(
        {
          ...editorStart(old, ctx),
          amount: "7,41",
          name: "Wrong",
          accountId: null,
        },
        ctx,
        old,
      ).body,
    ).toMatchObject({
      amount: 741,
      name: null,
      date: old.date,
      accountId: old.accountId,
      description: old.description,
    });
  });
});

it("an earlier date entered after opening can be moved back into the budget", () => {
  const early = {
    ...tx,
    beforePocket: true,
    date: "2026-12-06" as typeof tx.date,
    createdAt: "2026-12-10T12:00:00.000Z",
  };
  const rules = ctx.rules.map((r) => ({
    ...r,
    start: {
      day: "2026-12-07" as typeof tx.date,
      at: "2026-12-07T18:00:00.000Z",
      opening: 0,
      later: [],
      passed: [],
      held: [],
    },
  }));
  const calendar = { ...ctx, rules };
  expect(openingEntry(early, calendar)).toBe(false);
  const draft = editorStart(early, calendar);
  const corrected = { ...draft, date: tx.date };
  expect(editorBody(corrected, calendar, early).body?.date).toBe(tx.date);
  const opening = { ...early, createdAt: "2026-12-06T15:00:00.000Z" };
  expect(openingEntry(opening, calendar)).toBe(true);
  expect(editorBody(corrected, calendar, opening).body?.date).toBe(early.date);
});

it.each(["€12,34", "12.34", "12,34 €"])(
  "saves the same exact cents it validates for %s",
  (amount) => {
    expect(editorBody({ ...start, amount }, ctx, tx).body?.amount).toBe(1234);
  },
);

it("enforces the transaction cap on a replacement amount", () => {
  expect(
    editorBody({ ...start, amount: "99 999,99" }, ctx, tx).body?.amount,
  ).toBe(9999999);
  expect(
    editorBody({ ...start, amount: "100 000" }, ctx, tx).body,
  ).toBeUndefined();
});
