// The check-in page as the server draws it (weekly-check-in.md § Web layout,
// § States; Phase 6, Task WC1): the example week's figures and every state.
import {
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  type Transaction,
  weekReviewSchema,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { LocalStoreProvider } from "@/local";
import { MonthsStore } from "@/ui/close/months-store";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { CheckInRoute, CheckInScreen } from "./checkin-screen";
import type { CheckInData } from "./checkin-view";

const actions = vi.hoisted(() => ({
  finish: () => {},
  run: vi.fn(),
  leave: vi.fn(),
}));
vi.mock("@/ui/close/months-store", async (original) => ({
  ...(await original<typeof import("@/ui/close/months-store")>()),
  useRun: () => actions.run,
}));
vi.mock("@/ui/system/button", async (original) => {
  const button = await original<typeof import("@/ui/system/button")>();
  return {
    ...button,
    Button: (props: import("@/ui/system/button").ButtonProps) => {
      if (props.children === "Terminer" && props.onClick)
        actions.finish = props.onClick as () => void;
      return <button.Button {...props} />;
    },
  };
});

vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("redirect");
  },
  useRouter: () => ({ refresh() {}, push() {}, replace: actions.leave }),
  usePathname: () => "/check-in",
}));

type Review = Extract<CheckInData, { kind: "review" }>;

const today = "2026-12-13" as IsoDate;
const pharmacie = W.transactions.find(
  (t) => t.id === X.transactions.pharmacie,
) as Transaction;
const boulangerie: Transaction = {
  ...pharmacie,
  id: "01939a00-0000-7000-8000-00000000b001" as Id,
  amount: 420 as Cents,
  date: "2026-12-12" as IsoDate,
  accountId: X.accounts.especes as Id,
  description: null,
  name: "Boulangerie",
};

type ReviewInput = z.input<typeof weekReviewSchema>;

const review: ReviewInput = {
  week: { start: "2026-12-07", end: "2026-12-13" },
  weeklyLines: [{ lineId: X.lines.courses, planned: 3500, spent: 3450 }],
  spent: 18900,
  unplanned: [pharmacie, boulangerie],
  dueNextWeek: [
    {
      lineId: X.lines.netflix,
      kind: "bill",
      month: "2026-12",
      dueDate: "2026-12-15",
      planned: 1349,
      actual: null,
      status: "upcoming",
      automatic: true,
      transactionId: null,
    },
    {
      lineId: X.lines.pretEtudiant,
      kind: "bill",
      month: "2026-12",
      dueDate: "2026-12-15",
      planned: 9500,
      actual: null,
      status: "upcoming",
      automatic: true,
      transactionId: null,
    },
  ],
  balanceCheck: { accountId: X.accounts.compteCourant, balance: 139516 },
  monthReminder: {
    month: "2026-12",
    leftToSpend: 76575,
    forecast: 50045, // 76575 − 26530 still planned
    perDay: 2175,
    monthEnd: "2027-01-04",
  },
  lateChanges: [],
  straddle: null,
  firstWeek: null,
  doneAt: null,
};

function data(patch: Partial<ReviewInput> = {}, more: Partial<Review> = {}) {
  return {
    kind: "review",
    today,
    review: weekReviewSchema.parse({ ...review, ...patch }),
    current: "2026-12" as MonthKey,
    rules: W.rules,
    groups: W.groups,
    lines: W.lines,
    accounts: W.accounts,
    pots: W.pots,
    defaultAccountId: X.accounts.compteCourant as Id,
    chips: [
      { id: X.lines.courses as Id, name: "Courses" },
      { id: X.lines.sorties as Id, name: "Sorties" },
    ],
    planned: [],
    monthEnded: null,
    ...more,
  } as Review;
}

/** What is seen and said, spaces folded (no-break ones included). */
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/[  ]/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

const inStore = (node: React.ReactNode) =>
  renderToStaticMarkup(
    <LocalStoreProvider
      pocketId={"p" as Id}
      deviceId={"d" as Id}
      pinnedToday={today}
    >
      <MonthsStore>
        <SnackbarProvider>{node}</SnackbarProvider>
      </MonthsStore>
    </LocalStoreProvider>,
  );

function render(d: Review) {
  return inStore(<CheckInScreen data={d} />);
}

it("rejects repeated Terminer during the same write and lets a failed week retry", async () => {
  render(data());
  vi.stubGlobal("window", { location: { origin: "https://pocket.test" } });
  try {
    actions.run
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(undefined);
    actions.finish();
    actions.finish();
    expect(actions.run).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(actions.leave).not.toHaveBeenCalled();
    actions.finish();
    await Promise.resolve();
    expect(actions.run).toHaveBeenCalledTimes(2);
    expect(actions.leave).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});

describe("the check-in on the browser's store (local-first plan, Task WM1)", () => {
  it("shows the loading state until the store is open", () => {
    const html = inStore(<CheckInRoute />);
    expect(html).toContain('data-skeleton=""');
    expect(html).toContain("Chargement…");
    expect(html).not.toContain("Cette semaine");
  });
});

describe("CheckInScreen, the example week", () => {
  const html = render(data());
  const seen = text(html);

  it("the title, the week and the four sections as h2", () => {
    expect(html).toMatch(/<h1[^>]*>Le point de la semaine<\/h1>/);
    expect(seen).toContain("Semaine du 7 déc.");
    const h2 = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) =>
      text(m[1] ?? "").trim(),
    );
    expect(h2).toEqual([
      "Cette semaine",
      "Hors plan à ranger",
      "La semaine prochaine",
      "Solde du compte courant",
    ]);
  });

  it("Cette semaine: 189,00 €, the range, Courses 34,50 € sur 35 €, the month in one line", () => {
    expect(seen).toContain("189,00 €");
    expect(seen).toContain("dépensés du lundi 7 au dimanche 13 décembre");
    expect(seen).toContain(
      "Cette semaine, 189 euros dépensés, du lundi 7 au dimanche 13 décembre.",
    );
    expect(seen).toContain("Courses");
    expect(seen).toContain("34,50 €");
    expect(seen).toContain("sur 35 €");
    expect(seen).not.toContain("ce mois-ci");
    expect(seen).toContain("Reste à dépenser en décembre");
    expect(seen).toContain("500,45 €");
    expect(seen).toContain("21,75 € par jour jusqu’au 4 janvier");
  });

  it("a short month: Il manque, alone; nothing left or the last day: no pace", () => {
    const monthOf = (forecast: number, perDay: number) =>
      text(
        render(
          data({
            monthReminder: { ...review.monthReminder, forecast, perDay },
          }),
        ),
      );
    const short = monthOf(-5215, 0);
    expect(short).toContain("Il manque 52,15 € en décembre");
    expect(short).not.toContain("Reste à dépenser");
    expect(short).not.toContain("par jour");
    expect(monthOf(0, 0)).toContain("Reste à dépenser en décembre");
    expect(monthOf(0, 0)).not.toContain("par jour");
    expect(monthOf(50045, 50045)).not.toContain("par jour");
  });

  it("Hors plan à ranger: each row with its chips as a toolbar, then Autre…", () => {
    expect(seen).toContain("Donne-leur une ligne si tu veux.");
    expect(seen).toContain("Pharmacie");
    expect(seen).toContain("Mercredi 9 décembre");
    expect(seen).toContain("7,40 €");
    expect(seen).toContain("Boulangerie");
    expect(seen).toContain("Samedi 12 décembre, Espèces");
    const toolbars = [...html.matchAll(/role="toolbar"/g)];
    expect(toolbars).toHaveLength(2);
    expect(html).toContain('aria-label="Ranger dans"');
    expect(seen).toMatch(/Courses Sorties Autre…/);
    // The row's one focus stop says it all (its link's name).
    expect(html.replace(/[\u00a0\u202f]/g, " ")).toContain(
      'aria-label="Pharmacie, 7 euros 40, mercredi 9 décembre, hors plan. Ranger dans : Courses, Sorties, Autre."',
    );
  });

  it("La semaine prochaine: Netflix and Prêt étudiant, automatic, le 15", () => {
    expect(seen).toContain("Netflix");
    expect(seen).toContain("13,49 €");
    expect(seen).toContain("Prêt étudiant");
    expect(seen).toContain("95 €");
    expect(seen).toContain("Le 15, automatique");
  });

  it("the balance: Pocket's 1 395,16 €, the bank's field, C’est le bon, Terminer", () => {
    expect(seen).toContain("Solde dans Pocket");
    expect(seen).toContain("1 395,16 €");
    expect(seen).toContain("Solde affiché par ta banque");
    expect(seen).toContain("C’est le bon");
    expect(seen).toContain("Terminer");
    expect(seen).not.toContain("Fermer Fait");
  });
});

describe("CheckInScreen, states", () => {
  it("the balance ends on the right edge; C’est le bon sits beside Corriger (WX12)", () => {
    const html = render(data({}));
    expect(html.match(/<p[^>]*>Solde dans Pocket/)?.[0]).not.toContain(
      "justify-start",
    );
    expect(html.match(/<form[^>]*>[\s\S]*?<\/form>/)?.[0]).toContain(
      "C’est le bon",
    );
  });

  it("nothing spent, no weekly lines, nothing to tidy, nothing due", () => {
    const seen = text(
      render(
        data({ spent: 0, weeklyLines: [], unplanned: [], dueNextWeek: [] }),
      ),
    );
    expect(seen).toContain("Rien dépensé cette semaine.");
    expect(seen).not.toContain("189,00");
    expect(seen).not.toContain("34,50");
    expect(seen).toContain("Rien à ranger cette semaine.");
    expect(seen).not.toContain("Donne-leur une ligne");
    expect(seen).toContain("Rien de prévu la semaine prochaine.");
  });

  it("already done: Fait dimanche à 19:05 under the title, Fermer", () => {
    const seen = text(render(data({ doneAt: "2026-12-13T18:05:00.000Z" })));
    expect(seen).toContain("Fait dimanche à 19:05");
    expect(seen).not.toContain("Terminer");
    expect(seen).toContain("Fermer");
  });

  it("a straddling week, the first week, a late change, a month that ended", () => {
    const seen = text(
      render(
        data(
          {
            straddle: [
              { month: "2026-12", start: "2027-01-01", end: "2027-01-04" },
              { month: "2027-01", start: "2027-01-05", end: "2027-01-07" },
            ],
            firstWeek: "2026-12-09",
            lateChanges: [
              { fromMonth: "2026-11", intoMonth: "2026-12", amount: -1200 },
            ],
          },
          { monthEnded: "2026-11" as MonthKey },
        ),
      ),
    );
    expect(seen).toContain(
      "Du 1er au 4 janvier en décembre, du 5 au 7 en janvier.",
    );
    expect(seen).toContain("Depuis tes premiers pas, mercredi 9.");
    expect(seen).toContain(
      "Novembre modifié après clôture : −12 € reportés sur décembre.",
    );
    expect(seen).toContain("Novembre est terminé.");
    expect(seen).toContain("Clôturer novembre");
  });

  it("no default account: no balance step", () => {
    const html = render(data({ balanceCheck: null }));
    expect(text(html)).not.toContain("Solde dans Pocket");
    expect(html).not.toContain("Solde du compte courant");
  });
});
