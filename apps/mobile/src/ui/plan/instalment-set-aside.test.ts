// Phase 4, Task PF3: the instalment and set-aside forms on the phone, and
// the instalment progress on Plan's row and the line editor.
import {
  ApiError,
  type Cents,
  type Id,
  instalmentRequestSchema,
  type Line,
  monthsBetween,
  type SetAsideRequest,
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
  type SetAsideSaveState,
  saveSetAside,
  savingsGroupFor,
  setAsideFromBill,
  setSetAsideBill,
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

  it.each(["", "0", "1", "1a", "121", "999"])(
    "does not submit the previous schedule when Nombre de mois reads %j",
    (value) => {
      const each = setMode({ ...ordinateur, total: c(89999) }, "payments");
      const changed = setPayment(each, 1, c(10000));
      const invalid = setCount(changed, value);
      const result = validateInstalment(invalid);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.fields).toEqual(["count"]);
      expect(instalmentFormPreview(invalid)).toBeNull();
      const restored = validateInstalment(setCount(invalid, "4"));
      expect(restored.ok && restored.body).toMatchObject({
        total: 77499,
        payments: [22500, 10000, 22500, 22499],
      });
    },
  );

  it("does not turn a count past the upper bound into a valid 120-month plan", () => {
    const full = setMode({ ...ordinateur, count: "120" }, "payments");
    expect(validateInstalment(full).ok).toBe(true);
    const invalid = setCount(full, "121");
    expect(instalmentFormPreview(invalid)).toBeNull();
    expect(validateInstalment(invalid).ok).toBe(false);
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
  const IDS = { potId: tid(9), billId: tid(10), savingsLineId: tid(11) };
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
        `la dépense Assurance auto, 350${NBSP}€ en juillet, payée par la poche ;`,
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
      ids: IDS,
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
      ids: IDS,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // A new set-aside replaces no line.
    expect("replacesLineId" in result.body).toBe(false);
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
      billId: tid(10),
      savingsLineId: tid(11),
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
    expect(offersSetAside(yearly, DEC)).toBe(true);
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
    // It replaces the bill's own line, in the same request.
    const result = form
      ? validateSetAside(
          { ...form, pot: `pot:${ids.pots.voyage}` },
          {
            groups: b.groups,
            lines: b.lines,
            defaultAccountId: ids.accounts.compteCourant,
            ids: IDS,
          },
        )
      : null;
    expect(result?.ok && result.body).toMatchObject({
      billId: tid(10),
      savingsLineId: tid(11),
      replacesLineId: yearly.id,
    });
    const loyer = b.lines.find((l) => l.id === ids.lines.loyer) as Line;
    expect(offersSetAside(loyer, DEC)).toBe(false);
    expect(
      offersSetAside(
        b.lines.find((l) => l.id === ids.lines.assuranceAuto) as Line,
        DEC,
      ),
    ).toBe(false);
  });

  describe("Réessayer after an answer lost (review: one request, never written twice)", () => {
    const voyage = ids.pots.voyage as Id;
    const bodyFor = (
      fields: Partial<SetAsideRequest> = {},
    ): SetAsideRequest => ({
      billId: tid(10),
      savingsLineId: tid(11),
      replacesLineId: ids.lines.assuranceAuto as Id,
      billName: "Assurance auto",
      billAmount: c(35000),
      frequency: "yearly",
      billMonth: month("2027-07"),
      billDueDay: 30,
      billGroupId: ids.groups.transport as Id,
      savingsGroupId: ids.groups.epargne as Id,
      accountId: ids.accounts.compteCourant as Id,
      pot: { potId: voyage },
      monthlyAmount: c(2917),
      fromMonth: month("2026-08"),
      savingsDueDay: 30,
      ...fields,
    });
    // A server idempotent on billId that commits every POST, then (the first
    // `lost` times) loses its answer.
    const server = (lost: number) => {
      const s = { sent: [] as SetAsideRequest[], made: new Set<Id>(), lost };
      const post = async (body: SetAsideRequest) => {
        s.sent.push(body);
        if (body.billId) s.made.add(body.billId);
        if (s.lost > 0) {
          s.lost -= 1;
          throw new ApiError(0, "network", "lost");
        }
        return {};
      };
      return { s, post };
    };

    it("no answer: the retry sends the same body, ids and replaced line included, and no second archive", async () => {
      const { s, post } = server(1);
      const state: SetAsideSaveState = { sent: null };
      await expect(saveSetAside(bodyFor(), state, post)).rejects.toThrow(
        "lost",
      );
      await saveSetAside(bodyFor(), state, post);
      expect(s.sent).toEqual([bodyFor(), bodyFor()]);
      expect(s.made.size).toBe(1);
      expect(state.sent).toBeNull();
    });

    it("no answer locks the form: a retry after an edit still sends the first body", async () => {
      const { s, post } = server(1);
      const state: SetAsideSaveState = { sent: null };
      await expect(saveSetAside(bodyFor(), state, post)).rejects.toThrow();
      expect(state.sent).toEqual(bodyFor());
      await saveSetAside(bodyFor({ billAmount: c(60000) }), state, post);
      expect(s.sent.map((b) => b.billAmount)).toEqual([35000, 35000]);
    });

    it("a 5xx locks it too; an answer that says it didn't land (4xx) unlocks it", async () => {
      const state: SetAsideSaveState = { sent: null };
      await expect(
        saveSetAside(bodyFor(), state, async () => {
          throw new ApiError(503, "unavailable", "down");
        }),
      ).rejects.toThrow();
      expect(state.sent).not.toBeNull();
      await expect(
        saveSetAside(bodyFor(), state, async () => {
          throw new ApiError(400, "invalid", "nope");
        }),
      ).rejects.toThrow();
      expect(state.sent).toBeNull();
      const { s, post } = server(0);
      await saveSetAside(bodyFor({ billAmount: c(60000) }), state, post);
      expect(s.sent.map((b) => b.billAmount)).toEqual([60000]);
    });
  });

  describe("from a bill whose occurrence falls this month (review: never a second payment)", () => {
    // Assurance auto, yearly, anchored in juillet, due the 5th; the owner
    // opens its editor in juillet 2027. The bill's own line, archived with
    // the set-aside, still plans juillet (archivedBefore): this juillet is
    // its, paid or not, and the set-aside starts at the next one.
    const JUL = month("2027-07");
    const yearly: Line = {
      ...(b.lines.find((l) => l.id === ids.lines.assuranceAuto) as Line),
      paidFromPotId: null,
      anchorMonth: month("2026-07"),
      startMonth: month("2026-07"),
      dueDay: 5,
    };

    it("already logged this month: starts from next juillet, at 29,17 € a month, not the whole bill", () => {
      const form = setAsideFromBill({ ...yearly, dueDay: 30 }, JUL);
      expect(form?.billMonth).toBe("2028-07");
      expect(form && monthlyOf(form)).toBe(2917);
      expect(
        form &&
          billMonthOptions(form.firstBillMonth, "yearly", form.billMonth).map(
            (o) => o.value,
          ),
      ).not.toContain("2027-07");
    });

    it("its due day has passed (due or logged by now): next juillet too", () => {
      expect(setAsideFromBill(yearly, JUL)?.billMonth).toBe("2028-07");
    });

    it("still to come this month, nothing logged: next juillet too", () => {
      const form = setAsideFromBill({ ...yearly, dueDay: 30 }, JUL);
      expect(form?.billMonth).toBe("2028-07");
      expect(form?.firstBillMonth).toBe("2027-08");
    });
  });

  // The spec's example (plan.md § Set-aside, 02-concepts § Set-aside):
  // Assurance auto, 350 € yearly, due 30 juillet, set up in juillet 2026
  // once this juillet's bill is the old line's: 29,17 € a month from août,
  // twelve payments (350,04 €) ready for 30 juillet 2027.
  describe("one cycle is exactly one cycle (review)", () => {
    const JUL = month("2026-07");
    const yearly: Line = {
      ...(b.lines.find((l) => l.id === ids.lines.assuranceAuto) as Line),
      paidFromPotId: null,
      anchorMonth: month("2025-07"),
      startMonth: month("2025-07"),
    };

    it("from the bill in juillet: twelve payments of 29,17 € from août (350,04 €), not thirteen", () => {
      const form = setAsideFromBill(yearly, JUL);
      if (!form) throw new Error("no form");
      expect(form.billMonth).toBe("2027-07");
      expect(form.fromMonth).toBe("2026-08");
      expect(monthlyOf(form)).toBe(2917);
      const payments = monthsBetween(form.fromMonth, form.billMonth ?? JUL) + 1;
      expect(payments).toBe(12);
      expect((monthlyOf(form) ?? 0) * payments).toBe(35004);
    });

    it("Mois moved a whole cycle on: depuis follows to the month after this one", () => {
      const start = { ...emptySetAsideForm(JUL), billAmount: c(35000) };
      const later = setSetAsideBill(start, { billMonth: month("2027-07") });
      expect(later.fromMonth).toBe("2026-08");
      expect(monthlyOf(later)).toBe(2917);
      expect(
        setSetAsideBill(later, { billMonth: month("2027-06") }).fromMonth,
      ).toBe(JUL);
    });

    it("a depuis the owner picked stays when Mois moves", () => {
      const picked = setSetAsideBill(emptySetAsideForm(JUL), {
        fromMonth: month("2026-10"),
      });
      expect(
        setSetAsideBill(picked, { billMonth: month("2027-07") }).fromMonth,
      ).toBe("2026-10");
    });
  });

  describe("a bill that ends (review: endMonth)", () => {
    const yearly: Line = {
      ...(b.lines.find((l) => l.id === ids.lines.assuranceAuto) as Line),
      paidFromPotId: null,
      anchorMonth: month("2026-03"),
      startMonth: month("2026-03"),
    };

    it("no occurrence left (it ends before the next one): no Mettre de côté chaque mois", () => {
      expect(offersSetAside(yearly, DEC)).toBe(true);
      const ended = { ...yearly, endMonth: month("2027-02") };
      expect(offersSetAside(ended, DEC)).toBe(false);
      expect(setAsideFromBill(ended, DEC)).toBeNull();
      expect(
        offersSetAside({ ...yearly, endMonth: month("2027-03") }, DEC),
      ).toBe(true);
    });

    it("Mois never offers a month after its end", () => {
      const form = setAsideFromBill(
        { ...yearly, frequency: "every6", endMonth: month("2027-04") },
        DEC,
      );
      if (!form) throw new Error("no form");
      expect(form.billMonth).toBe("2027-03");
      expect(form.lastBillMonth).toBe("2027-04");
      expect(
        billMonthOptions(
          form.firstBillMonth,
          form.frequency,
          form.billMonth,
          form.lastBillMonth,
        ).map((o) => o.value),
      ).toEqual(["2027-01", "2027-02", "2027-03", "2027-04"]);
    });

    it("a bill not started yet: its first occurrence", () => {
      const later = {
        ...yearly,
        anchorMonth: month("2028-03"),
        startMonth: month("2028-03"),
      };
      expect(setAsideFromBill(later, DEC)?.billMonth).toBe("2028-03");
    });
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
