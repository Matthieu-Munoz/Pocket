import { type Id, type MonthKey, SCHEMA_MESSAGES } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  emptySetAsideForm,
  type SetAsideForm,
  setAsideFormView,
  setAsideFromBill,
  setSetAsideBill,
  validateSetAsideForm,
} from "./set-aside-form";

const DEC = "2026-12" as MonthKey;
const POT = "00000000-0000-7000-8000-0000000000b2" as Id;
const G = exampleIds.groups;
const A = exampleIds.accounts;
const P = exampleIds.pots;

const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;

const ctx = {
  current: DEC,
  groups: exampleWorld.groups,
  accounts: exampleWorld.accounts,
  pots: exampleWorld.pots,
  defaultAccountId: A.compteCourant,
};

const start = emptySetAsideForm(ctx);

/** Assurance auto as plan.md draws it, set up in août 2026. */
const assurance: SetAsideForm = setSetAsideBill(
  {
    ...start,
    billName: "Assurance auto",
    billMonth: "2027-07" as MonthKey,
    billDueDay: "30",
    billGroupId: G.transport,
    fromMonth: "2026-08" as MonthKey,
  },
  { billAmount: 35000 },
);

describe("emptySetAsideForm (plan.md § Set-aside)", () => {
  it("yearly a cycle ahead, from this month, a new pot in the first savings account", () => {
    expect(start).toMatchObject({
      frequency: "yearly",
      billMonth: "2027-11",
      fromMonth: DEC,
      pot: "new",
      newPotAccountId: A.livretA,
      savingsGroupId: G.epargne,
      accountId: A.compteCourant,
    });
  });
});

describe("the proposed amount follows the bill until typed", () => {
  it("350 € yearly from août for juillet: 29,17 € par mois", () => {
    expect(assurance.monthly).toBe(2917);
    const view = setAsideFormView(assurance, ctx);
    expect(plain(view.proposed)).toBe("29,17 € par mois");
    expect(view.catchUp).toBe(null);
  });

  it("from janvier, seven months to juillet: the catch-up is offered", () => {
    const late = setSetAsideBill(
      { ...assurance, fromMonth: "2027-01" as MonthKey },
      {},
    );
    const view = setAsideFormView(late, ctx);
    expect(plain(view.catchUp?.text)).toBe(
      "Pour être prêt en juillet : 50 € par mois pendant 7 mois",
    );
    expect(view.catchUp?.monthly).toBe(5000);
    // The cycle's figure stays proposed until the owner picks the catch-up.
    expect(late.monthly).toBe(2917);
  });

  it("an amount typed stays when the bill changes", () => {
    const typed = { ...assurance, monthly: 3000, monthlyTyped: true };
    expect(setSetAsideBill(typed, { billAmount: 60000 }).monthly).toBe(3000);
  });
});

describe("the summary (Pocket crée :)", () => {
  it("names the new pot after the bill", () => {
    const view = setAsideFormView(assurance, ctx);
    expect(view.summary.title.replace(/ /g, " ")).toBe("Pocket crée :");
    expect(view.summary.lines.map(plain)).toEqual([
      "la charge Assurance auto, 350 € en juillet, payée par la poche ;",
      "la ligne d’épargne Provision assurance auto, 29,17 € par mois ;",
      "la poche Provision assurance auto.",
    ]);
  });

  it("an existing pot: two objects", () => {
    const view = setAsideFormView({ ...assurance, pot: P.voyage }, ctx);
    expect(view.summary.lines).toHaveLength(2);
    expect(plain(view.summary.lines[1])).toBe(
      "la ligne d’épargne Voyage, 29,17 € par mois.",
    );
  });

  it("the pot select: each live pot, then a new one per savings account", () => {
    const view = setAsideFormView(start, ctx);
    expect(view.potOptions.map((o) => o.label)).toEqual([
      "Voyage",
      "Épargne générale",
      "Provision assurance auto",
      "Nouvelle poche dans Livret A",
    ]);
  });
});

describe("setAsideFromBill: a yearly bill's _Mettre de côté chaque mois_", () => {
  it("prefills the bill and its next occurrence", () => {
    const bill = exampleWorld.lines.find((l) => l.name === "Électricité");
    if (!bill) throw new Error("no Électricité");
    const yearly = {
      ...bill,
      frequency: "yearly" as const,
      anchorMonth: "2027-03" as MonthKey,
      amount: 60000,
    };
    const form = setAsideFromBill(yearly, ctx);
    expect(form).toMatchObject({
      billName: "Électricité",
      billAmount: 60000,
      frequency: "yearly",
      billMonth: "2027-03",
      billDueDay: "10",
      billGroupId: bill.groupId,
      accountId: bill.defaultAccountId,
      monthly: 5000,
    });
  });
});

describe("validateSetAsideForm", () => {
  it("the request, a new pot with the id made once per dialog", () => {
    const result = validateSetAsideForm(assurance, ctx, POT);
    expect(result).toEqual({
      ok: true,
      body: {
        billName: "Assurance auto",
        billAmount: 35000,
        frequency: "yearly",
        billMonth: "2027-07",
        billDueDay: 30,
        billGroupId: G.transport,
        savingsGroupId: G.epargne,
        accountId: A.compteCourant,
        pot: {
          newPot: {
            id: POT,
            accountId: A.livretA,
            name: "Provision assurance auto",
            icon: "savings",
            startingBalance: 0,
            targetAmount: null,
            targetMonth: null,
          },
        },
        monthlyAmount: 2917,
        fromMonth: "2026-08",
        savingsDueDay: 30,
      },
    });
  });

  it("an existing pot", () => {
    const result = validateSetAsideForm(
      { ...assurance, pot: P.voyage },
      ctx,
      POT,
    );
    expect(result.ok && result.body.pot).toEqual({ potId: P.voyage });
  });

  it("every missing value says so on its field", () => {
    const result = validateSetAsideForm(
      { ...start, billDueDay: "0", billGroupId: "" },
      ctx,
      POT,
    );
    expect(!result.ok && result.errors).toEqual({
      billName: SCHEMA_MESSAGES.lineName,
      billAmount: SCHEMA_MESSAGES.amountMissing,
      billDueDay: SCHEMA_MESSAGES.dayOutOfRange,
      billGroupId: SCHEMA_MESSAGES.invalidRequest,
      monthly: SCHEMA_MESSAGES.amountMissing,
    });
  });
});
