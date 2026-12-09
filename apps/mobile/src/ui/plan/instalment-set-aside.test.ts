// Phase 4, Task PF3: the instalment and set-aside forms on the phone, and
// the instalment progress on Plan's row and the line editor.
import {
  type Cents,
  type Id,
  instalmentRequestSchema,
  type Line,
  setAsideRequestSchema,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, ids, month, tid } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { CHOOSE_GROUP } from "./copy";
import {
  emptyInstalmentForm,
  instalmentFormPreview,
  setCount,
  setMode,
  setPayment,
  validateInstalment,
} from "./instalment-form";
import { instalmentViewOf } from "./instalments";
import {
  billMonthOptions,
  emptySetAsideForm,
  monthlyOf,
  newPotName,
  offersSetAside,
  potOptions,
  type SetAsideForm,
  savingsGroupFor,
  setAsideFromBill,
  summaryOf,
  validateSetAside,
} from "./set-aside-form";

const DEC = month("2026-12");
const NBSP = " ";
const c = (n: number) => n as Cents;

describe("the instalment form (plan.md § Instalment purchase)", () => {
  const start = emptyInstalmentForm({
    current: DEC,
    defaultAccountId: ids.accounts.compteCourant,
  });
  const ordinateur = {
    ...start,
    name: "Ordinateur",
    total: c(120000),
    count: "4",
    firstMonth: month("2026-11"),
    dueDay: "8",
    groupId: ids.groups.prets,
  };

  it("starts with Groupe unset: saving says so on Groupe, with the other misses", () => {
    const result = validateInstalment(start);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fields).toEqual([
      "name",
      "total",
      "count",
      "dueDay",
      "groupId",
    ]);
    expect(result.errors.groupId).toBe(CHOOSE_GROUP);
    expect(result.errors.count).toBe(
      "Indique le nombre de mois ou chaque paiement",
    );
    const half = validateInstalment({ ...ordinateur, count: "" });
    expect(half.ok ? null : half.errors.count).toBe(
      "Indique le montant total et le nombre de mois",
    );
    const zero = validateInstalment({ ...ordinateur, count: "0" });
    expect(zero.ok ? null : zero.errors.count).toBe("Indique au moins 1 mois");
  });

  it("previews 4 paiements de 300 €, de novembre 2026 à février 2027, and sends the API's body", () => {
    expect(instalmentFormPreview(ordinateur)).toBe(
      `4 paiements de 300${NBSP}€, de novembre 2026 à février 2027`,
    );
    const result = validateInstalment(ordinateur);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body).toEqual({
      name: "Ordinateur",
      groupId: ids.groups.prets,
      total: 120000,
      count: 4,
      firstMonth: "2026-11",
      dueDay: 8,
      accountId: ids.accounts.compteCourant,
    });
    expect(
      instalmentRequestSchema.safeParse({ ...result.body, id: tid(1) }).success,
    ).toBe(true);
  });

  it("says an uneven last payment: 899,99 € in 4", () => {
    expect(
      instalmentFormPreview({
        ...ordinateur,
        total: c(89999),
        firstMonth: month("2027-01"),
      }),
    ).toBe(
      `4 paiements${NBSP}: 3 de 225${NBSP}€ puis 224,99${NBSP}€, de janvier à avril 2027`,
    );
  });

  it("Chaque paiement: one field per month, prefilled from the split; the total follows them", () => {
    const each = setMode(ordinateur, "payments");
    expect(each.payments).toEqual([30000, 30000, 30000, 30000]);
    const changed = setPayment(each, 3, c(25000));
    expect(changed.total).toBe(115000);
    const longer = setCount(changed, "5");
    expect(longer.payments).toEqual([30000, 30000, 30000, 25000, null]);
    expect(longer.total).toBeNull();
    const missing = validateInstalment(longer);
    expect(missing.ok ? null : missing.errors.paymentAt).toEqual({
      4: "Indique un montant",
    });
    const done = validateInstalment(setPayment(longer, 4, c(5000)));
    expect(done.ok && done.body).toMatchObject({
      total: 120000,
      payments: [30000, 30000, 30000, 25000, 5000],
    });
    expect(done.ok && "count" in done.body).toBe(false);
    expect(setMode(changed, "count").count).toBe("4");
  });
});

describe("the instalment progress", () => {
  const data = (() => {
    const b = bootstrapFixture();
    const line = W.lines.find((l) => l.id === ids.lines.ordinateur) as Line;
    b.lines.push(line);
    b.transactions.push(
      ...W.transactions.filter((t) => t.lineId === ids.lines.ordinateur),
    );
    return applyQueue(b, emptyQueue());
  })();
  const ordinateur = data.lines.find(
    (l) => l.id === ids.lines.ordinateur,
  ) as Line;

  it("the row's meta is 2 paiements sur 4, counting novembre's payment though Plan shows another month", () => {
    const compact = instalmentViewOf(
      ordinateur,
      data,
      date("2026-12-10"),
      "compact",
    );
    expect(compact?.title).toBe("2 paiements sur 4");
    expect(compact?.bar).toBeNull();
  });

  it("the editor's full view: segments, Déjà payé, Reste à payer, the last month", () => {
    const full = instalmentViewOf(ordinateur, data, date("2026-12-10"), "full");
    expect(full?.title).toBe(`Ordinateur${NBSP}: 2 paiements sur 4`);
    expect(full?.paid).toBe(`Déjà payé 600,00${NBSP}€`);
    expect(full?.toPay).toBe(`Reste à payer 600${NBSP}€`);
    expect(full?.last).toBe("Dernier paiement en février");
    expect(
      full?.bar?.kind === "segments" && full.bar.segments.map((s) => s.state),
    ).toEqual(["paid", "paid", "toPay", "toPay"]);
  });

  it("is null for a line that isn't an instalment", () => {
    const loyer = data.lines.find((l) => l.id === ids.lines.loyer) as Line;
    expect(
      instalmentViewOf(loyer, data, date("2026-12-10"), "full"),
    ).toBeNull();
  });
});

describe("the set-aside form (plan.md § Set-aside (provision))", () => {
  const b = bootstrapFixture();
  const assurance: SetAsideForm = {
    ...emptySetAsideForm(month("2026-08")),
    billName: "Assurance auto",
    billAmount: c(35000),
    frequency: "yearly",
    billMonth: month("2027-07"),
    billDueDay: "30",
    groupId: ids.groups.transport,
    pot: `new:${ids.accounts.livretA}`,
  };

  it("proposes 29,17 € a month from août for a 350 € yearly bill in juillet", () => {
    expect(monthlyOf(assurance)).toBe(2917);
    expect(
      monthlyOf({ ...assurance, monthly: c(3000), monthlyTouched: true }),
    ).toBe(3000);
  });

  it("offers the catch-up when the bill comes sooner: 50 € a month for 7 mois", () => {
    const sooner = {
      ...assurance,
      fromMonth: DEC,
      billMonth: month("2027-06"),
    };
    expect(monthlyOf(sooner)).toBe(5000);
  });

  it("names a new pot after the bill and lists Nouvelle poche dans Livret A after the pots", () => {
    expect(newPotName("Assurance auto")).toBe("Provision assurance auto");
    const options = potOptions(b.pots, b.accounts);
    expect(options.at(-1)).toEqual({
      value: `new:${ids.accounts.livretA}`,
      label: "Nouvelle poche dans Livret A",
    });
    expect(options[0]?.value.startsWith("pot:")).toBe(true);
  });

  it("sums up what Pocket creates", () => {
    expect(summaryOf(assurance, b.pots)).toEqual({
      title: `Pocket crée${NBSP}:`,
      lines: [
        `la charge Assurance auto, 350${NBSP}€ en juillet, payée par la poche ;`,
        `la ligne d’épargne Provision assurance auto, 29,17${NBSP}€ par mois ;`,
        "la poche Provision assurance auto.",
      ],
    });
  });

  it("starts with Groupe and Poche unset: saving lands on them", () => {
    const result = validateSetAside(emptySetAsideForm(DEC), {
      groups: b.groups,
      lines: b.lines,
      defaultAccountId: ids.accounts.compteCourant,
      newPotId: tid(9),
    });
    expect(result.ok ? null : result.fields).toEqual([
      "billName",
      "billAmount",
      "billMonth",
      "billDueDay",
      "groupId",
      "pot",
    ]);
    expect(result.ok ? null : result.errors.pot).toBe("Choisis la poche");
  });

  it("sends the API's body, the savings line in Épargne", () => {
    const result = validateSetAside(assurance, {
      groups: b.groups,
      lines: b.lines,
      defaultAccountId: ids.accounts.compteCourant,
      newPotId: tid(9),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body).toMatchObject({
      billName: "Assurance auto",
      billAmount: 35000,
      frequency: "yearly",
      billMonth: "2027-07",
      billDueDay: 30,
      billGroupId: ids.groups.transport,
      savingsGroupId: ids.groups.epargne,
      monthlyAmount: 2917,
      fromMonth: "2026-08",
      pot: {
        newPot: {
          id: tid(9),
          accountId: ids.accounts.livretA,
          name: "Provision assurance auto",
        },
      },
    });
    expect(setAsideRequestSchema.safeParse(result.body).success).toBe(true);
    expect(savingsGroupFor(b.groups, [], ids.groups.transport as Id)).toBe(
      ids.groups.transport,
    );
  });

  it("from a yearly bill's editor: the bill's fields, its next occurrence", () => {
    const yearly = {
      ...(b.lines.find((l) => l.id === ids.lines.assuranceAuto) as Line),
      paidFromPotId: null,
    };
    expect(offersSetAside(yearly)).toBe(true);
    const form = setAsideFromBill(yearly, DEC);
    expect(form).toMatchObject({
      billName: yearly.name,
      billAmount: yearly.amount,
      frequency: "yearly",
      billMonth: "2027-07",
      billDueDay: "30",
      groupId: yearly.groupId,
      fromBill: yearly.id,
      pot: null,
    });
    const loyer = b.lines.find((l) => l.id === ids.lines.loyer) as Line;
    expect(offersSetAside(loyer)).toBe(false);
    expect(
      offersSetAside(
        b.lines.find((l) => l.id === ids.lines.assuranceAuto) as Line,
      ),
    ).toBe(false);
  });

  it("Mois lists one cycle from this month, keeping a month outside it", () => {
    const options = billMonthOptions(DEC, "every3", null);
    expect(options.map((o) => o.value)).toEqual([
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
    expect(options[0]?.label).toBe("Décembre 2026");
    expect(
      billMonthOptions(DEC, "every3", month("2027-07")).map((o) => o.value),
    ).toContain("2027-07");
  });
});
