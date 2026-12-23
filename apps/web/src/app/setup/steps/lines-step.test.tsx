import {
  type Cents,
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { buildPlanView, planContext } from "@/ui/plan/plan-view";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { SnackbarProvider } from "@/ui/system/snackbar";
import {
  LinesStep,
  marginStrip,
  SetupLineEditor,
  setupBar,
  stepGroups,
} from "./lines-step";

vi.mock("next/navigation", () => ({
  usePathname: () => "/setup/lines",
  useRouter: () => ({ push() {}, replace() {}, refresh() {} }),
}));

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("step 5's pinned margin (setup.md § Step 5, audit S4)", () => {
  it("the margin in pencil: _Marge prévue pour un mois complet 582,35 €_", () => {
    const strip = marginStrip(58235 as Cents);
    expect(strip).toEqual({
      label: "Marge prévue pour un mois complet",
      amount: 58235,
    });
  });

  it("below zero in words, never a minus on money", () => {
    const strip = marginStrip(-31100 as Cents);
    expect(strip.amount).toBeUndefined();
    expect(plain(strip.sentence ?? "")).toBe(
      "311 € de plus que les revenus prévus",
    );
    // Spoken with the amount's _prévus_ (decided between waves, point 5).
    expect(plain(strip.spoken ?? "")).toBe(
      "Marge prévue pour un mois complet : 311 euros prévus de plus que les revenus prévus.",
    );
    const html = plain(
      renderToStaticMarkup(<ResultStrip {...strip} kind="planned" />),
    );
    expect(html).toContain("Marge prévue pour un mois complet");
    expect(html).not.toContain("−");
  });
});

// setup.md § Step 5 draws the groups with no band headings (Revenus,
// Logement, Courses…): the owner's order (sortOrder), so a group doesn't
// jump to another band's place when its first line is saved.
describe("step 5's groups, in the owner's order", () => {
  const DEC = "2026-12" as MonthKey;
  const view = (lines: Line[]) =>
    buildPlanView({
      month: DEC,
      current: DEC,
      ctx: planContext({
        rules: exampleWorld.rules,
        groups: exampleWorld.groups,
        lines,
        overrides: [],
        accounts: exampleWorld.accounts,
      }),
      showNotStarted: true,
      showOffMonth: true,
    });
  const owner = [...exampleWorld.groups]
    .filter((g) => g.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((g) => g.name);
  const names = (lines: Line[]) =>
    stepGroups(view(lines)).map(({ group }) => group.name);

  it("lists every group by sortOrder, not by band", () => {
    const lines = exampleWorld.lines.filter(
      (l) => l.id !== exampleIds.lines.ordinateur,
    );
    expect(names(lines)).toEqual(owner);
    // The bands order them otherwise: the test means something.
    expect(view(lines).groups.map(({ group }) => group.name)).not.toEqual(
      owner,
    );
  });

  it("a group keeps its place when its first line is saved", () => {
    expect(names([])).toEqual(owner);
  });
});

// WP-10 (RC16): step 5 reuses Plan's locked parts, the editor's locked
// branch (amount first, _Enregistrer et ajouter_ in its tray) and Plan's bars.
describe("step 5 on Plan's locked parts", () => {
  const TODAY = "2026-12-10" as IsoDate;
  const DEC = "2026-12" as MonthKey;
  const local = new TestStore(exampleWorld, TODAY);
  const input = monthInputFor(local.state, DEC);
  const data = {
    today: TODAY,
    current: DEC,
    rules: exampleWorld.rules,
    accounts: [],
    pots: [],
    groups: exampleWorld.groups.filter((g) => g.archivedAt === null),
    lines: input.lines,
    overrides: [],
    defaultAccountId: null,
    input,
  };
  const wrap = (node: React.ReactNode) =>
    plain(
      renderToStaticMarkup(
        <SnackbarProvider>
          <WithLocalStore>{node}</WithLocalStore>
        </SnackbarProvider>,
      ),
    );
  const group = data.groups.find((g) => g.name === "Logement");
  if (!group) throw new Error("no Logement");

  it("a new line opens the locked editor: amount first, no switch", () => {
    const html = wrap(
      <SetupLineEditor
        {...data}
        editing={{ kind: "new", group, round: 0 }}
        onClose={() => {}}
        onSaved={() => {}}
        onRemove={() => {}}
      />,
    );
    expect(html.indexOf(">Montant<")).toBeGreaterThan(-1);
    expect(html.indexOf(">Montant<")).toBeLessThan(html.indexOf(">Nom<"));
    expect(html).not.toContain('role="switch"');
    expect(html).toContain("obj-tray");
    expect(html).not.toContain(">Supprimer<");
    expect(html).toContain(">Enregistrer et ajouter<");
    expect(html).toContain(">Ajouter au plan<");
    // The dialog holds the title: no pane header (Retour au plan).
    expect(html).not.toContain("Retour au plan");
  });

  it("an existing line opens it too, with a way out before any change", () => {
    const loyer = input.lines.find((l) => l.name === "Loyer") as Line;
    const html = wrap(
      <SetupLineEditor
        {...data}
        editing={{ kind: "line", line: loyer }}
        onClose={() => {}}
        onSaved={() => {}}
        onRemove={() => {}}
      />,
    );
    // SY-34: a line added by mistake goes from its own sheet.
    expect(html).toContain(">Supprimer<");
    expect(html).not.toContain('role="switch"');
    expect(html).toContain(">Annuler<");
    expect(html).not.toContain(">Enregistrer et ajouter<");
    // setup.md § Step 5: the step never leads out of setup.
    expect(html).not.toContain("Voir tous les abonnements");
  });

  it("lists the lines as Plan's bars, the yearly ones with their month", () => {
    const html = wrap(<LinesStep {...data} />);
    expect(html).toContain("plan-bar");
    expect(html).toMatch(/plan-bar[^>]*>[\s\S]*?Loyer/);
    expect(html).toContain("en juillet");
  });
});

// setup.md § Step 5: a line that starts in a later month says when (the old
// LineRow's _dès mars_), not an outlined bar with an empty hint.
describe("step 5's bar for a line not started yet", () => {
  const DEC = "2026-12" as MonthKey;
  const loyer = exampleWorld.lines.find((l) => l.name === "Loyer") as Line;
  const row = (line: Line) => {
    const view = buildPlanView({
      month: DEC,
      current: DEC,
      ctx: planContext({
        rules: exampleWorld.rules,
        groups: exampleWorld.groups,
        lines: [line],
        overrides: [],
        accounts: exampleWorld.accounts,
      }),
      showNotStarted: true,
      showOffMonth: true,
    });
    const found = view.groups.flatMap((g) => g.rows)[0];
    if (!found) throw new Error("no row");
    return found;
  };

  it("a monthly line from March: _dès mars_, spoken too", () => {
    const bar = setupBar(
      row({ ...loyer, startMonth: "2027-03" as MonthKey }),
      undefined,
      DEC,
    );
    expect(bar.outline).toBe(true);
    expect(bar.hint).toBe("dès mars");
    expect(plain(bar.spoken)).toContain("dès mars");
  });

  it("a one-off in March: _en mars_", () => {
    const bar = setupBar(
      row({
        ...loyer,
        frequency: "once",
        startMonth: "2027-03" as MonthKey,
        anchorMonth: "2027-03" as MonthKey,
      }),
      undefined,
      DEC,
    );
    expect(bar.hint).toBe("en mars");
  });
});
