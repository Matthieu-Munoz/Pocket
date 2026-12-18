// The Abonnements page's wording, once for both apps (lane home-shared,
// phase 3 Task H1): subscriptions.md and pocket-components § Subscription
// totals on the example world, with the engine's real totals.
import { describe, expect, it } from "vitest";
import type { Line, LineOverride } from "../domain/lines";
import type { Id, MonthKey } from "../domain/primitives";
import { subscriptionTotals } from "../engine/month";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { joinSegments } from "./schedule";
import {
  SUBSCRIPTIONS_COPY,
  subscriptionRows,
  subscriptionsNote,
  subscriptionTotalsView,
} from "./subscriptions";

const NB = " ";
const NN = " ";

const m = (s: string) => s as MonthKey;
const DEC = m("2026-12");
const ctx = {
  current: DEC,
  overrides: [] as LineOverride[],
  rules: W.rules,
  accounts: W.accounts,
};
const L = X.lines;

const line = (id: Id): Line => {
  const found = W.lines.find((l) => l.id === id);
  if (!found) throw new Error(`no line ${id}`);
  return found;
};
const override = (lineId: Id, amount: number): LineOverride => ({
  id: "01939a00-0000-7000-8000-00000000b001" as Id,
  lineId,
  month: DEC,
  amount,
  createdAt: "2026-12-01T09:00:00.000Z",
  updatedAt: "2026-12-01T09:00:00.000Z",
});

describe("subscriptionRows", () => {
  it("lists the example's three, largest monthly equivalent first", () => {
    const rows = subscriptionRows(W.lines, DEC, ctx);
    expect(rows.map((r) => [r.name, r.amount, r.unit, r.monthly])).toEqual([
      ["Téléphone", `15,99${NB}€`, "par mois", 1599],
      ["Netflix", `13,49${NB}€`, "par mois", 1349],
      ["Stockage en ligne", `29,99${NB}€`, `par an (2,50${NB}€ par mois)`, 250],
    ]);
  });

  it("has one amount column in euros a month, what is paid and when in the meta (wave 7g)", () => {
    const rows = subscriptionRows(W.lines, DEC, ctx);
    expect(
      rows.map((r) => [
        r.name,
        r.column.cents,
        r.column.unit,
        joinSegments(r.columnSegments),
      ]),
    ).toEqual([
      [
        "Téléphone",
        1599,
        "par mois",
        "Tous les mois, prélevé le 12, automatique",
      ],
      [
        "Netflix",
        1349,
        "par mois",
        "Tous les mois, prélevé le 15, automatique",
      ],
      [
        "Stockage en ligne",
        250,
        "par mois",
        `29,99${NB}€ par an, en mars, prélevé le 20, automatique`,
      ],
    ]);
  });

  it("carries the schedule summary, its segments and the spoken label", () => {
    const [tel, , stockage] = subscriptionRows(W.lines, DEC, ctx);
    expect(tel?.summary).toBe("Tous les mois, prélevé le 12, automatique");
    expect(stockage?.summary).toBe(
      "Tous les ans, en mars, prélevé le 20, automatique",
    );
    expect(stockage?.segments.map((s) => s.kind)).toEqual([
      "frequency",
      "months",
      "day",
      "mode",
    ]);
    expect(stockage?.spoken).toBe(
      "Stockage en ligne, 29 euros 99 prévus, tous les ans, en mars, prélevé le 20, automatique, soit 2 euros 50 par mois.",
    );
    expect(tel?.spoken).toBe(
      "Téléphone, 15 euros 99 prévus, tous les mois, prélevé le 12, automatique.",
    );
    expect(tel?.usual).toBeNull();
  });

  it("notes an override this month, and ignores it for the order", () => {
    const rows = subscriptionRows(W.lines, DEC, {
      ...ctx,
      overrides: [override(L.netflix, 1599)],
    });
    const netflix = rows.find((r) => r.lineId === L.netflix);
    expect(netflix?.amount).toBe(`13,49${NB}€`);
    expect(netflix?.usual).toBe(
      `13,49${NB}€ d’habitude, 15,99${NB}€ en décembre`,
    );
    expect(netflix?.spoken).toBe(
      "Netflix, 13 euros 49 prévus, tous les mois, prélevé le 15, automatique, 15 euros 99 en décembre.",
    );
    expect(rows.map((r) => r.name)).toEqual([
      "Téléphone",
      "Netflix",
      "Stockage en ligne",
    ]);
  });

  it("gives every frequency its unit", () => {
    const base = line(L.telephone);
    const rows = subscriptionRows(
      [
        {
          ...base,
          id: "01939a00-0000-7000-8000-00000000c002" as Id,
          name: "A",
          frequency: "every2",
          amount: 1000,
        },
        {
          ...base,
          id: "01939a00-0000-7000-8000-00000000c003" as Id,
          name: "B",
          frequency: "every3",
          amount: 1500,
        },
        {
          ...base,
          id: "01939a00-0000-7000-8000-00000000c006" as Id,
          name: "C",
          frequency: "every6",
          amount: 3000,
        },
        {
          ...base,
          id: "01939a00-0000-7000-8000-00000000c00a" as Id,
          name: "D",
          frequency: "once",
          anchorMonth: m("2027-02"),
          amount: 4800,
        },
      ],
      DEC,
      ctx,
    );
    expect(rows.map((r) => [r.name, r.unit, r.monthly])).toEqual([
      ["A", `tous les 2 mois (5${NB}€ par mois)`, 500],
      ["B", `tous les 3 mois (5${NB}€ par mois)`, 500],
      ["C", `tous les 6 mois (5${NB}€ par mois)`, 500],
      ["D", "une fois", null],
    ]);
    expect(
      rows.map((r) => [
        r.column.cents,
        r.column.unit,
        r.columnSegments[0]?.text,
      ]),
    ).toEqual([
      [500, "par mois", `10${NB}€ tous les 2 mois`],
      [500, "par mois", `15${NB}€ tous les 3 mois`],
      [500, "par mois", `30${NB}€ tous les 6 mois`],
      // Paid once: no monthly part, its own amount and _une fois_.
      [4800, "une fois", "Une seule fois"],
    ]);
  });

  it("leaves out archived, ended and non-subscription lines; keeps later starts", () => {
    const tel = line(L.telephone);
    const rows = subscriptionRows(
      [
        ...W.lines,
        {
          ...tel,
          id: "01939a00-0000-7000-8000-00000000c010" as Id,
          name: "Archivée",
          archivedAt: "2026-11-01T00:00:00.000Z",
        },
        {
          ...tel,
          id: "01939a00-0000-7000-8000-00000000c011" as Id,
          name: "Finie",
          endMonth: m("2026-11"),
        },
        {
          ...tel,
          id: "01939a00-0000-7000-8000-00000000c012" as Id,
          name: "Plus tard",
          startMonth: m("2027-02"),
          anchorMonth: m("2027-02"),
        },
      ],
      DEC,
      ctx,
    );
    const names = rows.map((r) => r.name);
    expect(names).not.toContain("Archivée");
    expect(names).not.toContain("Finie");
    expect(names).not.toContain("Loyer");
    const later = rows.find((r) => r.name === "Plus tard");
    // Another year than the current one is named (Schedule summary § Bounds).
    expect(later?.summary).toBe(
      "Tous les mois, prélevé le 12, automatique, à partir de février 2027",
    );
  });
});

describe("subscriptionsNote", () => {
  it("none when nothing ends within the next 12 months", () => {
    expect(subscriptionsNote(W.lines, DEC, ctx)).toBeNull();
  });

  it("names each ending subscription in the long form", () => {
    const lines = W.lines.map((l) =>
      l.id === L.netflix ? { ...l, endMonth: m("2027-03") } : l,
    );
    expect(subscriptionsNote(lines, DEC, ctx)).toEqual({
      text: "Calculé sur les 12 prochains mois",
      withEnds: "Calculé sur les 12 prochains mois (Netflix jusqu’à mars 2027)",
    });
    const two = lines.map((l) =>
      l.id === L.telephone ? { ...l, endMonth: m("2027-06") } : l,
    );
    expect(subscriptionsNote(two, DEC, ctx)?.withEnds).toBe(
      "Calculé sur les 12 prochains mois (Téléphone jusqu’à juin 2027, Netflix jusqu’à mars 2027)",
    );
  });

  it("ignores an end past the 12 months", () => {
    const lines = W.lines.map((l) =>
      l.id === L.netflix ? { ...l, endMonth: m("2027-12") } : l,
    );
    expect(subscriptionsNote(lines, DEC, ctx)).toBeNull();
  });
});

describe("subscriptionTotalsView", () => {
  it("shows and speaks the engine's totals", () => {
    const input = buildMonthInput(W, DEC);
    const totals = subscriptionTotals(input.lines, DEC, input);
    expect(subscriptionTotalsView(totals, 3)).toEqual({
      monthly: `31,98${NB}€ par mois`,
      yearly: `383,75${NB}€ par an`,
      count: "3 abonnements",
      spoken: `Abonnements${NB}: 31 euros 98 prévus par mois, 383 euros 75 par an, 3 abonnements.`,
    });
  });

  it("counts one in the singular and groups thousands", () => {
    const v = subscriptionTotalsView({ monthly: 10000, yearly: 120000 }, 1);
    expect(v.count).toBe("1 abonnement");
    expect(v.yearly).toBe(`1${NN}200${NB}€ par an`);
    expect(v.spoken).toBe(
      `Abonnements${NB}: 100 euros prévus par mois, 1200 euros par an, 1 abonnement.`,
    );
  });
});

describe("package exports", () => {
  it("exposes the Home and subscriptions helpers from @pocket/shared", async () => {
    const shared = await import("../index");
    for (const name of [
      "homeMonthKind",
      "lineProgressView",
      "upcomingView",
      "dueValidatedMessage",
      "dueSkippedMessage",
      "movedMessage",
      "moveButtonLabel",
      "moveSheetView",
      "HOME_COPY",
      "subscriptionRows",
      "subscriptionsNote",
      "subscriptionTotalsView",
      "SUBSCRIPTIONS_COPY",
    ]) {
      expect(shared, name).toHaveProperty(name);
    }
  });
});

describe("SUBSCRIPTIONS_COPY", () => {
  it("says _D’ici au 4 janvier_, as the lock and Comptes do (FY-06)", () => {
    expect(SUBSCRIPTIONS_COPY.until("4 janvier")).toBe("D’ici au 4 janvier");
  });
  it("writes the guillemets with narrow no-break spaces", () => {
    expect(SUBSCRIPTIONS_COPY).toMatchObject({
      title: "Abonnements",
      emptyTitle: "Aucun abonnement",
      emptyBody: `Coche «${NN}Abonnement${NN}» sur une dépense à date fixe pour la voir ici.`,
      footer: `Une dépense à date fixe devient un abonnement avec le réglage «${NN}Abonnement${NN}».`,
    });
  });
});
