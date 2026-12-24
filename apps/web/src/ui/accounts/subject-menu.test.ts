import { type ComptesSubject, COMPTES_COPY as copy } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { expect, it, vi } from "vitest";
import { menuLayout } from "@/ui/system/menu";
import { removalOf, subjectOf, subjectSections } from "./subject-menu";

const state = stateFromWorld({ ...W, baselineExcludes: [] });
const items = (subject: ComptesSubject, run = vi.fn()) =>
  menuLayout({ sections: subjectSections(state, W.today, subject, run) }).drawn;
const labels = (subject: ComptesSubject) => items(subject).map((i) => i.label);

it("draws the shared menu of an account, in its order and words", () => {
  expect(labels({ kind: "account", id: X.accounts.livretA })).toEqual([
    copy.correct,
    copy.transfer,
    copy.putIn,
    copy.takeOut,
    copy.createPot,
    copy.addExpense,
    copy.addIncome,
    copy.visibilityOn,
    copy.copyBalance,
    copy.edit,
    copy.archive,
    copy.delete,
  ]);
});

it("leads elsewhere by a link, so a new tab can open it", () => {
  const links = (subject: ComptesSubject) =>
    Object.fromEntries(
      items(subject).flatMap((i) => (i.href ? [[i.label, i.href]] : [])),
    );
  const pot = links({ kind: "pot", id: X.pots.voyage });
  expect(pot["Payer avec cette poche"]).toBe(`/add#pot=${X.pots.voyage}`);
  expect(pot[copy.monthsAhead]).toBe(`/ahead#pot-${X.pots.voyage}`);
  const current = links({ kind: "account", id: X.accounts.compteCourant });
  expect(current[copy.addExpense]).toContain(X.accounts.compteCourant);
  expect(current[copy.addExpense]).toContain("/add#");
  const loan = links({ kind: "loan", id: X.accounts.pretAuto });
  expect(loan[copy.monthsAhead]).toBe(`/ahead#loan-${X.accounts.pretAuto}`);
  expect(Object.values(loan)).toContain(`/plan#line=${X.lines.pretAuto}`);
  const split = links({ kind: "instalment", id: X.lines.ordinateur });
  expect(Object.values(split)).toContain(`/plan#line=${X.lines.ordinateur}`);
});

it("runs the rest with the item itself, a refused one included", () => {
  const run = vi.fn();
  const subject = { kind: "account", id: X.accounts.livretA } as const;
  const remove = items(subject, run).at(-1);
  expect(remove).toMatchObject({ label: copy.delete, destructive: true });
  remove?.onSelect?.();
  expect(run).toHaveBeenCalledWith(
    subject,
    expect.objectContaining({
      action: { kind: "delete" },
      blocked: expect.stringContaining("Possible seulement"),
    }),
  );
});

it("has nothing for what is gone", () => {
  expect(
    subjectSections(
      state,
      W.today,
      { kind: "pot", id: X.lines.loyer },
      vi.fn(),
    ),
  ).toEqual([]);
});

it("knows the account, the pot or the bar under the pointer", () => {
  const under = (link: string | null, bar: string | null) =>
    subjectOf(state, {
      closest: (query: string) =>
        query.startsWith("a")
          ? link && { getAttribute: () => link }
          : bar && { getAttribute: () => bar, querySelector: () => null },
    } as unknown as Element)?.subject ?? null;
  const { livretA, pretAuto } = X.accounts;
  expect(under(`/accounts#account=${livretA}`, null)).toEqual({
    kind: "account",
    id: livretA,
  });
  expect(under(`/accounts#pot=${X.pots.voyage}`, null)).toEqual({
    kind: "pot",
    id: X.pots.voyage,
  });
  expect(under(null, pretAuto)).toEqual({ kind: "loan", id: pretAuto });
  expect(under(null, X.lines.ordinateur)).toEqual({
    kind: "instalment",
    id: X.lines.ordinateur,
  });
  // A link inside an open loan's panel is itself, not the loan.
  expect(under("/activity?period=all", pretAuto)).toBeNull();
  expect(under(null, null)).toBeNull();
});

it("asks before an account goes, and lets an empty pot go at once", () => {
  const ask = (subject: ComptesSubject, action: "archive" | "delete") =>
    removalOf(state, W.today, subject, action);
  const pot = { kind: "pot", id: X.pots.voyage } as const;
  expect(ask(pot, "archive")?.question).toContain("Archiver la poche");
  expect(ask(pot, "delete")).toMatchObject({
    question: null,
    undo: { type: "pot.restore" },
  });
  expect(
    ask({ kind: "account", id: X.accounts.especes }, "delete")?.question,
  ).toContain("Supprimer «");
  // A loan has one way out, whichever is asked.
  const loan = { kind: "loan", id: X.accounts.pretAuto } as const;
  expect(ask(loan, "delete")).toEqual(ask(loan, "archive"));
  expect(
    ask({ kind: "instalment", id: X.lines.ordinateur }, "delete"),
  ).toBeNull();
});
