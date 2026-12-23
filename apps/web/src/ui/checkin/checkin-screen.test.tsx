// Point de la semaine as locked (weekly-check-in.md § As locked;
// prototypes/cloture-point): the example week on Sunday evening, drawn to
// static markup. The drop, the count and the stroke are e2e's.
import type { Id, IsoDate } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { logAutomaticForTest, TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LocalStoreProvider } from "@/local";
import { MonthsStore } from "@/ui/close/months-store";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { CheckInRoute, CheckInScreen } from "./checkin-screen";
import { type CheckInData, checkInDataOf } from "./checkin-view";

vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("redirect");
  },
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  usePathname: () => "/check-in",
}));

type Review = Extract<CheckInData, { kind: "review" }>;
const today = "2026-12-13" as IsoDate;
const store = new TestStore(W, today);
logAutomaticForTest(store, today);
const week = checkInDataOf(store.state, {
  today,
  now: new Date("2026-12-13T18:00:00.000Z"),
}) as Review;

const plain = (html: string) =>
  html.replace(/[  ]/g, " ").replaceAll("<!-- -->", "");

const inStore = (node: React.ReactNode) =>
  plain(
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
    ),
  );

describe("the check-in on the browser's store (local-first plan, Task WM1)", () => {
  it("shows the loading state until the store is open", () => {
    const html = inStore(<CheckInRoute />);
    expect(html).toContain('data-skeleton=""');
    expect(html).toContain("Chargement…");
  });
});

describe("Point de la semaine, the example week", () => {
  const html = inStore(<CheckInScreen data={week} />);

  it("× and the week; no dock on a phone; no Terminer", () => {
    expect(html).toMatch(/<h1[^>]*>Point de la semaine<\/h1>/);
    expect(html).toContain("Du 7 au 13 décembre");
    expect(html).toContain('aria-label="Fermer"');
    expect(html).toContain("data-plan-detail");
    expect(html).not.toContain("Terminer");
  });

  it("Pharmacie in front, Compte courant behind by name", () => {
    expect(html).toMatch(/obj-slip-behind[^>]*>Compte courant</);
    // Its name opens the operation.
    expect(html).toMatch(
      new RegExp(
        `<h2[^>]*data-slip-title[^>]*><a[^>]*href="/activity\\?month=2026-12&amp;tx=${X.transactions.pharmacie}"[^>]*>Pharmacie</a></h2>`,
      ),
    );
    expect(html).toContain("Mercredi 9, pas dans ton plan");
    expect(html).toContain('role="group" aria-label="Ranger dans"');
    expect(html).toMatch(
      /Courses<span class="sr-only">, <\/span><\/span><small[^>]*>reste 90,70 €</,
    );
    expect(html).toMatch(
      /Sorties<span class="sr-only">, <\/span><\/span><small[^>]*>dépassé</,
    );
    expect(html).toContain(">Laisser hors plan<");
    // The last tile, when no line fits.
    const tiles = html.match(/<button[^>]*class="cl-tile[^>]*>.*?<\/button>/g);
    expect(tiles?.at(-1)).toContain("Nouvelle ligne");
    expect(tiles?.at(-1)).toContain('aria-haspopup="dialog"');
  });

  it("what it names opens it: a purchase its operation, a line its month's operations", () => {
    const list = html.slice(html.indexOf("Tes achats"));
    const rows = [
      ...list.matchAll(/<a[^>]*href="\/activity\?month=(\S+?)&amp;tx=(\S+?)"/g),
    ];
    const bought = week.point.days.flatMap((d) => d.transactionIds);
    expect(rows.map((m) => m[2])).toEqual(bought);
    expect(new Set(rows.map((m) => m[1]))).toEqual(new Set(["2026-12"]));
    const bar = html.slice(html.indexOf("Budget de la semaine"));
    expect(bar).toMatch(/<button[^>]*>(<[^>]*>)*Opérations</);
  });

  it("the pocket: the week's figure, seven days as a slider, the yellow key, the pace", () => {
    expect(html).toContain("Dépensé cette semaine");
    expect(html).toMatch(
      /role="slider" tabindex="0" aria-label="Jour" aria-valuemin="0" aria-valuemax="7" aria-valuenow="7" aria-valuetext="toute la semaine, 172,30 €"/,
    );
    expect(html.match(/class="cl-day"/g)).toHaveLength(7);
    expect(html).toContain("7,40 € à ranger");
    expect(html).toContain("reste à dépenser");
    expect(html).toContain("par jour");
  });

  it("under it: Budget de la semaine, Tes achats, La semaine prochaine", () => {
    expect(html).toContain("Budget de la semaine");
    expect(html).toContain("reste 13 €");
    expect(html).toContain("Tes achats");
    expect(html).toContain("La semaine prochaine");
    expect(html.replace(/<[^>]+>/g, "")).toContain(
      "Il restera 1 357,87 € sur ton compte courant.",
    );
  });
});

describe("Point de la semaine, the balance and once done", () => {
  it("the balance slip: Ta banque affiche ce solde ?, Oui, Non, corriger, Plus tard", () => {
    const html = inStore(
      <CheckInScreen
        data={{
          ...week,
          point: {
            ...week.point,
            slips: week.point.slips.filter((s) => s.kind === "balance"),
          },
        }}
      />,
    );
    expect(html).toMatch(
      /data-slip-title[^>]*>Ta banque affiche ce solde ?\?<\/h2>/,
    );
    expect(html).toContain("Compte courant, dans Pocket");
    expect(html).toContain(">Oui<");
    expect(html).toContain(">Non, corriger<");
    expect(html).toContain(">Plus tard<");
  });

  it("done: Fait dimanche à 19 h 05, a back arrow, the pocket closed", () => {
    const html = inStore(
      <CheckInScreen
        data={{
          ...week,
          review: { ...week.review, doneAt: "2026-12-13T18:05:00.000Z" },
          point: { ...week.point, slips: [] },
        }}
      />,
    );
    expect(html).toContain("Fait dimanche à 19 h 05");
    expect(html).toContain('aria-label="Retour"');
    expect(html).toMatch(/class="cl-pk[^"]*" data-shut="done"/);
    expect(html).not.toContain("data-slip-front");
  });
});
