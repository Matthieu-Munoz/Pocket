import {
  TOUR_COPY as C,
  TOUR_LINES,
  TOUR_START,
  type TourState,
} from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ICON_NAMES } from "@/ui/system/icon-names";
import { TourScreen } from "./tour-screen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {} }),
  usePathname: () => "/tour",
}));

const nothing = () => {};
const at = (start: Partial<TourState>, replay = false) =>
  renderToStaticMarkup(
    <TourScreen
      start={{ ...TOUR_START, ...start }}
      replay={replay}
      onSkip={nothing}
      onEnd={nothing}
      onPrepare={nothing}
      onLater={nothing}
      onLeave={nothing}
    />,
  );
const planned = TOUR_LINES.map((l) => l.key);

describe("the tour, gesture by gesture", () => {
  it("opens on the pay to slide in, its name saying what it does", () => {
    const html = at({});
    expect(html).toMatch(/<h1[^>]*>Glisse ta paie dans la poche\./);
    expect(html).toContain(`>${C.paySpoken}</span>`);
    expect(html).toContain('aria-label="Geste 1 sur 5"');
    expect(html).toContain('data-figure="dry"');
    expect(html).toContain(C.example);
    expect(html).not.toContain(C.continue);
    // No gesture to go back to.
    expect(html).not.toContain(`aria-label="${C.back}"`);
  });

  it("asks for the four lines, each a button that names its amount", () => {
    const html = at({ gesture: 1, paid: true, planned: ["loyer"] });
    expect(html).toContain(">Prévoir Courses, 320 euros</span>");
    expect(html).toMatch(
      /aria-disabled="true"[^>]*><span[^>]*>Loyer, 780 euros prévus</,
    );
    expect(html).toContain(`aria-label="${C.back}"`);
  });

  it("shows two lines and Add, then what the expense did", () => {
    const start = { gesture: 2, paid: true, planned } as const;
    expect(at(start)).toContain('data-add-button=""');
    const html = at({ ...start, expense: { line: "courses", amount: 2_400 } });
    expect(html).toContain("Ta ligne raccourcit, ton reste ne bouge pas.");
    expect(html.replace(/\s/g, " ")).toContain("reste 296 €");
    expect(html).toContain(C.continue);
    expect(html).not.toContain('data-add-button=""');
  });

  it("says Il manque, hatched, once an expense takes more than the month has", () => {
    const html = at({
      gesture: 2,
      paid: true,
      planned,
      expense: { line: "sorties", amount: 200_000 },
    });
    expect(html).toContain("Il manque");
    expect(html).toContain('data-figure="short"');
    expect(html).toContain("dépassé");
  });

  it("offers Tester un achat behind Add at gesture 4", () => {
    const html = at({
      gesture: 3,
      paid: true,
      planned,
      expense: { line: "courses", amount: 2_400 },
    });
    // The line is as the expense left it, its words are gone.
    expect(html).not.toContain("reste ");
    expect(html).toMatch(/data-second-action=""[^>]*>.*Tester un achat/);
    expect(html).toContain('aria-keyshortcuts="ArrowUp"');
  });

  it("reads the months on a slider that says each", () => {
    const html = at({ gesture: 4, paid: true, planned, month: 2 });
    expect(html).toMatch(
      /role="slider"[^>]*aria-valuenow="2" aria-valuetext="février, 600 euros de côté"/,
    );
  });

  it("ends on À toi, empty: setup now or later, and one button in a replay", () => {
    const html = at({ gesture: 5, paid: true, planned });
    expect(html).toContain(C.prepare);
    expect(html).toContain(C.later);
    expect(html).not.toContain(`>${C.skip}<`);
    expect(html).not.toContain(C.example);
    const again = at({ gesture: 5, paid: true, planned }, true);
    expect(again).toContain(C.finish);
    expect(again).not.toContain(C.later);
    expect(again).not.toContain("Quatre étapes");
  });

  it("a replay can be left from its first gesture", () => {
    expect(at({}, true)).toContain('aria-label="Retour"');
  });
});

it("every line's icon is in the served font", () => {
  for (const { icon } of TOUR_LINES) expect(ICON_NAMES).toContain(icon);
});
