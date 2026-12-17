import {
  formatMoney,
  type IsoDate,
  type MonthKey,
  type Transaction,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { bootstrapFixture, ids, tid } from "@/data/test-fixtures";
import {
  activityDay,
  activityRow,
  dayHeader,
  dayLabel,
  daySpent,
  groupByDay,
  groupByMonth,
  joinParts,
  monthTransactions,
  rowContext,
  rowText,
  searchPage,
  summaryWithPots,
} from "./days";

const b = bootstrapFixture();
const ctx = rowContext(b);
const T = ids.transactions;
const byId = (id: string) => {
  const tx = b.transactions.find((t) => t.id === id);
  if (!tx) throw new Error(`no ${id}`);
  return tx;
};
const d = (s: string) => s as IsoDate;
const m = (s: string) => s as MonthKey;
/** Real amounts always show their cents (audit V2): _64,00 €_, not _64 €_. */
const money = (cents: number) => formatMoney(cents, { centsMode: "always" });

/** A transaction like the croquettes one, changed. */
function like(id: string, changes: Partial<Transaction>): Transaction {
  return { ...byId(T.croquettes), id: tid(id), ...changes } as Transaction;
}

describe("dayLabel", () => {
  it("says Aujourd’hui, Hier, then the weekday and date", () => {
    expect(dayLabel(d("2026-12-10"), d("2026-12-10"))).toBe("Aujourd’hui");
    expect(dayLabel(d("2026-12-09"), d("2026-12-10"))).toBe("Hier");
    expect(dayLabel(d("2026-12-08"), d("2026-12-10"))).toBe("Mardi 8 décembre");
    expect(dayLabel(d("2026-12-05"), d("2026-12-10"))).toBe(
      "Samedi 5 décembre",
    );
  });
  it("writes 1er and adds the year when it isn't the current one", () => {
    expect(dayLabel(d("2026-12-01"), d("2026-12-10"))).toBe(
      "Mardi 1er décembre",
    );
    expect(dayLabel(d("2025-12-07"), d("2026-12-10"))).toBe(
      "Dimanche 7 décembre 2025",
    );
  });
});

describe("monthTransactions", () => {
  it("keeps the live ones that count for the month", () => {
    const dec = monthTransactions(b.transactions, m("2026-12"), b);
    const ids = dec.map((t) => t.id);
    expect(ids).toContain(T.croquettes);
    expect(ids).toContain(T.salaire);
    // Dated 1 and 3 December: novembre's budget month (it starts on the 5th).
    expect(ids).not.toContain(T.billetsDeTrain);
    expect(ids).not.toContain(T.horsPlanApresCloture);
  });
  it("follows counts-for, and leaves deleted rows out", () => {
    const early = like("1", {
      date: d("2026-12-04"),
      countsFor: m("2026-12"),
    });
    const gone = like("2", { deletedAt: "2026-12-10T09:00:00.000Z" });
    const dec = monthTransactions([early, gone], m("2026-12"), b);
    expect(dec.map((t) => t.id)).toEqual([early.id]);
  });
  it("places a row with no stored month by its line's account's month", () => {
    const row = {
      ...byId(T.coursesDimanche),
      date: d("2027-01-03"),
      countsFor: null,
    };
    const accounts = b.accounts.map((a) =>
      a.id === ids.accounts.carteTitresRestaurant
        ? { ...a, monthStart: [{ fromMonth: m("2026-12"), startDay: 2 }] }
        : a,
    );
    const january = (data: typeof b) =>
      monthTransactions([row], m("2027-01"), rowContext(data).counted);
    expect(january(b)).toEqual([]);
    expect(january({ ...b, accounts })).toEqual([row]);
  });
});

describe("groupByDay (décembre, today Thursday 10)", () => {
  const dec = monthTransactions(b.transactions, m("2026-12"), b);
  const days = groupByDay(dec, b.today);

  it("groups by day, newest first", () => {
    expect(days.map((day) => day.label)).toEqual([
      "Aujourd’hui",
      "Hier",
      "Mardi 8 décembre",
      "Lundi 7 décembre",
      "Dimanche 6 décembre",
      "Samedi 5 décembre",
    ]);
  });

  it("orders a day's rows newest first", () => {
    expect(days[0]?.transactions.map((t) => t.id)).toEqual([
      T.croquettes,
      T.pretAuto,
    ]);
  });

  it("totals the money that left, bills included, and the income", () => {
    const header = days.map((day) => dayHeader(day));
    expect(header[0]).toMatchObject({ total: money(22890), income: null });
    expect(header[1]).toMatchObject({ total: money(9540), income: null });
    expect(header[2]).toMatchObject({ total: money(6400) });
    expect(header[2]?.total?.replace(/[  ]/g, " ")).toBe("64,00 €");
    expect(header[4]).toMatchObject({ total: money(12240) });
    expect(header[5]).toMatchObject({
      total: money(78000),
      income: `${money(258000)} entrés`,
    });
  });

  it("shows no total on a day with only transfers", () => {
    expect(dayHeader(days[3] as (typeof days)[number])).toMatchObject({
      total: null,
      income: null,
    });
  });

  it("says the header as a sentence", () => {
    expect(dayHeader(days[0] as (typeof days)[number]).spoken).toBe(
      "Aujourd’hui, 228 euros 90 dépensés.",
    );
    expect(dayHeader(days[5] as (typeof days)[number]).spoken).toBe(
      "Samedi 5 décembre, 780 euros dépensés, 2580 euros entrés.",
    );
    expect(dayHeader(days[3] as (typeof days)[number]).spoken).toBe(
      "Lundi 7 décembre.",
    );
  });

  it("shows a day with only income as … entrés alone", () => {
    const [day] = groupByDay(
      [like("3", { type: "income", lineId: ids.lines.salaire, amount: 5000 })],
      b.today,
    );
    expect(dayHeader(day as NonNullable<typeof day>)).toMatchObject({
      total: null,
      income: `${money(5000)} entrés`,
    });
  });

  it("lists before-Pocket entries under Avant Pocket, at the bottom", () => {
    const before = like("4", {
      beforePocket: true,
      lineId: ids.lines.courses,
      amount: 3000,
      date: d("2026-12-10"),
    });
    const grouped = groupByDay([...dec, before], b.today);
    const last = grouped[grouped.length - 1];
    expect(last?.kind).toBe("beforePocket");
    expect(last?.label).toBe("Avant Pocket");
    expect(last?.transactions.map((t) => t.id)).toEqual([before.id]);
    expect(dayHeader(last as NonNullable<typeof last>).total).toBe(money(3000));
    // Not counted under today.
    expect(grouped[0]?.transactions.map((t) => t.id)).not.toContain(before.id);
  });
});

describe("a pot payment counts only what its pot didn't cover (Phase 4, Review focus 3)", () => {
  const spend = like("10", {
    lineId: null,
    amount: 25000,
    paidFromPotId: ids.pots.voyage,
  });
  const repay = {
    ...(b.pendingTransfers.find((p) => p.kind === "potRepay") as NonNullable<
      (typeof b.pendingTransfers)[number]
    >),
    id: tid("11"),
    sourceTransactionId: spend.id,
    amount: 18000,
  };
  const [day] = groupByDay([spend], b.today);
  const header = (pending: (typeof b.pendingTransfers)[number][]) =>
    dayHeader(day as NonNullable<typeof day>, pending);

  it("250 € paid with 180 € from Voyage: the day counts 70 €", () => {
    expect(header([repay]).total).toBe(money(7000));
    expect(daySpent([spend], [repay])).toBe(7000);
  });

  it("covered whole: no total, nothing spent that day", () => {
    const whole = { ...repay, amount: 25000 };
    expect(header([whole])).toMatchObject({ total: null });
    expect(header([whole]).spoken).toBe("Aujourd’hui.");
  });

  it("its pending transfer deleted: the whole expense counts", () => {
    const gone = { ...repay, deletedAt: "2026-12-10T10:00:00.000Z" };
    expect(header([gone]).total).toBe(money(25000));
  });

  it("the search summary follows the same rule", () => {
    const croquettes = byId(T.croquettes);
    const summary = summaryWithPots([spend, croquettes], [repay]);
    expect(summary).toMatchObject({
      count: 2,
      amount: 7000 + croquettes.amount,
      form: "total",
    });
  });
});

describe("groupByMonth (search results)", () => {
  it("puts month headers above the days, newest first, with the year outside the current one", () => {
    const old = like("5", { date: d("2025-12-07"), countsFor: m("2025-12") });
    const months = groupByMonth(
      [byId(T.croquettes), old, byId(T.carburant)],
      b.today,
      b,
    );
    expect(months.map((g) => g.title)).toEqual(["Décembre", "Décembre 2025"]);
    expect(months[0]?.days.map((day) => day.label)).toEqual([
      "Aujourd’hui",
      "Hier",
    ]);
    expect(months[1]?.days.map((day) => day.label)).toEqual([
      "Dimanche 7 décembre 2025",
    ]);
  });
});

describe("rowText", () => {
  const row = (id: string, delivery?: "sent" | "queued" | "failed") =>
    rowText(byId(id), ctx, delivery);

  it("names the line, with the description as second line", () => {
    const r = row(T.croquettes);
    expect(r.primary).toBe("Animaux");
    expect(r.lines.map(joinParts)).toEqual(["Croquettes"]);
    expect(r.avatar).toMatchObject({ kind: "group" });
    expect(r.amount).toEqual({
      cents: -1290,
      sign: "spending",
      neutral: false,
    });
  });

  it("shows the account when there is no description", () => {
    expect(row(T.carburant).lines.map(joinParts)).toEqual(["Compte courant"]);
    expect(row(T.coursesMardi).lines.map(joinParts)).toEqual([
      "Carte titres-restaurant",
    ]);
  });

  it("puts the account on a third line when it isn't the line's default", () => {
    const r = rowText(
      like("6", {
        lineId: ids.lines.courses,
        description: "Bio",
        accountId: ids.accounts.compteCourant,
      }),
      ctx,
    );
    expect(r.lines.map(joinParts)).toEqual(["Bio", "Compte courant"]);
  });

  it("marks automatic entries with their words, then bolt", () => {
    const r = row(T.pretAuto);
    expect(r.lines.map(joinParts)).toEqual(["Compte courant, automatique"]);
    expect(r.lines[0]?.[1]).toMatchObject({ icon: "bolt", iconFirst: false });
  });

  it("puts sell before the first tag", () => {
    const r = row(T.sortiesResto);
    expect(r.lines.map(joinParts)).toEqual(["Resto, Anniversaire Léa"]);
    expect(r.lines[0]?.[1]).toMatchObject({ icon: "sell", iconFirst: true });
  });

  it("writes Hors plan with the dashed avatar for an expense without a line", () => {
    const r = row(T.pharmacie);
    expect(r.primary).toBe("Hors plan");
    expect(r.lines.map(joinParts)).toEqual(["Pharmacie"]);
    expect(r.avatar).toEqual({ kind: "unplanned", emoji: null });
  });

  describe("a named expense (pocket-components § Transaction row)", () => {
    const named = (changes: Partial<Transaction>) =>
      rowText(
        like("70", {
          lineId: null,
          description: null,
          tags: [],
          date: d("2026-12-09"),
          amount: 740,
          accountId: ids.accounts.compteCourant,
          name: "Pharmacie",
          emoji: "💊",
          ...changes,
        }),
        ctx,
      );

    it("no line: its name, Hors plan under it, its emoji in the dashed circle", () => {
      const r = named({});
      expect(r.primary).toBe("Pharmacie");
      expect(r.lines.map(joinParts)).toEqual(["Hors plan"]);
      expect(r.avatar).toEqual({ kind: "unplanned", emoji: "💊" });
    });

    it("with a description: Hors plan, then the description", () => {
      const r = named({ description: "pharmacie de garde" });
      expect(r.lines.map(joinParts)).toEqual(["Hors plan, pharmacie de garde"]);
    });

    it("the account takes the third line only when it isn't the default", () => {
      const r = named({ accountId: ids.accounts.carteTitresRestaurant });
      expect(r.lines.map(joinParts)).toEqual([
        "Hors plan",
        "Carte titres-restaurant",
      ]);
    });

    it("a name with no emoji: more_horiz; an emoji with no name: Hors plan", () => {
      expect(named({ emoji: null }).avatar).toEqual({
        kind: "unplanned",
        emoji: null,
      });
      const r = named({ name: null });
      expect(r.primary).toBe("Hors plan");
      expect(r.lines.map(joinParts)).toEqual(["Compte courant"]);
      expect(r.avatar).toEqual({ kind: "unplanned", emoji: "💊" });
    });

    it("neither name nor emoji: exactly today's row", () => {
      const r = named({ name: null, emoji: null, description: "Pharmacie" });
      const today = rowText(byId(T.pharmacie), ctx);
      expect(r.primary).toBe(today.primary);
      expect(r.lines).toEqual(today.lines);
      expect(r.avatar).toEqual(today.avatar);
      expect(r.spoken).toBe(today.spoken);
    });

    it("with a line: its name titles the row, the line leads the second line, its emoji in the group's circle (quick add)", () => {
      const r = named({
        lineId: ids.lines.courses,
        accountId: ids.accounts.carteTitresRestaurant,
        name: "Carrefour",
        emoji: "🛒",
      });
      expect(r.primary).toBe("Carrefour");
      expect(r.lines.map(joinParts)).toEqual(["Courses"]);
      expect(r.avatar).toMatchObject({ kind: "group", emoji: "🛒" });
      expect(r.avatar).toMatchObject({
        group: { id: ids.groups.courses },
      });
      const described = named({
        lineId: ids.lines.animaux,
        description: "Vermifuge",
      });
      expect(described.primary).toBe("Pharmacie");
      expect(described.lines.map(joinParts)).toEqual(["Animaux, Vermifuge"]);
    });

    it("with a line: the account on a third line only when it isn't the line's default", () => {
      const r = named({ lineId: ids.lines.animaux });
      expect(r.lines.map(joinParts)).toEqual(["Animaux"]);
      const elsewhere = named({
        lineId: ids.lines.courses,
        accountId: ids.accounts.compteCourant,
        name: "Carrefour",
      });
      expect(elsewhere.lines.map(joinParts)).toEqual([
        "Courses",
        "Compte courant",
      ]);
    });

    it("with a line and no emoji: the group's icon", () => {
      const r = named({ lineId: ids.lines.animaux, emoji: null });
      expect(r.avatar).toMatchObject({ kind: "group", emoji: null });
    });

    it("an old row (a line, a description, no name) is unchanged", () => {
      const r = row(T.croquettes);
      expect(r.primary).toBe("Animaux");
      expect(r.lines.map(joinParts)).toEqual(["Croquettes"]);
      expect(r.avatar).toMatchObject({ kind: "group", emoji: null });
      expect(r.spoken).toBe(rowText(byId(T.croquettes), ctx).spoken);
    });

    it("a named refund on a line: the line, then remboursement", () => {
      const r = named({ lineId: ids.lines.animaux, type: "refund" });
      expect(r.primary).toBe("Pharmacie");
      expect(r.lines.map(joinParts)).toEqual(["Animaux, remboursement"]);
    });

    it("a named income with no line: Hors plan under its name (names on income, K1)", () => {
      const r = named({ type: "income", name: "Vinted", emoji: "👕" });
      expect(r.primary).toBe("Vinted");
      expect(r.lines.map(joinParts)).toEqual(["Hors plan"]);
      expect(r.avatar).toEqual({ kind: "unplanned", emoji: "👕" });
    });

    it("its line deleted: hors plan again under its own name", () => {
      const r = named({ lineId: tid("999") });
      expect(r.primary).toBe("Pharmacie");
      expect(r.avatar).toEqual({ kind: "unplanned", emoji: "💊" });
    });

    it("a refund: Hors plan, remboursement", () => {
      const r = named({ type: "refund" });
      expect(r.lines.map(joinParts)).toEqual(["Hors plan, remboursement"]);
    });

    it("speaks its name, the amount, then hors plan; never the emoji", () => {
      expect(named({}).spoken).toBe("Pharmacie, 7 euros 40, hors plan, hier.");
      expect(named({ description: "pharmacie de garde" }).spoken).toBe(
        "Pharmacie, 7 euros 40, hors plan, pharmacie de garde, hier.",
      );
      expect(
        named({ accountId: ids.accounts.carteTitresRestaurant }).spoken,
      ).toBe(
        "Pharmacie, 7 euros 40, hors plan, carte titres-restaurant, hier.",
      );
      expect(named({ lineId: ids.lines.animaux }).spoken).toBe(
        "Pharmacie, 7 euros 40, Animaux, hier.",
      );
      expect(
        named({
          lineId: ids.lines.courses,
          accountId: ids.accounts.compteCourant,
          name: "Carrefour",
          description: "Pour Léa",
        }).spoken,
      ).toBe("Carrefour, 7 euros 40, Courses, Pour Léa, compte courant, hier.");
    });
  });

  it("signs income with +", () => {
    const r = row(T.salaire);
    expect(r.primary).toBe("Salaire");
    expect(r.amount).toEqual({
      cents: 240000,
      sign: "spending",
      neutral: false,
    });
  });

  it("names a transfer by where it went, neutral and unsigned", () => {
    const r = row(T.virementVoyage);
    expect(r.primary).toBe("Virement vers Voyage");
    expect(r.lines.map(joinParts)).toEqual(["Compte courant → Livret A"]);
    expect(r.avatar).toEqual({ kind: "transfer" });
    expect(r.amount).toEqual({ cents: 20000, sign: "none", neutral: true });
  });

  it("starts a refund's second line with Remboursement", () => {
    const r = rowText(
      like("7", { type: "refund", description: "Retour colis" }),
      ctx,
    );
    expect(r.lines.map(joinParts)).toEqual(["Remboursement, Retour colis"]);
    expect(r.amount.cents).toBe(1290);
  });

  it("signs an adjustment always", () => {
    const r = rowText(
      like("8", {
        type: "adjustment",
        lineId: null,
        description: null,
        amount: -1240,
      }),
      ctx,
    );
    expect(r.primary).toBe("Ajustement de solde");
    expect(r.avatar).toEqual({ kind: "adjustment" });
    expect(r.amount).toEqual({ cents: -1240, sign: "ledger", neutral: false });
    expect(r.lines.map(joinParts)).toEqual(["Compte courant"]);
  });

  it("says when it was paid with a pot", () => {
    const r = row(T.billetsDeTrain);
    expect(r.lines.map(joinParts)).toEqual([
      "Billets de train, payée avec la poche Voyage",
    ]);
    expect(r.lines[0]?.[1]).toMatchObject({ icon: "savings" });
  });

  it("says when it counts for another month", () => {
    const r = rowText(
      like("9", {
        type: "income",
        lineId: ids.lines.salaire,
        description: null,
        date: d("2026-12-04"),
        countsFor: m("2026-12"),
      }),
      ctx,
    );
    expect(r.lines.map(joinParts)).toEqual([
      "Compte courant, compte pour décembre",
    ]);
    expect(r.lines[0]?.[1]).toMatchObject({ icon: "event_repeat" });
  });

  it("marks before-Pocket entries, with no account", () => {
    const r = rowText(
      like("10", { beforePocket: true, description: null }),
      ctx,
    );
    expect(r.lines.map(joinParts)).toEqual(["Avant Pocket"]);
    expect(r.lines[0]?.[0]).toMatchObject({ icon: "history" });
  });

  it("marks rows waiting to be sent, and failed ones", () => {
    const queued = row(T.croquettes, "queued");
    expect(queued.lines.map(joinParts)).toEqual([
      "Croquettes, pas encore envoyée",
    ]);
    expect(queued.lines[0]?.[1]).toMatchObject({
      icon: "sync",
      tone: "default",
    });
    const failed = row(T.croquettes, "failed");
    expect(failed.lines.map(joinParts)).toEqual(["Croquettes, pas envoyée"]);
    expect(failed.lines[0]?.[1]).toMatchObject({
      icon: "sync_problem",
      tone: "error",
    });
  });

  it("speaks the row: line, amount, description, account, date, then meta", () => {
    expect(row(T.sortiesCine).spoken).toBe(
      "Sorties, 38 euros, Ciné avec Léa, compte courant, hier.",
    );
    expect(row(T.pretAuto).spoken).toBe(
      "Prêt auto, 216 euros, compte courant, aujourd’hui, enregistrée automatiquement.",
    );
    expect(row(T.salaire).spoken).toBe(
      "Salaire, plus 2400 euros, compte courant, samedi 5 décembre.",
    );
    expect(row(T.croquettes, "queued").spoken).toBe(
      "Animaux, 12 euros 90, Croquettes, compte courant, aujourd’hui, pas encore envoyée.",
    );
    expect(row(T.billetsDeTrain).spoken).toBe(
      "Hors plan, 180 euros, Billets de train, compte courant, mardi 1er décembre, payée avec la poche Voyage.",
    );
  });
});

// Ledger Y11: a sync landing while Activity is open keeps its scroll. The
// list is one scroll view whose rows are keyed by day and by transaction:
// a row from elsewhere adds its own key and moves none of the others, so
// React keeps every mounted row and the scroll view where it is.
describe("a sync keeps Activity's rows (Y11)", () => {
  const dec = monthTransactions(b.transactions, m("2026-12"), b);
  const before = groupByDay(dec, b.today);
  const pulled = like(T.croquettes, {
    id: tid("sync-pulled"),
    date: d("2026-12-06"),
    createdAt: "2026-12-10T09:00:00.000Z",
  });
  const after = groupByDay([...dec, pulled], b.today);

  it("every day keeps its key and its rows' order; the new row joins its day", () => {
    expect(after.map((day) => day.key)).toEqual(before.map((day) => day.key));
    for (const day of before) {
      const same = after.find((x) => x.key === day.key);
      const ids = same?.transactions.map((t) => t.id) ?? [];
      expect(ids.filter((id) => id !== pulled.id)).toEqual(
        day.transactions.map((t) => t.id),
      );
    }
    expect(
      after
        .find((day) => day.key === "2026-12-06")
        ?.transactions.some((t) => t.id === pulled.id),
    ).toBe(true);
  });
});

describe("the Activity board", () => {
  it("uses the purchase as title even on older description-only records", () => {
    const row = activityRow(
      like("51", { name: null, description: "Croquettes" }),
      ctx,
    );
    expect(row.primary).toBe("Croquettes");
    expect(row.lines.map(joinParts)).toEqual(["Animaux"]);
    expect(row.spoken).toContain("Animaux");
  });
  it("keeps a pot-funded expense visible in lighter ink and flags a late edit", () => {
    const row = activityRow(
      byId(T.billetsDeTrain),
      ctx,
      undefined,
      "2020-01-01T00:00:00Z",
    );
    expect(row.amount.neutral).toBe(true);
    expect(row.spoken).toContain("après la clôture");
  });
  it("keeps the opening group out of day totals and announcements", () => {
    const rows = [
      like("1", { beforePocket: true }),
      like("2", { beforePocket: true }),
    ];
    const day = groupByDay(rows, b.today)[0];
    if (!day) throw new Error("Missing opening group");
    expect(activityDay(day, ctx.pending)).toEqual({
      income: null,
      total: null,
      spoken: "Avant Pocket.",
    });
  });
  it("shows a total only when multiple purchases contribute", () => {
    const day = (rows: Transaction[]) =>
      activityDay(
        { kind: "day", transactions: rows, label: "Hier", key: "test" },
        ctx.pending,
      );
    expect(day([byId(T.salaire), byId(T.croquettes)])).toEqual({
      income: null,
      total: null,
      spoken: "Hier.",
    });
    expect(day([byId(T.croquettes), byId(T.pretAuto)]).total).toBe(
      money(22890),
    );
  });
});

it("search pagination preserves the entire boundary day and groups before slicing", () => {
  const crowded = Array.from({ length: 53 }, (_, i) =>
    like(String(i + 1), { amount: 100 }),
  );
  const months = groupByMonth(
    [byId(T.horsPlanApresCloture), ...crowded],
    b.today,
    b,
  );
  const { page, count } = searchPage(months, 50);
  expect(count).toBe(53);
  expect(page.map((m) => m.title)).toEqual(["Décembre"]);
  const day = page[0]?.days[0];
  if (!day) throw new Error("Missing day");
  expect(activityDay(day, ctx.pending).total).toBe(money(5300));
  expect(searchPage(months, 100).count).toBe(54);
});
