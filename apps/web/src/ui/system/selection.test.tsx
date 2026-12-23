import { NARROW_NBSP } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Checkbox } from "./checkbox";
import { Chip } from "./chip";
import { RadioGroup } from "./radio-group";
import { SegmentedButtons, type SegmentedOptions } from "./segmented-buttons";
import { nextIndex } from "./segmented-logic";
import { Switch } from "./switch";

describe("nextIndex", () => {
  it("moves with the arrows and wraps", () => {
    expect(nextIndex(0, "ArrowRight", 3)).toBe(1);
    expect(nextIndex(2, "ArrowRight", 3)).toBe(0);
    expect(nextIndex(0, "ArrowLeft", 3)).toBe(2);
    expect(nextIndex(1, "ArrowDown", 3)).toBe(2);
    expect(nextIndex(1, "ArrowUp", 3)).toBe(0);
  });

  it("jumps to the ends with Home and End", () => {
    expect(nextIndex(1, "Home", 3)).toBe(0);
    expect(nextIndex(0, "End", 3)).toBe(2);
  });

  it("ignores other keys", () => {
    expect(nextIndex(1, "Enter", 3)).toBeNull();
    expect(nextIndex(1, "a", 3)).toBeNull();
  });
});

describe("Chip", () => {
  it("rests white with an outlineVariant border", () => {
    const html = renderToStaticMarkup(<Chip selected={false}>Courses</Chip>);
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("bg-field");
    expect(html).toContain("border-outline-variant");
    expect(html).toContain("rounded-small");
  });

  it("labels an unselected chip in onSurfaceVariant (pocket-controls § Chips)", () => {
    const html = renderToStaticMarkup(<Chip selected={false}>Courses</Chip>);
    expect(html).toContain("text-on-surface-variant");
    expect(html).not.toMatch(/\btext-on-surface\b(?!-)/);
  });

  it("is primaryContainer with a check when selected, and has no base", () => {
    const html = renderToStaticMarkup(<Chip selected>Courses</Chip>);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("bg-primary-container");
    expect(html).toContain(">check<");
    expect(html).not.toMatch(/\bpress\b/);
  });

  it("names its remove button after the chip (09-content)", () => {
    const html = renderToStaticMarkup(
      <Chip onRemove={() => {}}>courses bio</Chip>,
    );
    // R1: narrow no-break spaces inside the guillemets.
    expect(html).toContain(
      `aria-label="Retirer «${NARROW_NBSP}courses bio${NARROW_NBSP}»"`,
    );
  });

  it("sets space.1 between the leading content and the label", () => {
    const html = renderToStaticMarkup(<Chip selected>Courses</Chip>);
    expect(html).toMatch(/<button[^>]*class="[^"]*\bgap-1\b/);
    expect(html).not.toMatch(/\bgap-2\b/);
  });

  it("ellipsizes a label past 24 characters", () => {
    const html = renderToStaticMarkup(
      <Chip>Abonnements et services numériques</Chip>,
    );
    expect(html).toMatch(/<span class="[^"]*max-w-\[24ch\][^"]*truncate/);
  });

  it("fades the fill and cross-fades the leading icon to the check on effects-fast", () => {
    const html = renderToStaticMarkup(
      <Chip selected leading={<span>ic</span>}>
        Courses
      </Chip>,
    );
    expect(html).toContain(
      "transition-colors duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
    );
    // both stay mounted, so the swap can fade
    expect(html).toContain(">check<");
    expect(html).toContain(">ic<");
  });
});

describe("SegmentedButtons", () => {
  const html = renderToStaticMarkup(
    <SegmentedButtons
      label="Mois"
      value="12"
      onChange={() => {}}
      options={[
        { value: "6", label: "6 mois" },
        { value: "12", label: "12 mois" },
      ]}
    />,
  );

  it("is a radio group named by its label", () => {
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Mois"');
  });

  it("checks the value and makes it the one tab stop", () => {
    expect(html).toMatch(/role="radio" aria-checked="false" tabindex="-1"/);
    expect(html).toMatch(/role="radio" aria-checked="true" tabindex="0"/);
    expect(html).toContain("bg-primary-container");
  });

  const segment = (checked: boolean) =>
    new RegExp(`<button[^>]*aria-checked="${checked}"[^>]*>`).exec(html)?.[0] ??
    "";

  it("rings the selected segment in onPrimaryContainer, the others in primary (R18, inset)", () => {
    expect(segment(true)).toContain(
      "focus-visible:outline-on-primary-container",
    );
    expect(segment(false)).not.toContain("outline-on-primary-container");
    for (const s of [segment(true), segment(false)])
      expect(s).toContain("focus-inset");
  });

  it("in dark the selected segment is tonal, secondaryContainer, its ring too; high contrast keeps primaryContainer (P13)", () => {
    const dark = "dark:not-contrast-more:";
    expect(segment(true)).toContain(`${dark}bg-secondary-container`);
    expect(segment(true)).toContain(`${dark}text-on-secondary-container`);
    expect(segment(true)).toContain(
      `${dark}focus-visible:outline-on-secondary-container`,
    );
    // Light (and high contrast) unchanged.
    expect(segment(true)).toMatch(/(?:^|\s|")bg-primary-container\b/);
    expect(segment(false)).not.toContain("secondary-container");
  });

  it("keeps each segment at least 96px wide (intrinsic on web)", () => {
    for (const s of [segment(true), segment(false)]) {
      expect(s).toContain("min-w-24");
      expect(s).not.toContain("flex-1");
    }
  });

  it("slides the tint, its words fading (M11); tinted only, no check (D16.9, FC-11)", () => {
    expect(html).toMatch(/class="m-marker bg-primary-container[^"]*"/);
    expect(segment(true)).toMatch(
      /transition-\[color,font-weight\][^"]* duration-\(--duration-effects-fast\)/,
    );
    // Where nothing moves, the fills cross-fade.
    expect(segment(true)).toContain(
      "motion-reduce:transition-[color,font-weight,background-color]",
    );
    expect(html).not.toContain("data-check");
    expect(html).not.toContain(">check<");
  });
});

describe("SegmentedButtons options (pocket-controls § Segmented buttons)", () => {
  it("takes two or three segments, never four (the type refuses it)", () => {
    const two: SegmentedOptions<"a" | "b"> = [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
    ];
    const three: SegmentedOptions<"a" | "b" | "c"> = [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
      { value: "c", label: "C" },
    ];
    // @ts-expect-error four or more options use radio buttons or a select
    const four: SegmentedOptions<"a" | "b" | "c" | "d"> = [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
      { value: "c", label: "C" },
      { value: "d", label: "D" },
    ];
    expect([two.length, three.length, four.length]).toEqual([2, 3, 4]);
  });
});

describe("selection controls", () => {
  it("fills a checked checkbox with Encre", () => {
    const html = renderToStaticMarkup(
      <Checkbox label="Logement" checked onChange={() => {}} />,
    );
    expect(html).toContain("checked:bg-primary");
  });

  it("rounds the checkbox box 2px, half of extraSmall (pocket-controls § Checkbox)", () => {
    const html = renderToStaticMarkup(
      <Checkbox label="Logement" checked={false} onChange={() => {}} />,
    );
    expect(html).toContain("rounded-[calc(var(--radius-extra-small)/2)]");
    expect(html).not.toContain("rounded-extra-small");
  });

  it("gives the switch an Encre track when on", () => {
    const html = renderToStaticMarkup(
      <Switch label="Automatique" checked onChange={() => {}} />,
    );
    expect(html).toContain('role="switch"');
    expect(html).toContain("bg-primary");
  });
});

describe("Switch (pocket-controls § Switch)", () => {
  const on = renderToStaticMarkup(
    <Switch label="Automatique" checked onChange={() => {}} />,
  );
  const off = renderToStaticMarkup(
    <Switch label="Automatique" checked={false} onChange={() => {}} />,
  );

  it("rests off on a surfaceContainerHighest track with an outline border", () => {
    expect(off).toContain("bg-surface-container-highest");
    expect(off).toContain("border-outline");
    expect(off).not.toContain("bg-field");
  });

  it("puts a 16px check in the thumb when on, none showing when off", () => {
    expect(on).toContain(">check<");
    expect(on).toContain("--icon-size:1rem");
    expect(off).toContain("opacity-0");
  });

  it("moves the thumb with the switch-thumb motion rule, never transition-all", () => {
    expect(on).toContain("switch-thumb");
    expect(on).not.toContain("transition-all");
  });

  it("grows the pressed thumb to 28px around the same centre", () => {
    expect(off).toContain("group-[:active:enabled]/switch:size-7");
    expect(off).toContain("group-[:active:enabled]/switch:translate-x-0");
    expect(on).toContain("group-[:active:enabled]/switch:translate-x-5");
  });
});

describe("unchecked boxes and rings (pocket-controls § Selection controls)", () => {
  it("sit on pocket.field", () => {
    const box = renderToStaticMarkup(
      <Checkbox label="Sorties" checked={false} onChange={() => {}} />,
    );
    const ring = renderToStaticMarkup(
      <RadioGroup
        legend="Genre"
        value={null}
        onChange={() => {}}
        options={[{ value: "income", label: "Revenu" }]}
      />,
    );
    expect(box).toMatch(/<input[^>]*class="[^"]*\bbg-field\b/);
    expect(ring).toMatch(/<input[^>]*class="[^"]*\bbg-field\b/);
  });
});

describe("selection motion (06-motion § Touch reactions)", () => {
  it("draws the checkbox's check as an SVG stroke", () => {
    const html = renderToStaticMarkup(
      <Checkbox label="Logement" checked onChange={() => {}} />,
    );
    expect(html).toContain("check-mark");
    expect(html).toMatch(/<path[^>]*pathLength="1"/);
    expect(html).not.toContain(">check<");
  });

  it("scales the radio's dot in from its own element", () => {
    const html = renderToStaticMarkup(
      <RadioGroup
        legend="Genre"
        value="income"
        onChange={() => {}}
        options={[
          { value: "income", label: "Revenu" },
          { value: "fixed", label: "Dépense à date fixe" },
        ]}
      />,
    );
    expect(html).toContain("radio-dot");
    expect(html).not.toContain("radial-gradient");
  });
});

describe("selection control states (pocket-controls § Selection controls)", () => {
  it("gives the switch thumb a 40px state layer driven by the whole switch", () => {
    const html = renderToStaticMarkup(
      <Switch label="Automatique" checked onChange={() => {}} />,
    );
    expect(html).toMatch(
      /<span[^>]*class="[^"]*size-button[^"]*rounded-full[^"]*group-hover\/switch:opacity-\(--state-layer-hover\)/,
    );
    expect(html).toContain(
      "group-focus-visible/switch:opacity-(--state-layer-focus)",
    );
  });

  it("draws a disabled thumb in onSurface 38% on or off", () => {
    const on = renderToStaticMarkup(
      <Switch label="Automatique" checked disabled onChange={() => {}} />,
    );
    expect(on).toContain("bg-on-surface/38");
    expect(on).not.toMatch(/\bbg-surface\b/);
  });

  const box = renderToStaticMarkup(
    <Checkbox label="Logement" checked={false} onChange={() => {}} />,
  );

  it("puts a circular 40px state layer and ring around the checkbox, not the whole row", () => {
    expect(box).not.toMatch(/<label[^>]*state-layer/);
    const layer = /<span[^>]*data-state-layer[^>]*>/.exec(box)?.[0] ?? "";
    expect(layer).toContain("rounded-full");
    expect(layer).toContain("size-button");
    expect(layer).toContain("peer-focus-visible:outline-primary");
    expect(layer).toContain("peer-focus-visible:opacity-(--state-layer-focus)");
  });

  it("has an error state: error border, and fill when checked", () => {
    const html = renderToStaticMarkup(
      <Checkbox label="Logement" checked error onChange={() => {}} />,
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("border-error");
    expect(html).toContain("checked:bg-error");
  });

  it("links the radio group's error and keeps its live region mounted", () => {
    const options = [{ value: "income" as const, label: "Revenu" }];
    const ok = renderToStaticMarkup(
      <RadioGroup
        legend="Genre"
        value={null}
        onChange={() => {}}
        options={options}
      />,
    );
    expect(ok).toMatch(/<p[^>]*aria-live="polite"/);
    const bad = renderToStaticMarkup(
      <RadioGroup
        legend="Genre"
        value={null}
        onChange={() => {}}
        options={options}
        errorText="Choisis un genre"
      />,
    );
    const id = /<p id="([^"]+)"[^>]*aria-live="polite"/.exec(bad)?.[1];
    expect(id).toBeDefined();
    expect(bad).toMatch(
      new RegExp(
        `role="radiogroup"[^>]*aria-invalid="true"[^>]*aria-describedby="${id}"|aria-describedby="${id}"[^>]*aria-invalid="true"`,
      ),
    );
    expect(bad).toContain(">error<");
  });
});

describe("Chip's shape (FZ-07)", () => {
  it("keeps small corners, and full ones for a pill (Add's tags)", () => {
    expect(renderToStaticMarkup(<Chip>Courses</Chip>)).toContain(
      "rounded-small",
    );
    const pill = renderToStaticMarkup(
      <Chip pill onRemove={() => {}}>
        Anniversaire Léa
      </Chip>,
    );
    expect(pill).toContain("rounded-full border-");
    expect(pill).not.toContain("rounded-small");
  });
});
