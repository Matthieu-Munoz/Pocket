import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Checkbox } from "./checkbox";
import { RadioGroup } from "./radio-group";
import { Chip } from "./chip";
import {
  SegmentedButtons,
  type SegmentedOptions,
} from "./segmented-buttons";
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
    expect(html).toContain('aria-label="Retirer « courses bio »"');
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
    expect(off).toContain("group-active/switch:size-7");
    expect(off).toContain("group-active/switch:translate-x-0");
    expect(on).toContain("group-active/switch:translate-x-5");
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
          { value: "fixed", label: "Charge" },
        ]}
      />,
    );
    expect(html).toContain("radio-dot");
    expect(html).not.toContain("radial-gradient");
  });
});
