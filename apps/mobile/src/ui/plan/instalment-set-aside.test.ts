// Phase 4, Task PF3: the instalment and set-aside forms on the phone, and
// the instalment progress on Plan's row and the line editor.
import {
  ApiError,
  type Cents,
  type Id,
  instalmentRequestSchema,
  type Line,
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
  saveSetAside,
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
    const form = setAsideFromBill(yearly, {
      current: DEC,
      today: date("2026-12-10"),
      rules: b.rules,
      transactions: b.transactions,
    });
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

  describe("Réessayer after an answer lost (review: never created twice)", () => {
    const voyage = ids.pots.voyage as Id;
    const bodyFor = (pot: SetAsideRequest["pot"]): SetAsideRequest => ({
      billName: "Assurance auto",
      billAmount: c(35000),
      frequency: "yearly",
      billMonth: month("2027-07"),
      billDueDay: 30,
      billGroupId: ids.groups.transport as Id,
      savingsGroupId: ids.groups.epargne as Id,
      accountId: ids.accounts.compteCourant as Id,
      pot,
      monthlyAmount: c(2917),
      fromMonth: month("2026-08"),
      savingsDueDay: 30,
    });
    // A server that commits every POST, then (the first time) loses its answer.
    const server = (lostAnswers: number) => {
      const s = {
        pots: b.pots.map((p) => ({ ...p })),
        lines: b.lines.map((l) => ({ ...l })),
        posts: 0,
        archived: [] as Id[],
        lost: lostAnswers,
      };
      let n = 100;
      const deps = {
        lines: b.lines,
        async post(body: SetAsideRequest) {
          if ("newPot" in body.pot) {
            const id = body.pot.newPot.id as Id;
            if (s.pots.some((p) => p.id === id))
              throw new ApiError(400, "invalid", "pot exists");
            s.pots.push({
              ...(s.pots[0] as (typeof s.pots)[number]),
              id,
              name: body.pot.newPot.name,
            });
          }
          const potId =
            "potId" in body.pot ? body.pot.potId : (body.pot.newPot.id as Id);
          s.posts += 1;
          s.lines.push({
            ...(b.lines.find((l) => l.id === ids.lines.loyer) as Line),
            id: tid(++n),
            name: body.billName,
            paidFromPotId: potId,
          });
          if (s.lost > 0) {
            s.lost -= 1;
            throw new ApiError(0, "network", "lost");
          }
          return {};
        },
        async archive(id: Id) {
          s.archived.push(id);
        },
        async reload() {
          return { pots: s.pots, lines: s.lines };
        },
      };
      return { s, deps };
    };
    const lostThenRetry = async (body: SetAsideRequest) => {
      const { s, deps } = server(1);
      const state = { created: false, sent: null };
      await expect(
        saveSetAside(body, ids.lines.assuranceAuto as Id, state, deps),
      ).rejects.toThrow("lost");
      await saveSetAside(body, ids.lines.assuranceAuto as Id, state, deps);
      return s;
    };

    it("into an existing pot: one bill, the retry only archives the old one", async () => {
      const s = await lostThenRetry(bodyFor({ potId: voyage }));
      expect(s.posts).toBe(1);
      expect(
        s.lines.filter(
          (l) => l.paidFromPotId === voyage && l.name === "Assurance auto",
        ),
      ).toHaveLength(1);
      expect(s.archived).toEqual([ids.lines.assuranceAuto]);
    });

    it("into a new pot: the retry finds the pot instead of failing on it forever", async () => {
      const s = await lostThenRetry(
        bodyFor({
          newPot: {
            id: tid(9),
            accountId: ids.accounts.livretA as Id,
            name: "Provision assurance auto",
            icon: "savings",
            startingBalance: c(0),
          },
        }),
      );
      expect(s.posts).toBe(1);
      expect(s.archived).toEqual([ids.lines.assuranceAuto]);
    });

    it("an answer that says it didn't land (4xx): the retry sends it again", async () => {
      const { s, deps } = server(0);
      const state = { created: false, sent: null };
      const failing = {
        ...deps,
        post: async () => {
          throw new ApiError(400, "invalid", "nope");
        },
      };
      const body = bodyFor({ potId: voyage });
      await expect(saveSetAside(body, null, state, failing)).rejects.toThrow();
      expect(state.sent).toBeNull();
      await saveSetAside(body, null, state, deps);
      expect(s.posts).toBe(1);
    });

    it("lost, and it never landed: the retry checks, then sends it once", async () => {
      const { s, deps } = server(0);
      const state = { created: false, sent: null };
      const body = bodyFor({ potId: voyage });
      await expect(
        saveSetAside(body, null, state, {
          ...deps,
          post: async () => {
            throw new ApiError(503, "unavailable", "down");
          },
        }),
      ).rejects.toThrow();
      await saveSetAside(body, null, state, deps);
      expect(s.posts).toBe(1);
      expect(state.created).toBe(true);
    });
  });

  describe("from a bill whose occurrence falls this month (review: never a second payment)", () => {
    // Assurance auto, yearly, anchored in juillet, due the 5th; the owner
    // opens its editor on 10 juillet 2027.
    const JUL = month("2027-07");
    const yearly: Line = {
      ...(b.lines.find((l) => l.id === ids.lines.assuranceAuto) as Line),
      paidFromPotId: null,
      anchorMonth: month("2026-07"),
      startMonth: month("2026-07"),
      dueDay: 5,
    };
    const logged = {
      lineId: yearly.id,
      deletedAt: null,
      countsFor: JUL,
      date: date("2027-07-05"),
    };
    const at = (
      line: Line,
      transactions: Parameters<typeof setAsideFromBill>[1]["transactions"],
    ) =>
      setAsideFromBill(line, {
        current: JUL,
        today: date("2027-07-10"),
        rules: b.rules,
        transactions,
      });

    it("already logged this month: starts from next juillet, at 29,17 € a month, not the whole bill", () => {
      const form = at({ ...yearly, dueDay: 30 }, [logged]);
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
      expect(at(yearly, [])?.billMonth).toBe("2028-07");
    });

    it("still to come this month, nothing logged: this juillet", () => {
      const form = at({ ...yearly, dueDay: 30 }, [
        { ...logged, deletedAt: "2027-07-06T08:00:00.000Z" },
        { ...logged, countsFor: month("2026-07"), date: date("2026-07-05") },
      ]);
      expect(form?.billMonth).toBe("2027-07");
      expect(form?.firstBillMonth).toBe("2027-07");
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
