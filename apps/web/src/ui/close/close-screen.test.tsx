import {
  type Cents,
  closePreview,
  type Id,
  type IsoDate,
  type MonthClose,
  type MonthKey,
  type PendingTransfer,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LocalStoreProvider } from "@/local";
import { SnackbarProvider } from "@/ui/system/snackbar";
import {
  inputOf,
  NOV,
  worldWithNovembre,
} from "../../../../../packages/shared/src/engine/close.testkit";
import {
  CloseBlocked,
  ClosedSummary,
  CloseRoute,
  CloseScreen,
  closeFirstProps,
} from "./close-screen";
import type { CloseData, ClosePot } from "./close-view";
import { MonthsStore } from "./months-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
}));

const today = "2026-12-05" as IsoDate;
const voyage: ClosePot = {
  id: exampleIds.pots.voyage as Id,
  name: "Voyage",
  balance: 167360 as Cents,
  available: 167360 as Cents,
  targetAmount: 300000 as Cents,
};
/** Plain spaces, and no text-node markers (MoneyInText cuts text around its amounts). */
const plain = (html: string) =>
  html.replace(/[  ]/g, " ").replaceAll("<!-- -->", "");

function openData(
  resolved: boolean,
  pots: ClosePot[] = [voyage],
): Extract<CloseData, { kind: "open" }> {
  const preview = {
    ...closePreview(
      inputOf(worldWithNovembre({ reopened: true }), NOV),
      resolved
        ? [
            {
              lineId: exampleIds.lines.electricite,
              resolution: "validated",
              amount: 7120 as Cents,
            },
          ]
        : [],
    ),
    closeFirst: null,
    // As on 5 December: the leftover's transfer isn't made yet.
    alreadySent: null,
  };
  return {
    kind: "open",
    month: NOV,
    today,
    lines: exampleWorld.lines,
    pots,
    lastPotId: null,
    preview,
    firstMonth: false,
    rules: exampleWorld.rules,
    calendar: exampleWorld,
    groups: exampleWorld.groups,
    accounts: [],
    defaultAccountId: null,
    overrides: [],
  };
}

const render = (node: React.ReactNode) =>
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

describe("the close on the browser's store (local-first plan, Task WM1)", () => {
  it("shows the loading state until the store is open", () => {
    const html = render(<CloseRoute month={NOV} />);
    expect(html).toContain("Calcul du mois…");
    expect(html).not.toContain("<h1");
  });
});

describe("closing novembre on the web (month-close.md § Web layout)", () => {
  it("Électricité still to validate: step 1 first, three steps", () => {
    const html = render(<CloseScreen data={openData(false)} />);
    expect(html).toContain("<h1");
    expect(html).toContain("Clôture de novembre");
    expect(html).toContain("5 nov. → 4 déc.");
    expect(html).toContain("Étape 1 sur 3 : </span>Toujours à valider");
    // One sentence, what closing does to them (C5); no second line under Continuer.
    expect(html).toContain(
      "Pas encore confirmé. Si tu clôtures sans le valider, il compte pour 0 €.",
    );
    expect(html).not.toContain("Ces éléments comptent encore");
    expect(html).not.toContain("ne sera pas compté");
    expect(html).toContain("Électricité");
    expect(html).toContain("Pas ce mois-ci");
    expect(html).toContain("Étape 3 sur 3 : </span>Reste du mois");
  });

  it("step 2 keeps the item left à valider as a row of its kind: Pas ce mois-ci, 0 €, 68 € d’habitude (C3)", () => {
    const html = render(<CloseScreen data={openData(false)} />);
    expect(html).toMatch(
      /Électricité<\/a><\/th><td[^>]*>0,00 €<\/td><td[^>]*>(<[^>]*>)*prévu (<[^>]*>)*0 €/,
    );
    expect(html).toMatch(
      /Pas ce mois-ci · <span class="text-pencil"><span class="num-pencil">68 €<\/span> d’habitude/,
    );
  });

  it("the table ends with its equation on the Réel column, read as one list (C3)", () => {
    const html = render(<CloseScreen data={openData(true)} />);
    const equation = html.slice(html.indexOf('<tbody aria-hidden="true"'));
    for (const [label, amount] of [
      ["Revenus", "2 580,00 €"],
      ["Dépenses à date fixe", "− 1 191,68 €"],
      ["Dépenses au fil du mois", "− 390,70 €"],
      ["Épargne", "− 329,17 €"],
      ["Hors plan", "− 512,05 €"],
      ["Reporté sur décembre", "− 30,00 €"],
    ]) {
      expect(equation).toMatch(
        new RegExp(
          `>${label}</td><td[^>]*text-amount-body[^>]*>${amount}</td>`,
        ),
      );
    }
    // The result after a rule (outlineVariant), weight 600.
    expect(equation).toMatch(
      /<tr class="[^"]*border-outline-variant[^"]*"><td[^>]*font-semibold[^>]*>Reste du mois<\/td><td[^>]*font-semibold[^>]*>126,40 €<\/td>/,
    );
    expect(html).toContain(
      '<p class="sr-only">Revenus 2580 euros, moins dépenses à date fixe 1191 euros 68, moins dépenses au fil du mois 390 euros 70, moins épargne 329 euros 17, moins hors plan 512 euros 05, moins reporté sur décembre 30 euros, reste du mois 126 euros 40.</p>',
    );
    // Hors plan reads like the kinds: rien de prévu in the Prévu column.
    expect(html).toMatch(/text-pencil">rien de prévu<\/span>/);
  });

  it("step 3 says Reste du mois once: the step's heading is the figure's label (C7)", () => {
    const html = render(<CloseScreen data={openData(true)} />);
    const step3 = html.slice(html.indexOf('id="close-leftover"') - 200);
    expect(step3).toMatch(
      /<h2 id="close-leftover"[^>]*class="[^"]*text-label-large[^"]*"[^>]*><span class="sr-only">Étape 2 sur 2 : <\/span>Reste du mois<\/h2>/,
    );
    expect(step3.match(/>Reste du mois</g)).toHaveLength(1);
    expect(step3).toMatch(/text-amount-display[^>]*>126,40 €/);
  });

  it("validated: two steps, the table, the leftover and its explanation, no option chosen", () => {
    const html = render(<CloseScreen data={openData(true)} />);
    expect(html).not.toContain("Toujours à valider");
    expect(html).toContain("Étape 1 sur 2 : </span>Lignes");
    for (const header of ["Ligne", "Réel", "Prévu", "Différence"]) {
      expect(html).toContain(`<th scope="col"`);
      expect(html).toContain(`>${header}</th>`);
    }
    expect(html).toContain("126,40 €");
    expect(html).toContain("Reste du mois de novembre : 126 euros 40.");
    expect(html).toContain(
      "156,40 € restaient le 4 décembre, moins 30 € reportés sur Cadeaux.",
    );
    expect(html).toContain("Que faire des 126,40 € ?");
    expect(html).toContain('role="radiogroup"');
    expect(html).not.toMatch(/<input[^>]*checked=""/);
    expect(html).toContain("Clôturer novembre");
  });

  it("compact uses the Android steps: one at a time, Continuer, the step in the header", () => {
    const html = render(<CloseScreen data={openData(false)} />);
    // Step 1 shows; the two others wait below medium, and show from medium.
    const sections = [...html.matchAll(/<section[^>]*class="([^"]*)"/g)].map(
      (m) => m[1] ?? "",
    );
    expect(sections).toHaveLength(3);
    expect(sections[0]).toMatch(/(^| )flex( |$)/);
    for (const later of sections.slice(1)) {
      expect(later).toMatch(/(^| )hidden( |$)/);
      expect(later).toContain("medium:flex");
    }
    // Continuer ends every step but the last, compact only.
    const next = [
      ...html.matchAll(
        /<button[^>]*class="([^"]*)"[^>]*>(?:<[^>]*>)*Continuer/g,
      ),
    ];
    expect(next).toHaveLength(2);
    for (const button of next) expect(button[1]).toContain("medium:hidden");
    // The step indicator under the title, compact only (spoken in each h2).
    expect(html).toMatch(
      /<p[^>]*aria-hidden="true"[^>]*class="[^"]*medium:hidden[^"]*"[^>]*>Étape 1 sur 3<\/p>/,
    );
    // No back arrow on the first step.
    expect(html).not.toContain('aria-label="Retour"');
  });

  it("no pots: Mettre dans une poche disabled, Crée d’abord une poche, Créer une poche", () => {
    const html = render(<CloseScreen data={openData(true, [])} />);
    expect(html).toMatch(/<input[^>]*disabled=""[^>]*value="pot"/);
    expect(html).toContain("Crée d’abord une poche");
    expect(html).toContain("Créer une poche");
  });

  it("first month: Inclut ce qui s’est passé avant Pocket.", () => {
    const html = render(
      <CloseScreen data={{ ...openData(true), firstMonth: true }} />,
    );
    expect(html).toContain("Inclut ce qui s’est passé avant Pocket.");
  });

  it("an earlier month open: Clôture d’abord octobre. with Clôturer octobre", () => {
    const html = render(<CloseBlocked {...closeFirstProps(NOV, "2026-10")} />);
    expect(html).toContain("Clôture d’abord octobre.");
    expect(html).toMatch(/href="\/close\/2026-10"[^>]*>.*Clôturer octobre/);
  });
});

describe("a closed month's summary (month-close.md § Closed month summary)", () => {
  const close = exampleWorld.closes.find((c) => c.month === NOV) as MonthClose;
  const data = (
    latestClosed: MonthKey,
  ): Extract<CloseData, { kind: "closed" }> => ({
    kind: "closed",
    month: NOV,
    today: "2026-12-10" as IsoDate,
    lines: exampleWorld.lines,
    pots: [voyage],
    close,
    lateChange: -1200,
    transfers: [],
    accounts: [],
    calendar: exampleWorld,
    latestClosed,
  });

  it("reveals the mark only for this successful local close", () => {
    const summary = (confirmedId?: Id) =>
      render(
        <ClosedSummary data={data(NOV)} confirmedId={confirmedId} />,
      ).match(/<span[^>]*>task_alt<\/span>/)?.[0];
    const current = summary(close.id);
    expect(current).toContain("closedMark");
    expect(current).toContain('aria-hidden="true"');
    expect(summary()).not.toContain("closedMark");
    expect(summary(exampleIds.pots.voyage as Id)).toEqual(summary());
  });

  it("an 18px closed mark, a 48dp late-change link, a compact headlineSmall title (WX9–WX11)", () => {
    const html = render(<ClosedSummary data={data(NOV)} />);
    expect(html.match(/<span[^>]*>task_alt<\/span>/)?.[0]).toContain(
      "--icon-size:1.125rem",
    );
    expect(
      html.match(/<a[^>]*>(?:(?!<\/a>).)*Modifié après clôture/)?.[0],
    ).toContain("touch-target");
    expect(html.match(/<h1[^>]*>/)?.[0]).toMatch(
      /text-headline-small.*medium:text-headline-large/,
    );
  });

  it("Novembre, Clôturé le …, Modifié après clôture : −12 €, Mis dans la poche Voyage, the table", () => {
    const html = render(<ClosedSummary data={data(NOV)} />);
    expect(html).toMatch(/<h1[^>]*>Novembre/);
    expect(html).toContain("Clôturé le ");
    expect(html).toContain("Modifié après clôture : −12 €");
    expect(html).toContain("Mis dans la poche Voyage");
    expect(html).toContain("126,40 €");
    expect(html).toContain(">Différence</th>");
    // The equation ends the summary's table too.
    expect(html).toMatch(/>Reste du mois<\/td><td[^>]*>126,40 €<\/td>/);
    expect(html).toContain('aria-label="Plus d’actions pour novembre"');
    // The late change opens Activity on what changed (wave 5d, decision 1).
    expect(html).toContain('href="/activity?month=2026-11&amp;afterClose=1"');
  });

  it("the summary leads with step 3's block: Reste du mois in amount.display, then where it went (C1)", () => {
    const html = render(<ClosedSummary data={data(NOV)} />);
    expect(html).toMatch(
      /<span aria-hidden="true" class="text-label-large text-on-surface-variant">Reste du mois<\/span><span aria-hidden="true" class="text-amount-display num-ink text-ink">126,40 €<\/span><span class="sr-only">Reste du mois de novembre : 126 euros 40.<\/span><\/p><p class="text-body-medium text-on-surface-variant">Mis dans la poche Voyage<\/p>/,
    );
    expect(html).not.toContain("text-amount-title");
  });

  it("compact: Android's stacked rows, prévu 68 € then the words, no columns (C4, Close line row)", () => {
    const html = render(<ClosedSummary data={data(NOV)} />);
    // Below 600 px the table, its row groups and rows stack; no headers.
    expect(html).toMatch(/<table[^>]*class="[^"]*max-medium:block/);
    expect(html).toMatch(/<thead class="max-medium:hidden">/);
    expect(html).toMatch(
      /<tr class="[^"]*max-medium:flex[^"]*max-medium:flex-wrap/,
    );
    // Électricité: its name and real amount, then prévu 68 € +3,20 € and
    // the words on a line of their own, compact only.
    expect(html).toMatch(
      /Électricité<\/a>(?:(?!<\/th>)[\s\S])*<\/th><td[^>]*>71,20 €<\/td><td class="[^"]*max-medium:basis-full[^"]*">(<[^>]*>)*prévu (<[^>]*>)*68 €(.(?!<\/td>))*<span class="[^"]*medium:hidden[^"]*">(<[^>]*>)*3,20 € de plus que prévu/,
    );
    // From medium, the words in their own column.
    expect(html).toMatch(
      /<th scope="col" class="[^"]*max-medium:hidden[^"]*">Différence<\/th>/,
    );
    expect(html).toMatch(
      /<td class="[^"]*max-medium:hidden[^"]*">(<[^>]*>)*3,20 € de plus que prévu/,
    );
    // Hors plan: rien de prévu · 6 dépenses under its name, compact.
    expect(html).toMatch(
      /rien de prévu<\/span><span class="[^"]*medium:hidden[^"]*"> · 6 dépenses<\/span>/,
    );
  });

  it("a line over its plan: Home's `+3,20 €` tag, the words in ink (round 2, item 7)", () => {
    const html = render(<ClosedSummary data={data(NOV)} />);
    // Compact: after prévu 68 €; from medium under the name, so Prévu keeps
    // one figure (audit question 4); hidden from screen readers.
    expect(html).toMatch(
      /68 €<\/span><span aria-hidden="true" class="medium:hidden"><span class="[^"]*text-over[^"]*"[^>]*>\+3,20 €/,
    );
    expect(html).toMatch(
      /Électricité<\/a><span aria-hidden="true" class="[^"]*max-medium:hidden[^"]*"><span class="[^"]*text-over[^"]*"[^>]*>\+3,20 €/,
    );
    expect(html).toMatch(
      /<td class="[^"]*text-over[^"]*max-medium:hidden[^"]*">(<[^>]*>)*3,20 € de plus que prévu/,
    );
    expect(html).toMatch(
      /<td class="[^"]*text-on-surface-variant[^"]*max-medium:hidden[^"]*">(<[^>]*>)*8,70 € de moins que prévu/,
    );
  });

  it("its transfer ignored: the choice stays and the note says where the money stayed (round 2, item 9)", () => {
    const reste = exampleWorld.pendingTransfers.find(
      (p) => p.kind === "leftoverToPot",
    ) as PendingTransfer;
    const ignored: PendingTransfer = {
      ...reste,
      doneAt: null,
      transferTransactionId: null,
      deletedAt: "2026-12-08T10:00:00.000Z",
    };
    const html = render(
      <ClosedSummary
        data={{
          ...data(NOV),
          transfers: [ignored],
          accounts: exampleWorld.accounts,
        }}
      />,
    );
    expect(html).toContain("Mis dans la poche Voyage</p>");
    expect(html).toMatch(
      /<p class="text-body-small text-on-surface-variant">Mis dans la poche Voyage, virement ignoré : l’argent est resté sur le compte courant\.<\/p>/,
    );
    expect(html).toContain("126,40 €");
    // Waiting, not ignored: no note.
    const waiting = render(
      <ClosedSummary
        data={{
          ...data(NOV),
          transfers: [{ ...ignored, deletedAt: null }],
          accounts: exampleWorld.accounts,
        }}
      />,
    );
    expect(waiting).not.toContain("virement ignoré");
  });
});
