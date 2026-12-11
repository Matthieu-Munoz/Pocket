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
import { SnackbarProvider } from "@/ui/system/snackbar";
import {
  inputOf,
  NOV,
  worldWithNovembre,
} from "../../../../../packages/shared/src/engine/close.testkit";
import {
  CloseBlocked,
  ClosedSummary,
  CloseScreen,
  closeFirstProps,
} from "./close-screen";
import type { ClosePot } from "./close-view";
import type { CloseData } from "./load-close";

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
const plain = (html: string) => html.replace(/[  ]/g, " ");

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
    preview,
    firstMonth: false,
    rules: exampleWorld.rules,
    groups: exampleWorld.groups,
    accounts: [],
    defaultAccountId: null,
  };
}

const render = (node: React.ReactNode) =>
  plain(renderToStaticMarkup(<SnackbarProvider>{node}</SnackbarProvider>));

describe("closing novembre on the web (month-close.md § Web layout)", () => {
  it("Électricité still to validate: step 1 first, three steps", () => {
    const html = render(<CloseScreen data={openData(false)} />);
    expect(html).toContain("<h1");
    expect(html).toContain("Clôture de novembre");
    expect(html).toContain("5 nov. → 4 déc.");
    expect(html).toContain("Étape 1 sur 3 : </span>Toujours à valider");
    expect(html).toContain("Ces éléments comptent encore au montant prévu.");
    expect(html).toContain("Électricité");
    expect(html).toContain("Pas ce mois-ci");
    expect(html).toContain("Étape 3 sur 3 : </span>Reste du mois");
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
    latestClosed,
  });

  it("Novembre, Clôturé le …, Modifié après clôture : −12 €, Mis dans la poche Voyage, the table", () => {
    const html = render(<ClosedSummary data={data(NOV)} />);
    expect(html).toMatch(/<h1[^>]*>Novembre/);
    expect(html).toContain("Clôturé le ");
    expect(html).toContain("Modifié après clôture : −12 €");
    expect(html).toContain("Mis dans la poche Voyage");
    expect(html).toContain("126,40 €");
    expect(html).toContain(">Différence</th>");
    expect(html).toContain('aria-label="Plus d’actions pour novembre"');
    // The late change opens Activity on what changed (wave 5d, decision 1).
    expect(html).toContain('href="/activity?month=2026-11&amp;afterClose=1"');
  });

  it("compact: the difference under the line's name, no Différence column (Close line row)", () => {
    const html = render(<ClosedSummary data={data(NOV)} />);
    expect(html).toMatch(
      /<th scope="col" class="[^"]*max-medium:hidden[^"]*">Différence<\/th>/,
    );
    // Under Électricité's name, compact only; its own column from medium.
    expect(html).toMatch(
      /Électricité<\/a><span class="[^"]*medium:hidden[^"]*">(<[^>]*>)*3,20 € de plus que prévu/,
    );
    expect(html).toMatch(
      /<td class="[^"]*max-medium:hidden[^"]*">(<[^>]*>)*3,20 € de plus que prévu/,
    );
  });

  it("a line over its plan: Home's `+3,20 €` tag after the planned figure, the words in ink (round 2, item 7)", () => {
    const html = render(<ClosedSummary data={data(NOV)} />);
    // In the Prévu column, after 68 €; hidden from screen readers.
    expect(html).toMatch(
      /68 €<\/span><span aria-hidden="true"><span class="[^"]*text-over[^"]*"[^>]*>\+3,20 €/,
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
