import {
  ApiError,
  type Id,
  type Line,
  type MonthKey,
  monthsBetween,
  SCHEMA_MESSAGES,
  type SetAsideRequest,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  billMonthOptions,
  emptySetAsideForm,
  fromMonthOptions,
  offersSetAside,
  type SetAsideForm,
  type SetAsideSaveState,
  sendSetAside,
  setAsideFormView,
  setAsideFromBill,
  setSetAsideBill,
  validateSetAsideForm,
} from "./set-aside-form";

const DEC = "2026-12" as MonthKey;
const POT = "00000000-0000-7000-8000-0000000000b2" as Id;
const BILL = "00000000-0000-7000-8000-0000000000b3" as Id;
const SAVINGS = "00000000-0000-7000-8000-0000000000b4" as Id;
const IDS = { potId: POT, billId: BILL, savingsLineId: SAVINGS };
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
      "la dépense Assurance auto, 350 € en juillet, payée par la poche ;",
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

  // The bill's own line, archived on save, still plans the month it is
  // archived in: an occurrence this month (paid or still due) stays the old
  // line's, so the set-aside starts at the next one, never this month.
  it("skips an occurrence in the current month (paid or due): the next one", () => {
    const bill = exampleWorld.lines.find((l) => l.name === "Électricité");
    if (!bill) throw new Error("no Électricité");
    const yearly = {
      ...bill,
      name: "Taxe foncière",
      frequency: "yearly" as const,
      anchorMonth: "2025-12" as MonthKey,
      startMonth: "2025-12" as MonthKey,
      dueDay: 15,
      amount: 60000,
    };
    const form = setAsideFromBill(yearly, ctx);
    expect(form.billMonth).toBe("2027-12");
    // _Mois_ doesn't offer this month either.
    expect(form.firstBillMonth).toBe("2027-01");
    expect(start.firstBillMonth).toBe(DEC);
    expect(form.monthly).toBe(5000);
    expect(setAsideFormView(form, ctx).catchUp).toBeNull();

    const halfYearly = {
      ...yearly,
      frequency: "every6" as const,
      anchorMonth: "2026-06" as MonthKey,
    };
    expect(setAsideFromBill(halfYearly, ctx).billMonth).toBe("2027-06");
  });
});

describe("validateSetAsideForm", () => {
  it("the request, a new pot, the bill and the savings line with the ids made once per dialog", () => {
    const result = validateSetAsideForm(assurance, ctx, IDS);
    expect(result).toEqual({
      ok: true,
      body: {
        billId: BILL,
        savingsLineId: SAVINGS,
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
      IDS,
    );
    expect(result.ok && result.body.pot).toEqual({ potId: P.voyage });
  });

  it("every missing value says so on its field", () => {
    const result = validateSetAsideForm(
      { ...start, billDueDay: "0", billGroupId: "" },
      ctx,
      IDS,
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

// Review of wave 4b. The spec's example (plan.md § Set-aside, 02-concepts §
// Set-aside): Assurance auto, 350 € yearly, due 30 juillet; set up in
// juillet 2026, once this juillet's bill is the old line's: 29,17 € a month
// from août, twelve payments (350,04 €) ready for 30 juillet 2027.
describe("one cycle is exactly one cycle (review)", () => {
  const JUL = "2026-07" as MonthKey;
  const julCtx = { ...ctx, current: JUL };
  const assuranceAuto = exampleWorld.lines.find(
    (l) => l.id === exampleIds.lines.assuranceAuto,
  ) as Line;
  const yearly: Line = {
    ...assuranceAuto,
    paidFromPotId: null,
    anchorMonth: "2025-07" as MonthKey,
    startMonth: "2025-07" as MonthKey,
  };

  it("from the bill in juillet: twelve payments of 29,17 € from août (350,04 €), not thirteen", () => {
    const form = setAsideFromBill(yearly, julCtx);
    expect(form.billMonth).toBe("2027-07");
    expect(form.fromMonth).toBe("2026-08");
    expect(form.monthly).toBe(2917);
    const payments = monthsBetween(form.fromMonth, form.billMonth) + 1;
    expect(payments).toBe(12);
    expect((form.monthly ?? 0) * payments).toBe(35004);
    const result = validateSetAsideForm(
      { ...form, billGroupId: G.transport },
      julCtx,
      IDS,
    );
    expect(result.ok && result.body.fromMonth).toBe("2026-08");
  });

  it("Mois moved a whole cycle on: depuis follows to the month after this one", () => {
    const start = emptySetAsideForm(julCtx);
    expect(start.fromMonth).toBe(JUL);
    const later = setSetAsideBill(
      { ...start, billName: "Assurance auto" },
      { billAmount: 35000, billMonth: "2027-07" as MonthKey },
    );
    expect(later.fromMonth).toBe("2026-08");
    expect(later.monthly).toBe(2917);
    // Back within the cycle: from this month again.
    const sooner = setSetAsideBill(later, {
      billMonth: "2027-06" as MonthKey,
    });
    expect(sooner.fromMonth).toBe(JUL);
  });

  it("a depuis the owner picked stays when Mois moves", () => {
    const picked = setSetAsideBill(emptySetAsideForm(julCtx), {
      fromMonth: "2026-10" as MonthKey,
    });
    expect(
      setSetAsideBill(picked, { billMonth: "2027-07" as MonthKey }).fromMonth,
    ).toBe("2026-10");
  });

  it("depuis offers the month it defaults to", () => {
    const form = setAsideFromBill(yearly, julCtx);
    expect(fromMonthOptions(form).map((o) => o.value)).toContain("2026-08");
  });
});

describe("a bill that ends (review: endMonth)", () => {
  const bill = exampleWorld.lines.find((l) => l.name === "Électricité") as Line;
  const yearly: Line = {
    ...bill,
    frequency: "yearly",
    anchorMonth: "2026-03" as MonthKey,
    startMonth: "2026-03" as MonthKey,
    amount: 60000,
  };

  it("no occurrence left (it ends before the next one): no Mettre de côté chaque mois", () => {
    expect(offersSetAside(yearly, DEC)).toBe(true);
    expect(
      offersSetAside({ ...yearly, endMonth: "2027-02" as MonthKey }, DEC),
    ).toBe(false);
    expect(
      offersSetAside({ ...yearly, endMonth: "2027-03" as MonthKey }, DEC),
    ).toBe(true);
  });

  it("Mois never offers a month after its end", () => {
    const form = setAsideFromBill(
      { ...yearly, endMonth: "2027-05" as MonthKey },
      ctx,
    );
    expect(form.billMonth).toBe("2027-03");
    const months = billMonthOptions(form).map((o) => o.value);
    expect(months.at(-1)).toBe("2027-05");
    expect(months[0]).toBe("2027-01");
    // A bill with no end: two years of months.
    expect(billMonthOptions(setAsideFromBill(yearly, ctx))).toHaveLength(25);
  });

  it("a bill not started yet: its first occurrence", () => {
    const later = {
      ...yearly,
      anchorMonth: "2028-03" as MonthKey,
      startMonth: "2028-03" as MonthKey,
    };
    expect(setAsideFromBill(later, ctx).billMonth).toBe("2028-03");
  });

  it("a live, non-monthly bill not paid from a pot, only", () => {
    expect(offersSetAside({ ...yearly, frequency: "monthly" }, DEC)).toBe(
      false,
    );
    expect(offersSetAside({ ...yearly, paidFromPotId: P.voyage }, DEC)).toBe(
      false,
    );
    expect(
      offersSetAside(
        { ...yearly, archivedAt: "2026-12-01T00:00:00.000Z" },
        DEC,
      ),
    ).toBe(false);
  });
});

describe("the request names the line it replaces (review: one write)", () => {
  it("from a bill: replacesLineId, the ids made once per dialog", () => {
    const bill = exampleWorld.lines.find(
      (l) => l.name === "Électricité",
    ) as Line;
    const form = setAsideFromBill(
      { ...bill, frequency: "yearly", anchorMonth: "2027-03" as MonthKey },
      ctx,
    );
    const result = validateSetAsideForm(form, ctx, IDS);
    expect(result.ok && result.body).toMatchObject({
      billId: BILL,
      savingsLineId: SAVINGS,
      replacesLineId: bill.id,
    });
  });

  it("a new set-aside replaces nothing", () => {
    const result = validateSetAsideForm(assurance, ctx, IDS);
    expect(result.ok && "replacesLineId" in result.body).toBe(false);
  });
});

describe("Réessayer after an answer that may have landed (review)", () => {
  const body = (billAmount: number): SetAsideRequest => {
    const result = validateSetAsideForm(
      setSetAsideBill(assurance, { billAmount }),
      ctx,
      IDS,
    );
    if (!result.ok) throw new Error("invalid");
    return result.body;
  };

  it("no answer: the form locks, and the retry sends the first body, not an edited one", async () => {
    const sent: SetAsideRequest[] = [];
    let fail = true;
    const post = async (b: SetAsideRequest) => {
      sent.push(b);
      if (fail) throw new ApiError(0, "network", "lost");
      return b;
    };
    const state: SetAsideSaveState = { sent: null };
    await expect(sendSetAside(body(35000), state, post)).rejects.toThrow();
    expect(state.sent).toEqual(body(35000));
    fail = false;
    await sendSetAside(body(60000), state, post);
    expect(sent.map((b) => b.billAmount)).toEqual([35000, 35000]);
    expect(state.sent).toBeNull();
  });

  it("a 5xx locks it too; a 4xx says it didn't land: the form stays editable", async () => {
    const state: SetAsideSaveState = { sent: null };
    await expect(
      sendSetAside(body(35000), state, async () => {
        throw new ApiError(503, "unavailable", "down");
      }),
    ).rejects.toThrow();
    expect(state.sent).not.toBeNull();
    await expect(
      sendSetAside(body(35000), state, async () => {
        throw new ApiError(400, "invalid", "nope");
      }),
    ).rejects.toThrow();
    expect(state.sent).toBeNull();
  });
});
