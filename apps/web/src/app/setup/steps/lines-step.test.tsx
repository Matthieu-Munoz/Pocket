import {
  type Cents,
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
  USUAL_LINES,
  type UsualLine,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { LinesStep, SetupLineEditor } from "./lines-step";
import { UsualForm } from "./usual-sheet";

vi.mock("next/navigation", () => ({
  usePathname: () => "/setup/lines",
  useRouter: () => ({ push() {}, replace() {}, refresh() {} }),
}));

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

// WP-10 (RC16): step 3 reuses Plan's locked parts, the editor's locked
// branch (amount first, _Enregistrer et ajouter_ in its tray) and Plan's bars.
describe("step 3 on Plan's locked parts", () => {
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
    // setup.md § Step 3: the step never leads out of setup.
    expect(html).not.toContain("Voir tous les abonnements");
  });

  it("lists the lines as flat bars, the yearly ones with their month", () => {
    const html = wrap(<LinesStep {...data} />);
    expect(html).toMatch(/obj-bar[^>]*>[\s\S]*?Loyer/);
    expect(html).not.toContain("plan-bar");
    expect(html).toContain("en juillet");
    // One list on one scale: no group has a heading.
    expect(html.slice(0, html.indexOf("<dialog"))).not.toContain("<h2");
  });

  it("offers the usual lines not planned yet, and another one", () => {
    const names = (html: string) =>
      [
        ...html.matchAll(
          /id="(?:habituelle|autre)-[^"]*"[\s\S]*?<\/span>([^<]+)<\/button>/g,
        ),
      ].map((m) => m[1]);
    const none = wrap(
      <LinesStep {...data} lines={[]} input={{ ...input, lines: [] }} />,
    );
    expect(names(none)).toEqual([
      "Salaire",
      "Loyer",
      "Courses",
      "Électricité",
      "Téléphone",
      "Transport",
      "Sorties",
      "Assurance",
      "Épargne",
      "Autre ligne",
    ]);
    expect(none).toContain("Marge prévue pour un mois");
    expect(none).toContain(">—<");
    const some = names(wrap(<LinesStep {...data} />));
    expect(some).not.toContain("Loyer");
    expect(some.at(-1)).toBe("Autre ligne");
  });
});

describe("a usual line's short sheet", () => {
  const month = "2026-12" as MonthKey;
  const sheet = (key: string, line: Line | null = null) => {
    const usual = USUAL_LINES.find((u) => u.key === key) as UsualLine;
    return plain(
      renderToStaticMarkup(
        <SnackbarProvider>
          <WithLocalStore>
            <UsualForm
              usual={usual}
              line={line}
              pots={[]}
              accountId={null}
              groupIds={[]}
              month={month}
              today={"2026-12-10" as IsoDate}
              onSaving={() => {}}
              onSaved={() => {}}
              onRemove={() => {}}
            />
          </WithLocalStore>
        </SnackbarProvider>,
      ),
    );
  };

  it("a bill: its amount, its day with − and +, one button, off while empty", () => {
    const html = sheet("loyer");
    expect(html).toContain("prélevé le 5");
    expect(html).toContain('aria-label="Un jour plus tôt"');
    expect(html).toContain('aria-label="Un jour plus tard"');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
    expect(html).toContain(">Ajouter au plan<");
    expect(html).not.toContain(">Supprimer<");
  });

  it("one spent through the month has no day to choose", () => {
    const html = sheet("courses");
    expect(html).toContain("au fil du mois");
    expect(html).not.toContain("Un jour plus tôt");
  });

  it("reopened: what is stored, Enregistrer and Supprimer", () => {
    const loyer = exampleWorld.lines.find((l) => l.name === "Loyer") as Line;
    const html = sheet("loyer", {
      ...loyer,
      amount: 78000 as Cents,
      dueDay: 1,
    });
    expect(html).toContain('value="780"');
    expect(html).toContain("prélevé le 1er");
    expect(html).toContain(">Enregistrer<");
    expect(html).toContain(">Supprimer<");
    expect(html).not.toContain("Ajouter au plan");
  });
});
