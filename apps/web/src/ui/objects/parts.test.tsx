// The object parts the screens share (findings ledger RC9–RC12, RC20, RC25):
// what each draws, measured against the locks' CSS (`.pick`, `.tray`).
import { readFileSync } from "node:fs";
import { FAILURE_COPY } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LIST_DETAIL, MONTH_COLUMN } from "./page-column";
import { PickRow, PickRows } from "./pick-row";
import { PocketClose } from "./pocket-close";
import { PocketSkeleton } from "./pocket-skeleton";
import { SheetError } from "./sheet-error";
import { TotalFigure } from "./total-figure";
import { Tray } from "./tray";

const none = () => {};

describe("PickRow (the locks' .pick, WS-03)", () => {
  const select = renderToStaticMarkup(
    <PickRow label="Compte">
      <select>
        <option>Compte courant</option>
      </select>
    </PickRow>,
  );
  const input = renderToStaticMarkup(
    <PickRow label="Nom">
      <input placeholder="Canapé" />
    </PickRow>,
  );

  it("is one label holding its name and its native control", () => {
    expect(select).toMatch(
      /^<label class="obj-pick[^"]*"[^>]*><span>Compte<\/span><select/,
    );
    expect(input).toMatch(
      /^<label class="obj-pick[^"]*"[^>]*><span>Nom<\/span><input/,
    );
  });

  it("a select gets the lock's chevron in its third column; a field doesn't", () => {
    expect(select).toContain("expand_more");
    expect(input).not.toContain("expand_more");
  });

  it("the account sheet's short label column is its own size", () => {
    const short = renderToStaticMarkup(
      <PickRow label="De" short>
        <select />
      </PickRow>,
    );
    expect(short).toContain("data-short");
    expect(select).not.toContain("data-short");
  });

  it("PickRows closes the list with the lock's rule", () => {
    const rows = renderToStaticMarkup(
      <PickRows>
        <PickRow label="Nom">
          <input />
        </PickRow>
      </PickRows>,
    );
    expect(rows).toMatch(/^<div class="obj-picks/);
  });
});

describe("Tray (the lock's .tray, RC10)", () => {
  const tray = renderToStaticMarkup(
    <Tray
      choice={{
        label: "Quand",
        value: "now",
        onChange: none,
        options: [
          { value: "now", label: "Dès maintenant" },
          { value: "later", label: "Après le 5" },
        ],
      }}
      note="Pense à le résilier de ton côté."
      primary={<button type="button">Arrêter</button>}
      secondary={<button type="button">Le garder</button>}
    />,
  );

  it("is the object fill with the tray's shadow, never a hand-made one", () => {
    expect(tray).toMatch(/^<div class="obj-tray/);
  });

  it("its choice is the kit's plain segmented buttons", () => {
    expect(tray).toContain('role="radiogroup"');
    expect(tray).toContain('aria-label="Quand"');
    expect(tray).not.toContain("<fieldset");
  });

  it("then the note in pencil, then the primary first and widest", () => {
    expect(tray.indexOf("Pense à")).toBeLessThan(tray.indexOf("Arrêter"));
    expect(tray.indexOf("Arrêter")).toBeLessThan(tray.indexOf("Le garder"));
    expect(tray).toMatch(/class="[^"]*text-pencil[^"]*">Pense à/);
    expect(tray).toMatch(/data-tray-primary=""[^>]*>/);
  });

  it("hidden, it is out of the page", () => {
    const hidden = renderToStaticMarkup(
      <Tray hidden primary={<button type="button">Ok</button>} />,
    );
    expect(hidden).toContain("hidden");
  });
});

describe("PocketClose (RC11)", () => {
  const out = renderToStaticMarkup(
    <PocketClose label="Tout afficher" onClick={none} />,
  );
  it("is the kit's icon button: named, a state layer, a 48dp target", () => {
    expect(out).toContain('aria-label="Tout afficher"');
    expect(out).toContain("state-layer");
    expect(out).toContain("touch-target");
    expect(out).toContain("close");
  });
  it("draws in the pocket's own ink, at its top end", () => {
    expect(out).toContain("text-current!");
    // Over the kit button's own `relative`, which Tailwind writes later.
    expect(out).toMatch(/\babsolute! end-1 top-1\b/);
  });
});

describe("SheetError (RW4, RC20)", () => {
  it("is an alert: FormError's icon, the sentence, Réessayer", () => {
    const out = renderToStaticMarkup(
      <SheetError message={FAILURE_COPY.server} onRetry={none} />,
    );
    expect(out).toMatch(/^<div role="alert"/);
    expect(out).toContain("error");
    expect(out).toContain(FAILURE_COPY.server);
    expect(out).toContain(FAILURE_COPY.retry);
    expect(out).toContain("text-object-detail");
  });
  it("without a retry of its own (the slip's button retries), no second button", () => {
    const out = renderToStaticMarkup(<SheetError message="Pas enregistré." />);
    expect(out).not.toContain("<button");
  });
});

describe("page-column (RC25)", () => {
  it("one month-screen column: the locks' 1056px page, 32px gutters, from 840", () => {
    expect(MONTH_COLUMN).toContain("mx-auto w-full");
    expect(MONTH_COLUMN).toContain("expanded:max-w-264");
    expect(MONTH_COLUMN).toContain("expanded:px-8");
  });
  it("one list-detail grid: 430px then the rest, 64px apart", () => {
    expect(LIST_DETAIL).toContain(
      "large:grid-cols-[minmax(0,26.875rem)_minmax(0,1fr)]",
    );
    expect(LIST_DETAIL).toContain("large:gap-16");
  });
});

describe("PocketSkeleton (WS-12, RC12)", () => {
  const out = renderToStaticMarkup(<PocketSkeleton />);
  it("is the real pocket, holding still blocks at one opacity", () => {
    expect(out).toMatch(/^<div class="obj-pocket/);
    expect(out).toContain('class="obj-front"');
    expect(out.match(/bg-on-brand\/12/g)).toHaveLength(3);
    expect(out).not.toMatch(/bg-on-brand\/(?!12)/);
  });
  it("takes the screen's own block sizes", () => {
    const own = renderToStaticMarkup(
      <PocketSkeleton blocks={["h-4 w-2/5", "h-12 w-2/3"]} />,
    );
    expect(own.match(/bg-on-brand\/12/g)).toHaveLength(2);
    expect(own).toContain("w-2/5");
  });
});

describe("TotalFigure (WT20, RC11)", () => {
  it("is drawn by objects.css, in pencil by default, with proportional figures", () => {
    const out = renderToStaticMarkup(<TotalFigure amount={123456} />);
    expect(out).toMatch(/^<p class="obj-total[^"]*"/);
    expect(out).not.toContain("data-tone");
    expect(out).not.toContain("data-tabular");
  });
  it("ink and tabular are its own props, not a screen's override", () => {
    const out = renderToStaticMarkup(
      <TotalFigure amount={123456} tone="ink" tabular />,
    );
    expect(out).toContain('data-tone="ink"');
    expect(out).toContain("data-tabular");
  });
  it("widens its thousands separator in proportional figures (audit R3)", () => {
    // Google Sans Flex draws U+202F 0,12 em wide in proportional figures:
    // _8 245_ would read _8245_ (separator.spec, À venir's figure).
    for (const animate of [false, true]) {
      const out = renderToStaticMarkup(
        <TotalFigure amount={824512} animate={animate} />,
      );
      expect(out).toContain('8<span class="money-sep">\u202f</span>245');
      // Spoken whole, once.
      expect(out).toContain(
        '<span class="sr-only">8\u202f245,12\u00a0€</span>',
      );
    }
  });
});

it("objects.css draws TotalFigure from the pocket-figure roles (WT20)", () => {
  const css = readFileSync(new URL("./objects.css", import.meta.url), "utf8");
  const at = css.indexOf(".obj-total {");
  const rule = css
    .slice(at, at + 1600)
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")");
  expect(rule).toContain("var(--text-amount-pocket-figure)");
  expect(rule).toContain(
    "var(--pencil-amount-pocket-figure-font-variation-settings)",
  );
  expect(rule).toContain(
    "var(--text-amount-pocket-figure--font-variation-settings)",
  );
  expect(rule).toContain(
    "var(--text-amount-pocket-figure--font-feature-settings)",
  );
});
