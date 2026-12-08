import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buttonClasses } from "./button";
import { Chip } from "./chip";
import { iconButtonClasses } from "./icon-button";
import { SegmentedButtons } from "./segmented-buttons";
import { snackbarActionClasses } from "./snackbar";

const has = (classes: string, name: string) =>
  classes.split(/\s+/).includes(name);

describe("48px targets on touch web (10-accessibility § Touch and pointer)", () => {
  it("extends icon buttons (the menu trigger included)", () => {
    expect(has(iconButtonClasses("standard"), "touch-target")).toBe(true);
  });

  it("extends tonal, text and disabled buttons; primary and secondary through their press base", () => {
    expect(has(buttonClasses({ variant: "tonal" }), "touch-target")).toBe(true);
    expect(has(buttonClasses({ variant: "text" }), "touch-target")).toBe(true);
    expect(
      has(
        buttonClasses({ variant: "primary", disabled: true }),
        "touch-target",
      ),
    ).toBe(true);
    expect(has(buttonClasses({ variant: "primary" }), "press")).toBe(true);
  });

  it("extends chips and the input chip's remove button, not their face", () => {
    const html = renderToStaticMarkup(
      <Chip onRemove={() => {}}>courses bio</Chip>,
    );
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(2);
    for (const b of buttons) expect(b).toMatch(/\btouch-target\b/);
    expect(html).toContain("h-chip");
  });

  it("extends each segment, so the group can't clip the targets", () => {
    const html = renderToStaticMarkup(
      <SegmentedButtons
        label="Période"
        options={[
          { value: "a", label: "3 mois" },
          { value: "b", label: "6 mois" },
        ]}
        value="a"
        onChange={() => {}}
      />,
    );
    const group = /<div role="radiogroup"[^>]*>/.exec(html)?.[0] ?? "";
    expect(group).not.toContain("overflow-hidden");
    for (const s of html.match(/<button[^>]*role="radio"[^>]*>/g) ?? [])
      expect(s).toMatch(/\btouch-target\b/);
  });

  it("extends the snackbar's action (Annuler, Ouvrir), whose pill is 40px", () => {
    expect(has(snackbarActionClasses, "h-button")).toBe(true);
    expect(has(snackbarActionClasses, "touch-target")).toBe(true);
  });
});
